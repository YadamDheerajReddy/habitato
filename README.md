# Habitato

A complaint platform for gated communities and hostels. Every issue has a public deadline, a named owner,
a history that cannot be quietly edited, and an ending that the person who reported it gets to confirm.

**Status:** Phase 0 of 12. The base, design system and tests exist. No feature works yet.

The full specification is in [docs/](docs/). Build rules are in [AGENTS.md](AGENTS.md).

## Run it

You need Node 22.12 or newer, the Supabase CLI and a free Supabase project.

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the three settings under "Needed now".
3. `supabase login`, then `supabase link`, then `supabase db push`
4. `npm run dev`, then open http://localhost:3000/styleguide

## Check it

| Command | Checks |
| --- | --- |
| `npm run typecheck` | Types |
| `npm run lint` | Code rules, including where the secret key may be used |
| `npm run test` | Settings, menus, time text, colour contrast, security policy |
| `npm run test:db` | Database rules (needs Docker) |
| `npm run test:db:quick` | The same rules in memory, without Docker. The two "same moment" tests run only on GitHub |
| `npm run build`, then `npm run test:e2e` | Browser tests at phone, tablet and laptop size, with accessibility |
| `npm run check:bundle` | No secret reached the browser's files |

GitHub Actions runs all of these, plus Lighthouse and a secret scan, on every push.
