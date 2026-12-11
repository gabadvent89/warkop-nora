// Utilitas QRIS (standar EMVCo, format Tag-Length-Value).
// Dipakai untuk mengubah QRIS STATIS milik restoran menjadi QRIS DINAMIS
// yang sudah berisi nominal pesanan. Uang tetap masuk ke rekening/merchant
// pemilik QRIS statis tersebut; kode ini tidak memindahkan uang.

export function crc16(str) {
  // CRC16-CCITT (poly 0x1021, init 0xFFFF) — dipakai QRIS tag 63
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function parseTLV(payload) {
  const out = [];
  let i = 0;
  while (i < payload.length) {
    const tag = payload.slice(i, i + 2);
    const len = parseInt(payload.slice(i + 2, i + 4), 10);
    if (!/^\d{2}$/.test(tag) || Number.isNaN(len)) throw new Error("Format QRIS tidak dikenali di posisi " + i);
    const value = payload.slice(i + 4, i + 4 + len);
    if (value.length !== len) throw new Error("Panjang data QRIS tidak cocok pada tag " + tag);
    out.push({ tag, value });
    i += 4 + len;
  }
  return out;
}

const tlv = (tag, value) => tag + String(value.length).padStart(2, "0") + value;

export function validateQris(payload) {
  const s = String(payload || "").trim();
  if (!s.startsWith("000201")) return { ok: false, error: "Teks QRIS harus diawali 000201." };
  if (!/6304[0-9A-Fa-f]{4}$/.test(s)) return { ok: false, error: "Teks QRIS harus diakhiri tag CRC (6304xxxx)." };
  let fields;
  try { fields = parseTLV(s); } catch (e) { return { ok: false, error: e.message }; }
  const expected = crc16(s.slice(0, -4));
  if (expected !== s.slice(-4).toUpperCase()) return { ok: false, error: "CRC tidak cocok. Pastikan teks QRIS disalin utuh." };
  const get = (t) => (fields.find((f) => f.tag === t) || {}).value;
  return {
    ok: true,
    dinamis: get("01") === "12",
    merchant: get("59") || "",
    kota: get("60") || "",
    nominal: get("54") ? Number(get("54")) : null,
  };
}

export function toDynamicQris(staticPayload, amount) {
  const s = String(staticPayload || "").trim();
  const v = validateQris(s);
  if (!v.ok) throw new Error(v.error);
  const nominal = Math.round(Number(amount));
  if (!(nominal > 0 && nominal <= 10_000_000)) throw new Error("Nominal harus antara Rp1 dan Rp10.000.000.");

  const fields = parseTLV(s).filter((f) => f.tag !== "63" && f.tag !== "54");
  const one = fields.find((f) => f.tag === "01");
  if (one) one.value = "12"; else fields.splice(1, 0, { tag: "01", value: "12" });

  // tag 54 (nominal) disisipkan setelah tag 53 (mata uang), atau sebelum tag 58 (negara)
  let at = fields.findIndex((f) => f.tag === "53");
  at = at >= 0 ? at + 1 : Math.max(0, fields.findIndex((f) => f.tag === "58"));
  fields.splice(at, 0, { tag: "54", value: String(nominal) });

  const body = fields.map((f) => tlv(f.tag, f.value)).join("") + "6304";
  return body + crc16(body);
}
