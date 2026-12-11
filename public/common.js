// Fungsi bersama untuk index.html dan admin.html
export const rp = (n) => "Rp" + Math.round(Number(n) || 0).toLocaleString("id-ID");
export const BULAN = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
export const BULAN_PANJANG = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
export const ASPEK = ["Rasa makanan","Kecepatan penyajian","Keramahan pelayan","Kebersihan","Harga"];
export const fmtTgl = (t) => { const d = new Date(t); return d.getDate()+" "+BULAN[d.getMonth()]+" "+d.getFullYear()+", "+String(d.getHours()).padStart(2,"0")+"."+String(d.getMinutes()).padStart(2,"0"); };
export const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
export const $ = (id) => document.getElementById(id);

/** Buat elemen: el("div",{className:"x"}, "teks", anak...) — teks selalu lewat textContent (aman dari XSS) */
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === "style" && typeof v === "string") e.style.cssText = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k in e) e[k] = v; else e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
}

let _cfg, _sb;
export async function config() {
  if (!_cfg) { const r = await fetch("/api/config"); _cfg = await r.json(); }
  return _cfg;
}
export async function supabase() {
  if (_sb) return _sb;
  const c = await config();
  if (!c.supabaseUrl || !c.supabaseAnonKey) throw new Error("SUPABASE_URL / SUPABASE_ANON_KEY belum diisi di Vercel.");
  _sb = window.supabase.createClient(c.supabaseUrl, c.supabaseAnonKey);
  return _sb;
}

/** Gambar QR (string QRIS) sebagai SVG, memakai library qrcode-generator */
export function qrSvg(text, size = 220) {
  const qr = window.qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const svg = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  const box = el("div", { style: `width:${size}px;height:${size}px;background:#fff;border-radius:10px;padding:6px` });
  box.innerHTML = svg; // svg dibuat oleh library dari string QR, bukan dari input pengguna lain
  const s = box.querySelector("svg"); s.setAttribute("width", "100%"); s.setAttribute("height", "100%");
  s.setAttribute("role", "img"); s.setAttribute("aria-label", "Kode QRIS");
  return box;
}

export function colorFor(v) { return v >= 4 ? css("--good") : v >= 3 ? css("--warn") : css("--bad"); }
