/**
 * mobile-money-payment – Edge Function
 *
 * Initiates a mobile-money payment collection for subscription upgrades.
 * Supports MTN MoMo, Airtel Money and Zamtel Kwacha.
 *
 * Required env vars (set in Supabase dashboard → Edge Functions → Secrets):
 *   SUPABASE_URL                – project URL
 *   SUPABASE_SERVICE_ROLE_KEY   – service-role key (never use anon in edge functions)
 *
 *   MTN_MOMO_API_URL            – Base URL e.g. https://sandbox.momodeveloper.mtn.com
 *                                 or https://proxy.momoapi.mtn.com for production
 *   MTN_MOMO_CONSUMER_KEY       – Consumer Key from the MTN developer portal
 *   MTN_MOMO_CONSUMER_SECRET    – Consumer Secret from the MTN developer portal
 *   MTN_MOMO_SUBSCRIPTION_KEY   – Ocp-Apim-Subscription-Key (product subscription key).
 *                                 Defaults to MTN_MOMO_CONSUMER_KEY if not set separately.
 *   MTN_MOMO_ENV                – "sandbox" (default) or "production"
 *
 *   AIRTEL_API_URL              – Airtel Money API base URL
 *   AIRTEL_CLIENT_ID            – Airtel client_id
 *   AIRTEL_CLIENT_SECRET        – Airtel client_secret
 *
 *   ZAMTEL_API_URL              – Zamtel Kwacha API base URL
 *   ZAMTEL_API_KEY              – Zamtel API key
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ─── Types ───────────────────────────────────────────────────────────────────

interface PaymentRequest {
  payment_id: string;          // UUID from subscription_payments table
  user_id: string;
  subscription_id?: string;
  plan: string;
  amount: number;              // ZMW amount (e.g. 750 for K750)
  network: "mtn" | "airtel" | "zamtel";
  phone_number: string;        // Normalised international format +260XXXXXXXXX
}

interface ProviderResult {
  success: boolean;
  provider_reference?: string;
  status: "pending" | "active" | "failed";
  message: string;
  raw?: unknown;
}

// ─── MTN MoMo ─────────────────────────────────────────────────────────────────

async function initiateMTNCollection(
  amount: number,
  phone: string,
  externalId: string,
): Promise<ProviderResult> {
  const apiUrl       = Deno.env.get("MTN_MOMO_API_URL") || "";
  const consumerKey  = Deno.env.get("MTN_MOMO_CONSUMER_KEY") || "";
  const consumerSecret = Deno.env.get("MTN_MOMO_CONSUMER_SECRET") || "";
  // Subscription key defaults to consumer key when they are the same credential.
  const subscriptionKey = Deno.env.get("MTN_MOMO_SUBSCRIPTION_KEY") || consumerKey;
  const targetEnv   = Deno.env.get("MTN_MOMO_ENV") || "sandbox";

  if (!apiUrl || !consumerKey || !consumerSecret) {
    // Credentials not yet configured – record as pending for manual verification.
    return {
      success: true,
      status: "pending",
      message: "MTN MoMo credentials not configured. Payment recorded – pending manual verification.",
    };
  }

  try {
    // Step 1: Obtain OAuth2 Bearer token using consumer key + secret (Basic auth)
    const credentials = btoa(`${consumerKey}:${consumerSecret}`);
    const tokenRes = await fetch(`${apiUrl}/collection/token/`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Ocp-Apim-Subscription-Key": subscriptionKey,
        "Content-Type": "application/json",
      },
    });

    if (!tokenRes.ok) {
      const errBody = await tokenRes.text();
      throw new Error(`MTN token request failed (${tokenRes.status}): ${errBody}`);
    }

    const { access_token } = await tokenRes.json();

    // Step 2: RequestToPay – sends a payment prompt to the payer's handset
    const referenceId = crypto.randomUUID();
    const payRes = await fetch(`${apiUrl}/collection/v1_0/requesttopay`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access_token}`,
        "Ocp-Apim-Subscription-Key": subscriptionKey,
        "X-Reference-Id": referenceId,
        "X-Target-Environment": targetEnv,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: String(amount),
        currency: "ZMW",
        externalId,
        payer: {
          partyIdType: "MSISDN",
          // MTN expects the number without the leading +
          partyId: phone.replace(/^\+/, ""),
        },
        payerMessage: "MOC TV Subscription",
        payeeNote: "MOC TV Subscription Upgrade",
      }),
    });

    // 202 Accepted means the request was queued successfully
    if (payRes.status === 202) {
      return {
        success: true,
        provider_reference: referenceId,
        status: "pending",
        message: "MTN MoMo payment prompt sent. Awaiting customer approval on phone.",
      };
    }

    const errText = await payRes.text();
    throw new Error(`MTN request-to-pay failed: ${payRes.status} ${errText}`);
  } catch (err) {
    return {
      success: false,
      status: "failed",
      message: String((err as Error).message),
    };
  }
}

// ─── Airtel Money ─────────────────────────────────────────────────────────────

async function initiateAirtelCollection(
  amount: number,
  phone: string,
  externalId: string,
): Promise<ProviderResult> {
  const apiUrl = Deno.env.get("AIRTEL_API_URL") || "";
  const clientId = Deno.env.get("AIRTEL_CLIENT_ID") || "";
  const clientSecret = Deno.env.get("AIRTEL_CLIENT_SECRET") || "";

  if (!apiUrl || !clientId || !clientSecret) {
    return {
      success: true,
      status: "pending",
      message: "Airtel Money credentials not configured. Payment recorded – pending manual verification.",
    };
  }

  try {
    // Step 1: Obtain access token
    const tokenRes = await fetch(`${apiUrl}/auth/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, grant_type: "client_credentials" }),
    });

    if (!tokenRes.ok) throw new Error(`Airtel token error: ${tokenRes.status}`);
    const { access_token } = await tokenRes.json();

    // Step 2: Initiate payment
    const payRes = await fetch(`${apiUrl}/merchant/v1/payments/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access_token}`,
        "Content-Type": "application/json",
        "X-Country": "ZM",
        "X-Currency": "ZMW",
      },
      body: JSON.stringify({
        reference: externalId,
        subscriber: { country: "ZM", currency: "ZMW", msisdn: phone.replace("+260", "") },
        transaction: { amount, country: "ZM", currency: "ZMW", id: externalId },
      }),
    });

    const data = await payRes.json();
    if (data?.status?.success) {
      return {
        success: true,
        provider_reference: data.data?.transaction?.id,
        status: "pending",
        message: "Airtel Money payment request sent.",
        raw: data,
      };
    }

    throw new Error(data?.status?.message || "Airtel payment request failed.");
  } catch (err) {
    return {
      success: false,
      status: "failed",
      message: String((err as Error).message),
    };
  }
}

// ─── Zamtel Kwacha ────────────────────────────────────────────────────────────

async function initiateZamtelCollection(
  amount: number,
  phone: string,
  externalId: string,
): Promise<ProviderResult> {
  const apiUrl = Deno.env.get("ZAMTEL_API_URL") || "";
  const apiKey = Deno.env.get("ZAMTEL_API_KEY") || "";

  if (!apiUrl || !apiKey) {
    return {
      success: true,
      status: "pending",
      message: "Zamtel Kwacha credentials not configured. Payment recorded – pending manual verification.",
    };
  }

  try {
    const payRes = await fetch(`${apiUrl}/payment/request`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        msisdn: phone.replace("+", ""),
        amount,
        currency: "ZMW",
        reference: externalId,
        description: "MOC TV Subscription",
      }),
    });

    const data = await payRes.json();
    if (payRes.ok && data?.success) {
      return {
        success: true,
        provider_reference: data.reference,
        status: "pending",
        message: "Zamtel Kwacha payment request sent.",
        raw: data,
      };
    }

    throw new Error(data?.message || "Zamtel payment request failed.");
  } catch (err) {
    return {
      success: false,
      status: "failed",
      message: String((err as Error).message),
    };
  }
}

// ─── Main handler ─────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body: PaymentRequest = await req.json();
    const { payment_id, user_id, plan, amount, network, phone_number } = body;

    if (!payment_id || !user_id || !network || !phone_number || !amount) {
      return new Response(
        JSON.stringify({ success: false, error: "Missing required fields: payment_id, user_id, network, phone_number, amount" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const db = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    // Mark payment as processing
    await db
      .from("subscription_payments")
      .update({ status: "processing", updated_at: new Date().toISOString() })
      .eq("id", payment_id);

    let result: ProviderResult;
    const externalId = `MOC-${payment_id.slice(0, 8).toUpperCase()}`;

    switch (network) {
      case "mtn":
        result = await initiateMTNCollection(amount, phone_number, externalId);
        break;
      case "airtel":
        result = await initiateAirtelCollection(amount, phone_number, externalId);
        break;
      case "zamtel":
        result = await initiateZamtelCollection(amount, phone_number, externalId);
        break;
      default:
        return new Response(
          JSON.stringify({ success: false, error: `Unsupported network: ${network}` }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
    }

    // Persist result back to subscription_payments
    await db
      .from("subscription_payments")
      .update({
        status: result.status,
        provider_reference: result.provider_reference ?? null,
        metadata: {
          provider_message: result.message,
          raw_response: result.raw ?? null,
          external_id: externalId,
          initiated_at: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", payment_id);

    // If the call itself succeeded (payment prompt dispatched), keep subscription
    // status as 'pending' until webhook/polling confirms payment.
    // If the provider call failed entirely, mark the subscription as failed too.
    if (!result.success) {
      await db
        .from("app_subscriptions")
        .update({ status: "failed", updated_at: new Date().toISOString() })
        .eq("user_id", user_id);
    }

    return new Response(
      JSON.stringify({
        success: result.success,
        status: result.status,
        provider_reference: result.provider_reference ?? null,
        message: result.message,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("mobile-money-payment error:", err);
    return new Response(
      JSON.stringify({ success: false, error: String((err as Error).message) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
