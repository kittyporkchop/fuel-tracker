import { accessCodeStatus } from "@/lib/auth-server";

/** Lets the app check an access code before using it. */
export async function GET(req: Request) {
  return Response.json({ status: accessCodeStatus(req.headers.get("x-access-code")) });
}
