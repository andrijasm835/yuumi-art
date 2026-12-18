"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ScrollTrigger } from "@/lib/useGsapScene";
import { parseReview, type Review } from "@/lib/reviews";

export function useReviews<T extends Review>(url: string) {
  const [items, setItems] = useState<T[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error();
        const rows = await response.json();
        if (!controller.signal.aborted) {
          setItems(rows);
          setState("ready");
        }
      })
      .catch(() => { if (!controller.signal.aborted) setState("error"); });
    return () => controller.abort();
  }, [url]);
  return { items, setItems, state };
}

export function ReviewText({ review }: { review: Review }) {
  return <blockquote className="grid gap-3 [overflow-wrap:anywhere]">
    <span className="tracking-widest text-[#945e2a]" role="img" aria-label={`Ocena ${review.rating} od 5`}>
      {"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}
    </span>
    <p className="whitespace-pre-line leading-relaxed">{review.comment}</p>
    <footer className="text-sm font-medium">— {review.name}</footer>
  </blockquote>;
}

export function Reviews() {
  const { items, state } = useReviews<Review>("/api/reviews");
  const [index, setIndex] = useState(0);
  const [rating, setRating] = useState(0);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    ScrollTrigger.refresh(true);
  }, [state, index, message]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const review = parseReview({ ...Object.fromEntries(new FormData(form)), rating });
    if (!review) return setMessage("Izaberite ocenu i unesite ime i komentar.");
    setSending(true);
    setMessage("");
    try {
      const response = await fetch("/api/reviews", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(review),
      });
      if (!response.ok) throw new Error();
      form.reset();
      setRating(0);
      setMessage("Hvala! Recenzija je poslata Adriani na odobrenje.");
    } catch {
      setMessage("Slanje nije uspelo. Pokušajte ponovo.");
    } finally {
      setSending(false);
    }
  }

  return <section id="recenzije" className="relative bg-[#f7efe8] px-6 py-20 text-[#41232a] md:py-32">
    <div className="mx-auto grid max-w-6xl gap-12 md:grid-cols-2 md:gap-20">
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-[.3em]">Recenzije</p>
        <h2 className="mt-4 mb-8 font-serif text-5xl md:text-6xl">Vaši utisci</h2>
        <div aria-live="polite">
          {items[index] && <ReviewText review={items[index]} />}
          {state === "ready" && !items.length && <p>Podelite prvi utisak o poseti studiju.</p>}
          {state === "error" && <p>Recenzije trenutno nisu dostupne.</p>}
        </div>
        {items.length > 1 && <div className="mt-6 flex items-center gap-4 text-sm">
          <button className="size-11 rounded-full border" aria-label="Prethodna recenzija" onClick={() => setIndex((index + items.length - 1) % items.length)}>←</button>
          {index + 1} / {items.length}
          <button className="size-11 rounded-full border" aria-label="Sledeća recenzija" onClick={() => setIndex((index + 1) % items.length)}>→</button>
        </div>}
      </div>
      <form onSubmit={submit} className="grid gap-5 rounded-3xl bg-[#fffaf5] p-6 md:p-9">
        <h3 className="font-serif text-3xl">Ostavite recenziju</h3>
        <fieldset disabled={sending} className="grid min-w-0 gap-4">
          <legend className="text-sm">Vaša ocena {rating > 0 && `· ${rating}/5`}</legend>
          <div className="flex">
            {[1,2,3,4,5].map(value => <label key={value} className="relative cursor-pointer">
              <input type="radio" name="rating" required value={value} aria-label={`${value} od 5`} checked={rating === value} onChange={() => setRating(value)} className="peer absolute inset-0 cursor-pointer opacity-0" />
              <span className="block px-1 text-4xl text-[#945e2a] peer-focus-visible:outline">{value <= rating ? "★" : "☆"}</span>
            </label>)}
          </div>
          <label>Ime<input required name="name" maxLength={60} className="mt-1 block w-full border-b border-[#bda69b] py-2" /></label>
          <label>Komentar<textarea required name="comment" maxLength={1000} rows={4} className="mt-2 block w-full rounded-xl border border-[#bda69b] p-3" /></label>
          <p className="text-sm">Ime, ocena i komentar biće javno vidljivi tek nakon odobrenja.</p>
          <button className="rounded-full bg-[#6f1d2a] px-6 py-3 text-white">{sending ? "Slanje…" : "Pošaljite recenziju"}</button>
        </fieldset>
        <p role="status" className="text-sm empty:hidden">{message}</p>
      </form>
    </div>
  </section>;
}
