// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const authHeader = request.headers.get("Authorization");
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!authHeader || !url || !anon || !service) return json({ error: "Server not configured" }, 500);
  const caller = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
  const { data: auth, error: authError } = await caller.auth.getUser();
  if (authError || !auth.user) return json({ error: "Authorization required" }, 401);
  const db = createClient(url, service, { auth: { persistSession: false } });
  const { data: profile } = await db.from("users").select("is_admin,role").eq("id", auth.user.id).maybeSingle();
  if (!profile || (!["true", "t", "1"].includes(String(profile.is_admin).toLowerCase()) && !["admin", "super_admin", "super", "marketing_admin", "marketing_representative"].includes(profile.role))) {
    return json({ error: "Seller acquisition staff access required" }, 403);
  }

  try {
    const body = await request.json();
    const question = String(body.question || "").trim();
    if (!question) return json({ error: "question is required" }, 400);
    const [prospects, campaigns, stores, products] = await Promise.all([
      db.from("seller_prospects").select("id,status,category,location,opportunity_score"),
      db.from("seller_campaigns").select("id,name,status"),
      db.from("stores").select("id,is_active"),
      db.from("ecom_products").select("id"),
    ]);
    const rows = prospects.data || [];
    const now = new Date();
    const registeredStatuses = ["REGISTERED","STORE_ACTIVATED","PRODUCTS_UPLOADED","FIRST_SALE"];
    const answer = {
      discovered: rows.length,
      qualified: rows.filter((row: any) => ["QUALIFIED","CONTACT_READY"].includes(row.status)).length,
      interested: rows.filter((row: any) => row.status === "INTERESTED").length,
      registered: rows.filter((row: any) => registeredStatuses.includes(row.status)).length,
      activated_stores: (stores.data || []).filter((row: any) => row.is_active).length,
      products: (products.data || []).length,
      campaigns: (campaigns.data || []).length,
      high_score_prospects: rows.filter((row: any) => Number(row.opportunity_score) >= 80).length,
      generated_at: now.toISOString(),
    };
    return json({
      success: true,
      answer: `Seller Hunter database snapshot: ${answer.discovered} businesses discovered, ${answer.qualified} qualified, ${answer.interested} interested, ${answer.registered} registered, ${answer.activated_stores} activated stores, and ${answer.products} products uploaded.`,
      data: answer,
    });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "AI assistant failed" }, 500);
  }
});
