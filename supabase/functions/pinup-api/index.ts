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
const UNIS = new Set(["andes", "javeriana", "sabana", "rosario", "bosque", "externado"]);
const PLACE_COLS = "id,category,kind,name,cuisine,brand,lat,lon,address,opening_hours,fee,price_ref,price_note,discount,discount_days,loyalty,stamps_needed,reward";
const DAY = 24 * 3600 * 1000;

// PIN de la tienda: PBKDF2-SHA256 (100.000 iteraciones), igual al que se usó para crearlo.
async function pinHash(pin: string, saltHex: string) {
  const salt = new Uint8Array(saltHex.match(/../g)!.map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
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

// Trae todas las filas de a 1.000 (el máximo que devuelve la API por consulta).
async function allRows(make: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: any }>) {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await make(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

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
    const { data: pr } = await db.from("profiles").select("university").eq("user_id", uid).single();
    return json(req, { user: uid, university: pr?.university ?? null, docs: (data ?? []).map((r) => ({ ...r.data, id: r.id, k: r.kind })) });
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

  if (body.action === "uni") {
    if (!UNIS.has(body.university)) return json(req, { error: "uni" }, 400);
    const { error } = await db.from("profiles").update({ university: body.university }).eq("user_id", uid);
    if (error) return json(req, { error: error.message }, 500);
    return json(req, { ok: true });
  }

  if (body.action === "places") {
    const zone = UNIS.has(body.zone) ? body.zone : null;
    if (!zone) return json(req, { error: "zone" }, 400);
    // Sin filtrar por lista de ids: con cientos de lugares la URL sería demasiado larga.
    // place_stats solo tiene los lugares que ya tienen opiniones.
    let places: any[], stats: any[], mine: any[];
    try {
      [places, stats, mine] = await Promise.all([
        allRows((a, b) => db.from("places").select(PLACE_COLS).contains("zones", [zone]).order("id").range(a, b)),
        allRows((a, b) => db.from("place_stats").select("*").order("place_id").range(a, b)),
        allRows((a, b) => db.from("place_reviews").select("place_id,stars,price,comment").eq("user_id", uid).order("place_id").range(a, b)),
      ]);
    } catch (e) {
      return json(req, { error: String((e as any)?.message ?? e) }, 500);
    }
    const S = new Map(stats.map((s) => [s.place_id, s]));
    const M = new Map(mine.map((s) => [s.place_id, s]));
    return json(req, {
      places: places.map((p) => {
        const s: any = S.get(p.id) ?? {};
        const m: any = M.get(p.id) ?? {};
        return { ...p, stars: s.stars ? +s.stars : null, n_stars: s.n_stars ?? 0, price: p.price_ref ?? (s.price ? Math.round(s.price) : null),
          n_prices: s.n_prices ?? 0, n_comments: s.n_comments ?? 0, my_stars: m.stars ?? null, my_price: m.price ?? null, my_comment: m.comment ?? null };
      }),
    });
  }

  if (body.action === "review") {
    const pid = str(body.place_id, 40);
    const stars = Number.isInteger(body.stars) && body.stars >= 1 && body.stars <= 5 ? body.stars : null;
    const price = Number.isInteger(body.price) && body.price > 0 && body.price <= 1000000 ? body.price : null;
    // Comentario: texto plano de máximo 240 caracteres; "" lo borra.
    const comment = typeof body.comment === "string"
      ? body.comment.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 240)
      : undefined;
    if (!pid || (stars === null && price === null && comment === undefined)) return json(req, { error: "review" }, 400);
    const row: any = { user_id: uid, place_id: pid, updated_at: new Date().toISOString() };
    if (stars !== null) row.stars = stars;
    if (price !== null) row.price = price;
    if (comment !== undefined) row.comment = comment || null;
    const { error } = await db.from("place_reviews").upsert(row, { onConflict: "user_id,place_id" });
    if (error) return json(req, { error: error.message }, 500);
    return json(req, { ok: true });
  }

  // Comentarios de un lugar: los más recientes, sin decir quién los escribió (solo si es tuyo).
  if (body.action === "comments") {
    const pid = str(body.place_id, 40);
    if (!pid) return json(req, { error: "comments" }, 400);
    const { data, error } = await db.from("place_reviews").select("user_id,stars,comment,updated_at")
      .eq("place_id", pid).not("comment", "is", null).order("updated_at", { ascending: false }).limit(20);
    if (error) return json(req, { error: error.message }, 500);
    return json(req, {
      comments: (data ?? []).map((c) => ({ stars: c.stars, comment: c.comment, at: c.updated_at, mine: c.user_id === uid })),
    });
  }

  if (body.action === "cards") {
    const zone = UNIS.has(body.zone) ? body.zone : null;
    const [{ data: mine }, { data: stores }] = await Promise.all([
      db.from("loyalty_cards").select("place_id,stamps,redeemed,updated_at").eq("user_id", uid),
      zone ? db.from("places").select(PLACE_COLS).eq("loyalty", true).contains("zones", [zone]) : Promise.resolve({ data: [] as any[] }),
    ]);
    const C = new Map((mine ?? []).map((c) => [c.place_id, c]));
    const extra = [...C.keys()].filter((id) => !(stores ?? []).some((s: any) => s.id === id));
    let more: any[] = [];
    if (extra.length) more = (await db.from("places").select(PLACE_COLS).in("id", extra)).data ?? [];
    return json(req, {
      cards: [...(stores ?? []), ...more].map((p: any) => ({ ...p, stamps: C.get(p.id)?.stamps ?? 0, redeemed: C.get(p.id)?.redeemed ?? 0, last: C.get(p.id)?.updated_at ?? null })),
    });
  }

  // Sello o premio: solo con el PIN de la tienda, que escribe el vendedor.
  if (body.action === "stamp") {
    const pid = str(body.place_id, 40), pin = str(body.pin, 12) ?? "";
    const redeem = body.redeem === true;
    if (!pid || !/^\d{4,8}$/.test(pin)) return json(req, { error: "pin" }, 400);
    const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { count: fails } = await db.from("loyalty_events").select("id", { count: "exact", head: true })
      .eq("user_id", uid).eq("place_id", pid).eq("kind", "fail").gte("created_at", since);
    if ((fails ?? 0) >= 5) return json(req, { error: "locked", msg: "Demasiados intentos. Espera 15 minutos." }, 429);
    const { data: p } = await db.from("places").select("loyalty,stamps_needed,store_pin_salt,store_pin_hash").eq("id", pid).single();
    if (!p?.loyalty || !p.store_pin_hash || !p.store_pin_salt) return json(req, { error: "store" }, 404);
    if (!same(await pinHash(pin, p.store_pin_salt), p.store_pin_hash)) {
      await db.from("loyalty_events").insert({ user_id: uid, place_id: pid, kind: "fail" });
      return json(req, { error: "wrong", left: Math.max(0, 4 - (fails ?? 0)) }, 403);
    }
    const { data: c } = await db.from("loyalty_cards").select("stamps,redeemed").eq("user_id", uid).eq("place_id", pid).maybeSingle();
    let stamps = c?.stamps ?? 0, redeemed = c?.redeemed ?? 0;
    if (redeem) {
      if (stamps < p.stamps_needed) return json(req, { error: "notyet", msg: "Todavía no completas la tarjeta." }, 409);
      stamps -= p.stamps_needed; redeemed += 1;
    } else {
      if (stamps >= p.stamps_needed) return json(req, { error: "full", msg: "La tarjeta está llena: primero reclama el pedido gratis." }, 409);
      const { data: last } = await db.from("loyalty_events").select("created_at").eq("user_id", uid).eq("place_id", pid)
        .eq("kind", "stamp").gte("created_at", new Date(Date.now() - DAY).toISOString()).order("created_at", { ascending: false }).limit(1);
      const today = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10); // día en Bogotá (UTC-5)
      if (last?.some((e) => new Date(new Date(e.created_at).getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10) === today))
        return json(req, { error: "today", msg: "Ya tienes el sello de hoy en esta tienda. Vuelve mañana." }, 409);
      stamps += 1;
    }
    const { error } = await db.from("loyalty_cards").upsert({ user_id: uid, place_id: pid, stamps, redeemed, updated_at: new Date().toISOString() }, { onConflict: "user_id,place_id" });
    if (error) return json(req, { error: error.message }, 500);
    await db.from("loyalty_events").insert({ user_id: uid, place_id: pid, kind: redeem ? "redeem" : "stamp" });
    return json(req, { ok: true, stamps, redeemed, needed: p.stamps_needed });
  }

  if (body.action === "wipe") {
    const { error } = await db.from("profiles").delete().eq("user_id", uid);
    if (error) return json(req, { error: error.message }, 500);
    return json(req, { ok: true });
  }

  return json(req, { error: "action" }, 400);
});
