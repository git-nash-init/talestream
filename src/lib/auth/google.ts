/**
 * Google OAuth 2.0 / OpenID Connect, authorization-code flow with PKCE (S256), state and nonce.
 * Hand-rolled with fetch; no SDK. Server only.
 *
 * The transient flow data (state, PKCE verifier, nonce, next) is kept in a short-lived,
 * HMAC-signed httpOnly cookie (ts_oauth) scoped to /api/auth/google.
 */
import { b64url, hmacB64url, randomToken, safeEqual, sha256B64url } from "./crypto";
import { exec } from "@/lib/db/pool";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);
export const OAUTH_TTL_SEC = 10 * 60;

export interface OAuthFlow {
  state: string;
  verifier: string;
  nonce: string;
  next: string;
  iat: number; // seconds
}

export function googleConfig(): { clientId: string; clientSecret: string; secret: string } | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const secret = process.env.SESSION_SECRET;
  if (!clientId || !clientSecret || !secret || secret.length < 32) return null;
  return { clientId, clientSecret, secret };
}

export function redirectUri(origin: string): string {
  return `${origin}/api/auth/google/callback`;
}

export function newFlow(next: string): OAuthFlow {
  return {
    state: randomToken(32),
    verifier: randomToken(48), // 64 chars, within the 43..128 PKCE range
    nonce: randomToken(16),
    next,
    iat: Math.floor(Date.now() / 1000),
  };
}

export function sealFlow(flow: OAuthFlow, secret: string): string {
  const body = b64url(Buffer.from(JSON.stringify(flow), "utf8"));
  return `${body}.${hmacB64url(secret, `oauth:${body}`)}`;
}

export function unsealFlow(value: string | undefined, secret: string): OAuthFlow | null {
  if (!value || value.length > 2048) return null;
  const dot = value.indexOf(".");
  if (dot < 1) return null;
  const body = value.slice(0, dot);
  const sig = value.slice(dot + 1);
  if (!safeEqual(sig, hmacB64url(secret, `oauth:${body}`))) return null;
  try {
    const flow = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as OAuthFlow;
    if (typeof flow.state !== "string" || typeof flow.verifier !== "string" || typeof flow.nonce !== "string") return null;
    const age = Math.floor(Date.now() / 1000) - Number(flow.iat);
    if (!(age >= 0 && age <= OAUTH_TTL_SEC)) return null;
    return flow;
  } catch {
    return null;
  }
}

export function authorizationUrl(flow: OAuthFlow, clientId: string, origin: string): string {
  const p = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: "openid email profile",
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: sha256B64url(flow.verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
    access_type: "online",
  });
  return `${AUTH_URL}?${p.toString()}`;
}

export interface GoogleProfile {
  sub: string;
  email: string | null;
  name: string;
  picture: string | null;
}

/**
 * Exchange the code for tokens and validate the ID token claims. The ID token comes straight
 * from Google's token endpoint over TLS, so per OIDC Core 3.1.3.7 its signature check may be
 * skipped; issuer, audience, expiry and nonce are still verified.
 */
export async function exchangeCode(
  code: string,
  flow: OAuthFlow,
  cfg: { clientId: string; clientSecret: string },
  origin: string,
): Promise<GoogleProfile> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: redirectUri(origin),
      grant_type: "authorization_code",
      code_verifier: flow.verifier,
    }).toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`token endpoint status ${res.status}`);
  const data = (await res.json()) as { id_token?: string };
  if (!data.id_token) throw new Error("no id_token");

  const parts = data.id_token.split(".");
  if (parts.length !== 3) throw new Error("malformed id_token");
  const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as Record<string, unknown>;

  const now = Math.floor(Date.now() / 1000);
  const aud = claims.aud;
  const audOk = aud === cfg.clientId || (Array.isArray(aud) && aud.includes(cfg.clientId));
  if (!ISSUERS.has(String(claims.iss))) throw new Error("bad iss");
  if (!audOk) throw new Error("bad aud");
  if (typeof claims.exp !== "number" || claims.exp < now - 60) throw new Error("expired id_token");
  if (typeof claims.nonce !== "string" || !safeEqual(claims.nonce, flow.nonce)) throw new Error("bad nonce");
  if (typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 64) throw new Error("bad sub");

  const emailVerified = claims.email_verified === true || claims.email_verified === "true";
  const email = emailVerified && typeof claims.email === "string" ? claims.email.slice(0, 255) : null;
  const rawName = typeof claims.name === "string" ? claims.name.trim() : "";
  const name = (rawName || (email ? email.split("@")[0] : "") || "Listener").slice(0, 120);
  const pic = typeof claims.picture === "string" ? claims.picture : "";
  const picture = /^https:\/\/[^\s]+$/.test(pic) && pic.length <= 500 ? pic : null;

  return { sub: claims.sub, email, name, picture };
}

/** Create or update the user for a Google identity and return its id. */
export async function upsertGoogleUser(p: GoogleProfile): Promise<number> {
  const res = await exec(
    `INSERT INTO users (google_sub, email, name, avatar_url, last_login_at)
     VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
     ON DUPLICATE KEY UPDATE
       id = LAST_INSERT_ID(id),
       email = COALESCE(VALUES(email), email),
       name = VALUES(name),
       avatar_url = VALUES(avatar_url),
       last_login_at = CURRENT_TIMESTAMP`,
    [p.sub, p.email, p.name, p.picture],
  );
  return Number(res.insertId);
}
