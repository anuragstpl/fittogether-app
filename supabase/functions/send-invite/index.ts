// send-invite: invites someone to a crew by email.
//
// The caller's own token records the invite (so the database checks they belong to the crew
// and haven't sent too many today). If that email has no account yet, Supabase Auth emails
// them an invitation that opens the crew's join page; people who already have an account
// see the invite in the app instead.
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

const JOIN_PAGE = "https://anuragstpl.github.io/fittogether/join/";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "POST only" });

  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return reply(401, { error: "Sign in first" });

  let body: { crewId?: string; email?: string };
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: "Bad request" });
  }
  const crewId = String(body.crewId ?? "");
  const email = String(body.email ?? "").trim().toLowerCase();
  if (!/^[0-9a-f-]{36}$/.test(crewId) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) {
    return reply(400, { error: "Check the email address" });
  }

  const url = Deno.env.get("SUPABASE_URL")!;
  const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data, error } = await asCaller.rpc("invite_email", { crew: crewId, address: email });
  if (error) {
    const known = ["ALREADY_MEMBER", "TOO_MANY_INVITES"].find((k) => error.message.includes(k));
    return reply(known ? 409 : 403, { error: known ?? "Could not invite" });
  }
  const info = data as { id: string | null; existing: boolean; code: string; crew_name: string; inviter_name: string };

  if (!info.existing && info.id) {
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { error: mailError } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { invited_to: info.crew_name, invited_by: info.inviter_name },
      redirectTo: `${JOIN_PAGE}?code=${encodeURIComponent(info.code)}`,
    });
    if (mailError && !/already been registered/i.test(mailError.message)) {
      console.error("invite email failed", mailError.message);
      return reply(502, { error: "The invite is saved, but the email could not be sent. Share the link instead.", code: info.code });
    }
    await admin.from("invites").update({ emailed_at: new Date().toISOString() }).eq("id", info.id);
  }
  return reply(200, { ok: true, existing: info.existing, code: info.code });
});
