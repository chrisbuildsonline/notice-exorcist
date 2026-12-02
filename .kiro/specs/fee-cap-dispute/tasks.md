# Tasks: fee-cap-dispute

Written by Claude Code, not Kiro: Kiro's spec run (docs/kiro-runs/29-fee-cap-dispute-spec.txt) wrote requirements.md and design.md, then hit the 15-minute limit before it wrote this file, so the tests and the code were also written by Claude Code, following design.md in a shorter form.

Test tags: `[unit]` Vitest on pure logic · `[integration]` Vitest under Node against the store and the recorded hero · `[e2e]` Playwright · `[manual]` done by hand, no test.

Tasks 1 to 4 are ticked; task 5 is open until the full e2e run.

---

- [x] 1. [unit] The fee basis and the fee paragraph.
  - Test: `apps/web/lib/dispute-route.test.ts`. A fee line's paragraph cites the fee table as kind `fee` with its source text (CBP Dec. 26-14), names the maximum as a `tariff` figure token, and no fee table is cited as `hts`.
  - Code: `feeBasis()` and the fee paragraph in `apps/web/lib/draft-builder.ts`; Citation kinds `fee` and `regulation` in `apps/web/lib/draft.ts`.
  - Covers R1, R5.

- [x] 2. [unit] Where the reply goes.
  - Test: `apps/web/lib/dispute-route.test.ts`. A Form 29 reply is the written response to the Notice of Action by its response date, and for an overcharge names the CBP Form 19 protest under 19 CFR Part 174 within 180 days of liquidation, cited to 19 CFR 174.12. A courier invoice is a billing dispute with the courier and never names Form 19.
  - Code: the route sentence and the protest paragraph in `apps/web/lib/draft-builder.ts`.
  - Covers R6.

- [x] 3. [integration] The landing stake on a fee line.
  - Test: `apps/web/lib/fee-cap-stake.test.tsx`. `specimenStake()` on the recorded hero gives the MPF line (1038.23 stated, 670.86 computed, over) with its fee basis (0.3464%, FY 2027, CBP Dec. 26-14), and the totals 17519.09 and 17151.72, 367.37 apart. `StakeHero` says "The notice bills" and "Recomputed:", one sentence on what was recomputed and that Section 301, Chapter 99, AD/CVD and other additional duties are not checked, the overcharge, and the cap with its CBP decision.
  - Code: `apps/web/lib/inbox.ts`, `apps/web/components/StakeHero.tsx`.
  - Covers R2, R3.

- [x] 4. [unit] The inbox row counts what disagrees.
  - Test: `apps/web/lib/dispute-route.test.ts`. The Form 29 row reads "Rate advance on 4 lines · 1 figure disagrees · Entry …".
  - Code: `summary()` in `apps/web/lib/notice-view.ts`.
  - Covers R4.

- [ ] 5. [manual] Human steps: the specimen and its recordings (done), existing tests that pinned the old hero (done), README, DEVPOST and DESIGN.md (done), the thumbnails, and a full `bun run e2e` (not run in this round).
  - Test: none.
