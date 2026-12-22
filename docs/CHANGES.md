# Changes to the documents

The PDFs stay as written. Anything the build does differently is recorded here.

## Phase 0

| Document | Change | Why |
| --- | --- | --- |
| 04, section 6 | Added `public.ping()`, which returns `true` and may be run signed out. `guest_pass_view` is therefore no longer the only function open to signed-out visitors. | `/api/health` must prove the database answered, and no table is readable signed out. |
| 02, section 6 | Scripts use nonces. Styles allow `unsafe-inline`. | Dialogs and motion set inline styles, which nonces cannot cover. |
| 02, section 11 | Only the three public settings are required now. The others are format-checked if present, and become required in the phase that uses them. `GEMINI_API_KEY` stays optional. | Phase 7 requires reporting to work with the key removed. |
| 03, section 3 | Added tokens the brief does not name: `subtle`, `control`, `peacock-active` and dark status chips. | Needed for fields, menus and the dark theme. `tokens.test.ts` checks contrast. |

## Phase 1

| Document | Change | Why |
| --- | --- | --- |
| 04, sections 4 and 6 | Sensitive issues get a random six-digit number. `issue_seq` counts only the others. | A gap in the ordinary numbers would tell everyone that a sensitive report exists (test 9). |
| 04, section 4 | The daily fingerprint also mixes in the date and a secret kept in `private.ledger_salts`. `event_count` leaves sensitive issues out. | Otherwise a change on a quiet day would reveal a sensitive report. Because the salt is secret, only someone with database access can recompute the value. |
| 04, section 4 | In the ledger text, `data` is escaped as well as `note`. | It can contain the same separator. |
| 04, section 5 | Being the assignee opens community and private issues. A sensitive issue always needs a permitted handler. | A handler who loses that duty loses access at once. |
| 04, section 5 | Names of pending, suspended and declined people are visible only to managers, committee and admins. Old notifications disappear with access to their issue. | Section 5 did not say, and this is the safer reading. |
| 04, section 5 | `invites.code_hash` cannot be read by anyone, and nobody but managers and admins sees the rest. | It is never needed outside the database. |
| 04, section 6 | Added `disclosed_name(id)`. It gives an approved name again to the two handlers who opened it. | `decide_disclosure` can only answer the second handler, but both must see the name. |
| 04, section 6 | The reporter of an anonymous report cannot ask to unseal it or decide on it, even as a handler. | They would be judging their own case. |
| 04, section 6 | `redeem_invite` returns its refusals (`INVALID_CODE`, `ALREADY_MEMBER`, `RATE_LIMITED`, `INVALID_INPUT`) as results. | An error would undo the count of tries. Document 02 says the same for gate codes. |
| 02, section 5 | More codes: `INVALID_INPUT`, `INVALID_CODE`, `ALREADY_MEMBER`, `LAST_ADMIN`, `HANDOVER_REFUSED`, `SLUG_TAKEN`. Each needs wording in `src/messages/` when its screen is built. | The documents describe the refusals but do not name them. |
| 04, section 7 | "Managers" in the list of who is told means the admins while a community has no manager. | Otherwise the first reports in a new community would reach nobody. |
| 04, section 7 | `reset_demo` refuses API requests and runs only from the scheduler. | The sample data needs the test clock, and API requests must never move the clock. The "Reset demo" button will queue a request instead. |
| 04, section 10 | The test clock is `private.clock()`. It ignores the setting for every API connection. | The nightly reset needs it in the live project too, so "development only" was not possible. |
| 04, section 10 | The sample communities have no outside contacts. | An admin must enter and check real ones. |
| 02, section 8 | The worker's wake-up, `pg_net` and the Vault values wait for Phase 5. | There is no worker to wake yet. |

### Security advisor

Run on `habitato-dev`, 23 December 2026. No errors. The warnings that remain, and why:

| Warning | Count | Why it stays |
| --- | --- | --- |
| Signed-in users can run a `SECURITY DEFINER` function | 34 | This is the design in document 04: every write goes through a function that checks permission itself. The exact list is fixed by `070_surface.test.sql`, so a new one cannot slip in. |
| Signed-out visitors can run `guest_pass_view` | 1 | A guest has no account. It needs a 256-bit token and never returns the flat or the host. |
| Leaked password protection is off | 1 | Supabase offers it on paid plans only, and this project uses no paid plan. |
| Row security on, no policy (information only) | 7 | Tables in `private`. No policy means nobody can read them, which is the intention. |
