# Tasks: kiro-run-evidence

Run `bun run test` and `bun run typecheck` after each task. Each task names the test that covers it. Tasks tagged `[manual]` are done by hand and are covered by the file checks in `test/kiro-runs.test.ts`. Never edit a transcript after the command ends. A wrong run is replaced by running the command again.

Test tags: `[unit]` Vitest on files or sources · `[manual]` done by hand, checked by the named test.

- [ ] 1. [unit] Write the test first.
  - Create `test/kiro-runs.test.ts` as in the design. It fails until the files exist.
  - Test: `test/kiro-runs.test.ts` (each of the three transcripts and the index exist and are non-empty; the index names each transcript file and contains `unedited`; `README.md` and `docs/DEVPOST.md` link to `docs/kiro-runs/`; the MCP transcript names `lookup_tariff` and `calculate_duty`; the hook transcript names `vitest` and `packages/duty-engine`). Covers R7.1 to R7.9.
- [ ] 2. [manual] Record the MCP run.
  - Build the index first. From the repo root, run `kiro-cli chat --no-interactive` with `lookup_tariff` and `calculate_duty` trusted and a prompt that asks for one lookup of `6109.10.00.12` and one duty on `1000.00`. Redirect stdout and stderr to `docs/kiro-runs/01-mcp-lookup-and-duty.txt`. Note the date and the exact command for the index.
  - Test: `test/kiro-runs.test.ts` (file exists, is non-empty, and names `lookup_tariff` and `calculate_duty`). Covers R1.1 to R1.7, R4.1, R7.2, R7.6.
- [ ] 3. [manual] Record the spec run.
  - Capture the raw stdout and stderr of the Kiro run that created `.kiro/specs/kiro-run-evidence/` in `docs/kiro-runs/02-spec-run.txt`. Note the date and the exact command for the index.
  - Test: `test/kiro-runs.test.ts` (file exists and is non-empty). Covers R2.1 to R2.3, R4.1, R4.2, R7.2.
- [ ] 4. [manual] Record the hook run.
  - From the repo root, run `bunx vitest run packages/duty-engine > docs/kiro-runs/03-hook-engine-property-tests.txt 2>&1`. Commit the output even if a test fails. Note the date for the index.
  - Test: `test/kiro-runs.test.ts` (file exists, is non-empty, names `vitest` and `packages/duty-engine`). Covers R3.1 to R3.4, R4.1, R7.2, R7.7.
- [ ] 5. [manual] Write the index `docs/kiro-runs/README.md`.
  - One section per transcript: file link, date, exact command in a code block with its redirect, one sentence on what it shows. An opening that says the transcripts are unedited and what that means. A closing line on what the folder does not prove. The `kiro-cli --version` output, if a run printed it.
  - Test: `test/kiro-runs.test.ts` (index exists, is non-empty, names the three file names, contains `unedited`). Covers R5.1 to R5.6, R7.3, R7.4.
- [ ] 6. [unit] Link from `README.md` and `docs/DEVPOST.md`.
  - Add one sentence with a link to `docs/kiro-runs/` in the "Built with Kiro" section of `README.md` and in the "How we used Kiro" section of `docs/DEVPOST.md`. Then run `bun run test`. If `test/writeup.test.ts` reports a changed task count, update the README line it names.
  - Test: `test/kiro-runs.test.ts` (both files link to `docs/kiro-runs/`) and `test/writeup.test.ts` (task count). Covers R6.1 to R6.4, R7.5.
- [ ] 7. [unit] Full run.
  - Run `bun run test` and `bun run typecheck`. Check that `git status` shows only the files named in this spec and that no transcript was modified after its run.
  - Test: `test/kiro-runs.test.ts` and the full `bun run test`. Covers R7.1 to R7.9, R8.1 to R8.3.
