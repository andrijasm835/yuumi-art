import { createHmac, timingSafeEqual } from "node:crypto";
import type { BookingRecord } from "@/lib/booking/types";

export type CustomerResponse = "confirmed" | "cancelled";

export function requireResponseSecret() {
  const secret = process.env.BOOKING_RESPONSE_SECRET;
  if (!secret || secret.length < 32) throw new Error("BOOKING_RESPONSE_SECRET must contain at least 32 characters.");
  return secret;
}

export function responseToken(booking: BookingRecord, action: CustomerResponse) {
  const secret = requireResponseSecret();
  // Moving a booking or changing its recipient invalidates previously issued links.
  return createHmac("sha256", secret)
    .update(JSON.stringify([booking.id, booking.booking_date, booking.start_time.slice(0, 5), booking.email, action]))
    .digest("hex");
}

export function validResponseToken(booking: BookingRecord, action: CustomerResponse, token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return false;
  return timingSafeEqual(Buffer.from(token, "hex"), Buffer.from(responseToken(booking, action), "hex"));
}
