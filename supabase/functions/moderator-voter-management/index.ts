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

    const [votersResult, participationResult] = await Promise.all([
      supabase
        .from("demo_voters")
        .select(
          "id, voter_name, voter_id, executive_eligible, womens_eligible",
        )
        .neq("voter_id", "ZCF72")
        .order("voter_id"),

      supabase
        .from("demo_voter_participation")
        .select("voter_id, election_category"),
    ]);

    if (votersResult.error) throw votersResult.error;
    if (participationResult.error) throw participationResult.error;

    const participation = new Map<
      string,
      { executive: boolean; womens: boolean }
    >();

    for (const record of participationResult.data ?? []) {
      const current = participation.get(record.voter_id) ?? {
        executive: false,
        womens: false,
      };

      if (record.election_category === "executive") {
        current.executive = true;
      }

      if (record.election_category === "womens") {
        current.womens = true;
      }

      participation.set(record.voter_id, current);
    }

    const voters = (votersResult.data ?? []).map((voter) => {
      const status = participation.get(voter.id) ?? {
        executive: false,
        womens: false,
      };

      return {
        voterId: voter.voter_id,
        voterName: voter.voter_name,
        executiveEligible: voter.executive_eligible,
        womensEligible: voter.womens_eligible,
        executiveVoted: voter.executive_eligible && status.executive,
        womensVoted: voter.womens_eligible && status.womens,
      };
    });

    const totalVoters = voters.length;

    const executiveEligible = voters.filter(
      (voter) => voter.executiveEligible,
    );

    const womensEligible = voters.filter(
      (voter) => voter.womensEligible,
    );

    const executiveVoted = executiveEligible.filter(
      (voter) => voter.executiveVoted,
    ).length;

    const womensVoted = womensEligible.filter(
      (voter) => voter.womensVoted,
    ).length;

    const pendingEntitlements =
      executiveEligible.length - executiveVoted +
      womensEligible.length - womensVoted;

    return new Response(
      JSON.stringify({
        success: true,
        totalVoters,
        executiveEligible: executiveEligible.length,
        womensEligible: womensEligible.length,
        executiveVoted,
        womensVoted,
        pendingEntitlements,
        voters,
      }),
      { status: 200, headers },
    );
  } catch (error) {
    console.error("Voter management error:", error);

    return new Response(
      JSON.stringify({ error: "Unable to load voter management data." }),
      { status: 500, headers },
    );
  }
});
