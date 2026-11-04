import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { responseToken, validResponseToken } from "@/lib/booking/response-token";
import { bookingHasStarted, loadCustomerResponse } from "@/lib/booking/customer-response";
import { supabaseAdmin } from "@/lib/supabase/server";
import { processBookingReminders } from "@/lib/booking/reminders";
import { setEmailSenderForTests, type SendEmailInput } from "@/lib/email/client";
import type { BookingRecord } from "@/lib/booking/types";

const booking: BookingRecord = {
  id: "12345678-1234-1234-1234-123456789abc", service_id: "professional-makeup",
  booking_date: "2026-11-06", start_time: "10:00:00", end_time: "11:30:00",
  status: "pending", customer_name: "Ana", email: "ana@example.com",
};
const original = { ...supabaseAdmin };
const env = { ...process.env };
afterEach(() => {
  Object.assign(supabaseAdmin, original);
  setEmailSenderForTests();
  process.env = { ...env };
});
function configure() {
  process.env.BOOKING_RESPONSE_SECRET = "a".repeat(64);
  process.env.BOOKING_ADMIN_EMAIL = "admin@example.com";
  process.env.NEXT_PUBLIC_SITE_URL = "https://example.com";
}

test("response tokens bind the appointment, recipient and selected action", () => {
  configure();
  const token = responseToken(booking, "confirmed");
  assert.ok(validResponseToken(booking, "confirmed", token));
  assert.ok(validResponseToken({ ...booking, start_time: "10:00" }, "confirmed", token));
  assert.equal(validResponseToken(booking, "cancelled", token), false);
  for (const change of [{ id: "other" }, { booking_date: "2026-11-07" }, { start_time: "12:00" }, { email: "other@example.com" }]) {
    assert.equal(validResponseToken({ ...booking, ...change }, "confirmed", token), false);
  }
  assert.equal(validResponseToken(booking, "confirmed", "invalid"), false);
});

test("appointment expiry uses Belgrade time in winter and summer", () => {
  assert.equal(bookingHasStarted(booking, new Date("2026-11-06T08:59:59Z")), false);
  assert.equal(bookingHasStarted(booking, new Date("2026-11-06T09:00:00Z")), true);
  assert.equal(bookingHasStarted({ ...booking, booking_date: "2026-07-06", start_time: "10:00" }, new Date("2026-07-06T08:00:00Z")), true);
});

test("invalid public input never reaches the database", async () => {
  supabaseAdmin.select = async () => { throw new Error("Unexpected database read"); };
  assert.equal(await loadCustomerResponse({ id: "eq.inject", action: "cancelled", token: "a".repeat(64) }), null);
  assert.equal(await loadCustomerResponse({ id: booking.id, action: "rejected", token: "a".repeat(64) }), null);
});

test("reminder successes are recorded separately and not resent on retry", async () => {
  configure();
  let state = { ...booking };
  const sent: SendEmailInput[] = [];
  supabaseAdmin.rpc = async <T>() => [state] as T;
  supabaseAdmin.select = async <T>() => [state] as T[];
  supabaseAdmin.update = async <T>(_table: string, payload: unknown) => {
    state = { ...state, ...payload as object };
    return [state] as T[];
  };
  setEmailSenderForTests(async (input) => {
    if (input.to === "admin@example.com") throw new Error("Temporary outage");
    sent.push(input);
  });
  const log = console.error;
  console.error = () => {};
  try { assert.equal((await processBookingReminders()).failed, 1); } finally { console.error = log; }
  assert.ok(state.reminder_sent_at);
  assert.equal(state.reminder_admin_sent_at, undefined);
  setEmailSenderForTests(async (input) => { sent.push(input); });
  assert.equal((await processBookingReminders()).failed, 0);
  assert.deepEqual(sent.map((input) => input.to), ["ana@example.com", "admin@example.com"]);
  assert.ok(state.reminder_admin_sent_at);
});

test("persisted client cancellations retry the admin notification without resending reminders", async () => {
  configure();
  const state = { ...booking, status: "cancelled", customer_response: "cancelled", customer_responded_at: "2026-11-04T10:00:00Z" } as BookingRecord;
  const sent: SendEmailInput[] = [];
  let marked: unknown;
  supabaseAdmin.rpc = async <T>() => [state] as T;
  supabaseAdmin.update = async <T>(_table: string, payload: unknown) => { marked = payload; return [state] as T[]; };
  setEmailSenderForTests(async (input) => { sent.push(input); });
  assert.equal((await processBookingReminders()).failed, 0);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "admin@example.com");
  assert.match(sent[0].subject, /otkazao/);
  assert.ok((marked as BookingRecord).response_admin_sent_at);
});

for (const missingEmail of [false, true]) {
  test(missingEmail ? "appointments without email still remind the admin" : "failed client delivery does not block the admin reminder", async () => {
    configure();
    let state: BookingRecord = { ...booking, email: missingEmail ? null : booking.email };
    const sent: SendEmailInput[] = [];
    supabaseAdmin.rpc = async <T>() => [state] as T;
    supabaseAdmin.select = async <T>() => [state] as T[];
    supabaseAdmin.update = async <T>(_table: string, payload: unknown) => { state = { ...state, ...payload as object }; return [state] as T[]; };
    setEmailSenderForTests(async (input) => {
      if (input.to === booking.email) throw new Error("Client mailbox unavailable");
      sent.push(input);
    });
    const log = console.error;
    console.error = () => {};
    try {
      assert.equal((await processBookingReminders()).failed, missingEmail ? 0 : 1);
    } finally { console.error = log; }
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, "admin@example.com");
    assert.ok(state.reminder_admin_sent_at);
    assert.equal(state.reminder_sent_at, undefined);
  });
}
