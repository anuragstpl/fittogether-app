// delete-account: "Delete my account" in Profile & privacy.
//
// Crews the person owns pass to their longest-standing member first (hand_over_crews, run with
// the person's own token). Then their account is removed, and with it everything that belongs
// to it: health profile, day logs, weight, goals, cheers, memberships and invites (the
// database deletes those rows along with the account).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "POST only" });
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return reply(401, { error: "Sign in first" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data: who, error: whoError } = await asCaller.auth.getUser();
  if (whoError || !who.user) return reply(401, { error: "Sign in first" });

  const { error: handError } = await asCaller.rpc("hand_over_crews");
  if (handError) return reply(500, { error: "Could not hand over your crews" });

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { error } = await admin.auth.admin.deleteUser(who.user.id);
  if (error) return reply(500, { error: "Could not delete the account" });
  return reply(200, { ok: true });
});
