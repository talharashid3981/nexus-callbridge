import { z } from "zod";
import {
  callDirections,
  callDispositions,
  callOutcomes,
  callStatuses,
  manualCallStatuses,
} from "@/lib/calls/constants";
import { normalizePhoneNumber } from "@/lib/phone/normalize";

const phoneNumber = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .transform((value, context) => {
    const normalized = normalizePhoneNumber(value);
    if (!normalized) {
      context.addIssue({
        code: "custom",
        message: "Enter a valid phone number with its country calling code.",
      });
      return z.NEVER;
    }
    return normalized;
  });

const optionalText = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .transform((value) => (value === "" ? undefined : value))
    .optional();

const dateTime = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "Enter a valid call start time.",
  });

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (value) => {
      const date = new Date(`${value}T00:00:00.000Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
    },
    { message: "Enter a valid calendar date." },
  );

export const manualCallSchema = z
  .object({
    customerId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid customer."),
    agentId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    direction: z.enum(callDirections),
    customerPhoneKind: z.enum(["primary", "alternate"]).default("primary"),
    otherPartyNumber: phoneNumber,
    status: z.enum(manualCallStatuses),
    startedAt: dateTime,
    durationSeconds: z.coerce.number().int().min(0).max(86400).default(0),
    callRegarding: optionalText(500),
    notes: optionalText(5000),
    failureReason: optionalText(1000),
    callOutcome: z.enum(callOutcomes).optional(),
    disposition: z.enum(callDispositions).nullable().optional(),
    followUpRequired: z.boolean().default(false),
    followUpAt: z.string().datetime().nullable().optional(),
    customerFeedback: optionalText(2000),
  })
  .strict()
  .superRefine((call, context) => {
    if (call.status === "Completed" && call.durationSeconds < 1) {
      context.addIssue({
        code: "custom",
        message: "Completed calls need a connected-call duration.",
        path: ["durationSeconds"],
      });
    }
    if (call.status !== "Completed" && call.durationSeconds !== 0) {
      context.addIssue({
        code: "custom",
        message: "Only completed calls can have a connected-call duration.",
        path: ["durationSeconds"],
      });
    }
    if (call.status === "Failed" && !call.failureReason) {
      context.addIssue({
        code: "custom",
        message: "Add a reason for the failed call.",
        path: ["failureReason"],
      });
    }
    if (call.followUpAt && !call.followUpRequired) {
      context.addIssue({
        code: "custom",
        message: "Mark follow-up as required before selecting a follow-up date.",
        path: ["followUpAt"],
      });
    }
    if (
      call.disposition === "Follow-up Required" &&
      !call.followUpRequired
    ) {
      context.addIssue({
        code: "custom",
        message: "The Follow-up Required disposition needs follow-up enabled.",
        path: ["followUpRequired"],
      });
    }
  });

export const callInteractionUpdateSchema = z
  .object({
    callOutcome: z.enum(callOutcomes),
    disposition: z.enum(callDispositions).nullable(),
    followUpRequired: z.boolean(),
    followUpAt: z.string().datetime().nullable(),
    customerFeedback: z.string().trim().max(2000),
    callRegarding: z.string().trim().max(500),
    notes: z.string().trim().max(5000),
  })
  .strict()
  .superRefine((interaction, context) => {
    if (interaction.followUpAt && !interaction.followUpRequired) {
      context.addIssue({
        code: "custom",
        message: "Mark follow-up as required before selecting a follow-up date.",
        path: ["followUpAt"],
      });
    }
    if (
      interaction.disposition === "Follow-up Required" &&
      !interaction.followUpRequired
    ) {
      context.addIssue({
        code: "custom",
        message: "The Follow-up Required disposition needs follow-up enabled.",
        path: ["followUpRequired"],
      });
    }
  });

export const callListQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional().default(""),
    direction: z.enum(callDirections).optional(),
    status: z.enum(callStatuses).optional(),
    agentId: z.string().trim().optional(),
    customerId: z.string().trim().optional(),
    dateFrom: dateOnly.optional(),
    dateTo: dateOnly.optional(),
    page: z.coerce.number().int().min(1).max(100000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(10),
  })
  .refine(
    (filters) =>
      !filters.dateFrom || !filters.dateTo || filters.dateFrom <= filters.dateTo,
    {
      message: "Start date must be on or before end date.",
      path: ["dateTo"],
    },
  );

export const outgoingCallSchema = z
  .object({
    customerId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid customer.").optional(),
    phoneNumber: phoneNumber.optional(),
    customerPhoneKind: z.enum(["primary", "alternate"]).default("primary"),
  })
  .strict()
  .refine(
    (call) => Boolean(call.customerId) !== Boolean(call.phoneNumber),
    { message: "Select a customer or enter a phone number." },
  );

export const clientCallFailureSchema = z
  .object({
    message: z.string().trim().min(1).max(500),
  })
  .strict();
