import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { reserveAgentForCall } from "@/lib/calls/availability";
import {
  isAgentOnline,
  publishCallState,
} from "@/lib/realtime/server";
import { getTwilioVoiceConfig } from "@/lib/calls/providers/twilio";
import { outgoingCallSchema } from "@/lib/calls/validation";
import { findAccessibleCustomer } from "@/lib/customers/access";
import Call from "@/models/Call";
import Customer from "@/models/Customer";

export async function POST(request: NextRequest) {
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
  if (user.role !== "agent") {
    return NextResponse.json(
      { message: "Only agents can initiate browser calls" },
      { status: 403 },
    );
  }

  const config = getTwilioVoiceConfig();
  if (!config) {
    return NextResponse.json(
      { message: "Twilio Voice is not configured on the server" },
      { status: 503 },
    );
  }
  await connectToDatabase();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = outgoingCallSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? "Invalid call details" },
      { status: 400 },
    );
  }

  const matchingCustomers = parsed.data.customerId
    ? []
    : await Customer.find({
        assignedAgent: user._id,
        isArchived: false,
        $or: [
          { primaryPhone: parsed.data.phoneNumber! },
          { alternatePhone: parsed.data.phoneNumber! },
        ],
      }).limit(2);
  if (matchingCustomers.length > 1) {
    return NextResponse.json(
      { message: "This number belongs to more than one assigned customer" },
      { status: 409 },
    );
  }
  const customer = parsed.data.customerId
    ? (await findAccessibleCustomer(parsed.data.customerId, user)).customer
    : matchingCustomers[0] ?? null;
  if (!customer || customer.isArchived) {
    return NextResponse.json(
      { message: "Save and assign this customer to your account before calling" },
      { status: 404 },
    );
  }
  const customerPhoneKind =
    parsed.data.phoneNumber &&
    parsed.data.phoneNumber === customer.alternatePhone
      ? "alternate"
      : parsed.data.customerPhoneKind;
  if (customerPhoneKind === "alternate" && !customer.alternatePhone) {
    return NextResponse.json(
      { message: "This customer does not have an alternate phone number" },
      { status: 400 },
    );
  }
  if (
    user.availabilityStatus !== "Available" ||
    user.activeCallId ||
    !isAgentOnline(user.realtimeLastSeenAt)
  ) {
    return NextResponse.json(
      {
        message:
          "You must be online and Available before placing an outgoing call",
      },
      { status: 409 },
    );
  }

  const dialedNumber =
    customerPhoneKind === "alternate"
      ? customer.alternatePhone!
      : customer.primaryPhone;
  const callId = new mongoose.Types.ObjectId();
  const now = new Date();
  const call = await Call.create({
    _id: callId,
    customerId: customer._id,
    agentId: user._id,
    createdBy: user._id,
    direction: "Outgoing",
    callerNumber: config.phoneNumber,
    receiverNumber: dialedNumber,
    dialedNumber,
    status: "Initiated",
    durationSeconds: 0,
    startedAt: now,
    source: "provider",
    provider: "twilio",
  });

  const reservedAgent = await reserveAgentForCall(call._id, user._id, false);
  if (!reservedAgent) {
    await Call.deleteOne({ _id: call._id });
    return NextResponse.json(
      { message: "Your availability changed. Refresh and try again." },
      { status: 409 },
    );
  }

  publishCallState({
    callId: call._id.toString(),
    customerId: customer._id.toString(),
    agentId: user._id.toString(),
    direction: "Outgoing",
    status: call.status,
  });

  return NextResponse.json(
    {
      message: "Call is ready",
      call: {
        id: call._id.toString(),
        customerId: customer._id.toString(),
        customerName: customer.fullName || "Customer",
        phoneNumber: dialedNumber,
        direction: call.direction,
        status: call.status,
      },
    },
    { status: 201 },
  );
}
