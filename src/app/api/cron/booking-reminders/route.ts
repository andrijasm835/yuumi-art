import { timingSafeEqual } from "node:crypto";
import { processBookingReminders } from "@/lib/booking/reminders";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await processBookingReminders();
    return Response.json(result, { status: result.failed ? 500 : 200 });
  } catch (error) {
    console.error("Booking reminder job failed", error);
    return Response.json({ error: "Slanje podsetnika nije uspelo." }, { status: 500 });
  }
}
