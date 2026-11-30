# Requirements: plain-language-export

App: `apps/web`, plus `README.md` and `docs/screenshots/`. Feature F20: the words on the confirm form, a visible "PDF exported" status, rulings that are about the goods on the line, and a README that matches the build.

## Status: F20 planned
`design/DESIGN.md` is the source of truth for every visual value. It already carries F20 in section 4 (Confirm form), 5.4 (After export) and 6 (the three F20 items in "Not done if"). This spec holds no hex values. It quotes tokens by name, as `seance-theme` does.

## Assumptions
- The demo is the Form 29 specimen. Its confirm step flags a printed total line whose name repeats the fee (rule `form29_total_repeats_fee` in `packages/notice-extract/src/honesty.ts`).
- Labels are built in `apps/web/lib/assess.ts` (`labelOf`) and shown by `apps/web/components/ConfirmForm.tsx`.
- Rulings are found by `rulingsFor` in `apps/web/lib/tariff.ts`. The draft (`apps/web/lib/draft-builder.ts`) cites `rulings[0]`.
- No engine, extraction, approval-hash or export-endpoint change. No new dependency.

## Terms
- **Flagged field**: a value the confirm form asks the user to confirm.
- **Goods words** of a ruling: the words of its title before ` from <country>` (N362359 is "The tariff classification of an exfoliating cloth from China", so its goods are "exfoliating cloth").
- **Stop words**: common English function words, plus the generic ruling words `tariff`, `classification`, `ruling`, `country`, `origin` and `marking`.
- **Shared goods word**: a goods word of the ruling and a word of the line's description that are equal after lower-casing, dropping stop words and folding plurals (`towels` and `towel` match).
- **Viewport pair**: 1440×900 and 390×844.

## Requirements

### R1. Plain-language confirm form
1. EVERY flagged field's label SHALL say what the value is on the paper, in sentence case. It SHALL NOT be a schema name (`dutyRate`), an uppercase micro label, or a bare abbreviation.
2. FOR a total line whose name repeats the fee (`form29_total_repeats_fee`), the name field SHALL read `Printed total` and its figure field SHALL read `MPF amount`.
3. A fee figure SHALL read `<short fee name> amount`: `MPF amount`, `HMF amount`. A printed total figure SHALL read `<total name> amount`, for example `Total duty amount`.
4. Line fields SHALL read `Duty rate`, `Duty amount`, `Value of the goods`, `Tariff code (HTS)`, `Quantity`, `Unit of quantity` and `Description of the goods`.
5. THE hint `Read from <source>` SHALL be the input's description (`aria-describedby`). It SHALL NOT be part of the input's accessible name.
6. THE submit SHALL be a secondary pill. The screen SHALL keep one near-black pill.
7. Labels SHALL be the same at 1440 and 390, and SHALL keep the confirm form's existing layout, targets (44px) and focus ring.

### R2. Visible export status
1. WHEN `Export PDF` succeeds, THE helper line under the pill SHALL become a `role=status` line `PDF exported · <file name>`. The check mark and the words take `calm-fg` (`seance-calm-fg` in the séance). The file name is mono, `text-muted`.
2. THE status SHALL show under the header pill on desktop and in the sticky bar on phone.
3. THE pill SHALL stay the one near-black pill and SHALL still export again.
4. AN edit that clears the approval SHALL clear the status.
5. A FAILED export SHALL set no status. The toast says so, as before.
6. THE status SHALL NOT be by colour alone: it has the check mark and the words (R9.7 of `haunting-ux`).

### R3. Relevant CROSS rulings only
1. A ruling SHALL be listed in the line panel, or cited in the draft, only when it shares a goods word with the line's description (Terms).
2. WHEN the line has a printed HTS code, a text-search ruling SHALL stay in that code's chapter, as HTS candidates already do.
3. THE order of `rulingsFor` stays: printed subheading, then heading, then full-text search. The relevance check applies to every step.
4. THE line panel and the draft SHALL use the same list. `draft-builder.ts` cites the first ruling of it, and cites none when the list is empty.
5. WHEN the list is empty, THE panel SHALL say no ruling in the index matches these goods.
6. FOR the demo line 1, `Cotton waffle-weave kitchen towels` (HTS 6302.91.00), THE panel and the draft SHALL NOT show N362359 (an exfoliating cloth, tariff 6302.91.0060). A towel ruling in the same heading SHALL be kept.
7. THE check SHALL be code over text. A model SHALL NOT decide relevance.

### R4. README matches the build
1. THE Run it demo path SHALL name the confirm step, the `I approve this exact draft` checkbox, `Export PDF` and the `PDF exported` status.
2. THE README SHALL state the real number of ticked tasks and of open tasks in `.kiro/specs/*/tasks.md`, and SHALL list every spec folder, with the real count of features.
3. EVERY image the README links SHALL exist.
4. THE README SHALL keep its in-sample caveat. No eval or accuracy figure changes.

### R5. README screenshots
1. `docs/screenshots/` SHALL hold `inbox.png`, `notice.png`, `drawer.png`, `exorcise.png` (1440) and `inbox-390.png`, `notice-390.png`, re-shot from the running app.
2. EACH shot SHALL be taken with the viewport set to the page height (`design/DESIGN.md` 3.2 Full height, R11 of `seance-theme`), so the ink cards and the full séance glow show.
3. THE shots SHALL be taken from an emptied store with the three specimens. Each haunted screen SHALL be asserted to be in the séance before it is shot.
4. THE script SHALL write to `test-results/readme/`. Copying to `docs/screenshots/` is done by hand.

### R6. No regressions
1. `bun run test`, `bun run typecheck` and `bun run e2e` SHALL pass. Existing assertions stay unchanged unless a requirement above changes them, and the task says so.
2. THE approval gate SHALL be unchanged: no change to `approval.ts`, the hash or the export endpoint (403 without a valid approval).
3. THE `no-raw-money` test and the provenance guard SHALL keep passing. The export status renders no figure.
4. THE axe scan (WCAG 2.0, 2.1, 2.2 A and AA) SHALL pass with no serious violation on the confirm form and the Exorcise screen, before and after export, at both viewports.
5. THE exported PDF SHALL be unchanged.

## Out of scope
- Translating the notice, or any other language.
- A saved export history, a download list or re-opening the file.
- Changing how HTS candidates are found.
- Ranking rulings by anything beyond the shared goods word.
- Hosting, new copy elsewhere, or new spooky words.

## Open questions
- Whether a ruling whose title has no ` from <country>` part uses its whole title as goods words. Assumed yes.
- Whether the status should show the time. Assumed no: the file name is enough.
