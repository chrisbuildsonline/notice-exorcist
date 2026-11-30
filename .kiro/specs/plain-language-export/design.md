# Design: plain-language-export

This file says where F20 lives in the code and how it is tested. It adds no visual value: every value comes from `design/DESIGN.md` (4 Confirm form, 5.4 After export, 6 "Not done if").

## Layout
```
apps/web/
  lib/
    assess.ts            labelOf: plain-language labels
    labels.test.ts       [unit] label table
    confirm.test.ts      labels reach the confirm fields
    tariff.ts            rulingsFor + relevance check
    tariff.test.ts       [unit] relevance, and a check against the built index
    draft-builder.ts     cites rulings[0] of the same list (no change expected)
  components/
    ConfirmForm.tsx      label + aria-describedby hint, secondary submit
    ApprovalCard.tsx     export status line
    ApprovalCard.test.tsx
    LinePanel (rulings)  empty text
e2e/
  plain-language-export.spec.ts   demo Form 29 at 1440 and 390
  readme-shots.spec.ts            screenshots into test-results/readme/
test/writeup.test.ts     README against the specs and the images
README.md                (edited in a task, not by this spec)
docs/screenshots/        copied by hand
```

## Key decisions

### Labels: one table, built where the flag is built
`labelOf` in `assess.ts` already names each flagged field. It keeps that role and returns the plain label. The rule:
- The flagged field's path tells what it is: a line field, a fee figure, a printed total name or figure.
- Line fields map by a fixed table (R1.4).
- A fee figure is `<short fee name> amount`, with the short name taken from the printed fee (`MPF`, `HMF`).
- A printed total figure is `<total name> amount`, using the line's printed name.
- A total line whose name repeats the fee (`form29_total_repeats_fee`) is the case where the name and the figure would otherwise get the same label. Its name field is `Printed total` and its figure is `<fee> amount`.
- A short form a notice prints stays beside a plain name (`Tariff code (HTS)`), never alone.

Labels are sentence case in the data. The form does not uppercase them, so `ConfirmForm.tsx` renders them in the `body` 500 `ink` style, not the `label` micro style. The hint `Read from <source>` is rendered as a `caption` and linked with `aria-describedby`, so the accessible name is the label alone.

Rejected: asking the model for friendly labels. It would break "fixed text, not model text" and no-model-math. Rejected: renaming the schema keys. They are a contract with the fixtures.

### Submit stays secondary
The confirm submit is already the secondary pill. A test fixes that, so the near-black pill on the screen stays the single action of the header or sticky bar.

### Export status
`ApprovalCard` already owns the helper line under `Export PDF` ("Approve the draft to export"). It gains one piece of state, the exported file name, set only after the export request returns 2xx. The file name comes from the response (the `Content-Disposition` name the endpoint already sets), not from a string built in the browser.
- The line is `role=status`: a check mark, `PDF exported`, a separator, and the file name in mono. Check and words take `calm-fg`, the file name `text-muted`. The séance swap of `calm-fg` applies by token, so there is no component branch.
- It is rendered in the same slot as the helper line, so the header pill (desktop) and the sticky bar (phone) both get it without layout work.
- Any event that clears the approval (an edit) also resets the state, in the same handler that already unticks the box.
- A failed export keeps the toast and leaves the state as it was before: no status.
- The pill is unchanged and can export again. A second export replaces the file name.

Rejected: a toast for success. It auto-dismisses after 5s, so the screen would again say nothing. Rejected: a status stored on the server. The text is only about the file the browser just received.

### Relevant rulings
`rulingsFor` returns candidates by subheading, then heading, then full-text search. F20 adds one filter on the result of each step:

1. Take the ruling's title and cut it at ` from <country>` (the last ` from `). What is left are the goods words. If there is no ` from `, use the whole title.
2. Take the words of the line's description.
3. Lower-case both, split on non-letters, drop stop words and the generic ruling words, and fold plurals (`-ies` to `-y`, `-es` after s/x/z/ch/sh, then `-s`).
4. Keep the ruling only if the two sets share a word.

With a printed code, the text-search step only returns rulings in that code's chapter, the same rule as HTS candidates. The three steps keep their order, and the result is deduplicated as today.

The function is pure: it takes the description and the ruling title, so it is tested without the index. `draft-builder.ts` already uses `rulings[0]` of the list the panel shows, so it needs no change unless the tests show otherwise; with an empty list it cites no ruling and the paragraph that cites one is left out, as when the index has none.

The empty panel text is "No ruling in the index matches these goods." It is plain text, not a figure.

The demo case: line 1 `Cotton waffle-weave kitchen towels` shares the subheading 6302.91 with N362359 (`exfoliating cloth`). The goods words `exfoliating` and `cloth` share nothing with `cotton`, `waffle`, `weave`, `kitchen`, `towel`, so it is dropped. A towel ruling in heading 6302 shares `towel` and stays.

Rejected: a model judging relevance (no-model-math; non-deterministic). Rejected: matching on the whole ruling text (long texts share almost any word). Known limit: a title that uses a different word for the same goods (`dishcloth` and `towel`) is dropped. The panel then says nothing matches, which is better than a wrong citation. This is in-sample only.

### README
The README is edited by a task, last, because the counts must be read from the finished specs. `test/writeup.test.ts` does the counting, so the numbers cannot go stale again:
- It reads every `.kiro/specs/*/tasks.md`, counts `- [x]` and `- [ ]` task lines, and checks the README's ticked and open numbers and its feature count against them.
- It checks that every spec folder name appears in the README.
- It extracts every image path linked from the README (`![](...)` and `[](...)` ending in an image extension) and checks the file exists.
- It checks the Run it section names the confirm step, `I approve this exact draft`, `Export PDF` and `PDF exported`.

### Screenshots
`e2e/readme-shots.spec.ts` runs on its own server and store (`e2e/` already starts servers on ports 3210 to 3212):
1. Start from an empty store, load the three specimens, open the notice.
2. For each shot, wait for the page, measure the document height, set the viewport to the page height at width 1440 or 390, assert the screen is in the séance (the canvas resolves `seance-canvas`, as `e2e/seance.spec.ts` checks it), then take a viewport screenshot.
3. Write the six files to `test-results/readme/`.

A viewport screenshot at page height is used because a full-page capture draws fixed layers (canvas glow, mist) in the first viewport only. The spec file is in `bun run e2e`, so it also guards that the screens still render. The copy into `docs/screenshots/` is by hand, so a reviewer looks at the shots before they enter the repo.

### Tests
- `apps/web/lib/labels.test.ts` [unit]: each case in R1 (name, fee figure, printed total figure, line fields), sentence case, no abbreviation alone.
- `apps/web/lib/confirm.test.ts`: the demo Form 29's flagged fields carry those labels, and the hint is a description, not a name part.
- `apps/web/components/ApprovalCard.test.tsx` [unit]: status after a successful export; absent after a failed one; cleared by an edit; the pill is still enabled and unchanged; the file name is mono.
- `apps/web/lib/tariff.test.ts` [unit]: pure relevance cases (plural folding, stop words, no ` from `); the kitchen towels case against N362359; a towel ruling in the same heading is kept; chapter limit for text search; and a check against the built index for the specimen.
- `e2e/plain-language-export.spec.ts` [e2e]: on the demo Form 29 at both viewports: the confirm labels by accessible name, the description, one near-black pill; export, then the `PDF exported · <file name>` status in the header pill area (desktop) and the sticky bar (phone), an edit clears it; the line panel and the draft never show N362359. Axe on the confirm form and the Exorcise screen before and after export.
- `test/writeup.test.ts` [unit]: as above.
- `e2e/readme-shots.spec.ts` [e2e]: as above.

## Not in scope
- Changes to the engine, extraction rules, tariff data, the approval gate, the PDF or the eval figures.
- A status for anything but the export.
- Re-ranking rulings.
