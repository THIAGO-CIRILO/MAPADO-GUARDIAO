alter table public.perfis add column if not exists whatsapp text
  check (whatsapp ~ '^\+[1-9][0-9]{9,14}$');
