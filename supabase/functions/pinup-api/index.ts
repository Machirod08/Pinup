// Pinup API: verifica el token de WorkOS y guarda los datos de cada usuario en Supabase.
// verify_jwt = false porque el token no es de Supabase Auth: esta función lo verifica
// con las llaves públicas (JWKS) de WorkOS. Las tablas solo se tocan con el service role.
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";
import { createClient } from "npm:@supabase/supabase-js@2.46.1";

const CLIENTS = [
  "client_01M9X1CDBJC7QM1CMS8A07C8TJ", // WorkOS Staging
  "client_01M9X1CDKEBP43JCS9WFWJ9H06", // WorkOS Production
];
const ORIGINS = ["https://pinup-three.vercel.app", "http://localhost:5178"];
const KINDS = new Set(["cfg", "map", "acct", "g", "i", "f"]);
const JWKS = Object.fromEntries(
  CLIENTS.map((c) => [c, createRemoteJWKSet(new URL(`https://api.workos.com/sso/jwks/${c}`))]),
);

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

function cors(req: Request) {
  const o = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });

async function userFrom(req: Request): Promise<{ sub: string; client: string; sid: string | null } | null> {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!tok) return null;
  for (const c of CLIENTS) {
    try {
      const { payload } = await jwtVerify(tok, JWKS[c], {
        issuer: [`https://api.workos.com/user_management/${c}`, "https://api.workos.com"],
      });
      if (typeof payload.sub === "string" && payload.sub.startsWith("user_")) return { sub: payload.sub, client: c, sid: typeof payload.sid === "string" ? payload.sid : null };
    } catch (_) { /* probar el siguiente cliente */ }
  }
  return null;
}

// Guarda un inicio de sesión por cada sesión de WorkOS (no por cada recarga de la página).
async function logLogin(uid: string, sid: string | null, method: string | null, device: string | null) {
  if (sid) {
    const { data } = await db.from("login_events").select("id").eq("session_id", sid).limit(1);
    if (data && data.length) return;
  }
  const { error } = await db.from("login_events").insert({ user_id: uid, session_id: sid, auth_method: method, device });
  if (error) return;
  const { data: p } = await db.from("profiles").select("login_count").eq("user_id", uid).single();
  await db.from("profiles").update({ login_count: (p?.login_count ?? 0) + 1 }).eq("user_id", uid);
}

const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : null);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "method" }, 405);
  const u = await userFrom(req);
  if (!u) return json(req, { error: "unauthorized" }, 401);

  let body: any;
  try { body = await req.json(); } catch { return json(req, { error: "bad json" }, 400); }
  const uid = u.sub;

  if (body.action === "load") {
    const p = body.profile ?? {};
    const { error: pe } = await db.from("profiles").upsert({
      user_id: uid,
      email: str(p.email, 320),
      first_name: str(p.firstName, 100),
      last_name: str(p.lastName, 100),
      email_verified: typeof p.emailVerified === "boolean" ? p.emailVerified : null,
      avatar_url: str(p.avatar, 500),
      last_login_at: new Date().toISOString(),
      ...(p.method ? { auth_method: str(p.method, 40) } : {}),
    }, { onConflict: "user_id" });
    if (pe) return json(req, { error: pe.message }, 500);
    await logLogin(uid, u.sid, str(p.method, 40), str(req.headers.get("user-agent"), 300));
    const { data, error } = await db.from("user_docs").select("id,kind,data").eq("user_id", uid).limit(10000);
    if (error) return json(req, { error: error.message }, 500);
    return json(req, { user: uid, docs: (data ?? []).map((r) => ({ ...r.data, id: r.id, k: r.kind })) });
  }

  if (body.action === "put") {
    const docs = Array.isArray(body.docs) ? body.docs.slice(0, 500) : [];
    const rows = [];
    for (const d of docs) {
      const id = str(d?.id, 80), k = str(d?.k, 10);
      if (!id || !k || !KINDS.has(k)) continue;
      if (JSON.stringify(d).length > 60000) continue;
      rows.push({ user_id: uid, id, kind: k, data: d, updated_at: new Date().toISOString() });
    }
    if (rows.length) {
      const { error } = await db.from("user_docs").upsert(rows, { onConflict: "user_id,id" });
      if (error) return json(req, { error: error.message }, 500);
      if (rows.some((r) => r.kind === "acct" && (r.data as any)?.pp)) {
        await db.from("profiles").update({ pin_created_at: new Date().toISOString() }).eq("user_id", uid);
      }
    }
    return json(req, { ok: rows.length });
  }

  if (body.action === "del") {
    const ids = (Array.isArray(body.ids) ? body.ids : []).map((x: unknown) => str(x, 80)).filter(Boolean).slice(0, 500);
    if (ids.length) {
      const { error } = await db.from("user_docs").delete().eq("user_id", uid).in("id", ids);
      if (error) return json(req, { error: error.message }, 500);
    }
    return json(req, { ok: ids.length });
  }

  if (body.action === "wipe") {
    const { error } = await db.from("profiles").delete().eq("user_id", uid);
    if (error) return json(req, { error: error.message }, 500);
    return json(req, { ok: true });
  }

  return json(req, { error: "action" }, 400);
});
