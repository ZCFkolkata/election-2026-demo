import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://zcfkolkata.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const encoder = new TextEncoder();

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function verifyToken(token: string, secret: string): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [payloadPart, signaturePart] = parts;

  try {
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );

    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(signaturePart),
      encoder.encode(payloadPart),
    );

    if (!valid) return false;

    const payload = JSON.parse(
      new TextDecoder().decode(fromBase64Url(payloadPart)),
    );

    const now = Math.floor(Date.now() / 1000);

    return payload.role === "moderator" &&
      Number.isInteger(payload.exp) &&
      payload.exp > now &&
      payload.exp - now <= 1800;
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const headers = {
    ...corsHeaders,
    "Content-Type": "application/json",
  };

  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method not allowed" }),
      { status: 405, headers },
    );
  }

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : "";

    const sessionSecret = Deno.env.get("MODERATOR_SESSION_SECRET");

    if (!sessionSecret || !token ||
        !await verifyToken(token, sessionSecret)) {
      return new Response(
        JSON.stringify({ error: "Moderator authentication required." }),
        { status: 401, headers },
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("ZCF_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceKey) {
      throw new Error("Required server configuration is missing.");
    }

    const supabase = createClient(supabaseUrl, serviceKey);
    console.log("Supabase client initialized successfully.");

const test = await supabase
  .from("demo_anonymous_ballots")
  .select("id")
  .limit(1);

console.log("Database connection test:", {
  error: test.error?.message,
  count: test.data?.length,
});

       const queries = await Promise.all([
      supabase.from("demo_candidates")
        .select("*", { count: "exact", head: true })
        .eq("election_category", "executive").eq("is_active", true),

      supabase.from("demo_candidates")
        .select("*", { count: "exact", head: true })
        .eq("election_category", "womens").eq("is_active", true),

      supabase.from("demo_positions")
        .select("*", { count: "exact", head: true })
        .eq("election_category", "executive"),

      supabase.from("demo_positions")
        .select("*", { count: "exact", head: true })
        .eq("election_category", "womens"),

      supabase.from("demo_anonymous_ballots")
        .select("selections")
        .eq("election_category", "executive"),

      supabase.from("demo_anonymous_ballots")
        .select("selections")
        .eq("election_category", "womens"),
    ]);

    const failed = queries.find((query) => query.error);
    if (failed?.error) throw failed.error;

    function countSelections(ballots: { selections: Record<string, unknown> }[]) {
      return ballots.reduce((total, ballot) => {
        const selections = ballot.selections || {};
        return total + Object.values(selections).filter(
          (value) => typeof value === "string" && value.trim() !== "",
        ).length;
      }, 0);
    }

    const executiveSelections = countSelections(queries[4].data ?? []);
    const womensSelections = countSelections(queries[5].data ?? []);
    return new Response(
      JSON.stringify({
        success: true,
        executiveCandidates: queries[0].count ?? 0,
        womensCandidates: queries[1].count ?? 0,
        executivePositions: queries[2].count ?? 0,
        womensPositions: queries[3].count ?? 0,
        executiveSubmissions: queries[4].data?.length ?? 0,
        womensSubmissions: queries[5].data?.length ?? 0,
        executiveSelections,
        womensSelections,
      }),
      { status: 200, headers },
    );
  } catch (error) {
    console.error("Moderator statistics error:", error);

    return new Response(
      JSON.stringify({ error: "Unable to load statistics." }),
      { status: 500, headers },
    );
  }
});
