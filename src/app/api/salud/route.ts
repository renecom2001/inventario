import { rows } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  await rows("SELECT 1");
  return Response.json({ ok: true });
}
