import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { render } from "@react-email/render";
import RespondPage from "@/app/booking/respond/page";
import { POST } from "@/app/api/booking/respond/route";
import { GET as runCron } from "@/app/api/cron/booking-reminders/route";
import { BookingReminderEmail } from "@/lib/email/templates/BookingReminderEmail";
import { bookingResponseUrl } from "@/lib/booking/reminders";
import { responseToken } from "@/lib/booking/response-token";
import { supabaseAdmin } from "@/lib/supabase/server";
import { setEmailSenderForTests, type SendEmailInput } from "@/lib/email/client";
import type { BookingRecord } from "@/lib/booking/types";

const fixture: BookingRecord = {
  id: "12345678-1234-1234-1234-123456789abc", service_id: "professional-makeup",
  booking_date: "2099-11-06", start_time: "10:00:00", end_time: "11:00:00", status: "pending", email: "ana@example.com",
};
const originals = { ...supabaseAdmin };
const env = { ...process.env };
afterEach(() => {
  Object.assign(supabaseAdmin, originals);
  setEmailSenderForTests();
  process.env = { ...env };
});
function setup() {
  process.env.BOOKING_RESPONSE_SECRET = "s".repeat(64);
  process.env.NEXT_PUBLIC_SITE_URL = "https://example.com";
  process.env.BOOKING_ADMIN_EMAIL = "admin@example.com";
}

test("rendered reminder has two distinct signed CTA links", async () => {
  setup();
  const confirmUrl = bookingResponseUrl(fixture, "confirmed");
  const cancelUrl = bookingResponseUrl(fixture, "cancelled");
  const html = await render(<BookingReminderEmail booking={fixture} confirmUrl={confirmUrl} cancelUrl={cancelUrl} />);
  assert.match(html, /Potvrdi termin/);
  assert.match(html, /Otkaži termin/);
  assert.ok(html.includes(confirmUrl.replaceAll("&", "&amp;")));
  assert.ok(html.includes(cancelUrl.replaceAll("&", "&amp;")));
  assert.notEqual(new URL(confirmUrl).searchParams.get("token"), new URL(cancelUrl).searchParams.get("token"));
});

test("opening the link only renders the final button and does not mutate a booking", async () => {
  setup();
  supabaseAdmin.select = async <T,>() => [fixture] as T[];
  supabaseAdmin.rpc = async () => { throw new Error("GET must never mutate"); };
  supabaseAdmin.update = async () => { throw new Error("GET must never mutate"); };
  const page = await RespondPage({ searchParams: Promise.resolve({ id: fixture.id, action: "cancelled", token: responseToken(fixture, "cancelled") }) });
  const html = renderToStaticMarkup(page);
  assert.match(html, /Da, otkaži termin/);
  assert.match(html, /method="post"/);
});

test("submitted response persists status and notifies the admin; repeat click sends no duplicate", async () => {
  setup();
  let state = { ...fixture };
  const sent: SendEmailInput[] = [];
  supabaseAdmin.select = async <T,>() => [state] as T[];
  supabaseAdmin.rpc = async <T,>(_name: string, input: unknown) => {
    if (state.customer_response) return [] as T;
    const { p_action } = input as { p_action: "cancelled" };
    state = { ...state, status: p_action, customer_response: p_action, customer_responded_at: "2026-11-04T12:00:00Z" };
    return [state] as T;
  };
  supabaseAdmin.update = async <T,>(_table: string, payload: unknown) => { state = { ...state, ...payload as object }; return [state] as T[]; };
  setEmailSenderForTests(async (input) => { sent.push(input); });
  const params = new URLSearchParams({ id: fixture.id!, action: "cancelled", token: responseToken(fixture, "cancelled") });
  const request = () => new Request("https://example.com/api/booking/respond", { method: "POST", body: params });
  assert.equal((await POST(request())).status, 303);
  assert.equal(state.status, "cancelled");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "admin@example.com");
  assert.equal((await POST(request())).status, 303);
  assert.equal(sent.length, 1);
});

test("cron rejects requests without a configured matching bearer secret", async () => {
  process.env.CRON_SECRET = "a".repeat(64);
  supabaseAdmin.rpc = async () => { throw new Error("Unauthorized request must not reach DB"); };
  assert.equal((await runCron(new Request("https://example.com/api/cron/booking-reminders"))).status, 401);
  assert.equal((await runCron(new Request("https://example.com/api/cron/booking-reminders", { headers: { authorization: "Bearer invalid" } }))).status, 401);
});
