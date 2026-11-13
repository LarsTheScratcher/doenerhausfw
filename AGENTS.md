<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
- Pages are the user's self-contained HTML files in src/content, served raw via server route handlers; why: preserves their scripts/styles exactly.
- Staff logins live in Cloud tables staff_accounts/staff_sessions, accessed only via /api/public/staff (server-side hash check, admin token for changes); why: logins must work on every device.
- Internal reviews, advertising campaigns and support requests use one site_settings key per entry via a session-verified panel endpoint; why: reuse durable storage without exposing private requests or overwriting unrelated concurrent edits.

- Recruitment configuration uses a dedicated site_settings key; public responses omit webhook URLs, submissions require a same-origin form cookie/token, and admin changes verify staff sessions; why: preserve the HTML integration without exposing private destinations.
- Customer reviews reuse recruitment configuration and its session-verified webhook submission endpoint; the public review form is a separate injected HTML fragment so the original page stays self-contained.
- Vouchers use a private Cloud table and a custom staff-session verified endpoint; only admins create/list/cancel, staff check/redeem, and redemption uses a conditional atomic update to prevent double spending. The panel is injected as an HTML fragment to preserve the original staff page.
- Customer loyalty reads require an unguessable per-card bearer code and return only counters through a narrow read-only RPC; why: customers can inspect their progress without exposing names, staff activity, or other cards.
