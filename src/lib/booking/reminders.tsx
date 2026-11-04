import type { BookingRecord } from "@/lib/booking/types";
import { requireResponseSecret, responseToken } from "@/lib/booking/response-token";
import { supabaseAdmin } from "@/lib/supabase/server";
import { adminUrl, bookingAdminEmail, bookingSiteUrl, sendTransactionalEmail } from "@/lib/email/client";
import { BookingAutomationAdminEmail, BookingReminderEmail } from "@/lib/email/templates/BookingReminderEmail";

export function bookingResponseUrl(booking: BookingRecord, action: "confirmed" | "cancelled") {
  const site = bookingSiteUrl();
  if (!site) throw new Error("NEXT_PUBLIC_SITE_URL is required for reminders.");
  const url = new URL("/booking/respond", site);
  url.search = new URLSearchParams({ id: booking.id!, action, token: responseToken(booking, action) }).toString();
  return url.toString();
}

async function mark(booking: BookingRecord, field: "reminder_sent_at" | "reminder_admin_sent_at" | "response_admin_sent_at") {
  await supabaseAdmin.update("bookings", { [field]: new Date().toISOString() }, { id: `eq.${booking.id}` });
}

export async function sendCustomerResponseNotification(booking: BookingRecord) {
  if (!booking.customer_response || booking.response_admin_sent_at) return;
  const to = bookingAdminEmail();
  if (!to) throw new Error("BOOKING_ADMIN_EMAIL is required.");
  await sendTransactionalEmail({ to, requireConfigured: true,
    subject: `${booking.customer_response === "confirmed" ? "Klijent je potvrdio" : "Klijent je otkazao"} termin - Yuumi Art`,
    react: <BookingAutomationAdminEmail booking={booking} adminUrl={adminUrl()} response={booking.customer_response} />,
    idempotencyKey: `customer-response/${booking.id}/${booking.customer_responded_at}`,
  });
  await mark(booking, "response_admin_sent_at");
}

export async function processBookingReminders() {
  // Check configuration before claiming any work. Failed sends remain due for the next run.
  if (!bookingAdminEmail() || !bookingSiteUrl()) throw new Error("Booking automation configuration is missing.");
  requireResponseSecret();
  const bookings = await supabaseAdmin.rpc<BookingRecord[]>("claim_booking_reminders", {});
  let failed = 0;
  for (const booking of bookings) {
    try {
      if (booking.customer_response) {
        await sendCustomerResponseNotification(booking);
        continue;
      }
      // Re-read after claiming so an admin rejection/cancellation is respected.
      const [current] = await supabaseAdmin.select<BookingRecord>("bookings", { id: `eq.${booking.id}` });
      if (!current || !["pending", "confirmed"].includes(current.status) || current.customer_response) continue;
      let customerError: unknown;
      if (current.email && !current.reminder_sent_at) {
        try {
          await sendTransactionalEmail({ to: current.email, requireConfigured: true,
            subject: "Podsetnik: potvrdi ili otkaži termin - Yuumi Art",
            react: <BookingReminderEmail booking={current} confirmUrl={bookingResponseUrl(current, "confirmed")} cancelUrl={bookingResponseUrl(current, "cancelled")} />,
            idempotencyKey: `booking-reminder/${current.id}/${current.booking_date}/${current.start_time}`,
          });
          await mark(current, "reminder_sent_at");
        } catch (error) {
          customerError = error;
        }
      }
      if (!current.reminder_admin_sent_at) {
        await sendTransactionalEmail({ to: bookingAdminEmail()!, requireConfigured: true,
          subject: "Podsetnik: proveri predstojeći termin - Yuumi Art",
          react: <BookingAutomationAdminEmail booking={current} adminUrl={adminUrl()} customerReminderSent={Boolean(current.reminder_sent_at) || !customerError} />,
          idempotencyKey: `booking-reminder-admin/${current.id}/${current.booking_date}/${current.start_time}`,
        });
        await mark(current, "reminder_admin_sent_at");
      }
      if (customerError) throw customerError;
    } catch (error) {
      failed++;
      console.error("Booking automation failed", { bookingId: booking.id, error });
    }
  }
  return { processed: bookings.length, failed };
}
