import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthenticatedUserFromToken } from "@/lib/auth/session";

export default async function Home() {
  const cookieStore = await cookies();
  const user = await getAuthenticatedUserFromToken(
    cookieStore.get("cb_session")?.value,
  );
  redirect(user ? "/dashboard" : "/login");
}
