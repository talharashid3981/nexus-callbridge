import mongoose from "mongoose";
import type { AuthenticatedUser } from "@/lib/auth/session";
import Customer from "@/models/Customer";

export async function findAccessibleCustomer(
  customerId: string,
  user: AuthenticatedUser,
) {
  if (!mongoose.isValidObjectId(customerId)) {
    return { customer: null, error: "invalid-id" as const };
  }

  const filter =
    user.role === "supervisor"
      ? { _id: customerId }
      : { _id: customerId, assignedAgent: user._id };
  const customer = await Customer.findOne(filter).populate(
    "assignedAgent",
    "name email isActive availabilityStatus",
  );

  return customer
    ? { customer, error: null }
    : { customer: null, error: "not-found" as const };
}

export function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}
