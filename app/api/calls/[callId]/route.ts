import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { activeCallStatuses } from "@/lib/calls/constants";
import { findAccessibleCall } from "@/lib/calls/access";
import { publishCallState } from "@/lib/realtime/server";
import { serializeCalls } from "@/lib/calls/serialize";
import { callInteractionUpdateSchema } from "@/lib/calls/validation";
import Call from "@/models/Call";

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
    return NextResponse.json(
      { message: "Authentication required" },
      { status: 401 },
    );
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

  return NextResponse.json({
    call: (await serializeCalls([result.call], user))[0],
  });
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  if (!process.env.JWT_SECRET) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json(
      { message: "Authentication required" },
      { status: 401 },
    );
  }
  await connectToDatabase();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = callInteractionUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? "Invalid interaction details" },
      { status: 400 },
    );
  }

  const { callId } = await context.params;
  const accessible = await findAccessibleCall(callId, user);
  if (accessible.error === "invalid-id") {
    return NextResponse.json({ message: "Invalid call ID" }, { status: 400 });
  }
  if (!accessible.call) {
    return NextResponse.json({ message: "Call not found" }, { status: 404 });
  }
  if (activeCallStatuses.includes(accessible.call.status)) {
    return NextResponse.json(
      { message: "Call notes and disposition can be saved after the call ends." },
      { status: 409 },
    );
  }

  const { followUpAt, disposition, ...interaction } = parsed.data;
  const nextFollowUpAt = followUpAt ? new Date(followUpAt) : undefined;
  const currentFollowUpAt = accessible.call.followUpAt;
  const update: {
    $set: Record<string, unknown>;
    $unset?: Record<string, 1>;
  } = {
    $set: interaction,
  };
  const unset: Record<string, 1> = {};
  if (followUpAt) {
    update.$set.followUpAt = nextFollowUpAt;
  } else {
    unset.followUpAt = 1;
  }
  if (
    !parsed.data.followUpRequired ||
    !nextFollowUpAt ||
    currentFollowUpAt?.getTime() !== nextFollowUpAt.getTime()
  ) {
    unset.followUpNotifiedAt = 1;
  }
  if (disposition) {
    update.$set.disposition = disposition;
  } else {
    unset.disposition = 1;
  }
  if (Object.keys(unset).length) update.$unset = unset;

  const call = await Call.findOneAndUpdate(
    { _id: accessible.call._id, status: { $nin: activeCallStatuses } },
    update,
    { new: true, runValidators: true },
  );
  if (!call) {
    return NextResponse.json(
      { message: "The call is active or has changed. Refresh and try again." },
      { status: 409 },
    );
  }

  publishCallState({
    callId: call._id.toString(),
    customerId: call.customerId?.toString() ?? null,
    agentId: call.agentId?.toString() ?? null,
    direction: call.direction,
    status: call.status,
  });

  return NextResponse.json({
    message: "Call interaction updated",
    call: (await serializeCalls([call], user))[0],
  });
}
