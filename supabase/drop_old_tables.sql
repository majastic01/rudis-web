-- Jalankan file ini di Supabase SQL Editor HANYA jika ingin mereset tabel lama
-- sebelum menjalankan ulang supabase/schema.sql versi terbaru.
-- PERINGATAN: Semua baris lama pada tabel-tabel berikut akan terhapus.

drop view if exists public.public_room_schedules;

drop table if exists public.audit_logs cascade;
drop table if exists public.student_otp_codes cascade;
drop table if exists public.ktm_custodies cascade;
drop table if exists public.room_time_slots cascade;
drop table if exists public.booking_extensions cascade;
drop table if exists public.bookings cascade;
drop table if exists public.staff_users cascade;
drop table if exists public.students cascade;
drop table if exists public.room_facilities cascade;
drop table if exists public.facilities cascade;
drop table if exists public.rooms cascade;

drop function if exists public.set_updated_at() cascade;
