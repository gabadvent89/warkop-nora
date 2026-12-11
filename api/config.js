import { paymentMode } from "../lib/supabase.js";

// Mengirim konfigurasi PUBLIK ke browser (URL Supabase + anon key aman untuk publik).
export default function handler(req, res) {
  res.setHeader("Cache-Control", "public, max-age=300");
  res.status(200).json({
    supabaseUrl: process.env.SUPABASE_URL || "",
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "",
    paymentMode: paymentMode(),
  });
}
