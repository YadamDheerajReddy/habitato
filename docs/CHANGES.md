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

## Phase 2

| Document | Change | Why |
| --- | --- | --- |
| 04, section 6 | Added `preview_invite(code)`, limited to 30 looks an hour. It shows the community, role and flat, and a poster's own flats. | Document 05 asks Join to show these before the person agrees, and nobody outside may read them. |
| 04, section 6 | Added `my_places()`: a person's own communities, with name and status. | "You no longer have access to Skyline Meadows" needs the name of a community the person can no longer read. |
| 04, section 6 | Added `set_up_community` and `add_blocks`, which make blocks, floors and flats in one step. `create_community` stays. | A half-made community would be left behind if the second step failed. |
| 04, section 6 | Added `remove_place`. It removes everything inside, or refuses with `PLACE_IN_USE`. | "A place with issues cannot be deleted", said plainly and all at once. |
| 04, section 5 | Added a private bucket, `avatars`. People write only in their own folder; those who share a community can see the photo. | The Me page has a photo, and the documents name no place for it. |
| 04, section 5 | Live updates now include `memberships`, under the same row security. | The waiting page updates itself. |
| 02, section 5 | Two more codes for screens: `PLACE_IN_USE` and `NAME_TAKEN`. | As above. |
| 05, section 1 | Added `/start` (join or set up), `/access/[community]` (waiting, refused, paused, left) and `/auth/callback`. | Section 2 draws these steps without an address. |
| 05, section 3 | The default person for a category is chosen in Settings after the person joins, not on the invitation. | An invitation has no account yet to point at. |
| 05, section 3 | "Asha will lose access now. Their past reports stay." | We do not know anyone's pronouns. |
| 05, section 3 | The three-step introduction for staff waits for the Jobs screen in Phase 4. | It explains buttons that do not exist yet. |
| 05, section 2 | Menu items of later phases open a page that says so. | A dead link would look broken. |

Security advisor after this phase: no errors. The first row above is now 39, for the five functions listed here. Nothing else changed.

## Phase 3

| Document | Change | Why |
| --- | --- | --- |
| 04, section 3 | Photos may be JPEG as well as WebP, in the table and in storage. | iPhones cannot make WebP. Both are redrawn on the phone first, so the location is gone either way. |
| 04, section 6 | Added `start_upload(issue, kind, extension)`. It checks the person, allows 40 an hour, and picks the two addresses that the server then signs. | The secret key never decides who may upload, and never signs an address the browser chose. |
| 04, section 6 | `add_attachment` called twice with the same photo answers with the first copy. | The answer can be lost on the way, like a report's. |
| 04, section 6 | Added `list_issues`, which runs as the person asking, so row security still picks the rows. Sensitive reports are never in it. | One list serves the feed, My issues and Me too, with pages by `(created_at, id)`. |
| 03, Report | One text box. The first sentence becomes the title and the rest the description. | The sketch has one box. AI titles come in Phase 7. |
| 03, Report | Suggestions are chosen already, and say so. Tapping another chip replaces them for good. | It saves two taps, and still never overwrites a choice. |
| 03, Report | Five photos for each report. | The database allows ten on one issue, which leaves room for the people who fix it. |
| 05, section 1 | The issue page answers "does not exist" for a sensitive report, even to a handler. | It opens in the Safe Desk, in Phase 8. |
| 02, section 7 | `SUPABASE_SECRET_KEY` is now required. The app does not build without it. | Photo uploads are signed with it. |

Security advisor after this phase: no errors. The count of functions is now 40, for `start_upload`. `list_issues` is not counted, because it runs with the rights of the person asking.

## Phase 4

| Document | Change | Why |
| --- | --- | --- |
| 04, section 6 | `transition_issue`, `assign_issue` and `set_priority` take one more optional value: the status, person and priority the screen was showing. If any of them has changed since, the answer is `ILLEGAL_TRANSITION`. | Without it, two managers assigning the same issue would both succeed, and the second would undo the first without knowing. The screen then says who changed what (05, section 6). |
| 01, FR-13 | The app refuses "Mark fixed" with neither an after photo nor a reason for having none. The reason is added to the note as "No photo: ...". A photo from before a reopening does not count. | The database asks for a note only. The app's server checks the photo. |
| 03, Reason dialog | Three one-tap notes for "Mark fixed": Repaired, Replaced a part, Cleaned. | Staff may prefer not to type. |
| 03, Manager board | A reopened issue goes back to the New column, with its own label. Paused work comes last. | Someone has to decide about it again. |
| 03, Manager board | Ctrl K works on every page for managers and admins. What is typed goes to a Server Action that only reads. | An address would put names and issue text in logs. |
| 05, Jobs | Work given to a manager or admin is on their Board. Jobs is for staff. | Document 05 gives the Jobs page to staff only. |
| 02, live updates | The connection also closes while the page is hidden, and the page loads again when it is shown. | It keeps the free plan's 200 connections for people who are looking. |

Merging duplicates on the Board stays in Phase 7, and "Tell everyone" in Phase 11, as document 06 says.

## Phase 5

| Document | Change | Why |
| --- | --- | --- |
| 04, section 6 | Added `mark_read`. It takes some notifications, everything about one issue, or all that had arrived by a moment. | The Inbox has "mark as read", and nobody may edit a notification directly. News that arrives while the list is open stays unread. |
| 04, section 5 | Added `save_push`, and took away direct writing to `push_subscriptions`. It accepts only the addresses of Google, Mozilla, Apple and Microsoft push services, keeps the newest ten devices of a person, and moves a shared phone to whoever signed in on it last. | Our server sends requests to these addresses, so an invented one could aim it anywhere. |
| 04, section 7 | The worker gets two more functions: `worker_push_targets` and `worker_drop_push`. The first leaves out what was read, what is a day old, and what the person may no longer open. | The worker may not read tables. Losing access must stop pushes as well. |
| 04, section 7 | `worker_claim_jobs` takes only pushes for now. | Work for Phase 7 is already waiting in the same queue, and would use up its five tries. |
| 02, section 8 | Signing out also stops pushes on that device. | The next person may be someone else. |
| 02, section 11 | The two VAPID keys and `WORKER_SECRET` are now required, and the build checks that the VAPID pair belongs together. `node scripts/make-keys.mjs` makes all three. | A mixed pair builds fine and then every push is refused. |
| 05, section 3 | The reminder about a stay opens that person's details, where Extend and Move out are. | The Inbox shows plain lines, and both actions need a choice first. |
| 05, section 2 | On phones, the committee gets the bell at the top. | Their bottom bar has no Inbox, and they are told about missed deadlines. |
| 05, S-13 | The Inbox shows news from all of a person's communities. The issue code says which one. | Notifications belong to the person, so nothing is missed. |
| 04, section 7 | An issue that closes itself records `after_hours: 72` in its history. | "The history says why" (06, Phase 5). |

The Home Screen app needs a web manifest, so that part of Phase 11 is here already. Working offline is not.

Security advisor after this phase: no errors. The count of functions is now 42, for `mark_read` and `save_push`.

## Phase 6

| Document | Change | Why |
| --- | --- | --- |
| 04, section 6 | `community_pulse` also gives `waiting` (marked as fixed, not agreed yet) and `fixed` (agreed in the last 7 days) for each block. A window stays lit while an issue waits. | Document 01 promises that "the window goes dark only when the resident agrees". The old count let it go dark when staff said so. |
| 03, section 6 | Places outside every block, such as the gate, share one small building called Shared places. | Otherwise the picture would leave their issues out. |
| 03, section 6 | "Windows show how many, not which home" is always on screen, with a key to the two colours, not in a tooltip. | Tooltips do not open on phones, and a newcomer needs the key at once. |
| 03, section 6 | Red windows also have a pale edge. | Ember on Peacock is hard to see, and colour is never the only sign. |
| 04, section 6 | `list_issues` knows the state `lit`, and the community's own id in place of a block means everything outside the blocks. | The list under the building shows what its windows show. |
| 04, section 6 | Added `community_trends` (weeks, categories, overdue list) for Transparency. Private issues are counted, never named. | `community_metrics` holds only totals. |
| 02, section 7 | `/api/ledger/root` gives the last 7 days, not only the latest, with no community name or id. It reads through `ledger_roots`, open to the server only. | A daily copy that was missed is made up the next day. A community finds its own fingerprint by its value. |
| 05, section 8 | The browser also checks that each entry starts with the fingerprint before it. A history is intact only if the server and the browser agree. | Otherwise a removed entry would pass in the browser. |
| 03, Transparency | CSV and print wait for the monthly report in a later phase. | FR-31 is there in document 06. |
| 02, section 8 | Vercel skips a build when only `ledger/` changed. | The daily commit would otherwise publish the same site again every night. |

Someone watching Home sees changes to private issues of others within 5 minutes, not at once: live messages go only to people who may open the issue.
Verify finds a changed, swapped or missing entry in the middle of a history. Entries cut off at the very end pass Verify. They are found only by working out a night's fingerprint again and comparing it with the public copy, which no screen does yet.

Reads that load a page are now tried again after a short failure. An unexpected database answer is logged as a code only. In two of the Phase 6 test runs one call to the database failed for a reason that was not logged then; two full runs since had none.

Security check after Phase 6 (27 December 2026): the migration is on `habitato-dev` and the advisor reports no errors. 43 functions with their own checks are open to signed-in people, one more than before: `community_trends`. `ledger_roots` is open to the server only.
