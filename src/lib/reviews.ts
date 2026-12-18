export type Review = { id: string; name: string; rating: number; comment: string };
export type AdminReview = Review & {
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

export function parseReview(input: unknown) {
  if (!input || typeof input !== "object") return null;
  const data = input as Record<string, unknown>;
  const name = typeof data.name === "string" ? data.name.trim() : "";
  const comment = typeof data.comment === "string" ? data.comment.trim() : "";
  const rating = data.rating;
  if (!name || name.length > 60 || !comment || comment.length > 1000 ||
      typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) return null;
  return { name, comment, rating };
}
