import { parsePhoneNumberFromString } from "libphonenumber-js";

export function normalizePhoneNumber(value: string): string | null {
  const phoneNumber = parsePhoneNumberFromString(value.trim());
  if (!phoneNumber?.isValid()) {
    return null;
  }

  return phoneNumber.number;
}
