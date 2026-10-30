-- Speichert bearbeitbare Website-Inhalte (Speisekarte, Adresse, Telefon, Öffnungszeiten).
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- Kein öffentlicher Zugriff: Lesen und Schreiben laufen nur über den Server (Service Role).
alter table public.site_settings enable row level security;
