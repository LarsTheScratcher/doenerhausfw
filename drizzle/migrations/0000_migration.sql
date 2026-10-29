CREATE TABLE public.staff_accounts (
  username text PRIMARY KEY,
  hash text NOT NULL,
  role text NOT NULL DEFAULT 'staff',
  emp text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.staff_accounts TO service_role;
ALTER TABLE public.staff_accounts ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.staff_sessions (
  token text PRIMARY KEY,
  username text NOT NULL REFERENCES public.staff_accounts(username) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.staff_sessions TO service_role;
ALTER TABLE public.staff_sessions ENABLE ROW LEVEL SECURITY;

INSERT INTO public.staff_accounts (username, hash, role) VALUES
 ('admin','157d1a35c960e58c703f77d47b7c0b149a899dab3045aed7234c248a0533bfce','admin'),
 ('mitarbeiter','ad162c5c9ca0ca9039773715efb3277c00642bfb7ca313851580805da58d69ca','staff');