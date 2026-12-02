import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || ""
    );

    if (action === "create") {
      const { data, error } = await supabase
        .from("scheduled_streams")
        .insert({
          title: body.title,
          description: body.description,
          sport_type: body.sport_type,
          scheduled_start: body.scheduled_start,
          scheduled_end: body.scheduled_end,
          venue: body.venue,
        })
        .select("*")
        .single();

      return new Response(JSON.stringify(error ? { success: false, error: error.message } : { success: true, data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "update" && body.id) {
      const { data, error } = await supabase
        .from("scheduled_streams")
        .update({
          title: body.title,
          description: body.description,
          sport_type: body.sport_type,
          scheduled_start: body.scheduled_start,
          scheduled_end: body.scheduled_end,
          venue: body.venue,
          updated_at: new Date().toISOString(),
        })
        .eq("id", body.id)
        .select("*")
        .single();

      return new Response(JSON.stringify(error ? { success: false, error: error.message } : { success: true, data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete" && body.id) {
      const { error } = await supabase.from("scheduled_streams").delete().eq("id", body.id);
      return new Response(JSON.stringify(error ? { success: false, error: error.message } : { success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: false, error: "Unsupported action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ success: false, error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
