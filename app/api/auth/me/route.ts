import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  if (!process.env.JWT_SECRET) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }

  const user = await getAuthenticatedUser(request);

  if (!user) {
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
