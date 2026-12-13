import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { findAccessibleCall } from "@/lib/calls/access";
import { getTwilioVoiceConfig } from "@/lib/calls/providers/twilio";
import CallRecording from "@/models/CallRecording";

type RouteContext = { params: Promise<{ callId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  if (!process.env.JWT_SECRET) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }
  await connectToDatabase();
  const { callId } = await context.params;
  const result = await findAccessibleCall(callId, user);
  if (result.error === "invalid-id") {
    return NextResponse.json({ message: "Invalid call ID" }, { status: 400 });
  }
  if (!result.call) {
    return NextResponse.json({ message: "Call not found" }, { status: 404 });
  }
  if (
    user.role === "agent" &&
    !result.call.agentId?.equals(user._id)
  ) {
    return NextResponse.json({ message: "Call not found" }, { status: 404 });
  }
  if (result.call.source !== "provider") {
    return NextResponse.json({ message: "Recording is not available" }, { status: 404 });
  }

  const requestedRecordingId = new URL(request.url).searchParams.get("recordingId");
  let recordingSid: string | undefined;
  let recordingDocumentId: mongoose.Types.ObjectId | undefined;
  if (requestedRecordingId && requestedRecordingId !== "legacy") {
    if (!mongoose.isValidObjectId(requestedRecordingId)) {
      return NextResponse.json(
        { message: "Invalid recording ID" },
        { status: 400 },
      );
    }
    const recording = await CallRecording.findOne({
      _id: requestedRecordingId,
      callId: result.call._id,
      status: "completed",
    }).select("_id providerRecordingSid");
    recordingSid = recording?.providerRecordingSid;
    recordingDocumentId = recording?._id;
  } else if (requestedRecordingId === "legacy") {
    if (result.call.recordingUrl && result.call.recordingSid) {
      recordingSid = result.call.recordingSid;
    }
  } else {
    const recording = await CallRecording.findOne({
      callId: result.call._id,
      status: "completed",
    })
      .sort({ createdAt: -1 })
      .select("_id providerRecordingSid");
    recordingSid = recording?.providerRecordingSid;
    recordingDocumentId = recording?._id;
    if (
      !recordingSid &&
      result.call.recordingUrl &&
      result.call.recordingSid
    ) {
      recordingSid = result.call.recordingSid;
    }
  }
  if (!recordingSid || !/^RE[a-f\d]{32}$/i.test(recordingSid)) {
    return NextResponse.json(
      { message: "Recording is not available yet" },
      { status: 404 },
    );
  }

  const config = getTwilioVoiceConfig();
  if (!config) {
    return NextResponse.json(
      { message: "Twilio Voice is not configured on the server" },
      { status: 503 },
    );
  }

  const authorization = `Basic ${Buffer.from(
    `${config.accountSid}:${config.authToken}`,
  ).toString("base64")}`;
  const requestHeaders = new Headers({ Authorization: authorization });
  const range = request.headers.get("range");
  if (range) requestHeaders.set("Range", range);
  const recordingUrl =
    `https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}` +
    `/Recordings/${recordingSid}.mp3`;
  const recordingResponse = await fetch(recordingUrl, {
    headers: requestHeaders,
    cache: "no-store",
  });
  if (recordingResponse.status === 404 || recordingResponse.status === 410) {
    if (recordingDocumentId) {
      await CallRecording.updateOne(
        { _id: recordingDocumentId },
        { $set: { status: "deleted" } },
      );
    }
    return NextResponse.json(
      { message: "This recording is no longer available from Twilio" },
      { status: 404 },
    );
  }
  if (recordingResponse.status === 416) {
    const responseHeaders = new Headers({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    for (const header of ["accept-ranges", "content-range"]) {
      const value = recordingResponse.headers.get(header);
      if (value) responseHeaders.set(header, value);
    }
    return new Response(null, { status: 416, headers: responseHeaders });
  }
  if (!recordingResponse.ok || !recordingResponse.body) {
    console.error("Twilio recording retrieval failed", {
      status: recordingResponse.status,
    });
    return NextResponse.json(
      { message: "Could not retrieve this recording from Twilio" },
      { status: 502 },
    );
  }

  const responseHeaders = new Headers({
    "Content-Type": recordingResponse.headers.get("content-type") ?? "audio/mpeg",
    "Content-Disposition": `inline; filename="call-${result.call._id.toString()}.mp3"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  for (const header of [
    "accept-ranges",
    "content-length",
    "content-range",
    "last-modified",
    "etag",
  ]) {
    const value = recordingResponse.headers.get(header);
    if (value) responseHeaders.set(header, value);
  }

  return new Response(recordingResponse.body, {
    status: recordingResponse.status,
    headers: responseHeaders,
  });
}
