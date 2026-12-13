import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { normalizePhoneNumber } from "@/lib/phone/normalize";
import Customer from "@/models/Customer";

export async function GET(request: NextRequest) {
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
  const rawPhone = new URL(request.url).searchParams.get("phone");
  if (!rawPhone || rawPhone.length > 40) {
    return NextResponse.json(
      { message: "A valid phone number is required" },
      { status: 400 },
    );
  }
  const phone = normalizePhoneNumber(rawPhone);
  if (!phone) {
    return NextResponse.json(
      {
        message:
          "Enter a valid phone number with its country calling code.",
      },
      { status: 400 },
    );
  }

  const exists = Boolean(
    await Customer.exists({ primaryPhone: phone, isArchived: false }),
  );
  return NextResponse.json({ exists, normalizedPhone: phone });
}
