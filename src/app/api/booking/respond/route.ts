import { loadCustomerResponse } from "@/lib/booking/customer-response";
import { bookingResponseUrl, sendCustomerResponseNotification } from "@/lib/booking/reminders";
import type { BookingRecord } from "@/lib/booking/types";
import { supabaseAdmin } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > 4096) return new Response("Zahtev je prevelik.", { status: 413 });
  const form = await request.formData();
  const result = await loadCustomerResponse({ id: String(form.get("id") ?? ""), action: String(form.get("action") ?? ""), token: String(form.get("token") ?? "") });
  if (!result) return new Response("Link nije važeći.", { status: 400 });
  const { booking, action } = result;
  const [updated] = await supabaseAdmin.rpc<BookingRecord[]>("respond_to_booking", {
    p_id: booking.id, p_action: action, p_date: booking.booking_date, p_time: booking.start_time, p_email: booking.email,
  });
  if (updated) {
    try {
      await sendCustomerResponseNotification(updated);
    } catch (error) {
      // Persisted response is also a durable notification queue, retried by the cron.
      console.error("Customer response notification deferred", { bookingId: booking.id, error });
    }
  }
  return new Response(null, { status: 303, headers: { Location: bookingResponseUrl(booking, action), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
