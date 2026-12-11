import { adminClient, readBody, paymentMode, midtransBase } from "../lib/supabase.js";
import { toDynamicQris } from "../lib/qris.js";

const TIPE = ["Makan di tempat", "Bawa pulang"];
const METODE = ["QRIS", "Transfer bank", "Tunai di kasir"];

function kodePesanan() {
  const c = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "WD-";
  for (let i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)];
  return s;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Gunakan POST." });
  const b = readBody(req);

  // ---- validasi input pelanggan ----
  const nama = String(b.nama || "").trim().slice(0, 50);
  const tipe = String(b.tipe || "");
  const metode = String(b.metode || "");
  const meja = tipe === "Makan di tempat" ? parseInt(b.meja, 10) : null;
  const catatan = String(b.catatan || "").trim().slice(0, 200) || null;
  const items = Array.isArray(b.items) ? b.items.slice(0, 50) : [];
  if (nama.length < 2) return res.status(400).json({ error: "Isi nama pemesan." });
  if (!TIPE.includes(tipe)) return res.status(400).json({ error: "Jenis pesanan tidak valid." });
  if (!METODE.includes(metode)) return res.status(400).json({ error: "Cara bayar tidak valid." });
  if (tipe === "Makan di tempat" && !(meja >= 1 && meja <= 999)) return res.status(400).json({ error: "Isi nomor meja." });
  if (!items.length) return res.status(400).json({ error: "Keranjang kosong." });

  try {
    const db = adminClient();

    // ---- harga SELALU diambil dari database, bukan dari browser ----
    const ids = [...new Set(items.map((i) => String(i.id)))];
    const { data: menu, error: mErr } = await db.from("menu").select("id,nama,harga,tersedia").in("id", ids);
    if (mErr) throw mErr;
    const lines = [];
    for (const it of items) {
      const m = menu.find((x) => x.id === String(it.id));
      const n = Math.max(0, Math.min(50, parseInt(it.n, 10) || 0));
      if (!m || !n) continue;
      if (!m.tersedia) return res.status(409).json({ error: `${m.nama} sedang habis. Hapus dari keranjang.` });
      lines.push({ id: m.id, nama: m.nama, harga: m.harga, n });
    }
    if (!lines.length) return res.status(400).json({ error: "Menu di keranjang tidak ditemukan." });

    const { data: set, error: sErr } = await db.from("settings").select("*").eq("id", 1).single();
    if (sErr) throw sErr;
    if (metode === "Tunai di kasir" && !set.terima_tunai) return res.status(400).json({ error: "Restoran tidak menerima tunai." });

    const subtotal = lines.reduce((a, l) => a + l.harga * l.n, 0);
    const pajak = Math.round((subtotal * Number(set.pajak_persen)) / 100);
    const total = subtotal + pajak;

    // ---- simpan pesanan (coba ulang bila kode kebetulan sama) ----
    let order = null;
    for (let i = 0; i < 3 && !order; i++) {
      const { data, error } = await db
        .from("orders")
        .insert({ kode: kodePesanan(), nama, tipe, meja, metode, catatan, items: lines, subtotal, pajak, total })
        .select()
        .single();
      if (!error) order = data;
      else if (error.code !== "23505") throw error;
    }
    if (!order) throw new Error("Gagal membuat kode pesanan.");

    // ---- siapkan pembayaran ----
    const payment = { metode, otomatis: false, qr_string: null, info: null, expires_at: null };

    if (metode === "QRIS") {
      if (paymentMode() === "midtrans") {
        const key = process.env.MIDTRANS_SERVER_KEY;
        if (!key) throw new Error("MIDTRANS_SERVER_KEY belum diisi di Vercel.");
        const r = await fetch(midtransBase() + "/v2/charge", {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: "Basic " + Buffer.from(key + ":").toString("base64"),
          },
          body: JSON.stringify({
            payment_type: "qris",
            transaction_details: { order_id: order.kode, gross_amount: total },
            customer_details: { first_name: nama },
            custom_expiry: { expiry_duration: 15, unit: "minute" },
          }),
        });
        const mt = await r.json();
        if (!String(mt.status_code || "").startsWith("2")) {
          console.error("Midtrans error", mt);
          throw new Error("Midtrans menolak pembuatan QRIS: " + (mt.status_message || r.status));
        }
        const qrAction = (mt.actions || []).find((a) => a.name === "generate-qr-code");
        payment.otomatis = true;
        payment.qr_string = mt.qr_string || null;
        payment.qr_image_url = qrAction ? qrAction.url : null;
        payment.expires_at = mt.expiry_time || null;
        await db.from("orders").update({ payment_ref: mt.transaction_id, qr_string: payment.qr_string }).eq("id", order.id);
      } else {
        if (!set.qris_statis) return res.status(400).json({ error: "QRIS belum diatur. Admin perlu mengisi QRIS statis di halaman admin." });
        payment.qr_string = toDynamicQris(set.qris_statis, total);
        await db.from("orders").update({ qr_string: payment.qr_string }).eq("id", order.id);
      }
    } else if (metode === "Transfer bank") {
      payment.info = set.info_transfer || "Tanyakan nomor rekening ke kasir.";
    }

    return res.status(200).json({
      kode: order.kode, nama, tipe, meja, items: lines, subtotal, pajak, total, status: order.status, payment,
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: e.message || "Terjadi kesalahan di server." });
  }
}
