import { requireAdmin } from "@/app/api/admin/_auth";
import type { AdminReview } from "@/lib/reviews";
import { supabaseAdmin } from "@/lib/supabase/server";

export async function GET(request: Request) {
  if (!(await requireAdmin(request))) return new Response(null, { status: 401 });
  const reviews = await supabaseAdmin.select<AdminReview>("studio_reviews", {
    order: "created_at.desc",
  });
  return Response.json(reviews, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  if (!(await requireAdmin(request))) return new Response(null, { status: 401 });
  const { id, status } = (await request.json().catch(() => null)) ?? {};
  if (typeof id !== "string" || !/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id) ||
      (status !== "approved" && status !== "rejected")) {
    return new Response(null, { status: 400 });
  }
  const [review] = await supabaseAdmin.update<AdminReview>("studio_reviews", { status }, { id: `eq.${id}` });
  return review ? Response.json(review) : new Response(null, { status: 404 });
}
