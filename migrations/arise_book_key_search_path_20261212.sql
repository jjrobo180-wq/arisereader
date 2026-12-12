-- arise_book_key (one_copy_per_book_20261023.sql) with a fixed search path, so a function of the same name in another
-- schema can never stand in for the built-ins it uses (Supabase's "function search path mutable" warning).
-- It only calls built-ins (normalize, regexp_replace, btrim, lower), which are always found. Applied Dec 12, 2026.
alter function public.arise_book_key(text, text) set search_path = '';
