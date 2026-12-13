import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { getVoiceProvider } from "@/lib/calls/providers";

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
  if (user.role !== "agent") {
    return NextResponse.json(
      { message: "Agent access required" },
      { status: 403 },
    );
  }

  const provider = getVoiceProvider();
  if (!provider) {
    return NextResponse.json(
      { message: "Twilio Voice is not configured on the server" },
      { status: 503 },
    );
  }

  return NextResponse.json(
    {
      token: provider.createAccessToken(user._id.toString()),
      identity: user._id.toString(),
      expiresIn: 3600,
    },
    { headers: { "Cache-Control": "no-store, private" } },
  );
}
