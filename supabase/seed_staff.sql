-- ============================================================================
-- RUDIS — Seed 3 Akun Staf Awal (perpus1, perpus2, perpus3)
-- Jalankan file ini di Supabase Dashboard -> SQL Editor -> Run
-- Aman dijalankan ulang (tidak menghapus tabel atau data peminjaman).
-- CATATAN KEAMANAN: Sandi awal "perpus123" hanya untuk tahap uji coba;
-- wajib diganti dengan sandi kuat masing-masing petugas sebelum go-live.
-- ============================================================================

insert into public.staff_users (email, full_name, role, password_hash, is_active)
values
  (
    'perpus1@rudis.perpus',
    'Petugas Perpus 1',
    'staff',
    'scrypt$d7823e930714907bd5a6d5e6984471cc$1447d347a001522603a608f768cd1b5e93c855aeb3b46ededf1dc48339717a6d1afb37570e1f7f3268869db7e53c0ee19f1c095c1df869f0354590beda2f9ed4',
    true
  ),
  (
    'perpus2@rudis.perpus',
    'Petugas Perpus 2',
    'staff',
    'scrypt$974497b00153fee15d1cb1e48ae548f3$44a46735b28ef59d43492c51aba0de18a2d655c46c7629c4e616bbe58e9641bca42a8d454d87548e15c6c8aaab3816c43a22e746bfbdbcef4b513818ab8f75c5',
    true
  ),
  (
    'perpus3@rudis.perpus',
    'Admin RUDIS (Majastic)',
    'manager',
    'scrypt$26124508e7e7d454b7a63f87b71ff341$c7058db348e852b689cf920f8858304ae5f6fc310b44e46f8ebd34d7d94a5dc99b57fa7e47cb14a68e352d98c1d9d32d353cf5d3c71fc6cc37deb09e5bafdb88',
    true
  )
on conflict (email) do update
set
  full_name = excluded.full_name,
  role = excluded.role,
  password_hash = excluded.password_hash,
  is_active = excluded.is_active;
