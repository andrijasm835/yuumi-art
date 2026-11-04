import type { BookingRecord } from "@/lib/booking/types";
import { validResponseToken, type CustomerResponse } from "@/lib/booking/response-token";
import { supabaseAdmin } from "@/lib/supabase/server";

export async function loadCustomerResponse(input: { id?: string; action?: string; token?: string }) {
  const { id = "", action, token = "" } = input;
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)
    || (action !== "confirmed" && action !== "cancelled") || !/^[a-f0-9]{64}$/.test(token)) return null;
  const [booking] = await supabaseAdmin.select<BookingRecord>("bookings", { id: `eq.${id}`, limit: 1 });
  if (!booking || !validResponseToken(booking, action, token)) return null;
  return { booking, action: action as CustomerResponse, token };
}

export function bookingHasStarted(booking: BookingRecord, now = new Date()) {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Belgrade", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).format(now);
  return `${booking.booking_date} ${booking.start_time.slice(0, 5)}:00` <= parts;
}
