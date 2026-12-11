import { validateQris } from "../lib/qris.js";
import { readBody } from "../lib/supabase.js";

// Dipakai halaman admin untuk memeriksa teks QRIS statis sebelum disimpan.
export default function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const { qris } = readBody(req);
  return res.status(200).json(validateQris(qris));
}
