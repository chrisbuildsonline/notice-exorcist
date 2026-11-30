# Requirements: kiro-run-evidence

Files: `docs/kiro-runs/`, `README.md`, `docs/DEVPOST.md`, `test/kiro-runs.test.ts`. Feature F25: prove from the repo that Kiro was used to build it. The proof is a set of committed, unedited transcripts of real `kiro-cli` runs, with an index that gives the date and the exact command of each run.

## Assumptions
- `kiro-cli` is installed on the machine that makes the runs. The runs happen once, by hand, and the transcripts are committed. No test runs `kiro-cli`.
- `.kiro/settings/mcp.json` already registers `tariff-mcp` and keeps `calculate_duty` out of `autoApprove`. F25 does not change that file. A non-interactive run that calls `calculate_duty` must trust that one tool on the command line.
- The hook `engine-property-tests` in `.kiro/hooks/` asks the agent to run `bunx vitest run packages/duty-engine`. F25 runs that command by hand, not through the Kiro hook runner.
- The tariff index is built (`bun run --cwd packages/tariff-data data:build`) before the MCP run.

## Terms
- **Transcript**: the raw stdout and stderr of one command, written to a `.txt` file in `docs/kiro-runs/`.
- **Unedited**: the file is exactly what the command wrote. Nobody trims, reorders, redacts by hand or reformats it, and nobody adds a header to it.
- **Index**: `docs/kiro-runs/README.md`.
- **MCP run**: the `kiro-cli chat` run of R1.
- **Spec run**: the `kiro-cli` run that created this spec (R2).
- **Hook run**: the by-hand run of the hook command (R3).

## Requirements

### R1. The MCP run
1. THE MCP run SHALL be one non-interactive `kiro-cli chat` command, started from the repo root, so that Kiro reads `.kiro/settings/mcp.json`.
2. THE prompt SHALL ask for exactly two tool calls to the `tariff-mcp` server: one `lookup_tariff` call for an HTS code, and one `calculate_duty` call.
3. THE `calculate_duty` call SHALL use an entered value given as a decimal string, and either an `htsCode` or a `rateText`.
4. THE command SHALL trust `calculate_duty` and `lookup_tariff` on the command line, because non-interactive mode cannot ask for approval.
5. THE transcript SHALL show both tool calls, with the tool name and its result.
6. THE transcript SHALL be saved as `docs/kiro-runs/01-mcp-lookup-and-duty.txt`.
7. THE figures in the transcript SHALL come from the tool results. Nobody corrects them by hand (`no-model-math.md`).

### R2. The spec run
1. THE spec run SHALL be the run in which Kiro created `.kiro/specs/kiro-run-evidence/`.
2. ITS transcript SHALL be saved as `docs/kiro-runs/02-spec-run.txt`.
3. THE file SHALL hold the raw stdout and stderr of that run. It SHALL NOT be a summary or a copy written afterwards.

### R3. The hook run
1. THE hook run SHALL execute the command of the hook `engine-property-tests`: `bunx vitest run packages/duty-engine`, from the repo root.
2. THE transcript SHALL hold the full output of that command, including the Vitest summary.
3. THE transcript SHALL be saved as `docs/kiro-runs/03-hook-engine-property-tests.txt`.
4. IF the command fails, THE failing output SHALL be committed as it is. Nobody reruns it until it passes without saying so in the index.

### R4. Capture
1. EACH transcript SHALL be produced by redirecting both streams of the command to the file, for example `command > docs/kiro-runs/NN-name.txt 2>&1`.
2. NO transcript SHALL be edited after the command ends. A wrong run is replaced by a new run of the same command, and the index gives the date of the run that is committed.
3. IF a terminal control sequence is in a transcript, IT SHALL stay in the file.
4. THE transcripts SHALL NOT contain keys, tokens or notice contents. IF a run printed one, THE run is discarded and made again.

### R5. The index
1. `docs/kiro-runs/README.md` SHALL list every transcript in the folder, one entry each, with the file name as a link.
2. EACH entry SHALL give the date of the run and the exact command, in a code block, with the redirect that wrote the file.
3. EACH entry SHALL say in one sentence what the run shows.
4. THE index SHALL say that the transcripts are unedited, and SHALL say what that means (R4).
5. THE index SHALL say that the transcripts show that Kiro was used and what it did in each run. IT SHALL NOT claim more than that.
6. THE index SHALL name the tool versions it knows: the output of `kiro-cli --version`, if the run printed it.

### R6. Links
1. `README.md` SHALL link to `docs/kiro-runs/`, in its "Built with Kiro" section.
2. THE "How we used Kiro" section of `docs/DEVPOST.md` SHALL link to `docs/kiro-runs/`.
3. EACH link SHALL say in a short sentence what the reader finds there.
4. THE README line that counts specs SHALL stay true: `test/writeup.test.ts` recounts tasks, and this spec adds tasks to that count.

### R7. The test
1. `test/kiro-runs.test.ts` SHALL be a Vitest test that reads the repo and runs no command.
2. IT SHALL check that each of the three transcripts exists and is not empty.
3. IT SHALL check that `docs/kiro-runs/README.md` exists and is not empty.
4. IT SHALL check that the index names each transcript file, and contains the word `unedited`.
5. IT SHALL check that `README.md` and `docs/DEVPOST.md` each contain a link to `docs/kiro-runs/`.
6. IT SHALL check that the MCP transcript contains `lookup_tariff` and `calculate_duty`.
7. IT SHALL check that the hook transcript contains `bunx vitest run packages/duty-engine` or the Vitest summary text, so that an empty or wrong file fails.
8. THE test SHALL NOT judge whether a transcript is unedited. That claim rests on R4 and on the index.
9. THE test SHALL NOT use the network.

### R8. Scope
1. F25 SHALL NOT change application code, the duty engine, the hooks or `.kiro/settings/mcp.json`.
2. F25 SHALL NOT add a dependency.
3. THE transcripts SHALL NOT be generated by `bun run test`. They are committed files.
