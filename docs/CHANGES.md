# Changes to the documents

The PDFs stay as written. Anything the build does differently is recorded here.

## Phase 0

| Document | Change | Why |
| --- | --- | --- |
| 04, section 6 | Added `public.ping()`, which returns `true` and may be run signed out. `guest_pass_view` is therefore no longer the only function open to signed-out visitors. | `/api/health` must prove the database answered, and no table is readable signed out. |
| 02, section 6 | Scripts use nonces. Styles allow `unsafe-inline`. | Dialogs and motion set inline styles, which nonces cannot cover. |
| 02, section 11 | Only the three public settings are required now. The others are format-checked if present, and become required in the phase that uses them. `GEMINI_API_KEY` stays optional. | Phase 7 requires reporting to work with the key removed. |
| 03, section 3 | Added tokens the brief does not name: `subtle`, `control`, `peacock-active` and dark status chips. | Needed for fields, menus and the dark theme. `tokens.test.ts` checks contrast. |
