# Web Restoran: Menu, Pemesanan, QRIS, Kotak Saran & Grafik

Isi proyek:

- **Web pelanggan** (`/`): menu, keranjang, pembayaran (QRIS dengan nominal otomatis, transfer, tunai), kotak saran dan grafik pelayanan.
- **Halaman admin** (`/admin`): pesanan masuk secara langsung (ada bunyi notifikasi), tandai lunas/batal, tambah/ubah/hapus menu dan foto, tandai menu habis, atur QRIS, rekening, pajak, nama restoran, serta hapus saran spam.
- **Database**: Supabase (PostgreSQL + login admin + penyimpanan foto).
- **Hosting**: Vercel (gratis untuk skala kecil).

```
warung-web/
├── public/            ← halaman web (index.html, admin.html, style.css, common.js)
├── api/               ← fungsi server Vercel (buat pesanan, QRIS, webhook Midtrans)
├── lib/               ← kode bersama (pembuat QRIS dinamis, koneksi Supabase)
├── supabase/schema.sql← struktur database, dijalankan sekali
├── .env.example       ← daftar kunci yang perlu diisi di Vercel
├── package.json
└── vercel.json
```

---

## Langkah 1: Siapkan Supabase (±10 menit)

1. Daftar di https://supabase.com, lalu klik **New project**. Isi nama, kata sandi database, dan pilih region **Southeast Asia (Singapore)**.
2. Buka **SQL Editor → New query**. Salin seluruh isi `supabase/schema.sql`, tempel, lalu klik **Run**. Perintah ini membuat tabel, aturan keamanan, tempat foto menu, dan 10 menu contoh.
3. Buat akun admin: **Authentication → Users → Add user → Create new user**. Isi email dan kata sandi, lalu centang *Auto Confirm User*.
4. **Jadikan admin**: kembali ke SQL Editor, lalu jalankan (ganti emailnya):
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'email-anda@contoh.com';
   ```
5. Buka **Project Settings → API** dan catat tiga hal berikut:
   - `Project URL` → untuk `SUPABASE_URL`
   - `anon public` → untuk `SUPABASE_ANON_KEY`
   - `service_role` → untuk `SUPABASE_SERVICE_ROLE_KEY` (**RAHASIA**, jangan dibagikan atau ditaruh di kode)

## Langkah 2: Upload ke GitHub

1. Buat repository baru di https://github.com (boleh *Private*).
2. Upload semua isi folder `warung-web` lewat **Add file → Upload files**, atau pakai Git:
   ```bash
   cd warung-web
   git init && git add . && git commit -m "Web restoran"
   git remote add origin https://github.com/USERNAME/warung-web.git
   git push -u origin main
   ```

## Langkah 3: Deploy di Vercel (±5 menit)

1. Daftar di https://vercel.com memakai akun GitHub.
2. Klik **Add New → Project**, lalu pilih repository `warung-web`.
3. Pengaturan build: *Framework Preset* **Other**. Bagian lain biarkan apa adanya, karena `vercel.json` sudah mengatur folder `public`.
4. Buka **Environment Variables** dan isi:

   | Nama | Nilai |
   |---|---|
   | `SUPABASE_URL` | dari langkah 1.5 |
   | `SUPABASE_ANON_KEY` | dari langkah 1.5 |
   | `SUPABASE_SERVICE_ROLE_KEY` | dari langkah 1.5 |
   | `PAYMENT_MODE` | `qris_statis` (lihat Langkah 5) |

5. Klik **Deploy**. Setelah selesai, web Anda tersedia di `https://nama-proyek.vercel.app`, dan halaman admin di `https://nama-proyek.vercel.app/admin`.
6. (Opsional) Domain sendiri: **Settings → Domains**, lalu tambahkan misalnya `warungdaunpisang.com`.

> Setiap kali Anda mengubah environment variable, buka **Deployments → ⋯ → Redeploy**.

## Langkah 4: Isi data restoran dari halaman admin

Masuk ke `/admin` dengan akun dari langkah 1.3.

- **Menu**: ubah atau hapus menu contoh, tambah menu Anda, unggah foto (maksimal 3 MB), dan centang *Tersedia* atau *Habis*.
- **Pembayaran & pengaturan**: isi nama restoran, jam buka, pajak (PB1), dan rekening untuk transfer, lalu atur QRIS (lihat langkah 5).
- **Pesanan**: biarkan halaman ini terbuka di HP/tablet kasir. Pesanan baru muncul sendiri dan berbunyi.

---

## Langkah 5: Sambungkan pembayaran ke rekening Anda

Ada dua pilihan. **Mulailah dengan Pilihan A** karena paling cepat dan tidak perlu mendaftar ke payment gateway.

### Pilihan A: QRIS statis milik Anda, nominal otomatis (`PAYMENT_MODE=qris_statis`)

Cara kerja: Anda sudah punya (atau mengajukan) **QRIS merchant** yang uangnya masuk ke rekening/saldo Anda. Web membaca QRIS itu, lalu setiap pesanan dibuatkan **QRIS dinamis dengan nominal sesuai total pesanan**. Pelanggan cukup scan, nominal sudah terisi, dan uang masuk ke merchant QRIS Anda.

1. **Dapatkan QRIS merchant atas nama usaha Anda**, pilih salah satu:
   - Dari bank tempat rekening Anda: misalnya QRIS untuk merchant/UMKM dari BRI, BCA, Mandiri, atau BNI. Ajukan di cabang atau aplikasi merchant bank tersebut. Uang masuk langsung ke rekening bank Anda.
   - Dari e-wallet bisnis: GoPay Merchant (GoBiz), ShopeePay/ShopeeFood Merchant, DANA Bisnis, atau OVO Merchant. Uang masuk ke saldo merchant, lalu bisa dicairkan ke rekening.
2. Di **Admin → Pembayaran & pengaturan → QRIS restoran**, **unggah foto stiker QRIS** Anda. Teks QRIS terbaca otomatis dan dicek validitasnya. Klik **Simpan QRIS**.
3. **Uji dulu**: buat pesanan kecil (misalnya es teh), bayar dengan e-wallet Anda sendiri, lalu pastikan nama merchant dan nominal yang muncul benar dan uang masuk.
4. Saat pelanggan membayar, cek notifikasi uang masuk di aplikasi bank/merchant, lalu klik **Tandai lunas** di halaman admin. Status di layar pelanggan ikut berubah.

Batasannya: web **tidak bisa tahu sendiri** bahwa pembayaran sudah masuk, karena bank tidak memberi tahu web Anda. Kasir tetap perlu mengecek. Kalau ingin status lunas otomatis, pakai Pilihan B.

### Pilihan B: Midtrans, status lunas otomatis (`PAYMENT_MODE=midtrans`)

Cara kerja: Midtrans membuat QRIS untuk setiap pesanan. Setelah pelanggan membayar, Midtrans memberi tahu web lewat *webhook* dan pesanan otomatis berstatus **Lunas**. Uang terkumpul di akun Midtrans, lalu dicairkan (*settlement*) ke **rekening bank yang Anda daftarkan**.

1. Daftar di https://dashboard.midtrans.com sebagai perorangan atau badan usaha. Lengkapi verifikasi (KTP, data usaha, **rekening bank untuk pencairan**). Metode pembayaran yang tersedia bisa berbeda untuk akun perorangan dan badan usaha, jadi pastikan QRIS aktif di akun Anda.
2. Coba dulu di **Sandbox** (mode uji, tanpa uang sungguhan):
   - Buka Dashboard Sandbox → **Settings → Access Keys**, lalu salin **Server Key**.
   - Di Vercel, isi `PAYMENT_MODE=midtrans`, `MIDTRANS_SERVER_KEY=...`, dan `MIDTRANS_IS_PRODUCTION=false`, lalu Redeploy.
   - Di Midtrans → **Settings → Payment → Notification URL**, isi `https://nama-proyek.vercel.app/api/midtrans-webhook`.
   - Buat pesanan dengan QRIS, lalu bayar memakai simulator Midtrans (https://simulator.sandbox.midtrans.com). Status pesanan seharusnya berubah jadi Lunas.
3. Setelah akun disetujui untuk **Production**, ganti `MIDTRANS_SERVER_KEY` dengan Server Key production, isi `MIDTRANS_IS_PRODUCTION=true`, atur Notification URL di dashboard production, lalu Redeploy.
4. Biaya: Midtrans memotong biaya per transaksi (MDR). Cek tarif terbaru di https://docs.midtrans.com/docs/pricing atau dashboard Anda.

> Ingin pakai Xendit, Duitku, atau Tripay? Strukturnya sama: ganti bagian `if (paymentMode() === "midtrans")` di `api/create-order.js` dan buat webhook serupa.

---

## Keamanan yang sudah diterapkan

- **Harga dihitung di server** dari database, jadi pelanggan tidak bisa mengubah harga lewat browser.
- **Row Level Security**: hanya akun di tabel `admins` yang bisa melihat pesanan, mengubah menu, dan mengubah pengaturan.
- **Service role key** hanya ada di server Vercel dan tidak pernah dikirim ke browser.
- **Webhook Midtrans** dicek tanda tangannya (SHA-512) dan nominalnya harus sama dengan total pesanan.

## Pertanyaan umum

**Halaman menampilkan "Gagal memuat data"?** Cek ketiga variabel Supabase di Vercel, lalu Redeploy.

**Bisa login tapi muncul "belum terdaftar sebagai admin"?** Jalankan lagi langkah 1.4 dengan email yang persis sama.

**QR dari foto stiker tidak terbaca?** Foto lebih dekat, terang, dan lurus. Bisa juga memakai aplikasi pemindai QR di HP untuk menyalin teksnya (diawali `000201`), lalu tempel di kolom teks.

**Menambah admin lain (kasir)?** Ulangi langkah 1.3 dan 1.4 untuk email kasir.
