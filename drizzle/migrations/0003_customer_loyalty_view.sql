ALTER TABLE public.staff_loyalty_cards ADD COLUMN view_token text NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', '');
CREATE UNIQUE INDEX staff_loyalty_cards_view_token ON public.staff_loyalty_cards(view_token);
CREATE OR REPLACE FUNCTION public.customer_loyalty_view(_code text)
RETURNS TABLE(stamps integer, free_redeemed integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT c.stamps, c.free_redeemed FROM public.staff_loyalty_cards c WHERE c.view_token = _code AND _code ~ '^[a-f0-9]{32}$' LIMIT 1 $$;
REVOKE ALL ON FUNCTION public.customer_loyalty_view(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.customer_loyalty_view(text) TO anon, authenticated, service_role;