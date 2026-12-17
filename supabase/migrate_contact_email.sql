-- ============================================================================
-- RUDIS — Migrasi Ringan Kolom contact_email (Email Aktif Terenkripsi)
-- Jalankan di Supabase Dashboard -> SQL Editor -> Run (aman tanpa menghapus data).
-- ============================================================================

alter table public.students
  add column if not exists contact_email text not null default '';

alter table public.bookings
  add column if not exists contact_email text not null default '';

alter table public.booking_extensions
  add column if not exists contact_email text not null default '';
