CREATE TABLE public.staff_loyalty_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  discord_name text NOT NULL,
  stamps integer NOT NULL DEFAULT 0 CHECK (stamps BETWEEN 0 AND 10),
  free_redeemed integer NOT NULL DEFAULT 0 CHECK (free_redeemed >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL
);
CREATE UNIQUE INDEX staff_loyalty_cards_name_ci ON public.staff_loyalty_cards (lower(discord_name));
GRANT ALL ON public.staff_loyalty_cards TO service_role;
ALTER TABLE public.staff_loyalty_cards ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.loyalty_stamp(_name text, _by text)
RETURNS public.staff_loyalty_cards LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.staff_loyalty_cards;
BEGIN
  INSERT INTO public.staff_loyalty_cards (discord_name, stamps, updated_by) VALUES (_name, 1, _by)
  ON CONFLICT (lower(discord_name)) DO UPDATE SET stamps = staff_loyalty_cards.stamps + 1, updated_at = now(), updated_by = _by
    WHERE staff_loyalty_cards.stamps < 10
  RETURNING * INTO r;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.loyalty_stamp(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.loyalty_stamp(text, text) TO service_role;