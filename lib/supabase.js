import { createClient } from "@supabase/supabase-js";

// Klien server dengan SERVICE ROLE KEY. Hanya dipakai di folder /api (server Vercel),
// JANGAN pernah dikirim ke browser.
export function adminClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum diisi di Vercel.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  try { return JSON.parse(req.body || "{}"); } catch { return {}; }
}

export const paymentMode = () => (process.env.PAYMENT_MODE === "midtrans" ? "midtrans" : "qris_statis");
export const midtransBase = () =>
  process.env.MIDTRANS_IS_PRODUCTION === "true" ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com";
