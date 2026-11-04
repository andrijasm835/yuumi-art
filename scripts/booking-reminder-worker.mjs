// Run next to the Next.js server when the host does not provide a cron scheduler.
const endpoint = process.env.BOOKING_REMINDER_URL;
if (!process.env.CRON_SECRET || !endpoint) {
  throw new Error("CRON_SECRET and BOOKING_REMINDER_URL are required.");
}
async function run() {
  try {
    const response = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
      signal: AbortSignal.timeout(65_000),
    });
    if (!response.ok) throw new Error(`Reminder job returned HTTP ${response.status}`);
    console.info("Booking reminder job completed", await response.json());
  } catch (error) {
    console.error("Booking reminder job failed; will retry in 15 minutes", error);
  }
}
await run();
setInterval(run, 15 * 60 * 1000);
