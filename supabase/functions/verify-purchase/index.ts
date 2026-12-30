// verify-purchase: checks a FitTogether Pro purchase with Apple or Google and sets the
// caller's pro_until. Called by the app after a purchase and on Restore.
//
// iOS: StoreKit 2 hands the app a signed transaction (JWS). Its certificate chain must end
// in Apple Root CA - G3 (pinned below), each certificate must be signed by the next, and the
// transaction must be signed by the first. No App Store keys needed.
// Android: the purchase token is checked with the Google Play Developer API, which needs a
// service account (secret GOOGLE_PLAY_SERVICE_ACCOUNT, the JSON key). Until it is set,
// Android purchases are left pending and the app asks the person to try Restore later.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import * as x509 from "npm:@peculiar/x509@1.12.3";
import { compactVerify, decodeProtectedHeader, importPKCS8, importX509, SignJWT } from "npm:jose@5.9.6";

const BUNDLE = "com.anuragstpl.fittogether";
const IOS_PRODUCTS = new Set(["fittogether_pro_yearly", "fittogether_pro_monthly"]);
const ANDROID_PRODUCT = "fittogether_pro";
// Apple Root CA - G3 (https://www.apple.com/certificateauthority/AppleRootCA-G3.cer),
// SHA-256 63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179
const APPLE_ROOT_G3 =
  "MIICQzCCAcmgAwIBAgIILcX8iNLFS5UwCgYIKoZIzj0EAwMwZzEbMBkGA1UEAwwSQXBwbGUgUm9vdCBDQSAtIEczMSYwJAYDVQQLDB1BcHBsZSBDZXJ0aWZpY2F0aW9uIEF1dGhvcml0eTETMBEGA1UECgwKQXBwbGUgSW5jLjELMAkGA1UEBhMCVVMwHhcNMTQwNDMwMTgxOTA2WhcNMzkwNDMwMTgxOTA2WjBnMRswGQYDVQQDDBJBcHBsZSBSb290IENBIC0gRzMxJjAkBgNVBAsMHUFwcGxlIENlcnRpZmljYXRpb24gQXV0aG9yaXR5MRMwEQYDVQQKDApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzB2MBAGByqGSM49AgEGBSuBBAAiA2IABJjpLz1AcqTtkyJygRMc3RCV8cWjTnHcFBbZDuWmBSp3ZHtfTjjTuxxEtX/1H7YyYl3J6YRbTzBPEVoA/VhYDKX1DyxNB0cTddqXl5dvMVztK517IDvYuVTZXpmkOlEKMaNCMEAwHQYDVR0OBBYEFLuw3qFYM4iapIqZ3r6966/ayySrMA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0PAQH/BAQDAgEGMAoGCCqGSM49BAMDA2gAMGUCMQCD6cHEFl4aXTQY2e3v9GwOAEZLuN+yRhHFD/3meoyhpmvOwgPUnPWTxnS4at+qIxUCMG1mihDK1A3UT82NQz60imOlM27jbdoXt2QfyFMm+YhidDkLF1vLUagM6BgD56KyKA==";
const LEAF_OID = "1.2.840.113635.100.6.11.1"; // Apple's mark on App Store receipt-signing certificates
const INTERMEDIATE_OID = "1.2.840.113635.100.6.2.1"; // Apple WWDR intermediate

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

interface Sub {
  platform: "ios" | "android";
  originalId: string;
  product: string;
  expires: Date;
  environment: string;
  account: string | null;
}

class Refused extends Error {}

const pem = (b64: string) => `-----BEGIN CERTIFICATE-----\n${b64.match(/.{1,64}/g)!.join("\n")}\n-----END CERTIFICATE-----`;

async function checkApple(jws: string): Promise<Sub> {
  const header = decodeProtectedHeader(jws);
  const chain = header.x5c;
  if (header.alg !== "ES256" || !Array.isArray(chain) || chain.length !== 3) throw new Refused("Not an App Store transaction");
  if (chain[2] !== APPLE_ROOT_G3) throw new Refused("Not signed by Apple");
  const [leaf, inter, root] = chain.map((c) => new x509.X509Certificate(c));
  const now = new Date();
  for (const c of [leaf, inter]) if (c.notBefore > now || c.notAfter < now) throw new Refused("Apple certificate out of date");
  if (!leaf.getExtension(LEAF_OID) || !inter.getExtension(INTERMEDIATE_OID)) throw new Refused("Not an App Store certificate");
  if (!(await inter.verify({ publicKey: root.publicKey, signatureOnly: true }))) throw new Refused("Broken Apple certificate chain");
  if (!(await leaf.verify({ publicKey: inter.publicKey, signatureOnly: true }))) throw new Refused("Broken Apple certificate chain");
  const { payload } = await compactVerify(jws, await importX509(pem(chain[0]), "ES256"));
  const t = JSON.parse(new TextDecoder().decode(payload));
  if (t.bundleId !== BUNDLE) throw new Refused("Not a FitTogether purchase");
  if (!IOS_PRODUCTS.has(t.productId)) throw new Refused("Not a FitTogether Pro plan");
  if (t.revocationDate) throw new Refused("This purchase was refunded");
  if (!t.expiresDate) throw new Refused("Not a subscription");
  return {
    platform: "ios",
    originalId: String(t.originalTransactionId),
    product: t.productId,
    expires: new Date(Number(t.expiresDate)),
    environment: String(t.environment ?? "Production").toLowerCase(),
    account: t.appAccountToken ? String(t.appAccountToken).toLowerCase() : null,
  };
}

let googleToken: { value: string; until: number } | null = null;

async function googleAccess(): Promise<string | null> {
  const raw = Deno.env.get("GOOGLE_PLAY_SERVICE_ACCOUNT");
  if (!raw) return null;
  if (googleToken && googleToken.until > Date.now() + 60_000) return googleToken.value;
  const sa = JSON.parse(raw);
  const tokenUri = sa.token_uri ?? "https://oauth2.googleapis.com/token";
  const key = await importPKCS8(sa.private_key, "RS256");
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/androidpublisher" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email)
    .setAudience(tokenUri)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);
  const r = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!r.ok) throw new Error(`Google sign-in failed (${r.status})`);
  const j = await r.json();
  googleToken = { value: j.access_token, until: Date.now() + j.expires_in * 1000 };
  return googleToken.value;
}

async function checkGoogle(token: string): Promise<Sub | "unconfigured"> {
  const access = await googleAccess();
  if (!access) return "unconfigured";
  const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${BUNDLE}/purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${access}` } });
  if (r.status === 404 || r.status === 400) throw new Refused("Google Play doesn't know this purchase");
  if (!r.ok) throw new Error(`Google Play check failed (${r.status})`);
  const s = await r.json();
  const okStates = ["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD", "SUBSCRIPTION_STATE_CANCELED"];
  if (!okStates.includes(s.subscriptionState)) throw new Refused("This subscription isn't active");
  const line = (s.lineItems ?? []).find((l: { productId: string }) => l.productId === ANDROID_PRODUCT);
  if (!line) throw new Refused("Not a FitTogether Pro plan");
  return {
    platform: "android",
    originalId: s.linkedPurchaseToken ?? token,
    product: ANDROID_PRODUCT,
    expires: new Date(line.expiryTime),
    environment: s.testPurchase ? "test" : "production",
    account: s.externalAccountIdentifiers?.obfuscatedExternalAccountId?.toLowerCase() ?? null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "POST only" });
  const auth = req.headers.get("Authorization") ?? "";
  const url = Deno.env.get("SUPABASE_URL")!;
  const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: who } = await asCaller.auth.getUser();
  if (!who.user) return reply(401, { error: "Sign in first" });
  const me = who.user.id.toLowerCase();

  let body: { platform?: string; receipt?: { purchases?: { token?: string }[] } };
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: "Bad request" });
  }
  const platform = body.platform === "ios" ? "ios" : body.platform === "android" ? "android" : null;
  const purchases = (body.receipt?.purchases ?? [])
    .filter((p) => typeof p.token === "string" && p.token.length < 20000)
    .slice(0, 10);
  if (!platform || !purchases.length) return reply(400, { error: "No purchase to check" });

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const problems: string[] = [];
  let pending = false;
  for (const p of purchases) {
    try {
      const sub = platform === "ios" ? await checkApple(p.token!) : await checkGoogle(p.token!);
      if (sub === "unconfigured") {
        pending = true;
        continue;
      }
      if (sub.account && sub.account !== me) throw new Refused("This subscription belongs to another FitTogether account");
      const { data: existing } = await admin.from("subscriptions").select("user_id")
        .eq("platform", sub.platform).eq("original_id", sub.originalId).maybeSingle();
      if (existing && existing.user_id !== who.user.id) {
        throw new Refused("This subscription is already linked to another FitTogether account");
      }
      const { error } = await admin.from("subscriptions").upsert({
        platform: sub.platform,
        original_id: sub.originalId,
        user_id: who.user.id,
        product: sub.product,
        expires_at: sub.expires.toISOString(),
        environment: sub.environment,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    } catch (e) {
      if (e instanceof Refused) problems.push(e.message);
      else {
        console.error("verify-purchase", e);
        problems.push("We couldn't check this purchase right now");
      }
    }
  }

  // Pro lasts until the latest expiry among this person's subscriptions.
  const { data: subs } = await admin.from("subscriptions").select("expires_at").eq("user_id", who.user.id)
    .order("expires_at", { ascending: false }).limit(1);
  const latest = subs?.[0]?.expires_at ?? null;
  const proUntil = latest && new Date(latest) > new Date() ? latest : null;
  const { error } = await admin.from("profiles").update({ pro_until: proUntil }).eq("id", who.user.id);
  if (error) return reply(500, { error: "Couldn't save your plan" });
  return reply(200, { pro_until: proUntil, pending, problems });
});
