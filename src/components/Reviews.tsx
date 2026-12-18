"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { gsap, ScrollTrigger, useGsapScene } from "@/lib/useGsapScene";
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
  const scope = useRef<HTMLElement>(null);
  useGsapScene(scope, () => {
    gsap.from(".review-portrait", {
      scale: 1.12, opacity: 0, ease: "none",
      scrollTrigger: { trigger: scope.current, start: "top bottom", end: "top 15%", scrub: 0.6 },
    });
    gsap.utils.toArray<HTMLElement>(".review-reveal", scope.current!).forEach(element => {
      gsap.from(element, {
        y: 44, opacity: 0, duration: 1.1, ease: "power3.out",
        scrollTrigger: { trigger: element, start: "top 94%", once: true },
      });
    });
  });

  const { items, state } = useReviews<Review>("/api/reviews");
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [visible, setVisible] = useState(false);
  const carousel = useRef<HTMLDivElement>(null);
  const playing = visible && !paused && !hovered && items.length > 1;

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(carousel.current!);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setPaused(motion.matches);
    syncMotion();
    motion.addEventListener("change", syncMotion);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", syncMotion);
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const delay = Math.max(7000, items[index].comment.length * 65);
    const timer = window.setTimeout(() => setIndex((index + 1) % items.length), delay);
    return () => window.clearTimeout(timer);
  }, [playing, index, items]);

  const [rating, setRating] = useState(0);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    ScrollTrigger.refresh(true);
  }, [state, message]);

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
      setMessage("Hvala što ste podelili svoje utiske!");
    } catch {
      setMessage("Slanje nije uspelo. Pokušajte ponovo.");
    } finally {
      setSending(false);
    }
  }

  return <section id="recenzije" ref={scope} className="scene-overlap relative isolate flex min-h-[var(--scene-vh)] items-center overflow-hidden bg-[#1b1110] px-5 py-24 text-[#fff7ef] md:px-[7vw] lg:py-[15vh]">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_80%_50%,#6f1d2a55,transparent_60%)]">
      <div className="absolute inset-x-0 top-0 h-[min(78svh,640px)] overflow-hidden [mask-image:linear-gradient(transparent,black_23%,black_60%,transparent)] md:[mask-composite:intersect] md:[mask-image:linear-gradient(transparent,black_23%,black_60%,transparent),linear-gradient(to_right,black_55%,transparent)] md:h-full md:w-[63%]">
        <Image src="/yummi/new/yuumi-work-08-smiling-soft-glam.jpg" alt="" fill sizes="(min-width:768px) 63vw, 100vw"
          className="review-portrait object-cover object-[center_35%] opacity-25" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#1b1110]/45 via-transparent to-[#1b1110] md:to-transparent" />
      </div>
    </div>
    <div className="mx-auto grid w-full max-w-[1440px] items-center gap-16 md:grid-cols-[1.25fr_1fr] md:gap-[7vw]">
      <div className="min-w-0">
        <p className="review-reveal text-[10px] font-bold tracking-[0.34em] text-[#d8bd80]">YUUMI ART / RECENZIJE</p>
        <h2 className="review-reveal mt-5 mb-10 font-serif text-[clamp(2.5rem,6vw,5.5rem)] leading-none">Vaši utisci</h2>
        <div ref={carousel} className="review-reveal min-w-0" role="region" aria-label="Recenzije">
          <div aria-live={playing ? "off" : "polite"} className="grid text-lg"
            onPointerEnter={event => setHovered(event.pointerType === "mouse")} onPointerLeave={() => setHovered(false)}>
            {items.map((review, position) => (
              <div key={review.id} aria-hidden={position !== index}
                className="review-slide col-start-1 row-start-1 min-w-0">
                <ReviewText review={review} />
              </div>
            ))}
            {state === "ready" && !items.length && <p>Kako ste se osećali kada ste se pogledali u ogledalo?</p>}
            {state === "error" && <p>Recenzije trenutno nisu dostupne.</p>}
          </div>
          {items.length > 1 && <div className="mt-6 flex items-center gap-4 text-xs tracking-[0.24em] text-[#d8bd80]">
            <button className="size-11 text-xl hover:text-white" aria-label="Prethodna recenzija" onFocus={event => { if (event.currentTarget.matches(":focus-visible")) setPaused(true); }} onClick={() => setIndex((index + items.length - 1) % items.length)}>←</button>
            {String(index + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
            <button className="size-11 text-xl hover:text-white" aria-label="Sledeća recenzija" onFocus={event => { if (event.currentTarget.matches(":focus-visible")) setPaused(true); }} onClick={() => setIndex((index + 1) % items.length)}>→</button>
            <button className="size-11 rounded-full border border-current/40 text-sm hover:text-white"
              aria-label={paused ? "Pokreni smenu recenzija" : "Pauziraj smenu recenzija"}
              onClick={() => setPaused(value => !value)}>
              {paused ? "▶" : "Ⅱ"}
            </button>
          </div>}
        </div>
      </div>
      <form onSubmit={submit} className="review-reveal grid min-w-0 gap-8 border-t border-[#d8bd80]/35 pt-9 md:border-t-0 md:border-l md:py-8 md:pl-[6vw]">
        <h3 className="font-serif text-[clamp(2rem,3vw,3.25rem)] leading-none">Ostavite recenziju</h3>
        <fieldset disabled={sending} className="grid min-w-0 gap-6 text-[10px] font-bold tracking-[0.26em] text-[#d8bd80]">
          <legend>VAŠA OCENA {rating > 0 && `· ${rating}/5`}</legend>
          <div className="-ml-1 flex pt-2">
            {[1, 2, 3, 4, 5].map(value => <label key={value} className="relative cursor-pointer">
              <input type="radio" name="rating" required value={value} aria-label={`${value} od 5`} checked={rating === value} onChange={() => setRating(value)} className="peer absolute inset-0 cursor-pointer opacity-0" />
              <span className="block px-1 text-4xl font-normal transition peer-focus-visible:outline peer-hover:scale-110 peer-hover:text-[#fff7ef]">{value <= rating ? "★" : "☆"}</span>
            </label>)}
          </div>
          <label>IME<input required name="name" maxLength={60} className={fieldStyle} /></label>
          <label>KOMENTAR<textarea required name="comment" maxLength={1000} rows={3} className={fieldStyle} /></label>
          <button className="group flex min-h-12 items-center justify-between gap-3 border-b border-[#d8bd80] text-left uppercase transition hover:text-white">
            {sending ? "Slanje…" : "Pošaljite recenziju"}
            <span aria-hidden="true" className="text-2xl font-normal motion-safe:transition-transform motion-safe:group-hover:translate-x-1">→</span>
          </button>
        </fieldset>
        <p role="status" className="text-sm empty:hidden">{message}</p>
      </form>
    </div>
  </section>;
}

const fieldStyle = "mt-1 block w-full rounded-none border-b border-[#d8bd80]/40 bg-transparent py-2 text-base font-normal tracking-normal text-[#fff7ef] outline-none transition focus:border-[#d8bd80]";
