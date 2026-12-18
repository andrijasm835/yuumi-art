import { parseReview, type Review } from "@/lib/reviews";
import { supabaseAdmin } from "@/lib/supabase/server";

export async function GET() {
  const reviews = await supabaseAdmin.select<Review>("studio_reviews", {
    select: "id,name,rating,comment", status: "eq.approved", order: "created_at.desc",
  });
  return Response.json(reviews);
}

export async function POST(request: Request) {
  const review = parseReview(await request.json().catch(() => null));
  if (!review) return Response.json({ error: "Proverite ocenu, ime i komentar." }, { status: 400 });
  await supabaseAdmin.insert("studio_reviews", review);
  return Response.json({ ok: true }, { status: 201 });
}
