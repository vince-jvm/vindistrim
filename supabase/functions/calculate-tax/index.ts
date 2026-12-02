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
    const subtotal = Number(body.subtotal ?? body.amount ?? 0);
    const rate = Number(body.tax_rate ?? 0.16);
    const tax = Math.max(0, subtotal * rate);

    return new Response(
      JSON.stringify({
        success: true,
        subtotal,
        tax,
        total: subtotal + tax,
        rate,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    return new Response(JSON.stringify({ success: false, error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
