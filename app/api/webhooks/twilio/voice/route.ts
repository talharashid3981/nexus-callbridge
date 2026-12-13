import { twiml } from "twilio";
import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/connect";
import { reserveAgentForCall } from "@/lib/calls/availability";
import { publishCallState } from "@/lib/realtime/server";
import {
  notifyCallLifecycle,
  notifyCustomerAssigned,
  notifyIncomingCall as notifyAgentOfIncomingCall,
} from "@/lib/notifications/service";
import type { TwilioVoiceConfig, TwilioVoiceProvider } from "@/lib/calls/providers/twilio";
import { readVerifiedTwilioWebhook, twimlResponse } from "@/lib/calls/twilio-webhook";
import Call from "@/models/Call";
import Customer from "@/models/Customer";
import User from "@/models/User";
import { normalizePhoneNumber } from "@/lib/phone/normalize";
import { isDuplicateKeyError } from "@/lib/customers/access";

function getCallbackUrl(baseUrl: string, pathname: string) {
  return new URL(pathname, `${baseUrl}/`).toString();
}

function rejectCall(message: string) {
  const response = new twiml.VoiceResponse();
  response.say(message);
  response.hangup();
  return twimlResponse(response.toString());
}

async function handleBrowserCall(
  parameters: Record<string, string>,
  config: TwilioVoiceConfig,
  provider: TwilioVoiceProvider,
) {
  const identity = parameters.From?.startsWith("client:")
    ? parameters.From.slice("client:".length)
    : "";
  const callId = parameters.callId;
  const callSid = parameters.CallSid;
  if (!identity || !/^[a-f\d]{24}$/i.test(identity) || !callId || !callSid) {
    return rejectCall("This call request could not be verified.");
  }

  const [agent, call] = await Promise.all([
    User.findOne({ _id: identity, role: "agent", isActive: true }).select("_id"),
    Call.findOne({
      _id: callId,
      source: "provider",
      provider: "twilio",
      direction: "Outgoing",
      agentId: identity,
      status: { $in: ["Initiated", "Ringing"] },
    }),
  ]);
  if (!agent || !call || !call.dialedNumber) {
    return rejectCall("This call is no longer available.");
  }

  const attachedCall = await Call.findOneAndUpdate(
    {
      _id: call._id,
      agentId: agent._id,
      status: { $in: ["Initiated", "Ringing"] },
      $or: [
        { externalCallId: { $exists: false } },
        { externalCallId: callSid },
      ],
    },
    { $set: { externalCallId: callSid } },
    { new: true },
  );
  if (!attachedCall) {
    return rejectCall("This call is no longer available.");
  }

  const response = provider.createVoiceResponse();
  const dial = response.dial(
    {
      action: getCallbackUrl(
        config.webhookBaseUrl,
        "/api/webhooks/twilio/dial-complete",
      ),
      method: "POST",
      answerOnBridge: true,
      timeout: 35,
      callerId: config.phoneNumber,
      ...(config.recordCalls
        ? {
            record: "record-from-answer" as const,
            recordingStatusCallback: getCallbackUrl(
              config.webhookBaseUrl,
              "/api/webhooks/twilio/recording",
            ),
            recordingStatusCallbackEvent: [
              "in-progress" as const,
              "completed" as const,
              "absent" as const,
            ],
            recordingStatusCallbackMethod: "POST",
          }
        : {}),
    },
  );
  dial.number(
    {
      statusCallback: getCallbackUrl(
        config.webhookBaseUrl,
        "/api/webhooks/twilio/status",
      ),
      statusCallbackEvent: ["initiated", "ringing", "answered", "completed"],
      statusCallbackMethod: "POST",
    },
    call.dialedNumber,
  );
  return twimlResponse(response.toString());
}

async function findOrCreateCaller(phoneNumber: string) {
  await Customer.init();
  let customer = await Customer.findOne({
    primaryPhone: phoneNumber,
    isArchived: false,
  });
  if (customer) return customer;

  try {
    return await Customer.create({
      fullName: "",
      primaryPhone: phoneNumber,
      status: "New",
      assignedAgent: null,
      creationSource: "inbound",
      isArchived: false,
    });
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    customer = await Customer.findOne({
      primaryPhone: phoneNumber,
      isArchived: false,
    });
    if (!customer) throw error;
    return customer;
  }
}

async function getOrCreateIncomingCall(
  parameters: Record<string, string>,
  phoneNumber: string,
) {
  const callSid = parameters.CallSid;
  const companyNumber = normalizePhoneNumber(parameters.To ?? "");
  if (!callSid || !companyNumber) return null;

  const customer = await findOrCreateCaller(phoneNumber);
  await Call.init();
  const existing = await Call.findOne({
    provider: "twilio",
    externalCallId: callSid,
  }).select("+routingClaimed");
  if (existing) return { call: existing, customer };

  try {
    const call = await Call.findOneAndUpdate(
      { provider: "twilio", externalCallId: callSid },
      {
        $setOnInsert: {
          customerId: customer._id,
          direction: "Incoming",
          callerNumber: phoneNumber,
          receiverNumber: companyNumber,
          status: "Ringing",
          durationSeconds: 0,
          startedAt: new Date(),
          source: "provider",
          provider: "twilio",
          externalCallId: callSid,
          routingClaimed: false,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ).select("+routingClaimed");
    return call ? { call, customer } : null;
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const call = await Call.findOne({
      provider: "twilio",
      externalCallId: callSid,
    }).select("+routingClaimed");
    return call ? { call, customer } : null;
  }
}

async function handleIncomingCall(
  parameters: Record<string, string>,
  config: TwilioVoiceConfig,
  provider: TwilioVoiceProvider,
) {
  const phoneNumber = normalizePhoneNumber(parameters.From ?? "");
  if (!phoneNumber) {
    return rejectCall("We could not verify the caller number. Please call again.");
  }

  const result = await getOrCreateIncomingCall(parameters, phoneNumber);
  if (!result) {
    return rejectCall("We could not register this call. Please try again later.");
  }
  const { call, customer } = result;
  if (["Completed", "Busy", "No Answer", "Missed", "Rejected", "Failed"].includes(call.status)) {
    if (call.status === "Missed") await notifyCallLifecycle(call);
    return rejectCall("This call has already ended.");
  }

  let agent = call.agentId
    ? await User.findOne({
        _id: call.agentId,
        role: "agent",
        isActive: true,
        activeCallId: call._id,
      }).select("_id")
    : null;

  if (!agent && !call.routingClaimed) {
    const claimed = await Call.findOneAndUpdate(
      { _id: call._id, routingClaimed: { $ne: true }, agentId: { $exists: false } },
      { $set: { routingClaimed: true, routingClaimedAt: new Date() } },
      { new: true },
    );
    if (claimed) {
      agent = await reserveAgentForCall(
        call._id,
        customer.assignedAgent ?? undefined,
      );
      if (agent) {
        const previousAssignedAgentId =
          customer.assignedAgent?.toString() ?? "";
        call.agentId = agent._id;
        await call.save();
        await Customer.updateOne(
          { _id: customer._id },
          { $set: { assignedAgent: agent._id } },
        );
        if (previousAssignedAgentId !== agent._id.toString()) {
          await notifyCustomerAssigned(
            agent._id,
            customer._id,
            customer.fullName || "A customer",
            `customer-assignment:${customer._id}:${agent._id}:${call._id}`,
          );
        }
        publishCallState({
          callId: call._id.toString(),
          customerId: customer._id.toString(),
          agentId: agent._id.toString(),
          direction: "Incoming",
          status: call.status,
        });
      } else {
        call.status = "Missed";
        call.callOutcome = "No Answer";
        call.missedAt = new Date();
        call.endedAt = new Date();
        call.failureReason = "No agents were available to answer.";
        await call.save();
        await notifyCallLifecycle(call);
        publishCallState({
          callId: call._id.toString(),
          customerId: customer._id.toString(),
          agentId: null,
          direction: "Incoming",
          status: call.status,
        });
      }
    } else {
      const current = await Call.findById(call._id);
      if (current?.agentId) {
        agent = await User.findOne({
          _id: current.agentId,
          activeCallId: call._id,
          isActive: true,
        }).select("_id");
      }
    }
  }

  if (!agent) {
    const response = provider.createVoiceResponse();
    response.say(
      call.status === "Missed"
        ? "All agents are currently unavailable. Please call back later."
        : "We could not connect your call. Please try again later.",
    );
    response.hangup();
    return twimlResponse(response.toString());
  }

  await notifyAgentOfIncomingCall(
    agent._id.toString(),
    call._id.toString(),
    phoneNumber,
  );

  const response = provider.createVoiceResponse();
  const dial = response.dial({
    action: getCallbackUrl(
      config.webhookBaseUrl,
      "/api/webhooks/twilio/dial-complete",
    ),
    method: "POST",
    answerOnBridge: true,
    timeout: 30,
    ...(config.recordCalls
      ? {
          record: "record-from-answer" as const,
          recordingStatusCallback: getCallbackUrl(
            config.webhookBaseUrl,
            "/api/webhooks/twilio/recording",
          ),
          recordingStatusCallbackEvent: [
            "in-progress" as const,
            "completed" as const,
            "absent" as const,
          ],
          recordingStatusCallbackMethod: "POST",
        }
      : {}),
  });
  const client = dial.client({
    statusCallback: getCallbackUrl(
      config.webhookBaseUrl,
      "/api/webhooks/twilio/status",
    ),
    statusCallbackEvent: ["initiated", "ringing", "answered", "completed"],
    statusCallbackMethod: "POST",
  }, agent._id.toString());
  client.parameter({ name: "callId", value: call._id.toString() });
  client.parameter({ name: "customerId", value: customer._id.toString() });
  client.parameter({
    name: "customerName",
    value: customer.fullName || "Unknown caller",
  });
  client.parameter({ name: "callerNumber", value: phoneNumber });
  return twimlResponse(response.toString());
}

export async function POST(request: Request) {
  const webhook = await readVerifiedTwilioWebhook(request);
  if (webhook.status === "unconfigured") {
    return NextResponse.json(
      { message: "Twilio Voice is not configured on the server" },
      { status: 503 },
    );
  }
  if (webhook.status === "invalid") {
    return NextResponse.json({ message: "Invalid Twilio signature" }, { status: 403 });
  }

  await connectToDatabase();
  const { parameters, config, provider } = webhook;
  if (parameters.From?.startsWith("client:")) {
    return handleBrowserCall(parameters, config, provider);
  }
  return handleIncomingCall(parameters, config, provider);
}
