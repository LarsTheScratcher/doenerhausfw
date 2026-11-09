CREATE TABLE public.staff_vouchers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text NOT NULL UNIQUE,
 amount_cents integer NOT NULL CHECK (amount_cents BETWEEN 1 AND 1000000),
 note text NOT NULL DEFAULT '',
 expires_on date,
 status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','redeemed','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(),
 created_by text NOT NULL,
 redeemed_at timestamptz,
 redeemed_by text,
 cancelled_at timestamptz,
 cancelled_by text
);
GRANT ALL ON public.staff_vouchers TO service_role;
ALTER TABLE public.staff_vouchers ENABLE ROW LEVEL SECURITY;
CREATE INDEX staff_vouchers_created_at_idx ON public.staff_vouchers (created_at DESC);
COMMENT ON TABLE public.staff_vouchers IS 'Private vouchers; custom staff-session verified server endpoint only. No direct browser access.';