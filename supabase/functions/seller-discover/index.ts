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
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const openAiKey = Deno.env.get("OPENAI_API_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) return json({ error: "Supabase is not configured" }, 500);
  if (!authHeader) return json({ error: "Authorization required" }, 401);

  const caller = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userData, error: authError } = await caller.auth.getUser();
  if (authError || !userData.user) return json({ error: "Invalid or expired session" }, 401);

  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: profile } = await db.from("users").select("is_admin,role").eq("id", userData.user.id).maybeSingle();
  const isStaff = profile && (
    ["true", "t", "1"].includes(String(profile.is_admin).toLowerCase())
    || ["admin", "super_admin", "super", "marketing_admin", "marketing_representative"].includes(profile.role)
  );
  if (!isStaff) return json({ error: "Seller acquisition staff access required" }, 403);
  if (!openAiKey) return json({ error: "OPENAI_API_KEY is not configured on the server" }, 503);

  try {
    const body = await request.json();
    const category = String(body.category || "").trim();
    const location = String(body.location || "Lusaka").trim();
    const country = String(body.country || "Zambia").trim();
    const keywords = String(body.keywords || "").trim();
    const limit = Math.min(Math.max(Number(body.limit || 100), 1), 250);
    const idempotencyKey = typeof body.idempotency_key === "string" ? body.idempotency_key.slice(0, 128) : null;

    if (idempotencyKey) {
      const { data: existing } = await db.from("discovery_jobs").select("*").eq("idempotency_key", idempotencyKey).maybeSingle();
      if (existing) return json({ success: true, job: existing, duplicate: true });
    }

    const { data: job, error: jobError } = await db.from("discovery_jobs").insert({
      status: "running",
      requested_by: userData.user.id,
      search_params: { category, location, country, keywords, limit },
      providers: ["openai_web_search"],
      idempotency_key: idempotencyKey,
      started_at: new Date().toISOString(),
    }).select("*").single();
    if (jobError || !job) throw new Error(jobError?.message || "Could not create discovery job");

    const instructions = [
      "Discover publicly available businesses that sell products.",
      "Use only publicly accessible sources and record source URLs.",
      "Do not invent missing names, locations or contacts.",
      "Do not scrape private databases or bypass access restrictions.",
      "Return JSON only.",
    ].join(" ");
    const input = `Find up to ${limit} ${category || "product-selling"} businesses in ${location}, ${country}. ${keywords ? `Keywords: ${keywords}.` : ""}`;

    const openAiResponse = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${openAiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: Deno.env.get("OPENAI_SELLER_MODEL") || "gpt-4.1",
        instructions: instructions + " Output an object with a findings array. Each finding must contain business_name, category, location, website_url, social_urls, email, phone, whatsapp, description, evidence_urls, verification_status.",
        input,
        tools: [{ type: "web_search_preview" }],
        text: { format: { type: "json_object" } },
        max_output_tokens: 12000,
      }),
    });
    const payload = await openAiResponse.json().catch(() => ({}));
    if (!openAiResponse.ok) throw new Error(payload.error?.message || `OpenAI discovery failed (${openAiResponse.status})`);
    const content = (payload.output ?? []).filter((item: any) => item.type === "message")
      .flatMap((item: any) => item.content ?? [])
      .filter((item: any) => item.type === "output_text")
      .map((item: any) => item.text).join("");
    if (!content) throw new Error("OpenAI returned no discovery output");

    let result: any;
    try { result = JSON.parse(content); }
    catch { throw new Error("OpenAI discovery output was not valid JSON"); }

    const findings = Array.isArray(result.findings) ? result.findings : [];
    let savedCount = 0;
    let duplicateCount = 0;
    for (const finding of findings.slice(0, limit)) {
      const businessName = String(finding.business_name || "").trim();
      if (!businessName) continue;
      const normalizedLocation = String(finding.location || location).trim();
      const phone = String(finding.phone || "").trim();
      const duplicateKey = `${businessName}|${normalizedLocation}|${phone}`
        .toLowerCase().replace(/[^a-z0-9|]+/g, "");
      const { data: duplicate } = await db.from("seller_prospects").select("id").eq("duplicate_key", duplicateKey).maybeSingle();
      if (duplicate) { duplicateCount++; continue; }

      const { data: prospect, error: prospectError } = await db.from("seller_prospects").insert({
        business_name: businessName,
        category: String(finding.category || category).trim() || null,
        country,
        location: normalizedLocation,
        address: String(finding.address || "").trim() || null,
        description: String(finding.description || "").trim() || null,
        website_url: String(finding.website_url || "").trim() || null,
        social_urls: Array.isArray(finding.social_urls) ? finding.social_urls : [],
        email: String(finding.email || "").trim() || null,
        phone: phone || null,
        whatsapp: String(finding.whatsapp || "").trim() || null,
        status: "DISCOVERED",
        created_by: userData.user.id,
        duplicate_key: duplicateKey,
      }).select("id").single();
      if (prospectError || !prospect) continue;
      savedCount++;

      const evidenceUrls = Array.isArray(finding.evidence_urls) ? finding.evidence_urls : [];
      if (evidenceUrls.length) {
        await db.from("prospect_sources").insert(evidenceUrls.map((sourceUrl: unknown) => ({
          prospect_id: prospect.id,
          source_type: "public_web",
          source_url: typeof sourceUrl === "string" ? sourceUrl : null,
          verified: finding.verification_status === "verified",
        })));
      }
    }

    const usage = payload.usage || {};
    await db.from("ai_usage_logs").insert({
      function_name: "seller-discover",
      model: payload.model || Deno.env.get("OPENAI_SELLER_MODEL") || "gpt-4.1",
      input_tokens: usage.input_tokens || null,
      output_tokens: usage.output_tokens || null,
      actor_id: userData.user.id,
    });
    const { data: completedJob } = await db.from("discovery_jobs").update({
      status: "completed",
      prospect_count: findings.length,
      saved_count: savedCount,
      duplicate_count: duplicateCount,
      completed_at: new Date().toISOString(),
    }).eq("id", job.id).select("*").single();

    return json({ success: true, job: completedJob || job, saved_count: savedCount, duplicate_count: duplicateCount });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Discovery failed";
    await db.from("discovery_jobs").update({ status: "failed", error: message, completed_at: new Date().toISOString() }).eq("requested_by", userData.user.id).eq("status", "running").order("created_at", { ascending: false }).limit(1);
    return json({ error: message }, 500);
  }
});
