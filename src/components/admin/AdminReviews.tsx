import { useState } from "react";
import { ReviewText, useReviews } from "../Reviews";
import type { AdminReview } from "@/lib/reviews";
import styles from "./AdminDashboard.module.css";

const labels = { pending: "Na čekanju", approved: "Objavljene", rejected: "Odbijene" };
const endpoint = "/api/admin/reviews";

export function AdminReviews() {
  const { items, setItems, state } = useReviews<AdminReview>(endpoint);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function moderate(id: string, status: "approved" | "rejected") {
    setSaving(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status }),
      });
      if (!response.ok) throw new Error();
      const updated = await response.json();
      setItems(rows => rows.map(row => row.id === id ? updated : row));
    } catch {
      setError("Promena nije sačuvana. Osvežite stranicu i pokušajte ponovo.");
    } finally {
      setSaving(false);
    }
  }

  if (state === "loading") return <p>Učitavanje…</p>;
  if (state === "error") return <p role="alert">Učitavanje recenzija nije uspelo.</p>;
  return <div className="grid gap-5">
    {error && <p role="alert">{error}</p>}
    {Object.entries(labels).map(([status, label]) => {
      const rows = items.filter(item => item.status === status);
      return <section key={status} className={styles.panel}>
        <div className={styles.panelHeading}><h2>{label} ({rows.length})</h2></div>
        {rows.map(row => <article key={row.id} className="grid gap-4 border-t border-stone-200 py-5">
          <time className={styles.muted}>{new Date(row.created_at).toLocaleDateString("sr-Latn-RS")}</time>
          <ReviewText review={row} />
          <div className="flex flex-wrap gap-3">
            {status !== "approved" && <button disabled={saving} className={styles.primary} onClick={() => moderate(row.id, "approved")}>Odobri i objavi</button>}
            {status !== "rejected" && <button disabled={saving} className={styles.secondary} onClick={() => moderate(row.id, "rejected")}>{status === "approved" ? "Povuci sa sajta" : "Odbij"}</button>}
          </div>
        </article>)}
      </section>;
    })}
  </div>;
}
