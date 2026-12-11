import crypto from "node:crypto";
import { adminClient, readBody } from "../lib/supabase.js";

// Midtrans memanggil URL ini setiap status pembayaran berubah.
// Atur di Midtrans Dashboard > Settings > Payment > Notification URL:
//   https://NAMA-PROYEK.vercel.app/api/midtrans-webhook
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const n = readBody(req);
  const key = process.env.MIDTRANS_SERVER_KEY || "";

  // 1. Pastikan notifikasi benar-benar dari Midtrans (signature SHA512)
  const expected = crypto
    .createHash("sha512")
    .update(String(n.order_id) + String(n.status_code) + String(n.gross_amount) + key)
    .digest("hex");
  if (!key || expected !== n.signature_key) return res.status(403).json({ error: "Signature tidak valid." });

  try {
    const db = adminClient();
    const { data: order } = await db.from("orders").select("id,total,status").eq("kode", n.order_id).maybeSingle();
    if (!order) return res.status(200).json({ ok: true, note: "order tidak dikenal" });

    // 2. Nominal harus sama dengan total pesanan
    if (Math.round(Number(n.gross_amount)) !== order.total) {
      console.error("Nominal tidak cocok", n.order_id, n.gross_amount, order.total);
      return res.status(200).json({ ok: true, note: "nominal tidak cocok" });
    }

    // 3. Ubah status
    const st = n.transaction_status;
    if ((st === "settlement" || st === "capture") && n.fraud_status !== "deny") {
      await db.from("orders").update({ status: "lunas", paid_at: new Date().toISOString(), payment_ref: n.transaction_id }).eq("id", order.id);
    } else if ((st === "cancel" || st === "deny") && order.status === "menunggu") {
      await db.from("orders").update({ status: "batal" }).eq("id", order.id);
    }
    // "expire": dibiarkan "menunggu" agar pelanggan masih bisa bayar tunai/transfer.
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Gagal memproses notifikasi." });
  }
}
