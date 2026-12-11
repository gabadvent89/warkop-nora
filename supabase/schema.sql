-- =====================================================================
-- Skema database Warung (Supabase / PostgreSQL)
-- Jalankan SEKALI di Supabase: Dashboard > SQL Editor > New query > Run
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Admin ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- Pengaturan restoran (satu baris) ----------
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  nama_restoran text not null default 'Warung Daun Pisang',
  tagline text not null default 'Masakan rumahan Nusantara',
  jam_buka text not null default 'Buka setiap hari 10.00–22.00',
  pajak_persen numeric(5,2) not null default 10 check (pajak_persen between 0 and 30),
  qris_statis text,          -- teks QRIS statis milik restoran (dari stiker QRIS bank/e-wallet)
  info_transfer text,        -- contoh: "BCA 1234567890 a.n. PT Warung Daun Pisang"
  terima_tunai boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

-- ---------- Menu ----------
create table if not exists public.menu (
  id uuid primary key default gen_random_uuid(),
  nama text not null check (char_length(nama) between 2 and 80),
  kategori text not null default 'Makanan',
  deskripsi text not null default '',
  harga integer not null check (harga >= 0),
  tag text,
  foto_url text,
  tersedia boolean not null default true,
  urutan int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- Pesanan ----------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  kode text not null unique,
  nama text not null,
  tipe text not null check (tipe in ('Makan di tempat','Bawa pulang')),
  meja int,
  metode text not null check (metode in ('QRIS','Transfer bank','Tunai di kasir')),
  catatan text,
  items jsonb not null,
  subtotal int not null,
  pajak int not null,
  total int not null,
  status text not null default 'menunggu' check (status in ('menunggu','lunas','batal')),
  payment_ref text,
  qr_string text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists orders_created_idx on public.orders (created_at desc);

-- ---------- Kotak saran ----------
create table if not exists public.saran (
  id uuid primary key default gen_random_uuid(),
  nama text not null default 'Anonim' check (char_length(nama) <= 60),
  kategori text not null check (char_length(kategori) <= 40),
  nilai int not null check (nilai between 1 and 5),
  isi text not null check (char_length(isi) between 5 and 500),
  created_at timestamptz not null default now()
);

-- =====================================================================
-- Row Level Security: siapa boleh baca/tulis apa
-- =====================================================================
alter table public.admins   enable row level security;
alter table public.settings enable row level security;
alter table public.menu     enable row level security;
alter table public.orders   enable row level security;
alter table public.saran    enable row level security;

-- admins: user hanya bisa melihat barisnya sendiri (untuk cek "apakah saya admin")
drop policy if exists "admins self read" on public.admins;
create policy "admins self read" on public.admins for select using (user_id = auth.uid());

-- settings: semua orang boleh baca, hanya admin boleh ubah
drop policy if exists "settings read" on public.settings;
create policy "settings read" on public.settings for select using (true);
drop policy if exists "settings admin update" on public.settings;
create policy "settings admin update" on public.settings for update using (public.is_admin()) with check (public.is_admin());

-- menu: semua orang boleh baca, hanya admin boleh tambah/ubah/hapus
drop policy if exists "menu read" on public.menu;
create policy "menu read" on public.menu for select using (true);
drop policy if exists "menu admin write" on public.menu;
create policy "menu admin write" on public.menu for all using (public.is_admin()) with check (public.is_admin());

-- orders: hanya admin boleh baca/ubah. Pesanan dibuat oleh server (/api/create-order)
-- memakai service role key, jadi pelanggan tidak bisa memalsukan harga.
drop policy if exists "orders admin read" on public.orders;
create policy "orders admin read" on public.orders for select using (public.is_admin());
drop policy if exists "orders admin update" on public.orders;
create policy "orders admin update" on public.orders for update using (public.is_admin()) with check (public.is_admin());

-- saran: siapa saja boleh mengirim dan membaca, hanya admin boleh menghapus
drop policy if exists "saran insert" on public.saran;
create policy "saran insert" on public.saran for insert with check (true);
drop policy if exists "saran read" on public.saran;
create policy "saran read" on public.saran for select using (true);
drop policy if exists "saran admin delete" on public.saran;
create policy "saran admin delete" on public.saran for delete using (public.is_admin());

-- Realtime: halaman admin langsung menerima pesanan & saran baru
do $$ begin
  begin alter publication supabase_realtime add table public.orders; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.saran;  exception when duplicate_object then null; end;
end $$;

-- =====================================================================
-- Storage untuk foto menu (bucket publik "menu")
-- =====================================================================
insert into storage.buckets (id, name, public) values ('menu', 'menu', true)
on conflict (id) do nothing;

drop policy if exists "menu foto read" on storage.objects;
create policy "menu foto read" on storage.objects for select using (bucket_id = 'menu');
drop policy if exists "menu foto admin insert" on storage.objects;
create policy "menu foto admin insert" on storage.objects for insert with check (bucket_id = 'menu' and public.is_admin());
drop policy if exists "menu foto admin update" on storage.objects;
create policy "menu foto admin update" on storage.objects for update using (bucket_id = 'menu' and public.is_admin());
drop policy if exists "menu foto admin delete" on storage.objects;
create policy "menu foto admin delete" on storage.objects for delete using (bucket_id = 'menu' and public.is_admin());

-- =====================================================================
-- Menu contoh (boleh dihapus / diubah dari halaman admin)
-- =====================================================================
insert into public.menu (nama, kategori, deskripsi, harga, tag, urutan)
select * from (values
  ('Nasi goreng kampung','Makanan','Nasi goreng terasi, telur ceplok, ayam suwir, kerupuk.',28000,'Favorit',1),
  ('Ayam bakar madu','Makanan','Paha ayam bakar bumbu kecap madu, nasi, lalapan, sambal terasi.',35000,null,2),
  ('Sate ayam (10 tusuk)','Makanan','Sate bumbu kacang, lontong, bawang goreng.',32000,'Favorit',3),
  ('Soto betawi','Makanan','Kuah santan susu, daging sapi, kentang, emping.',34000,null,4),
  ('Gado-gado','Makanan','Sayur rebus, tahu, tempe, telur, saus kacang.',25000,'Vegetarian',5),
  ('Es teh manis','Minuman','Teh melati seduh, gula batu.',8000,null,10),
  ('Es jeruk peras','Minuman','Jeruk peras segar, tanpa sirup.',12000,null,11),
  ('Jus alpukat','Minuman','Alpukat mentega, susu cokelat.',18000,null,12),
  ('Pisang goreng keju','Camilan & penutup','Pisang kepok, keju parut, susu kental manis.',15000,null,20),
  ('Es campur','Camilan & penutup','Cincau, kolang-kaling, alpukat, nangka, sirup merah.',20000,null,21)
) as v(nama,kategori,deskripsi,harga,tag,urutan)
where not exists (select 1 from public.menu);

-- =====================================================================
-- LANGKAH TERAKHIR (jalankan terpisah, setelah membuat akun admin):
-- Authentication > Users > Add user (email + password), lalu:
--
--   insert into public.admins (user_id)
--   select id from auth.users where email = 'email-anda@contoh.com';
-- =====================================================================
