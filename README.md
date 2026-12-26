# Habitato

A complaint platform for gated communities and hostels. Every issue has a public deadline, a named owner,
a history that cannot be quietly edited, and an ending that the person who reported it gets to confirm.

**Status:** Phase 6 of 12. A community can be set up, people can report problems, and staff and managers can fix them, live on every screen. Late work is chased automatically, in the inbox and by push. The building on Home shows every open issue as a lit window, and anyone can check that a history was not changed.

The full specification is in [docs/](docs/). Build rules are in [AGENTS.md](AGENTS.md).

## Run it

You need Node 22.12 or newer, the Supabase CLI and a free Supabase project.

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the settings under "Needed now". Then run `node scripts/make-keys.mjs` for the notification keys.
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

The journeys in `e2e/people.spec.ts` need a database, so they run on GitHub. Pictures of every screen are attached to
each run as `screens`.

GitHub Actions runs all of these, plus Lighthouse and a secret scan, on every push.
