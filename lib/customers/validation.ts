import { z } from "zod";
import { customerStatuses } from "@/models/Customer";
import { normalizePhoneNumber } from "@/lib/phone/normalize";

const optionalText = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .transform((value) => (value === "" ? undefined : value))
    .optional();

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

const optionalEmail = z
  .union([
    z.string().trim().toLowerCase().pipe(z.email()),
    z.literal(""),
  ])
  .transform((value) => value || undefined)
  .optional();

const optionalPhoneNumber = z
  .string()
  .trim()
  .max(40)
  .transform((value, context) => {
    if (!value) {
      return undefined;
    }
    const normalized = normalizePhoneNumber(value);
    if (!normalized) {
      context.addIssue({
        code: "custom",
        message: "Enter a valid phone number with its country calling code.",
      });
      return z.NEVER;
    }
    return normalized;
  })
  .optional();

export const createCustomerSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120),
    email: optionalEmail,
    primaryPhone: phoneNumber,
    alternatePhone: optionalPhoneNumber,
    company: optionalText(150),
    address: optionalText(500),
    status: z.enum(customerStatuses).optional(),
    assignedAgentId: z.string().trim().min(1).optional(),
  })
  .strict()
  .refine(
    (customer) =>
      !customer.alternatePhone ||
      customer.alternatePhone !== customer.primaryPhone,
    {
      message: "Alternate phone must differ from the primary phone.",
      path: ["alternatePhone"],
    },
  );

export const updateCustomerSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120).optional(),
    email: optionalEmail,
    primaryPhone: phoneNumber.optional(),
    alternatePhone: optionalPhoneNumber,
    company: optionalText(150),
    address: optionalText(500),
    status: z.enum(customerStatuses).optional(),
    assignedAgentId: z.string().trim().min(1).nullable().optional(),
  })
  .strict()
  .refine(
    (customer) =>
      !customer.primaryPhone ||
      !customer.alternatePhone ||
      customer.alternatePhone !== customer.primaryPhone,
    {
      message: "Alternate phone must differ from the primary phone.",
      path: ["alternatePhone"],
    },
  )
  .refine((customer) => Object.keys(customer).length > 0, {
    message: "At least one customer field is required.",
  });

export const customerListQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(""),
  status: z.enum(customerStatuses).optional(),
  archive: z.enum(["active", "archived", "all"]).optional().default("active"),
  assignedAgentId: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

export const createCustomerNoteSchema = z
  .object({
    body: z.string().trim().min(1).max(5000),
  })
  .strict();
