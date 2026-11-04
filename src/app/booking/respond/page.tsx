import type { Metadata } from "next";
import { bookingHasStarted, loadCustomerResponse } from "@/lib/booking/customer-response";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tvoj termin | Yuumi Art", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function RespondPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const value = (key: string) => typeof params[key] === "string" ? params[key] as string : undefined;
  const result = await loadCustomerResponse({ id: value("id"), action: value("action"), token: value("token") });
  const booking = result?.booking;
  const done = booking?.customer_response;
  const closed = booking && (bookingHasStarted(booking) || !["pending", "confirmed"].includes(booking.status));
  const title = !result ? "Link nije važeći" : done === "confirmed" ? "Dolazak je potvrđen" : done === "cancelled" ? "Termin je otkazan" : closed ? "Termin više nije dostupan" : result.action === "confirmed" ? "Potvrdi svoj dolazak" : "Otkaži svoj termin";
  return <main className="flex min-h-svh items-center justify-center bg-[#f8f1e8] px-6 py-20 text-[#38241f]">
    <section className="w-full max-w-lg border border-[#e6cf9a] bg-[#fffaf4] p-8">
      <p className="mb-4 text-sm tracking-widest">YUUMI ART</p>
      <h1 className="mb-6 text-3xl">{title}</h1>
      {!result || closed && !done ? <p>Link je istekao ili termin više nije aktivan. Kontaktiraj Adrianu za pomoć.</p> : done ? <p>{done === "confirmed" ? "Tvoj dolazak je zabeležen. Vidimo se u zakazanom terminu!" : "Tvoj termin je otkazan i vreme je ponovo slobodno."}</p> : <>
        <p className="mb-6">{booking!.booking_date.split("-").reverse().join(".")}. u {booking!.start_time.slice(0, 5)}</p>
        <p className="mb-6">{result.action === "cancelled" ? "Otkazivanjem oslobađaš termin za druge klijente. Da li želiš da nastaviš?" : "Klikom na dugme potvrđuješ dolazak na zakazani termin."}</p>
        <form action="/api/booking/respond" method="post">
          <input type="hidden" name="id" value={booking!.id} />
          <input type="hidden" name="action" value={result.action} />
          <input type="hidden" name="token" value={result.token} />
          <button type="submit" className="bg-[#6f1d2a] px-6 py-4 text-white">{result.action === "confirmed" ? "Potvrdi termin" : "Da, otkaži termin"}</button>
        </form>
      </>}
    </section>
  </main>;
}
