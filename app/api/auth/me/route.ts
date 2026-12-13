import { verify } from "jsonwebtoken";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/connect";
import User from "@/models/User";

export async function GET(request: NextRequest) {
  const token = request.cookies.get("cb_session")?.value;
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }

  if (!token) {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }

  let userId: string;

  try {
    const payload = verify(token, secret, {
      issuer: "nexus-callbridge",
      audience: "nexus-callbridge",
    });

    if (typeof payload === "string" || typeof payload.sub !== "string") {
      throw new Error("Invalid session subject");
    }

    userId = payload.sub;
  } catch {
    const response = NextResponse.json(
      { message: "Authentication required" },
      { status: 401 },
    );
    response.cookies.delete("cb_session");
    return response;
  }

  await connectToDatabase();
  const user = await User.findById(userId);

  if (!user || !user.isActive) {
    const response = NextResponse.json(
      { message: "Authentication required" },
      { status: 401 },
    );
    response.cookies.delete("cb_session");
    return response;
  }

  return NextResponse.json({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      availabilityStatus: user.availabilityStatus ?? "Offline",
      availabilityUpdatedAt:
        user.availabilityUpdatedAt ?? user.createdAt,
    },
  });
}
