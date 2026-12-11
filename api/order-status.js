import { adminClient } from "../lib/supabase.js";

// Pelanggan mengecek status pesanannya dengan kode pesanan (hanya status yang dikirim).
export default async function handler(req, res) {
  const kode = String((req.query && req.query.kode) || "").toUpperCase().slice(0, 12);
  if (!/^WD-[A-Z0-9]{6}$/.test(kode)) return res.status(400).json({ error: "Kode pesanan tidak valid." });
  try {
    const { data, error } = await adminClient().from("orders").select("status,total").eq("kode", kode).maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json(data);
  } catch (e) {
    return res.status(500).json({ error: "Gagal mengecek status." });
  }
}
