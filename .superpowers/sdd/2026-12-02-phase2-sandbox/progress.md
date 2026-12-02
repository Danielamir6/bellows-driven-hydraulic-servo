# SDD ledger — plan: docs/superpowers/plans/2026-12-02-phase2-sandbox.md

Setup: Ruling: no worktree, commits or git-based helper scripts — the folder is not a git repository and the user did not ask for one — cost if wrong: no commit history to roll back to.

Pre-flight (producer -> consumer):
- T1 params/model -> T2 scene (setParams), T3 charts (step/freq/metrics/margins), T4 page, T5 report, T6 docx: names match.
- T2 scene.setState({x,y,pL,spoolDir,pi}) <- T1 step {y,v,x,pL}: T4 adds spoolDir = sign(x) and pi. Consistent.
- T5 figures -> T6: shared SVG/PNG files. Consistent.
- Task 1: Ruling: added a third validity check (oil compressibility, oil lag x wn < 0.15) — the K2 slider reaches values where the approved second-order model is inaccurate — cost if wrong: one extra warning line.
- Task 1: complete (no commits; tests: node --test tests/*.test.js -> 15/15; compressibility test proven by disabling the check -> 1 fail, restored)
- Task 2: Ruling: flow arrows follow q = Ap*v, not the sign of the spool position — with a mass load, flow and spool position change sign at different times, so the plan's wording contradicts the model — setState takes q (relative flow) in place of spoolDir — cost if wrong: arrow direction only.
- Task 2: Ruling: mouse-wheel zoom is off and zoom buttons are used instead, so the 3D view does not trap page scrolling — cost if wrong: zooming takes a click.
- Task 2: complete (no commits; screenshots checked at rest, first motion, final position and reversed flow; no page errors)
- Task 3: Ruling: numeric T(s) and its Bode magnitude use mm/kPa — one transfer function then gives both the 1 kPa step in mm and the matching Bode plot — cost if wrong: a fixed 120 dB shift from SI (m/Pa).
- T2 and T3 checks need a page before T4 exists: use throwaway harness pages in the scratchpad.

- Task 3: complete (chart readouts match Model at 3 times and 3 frequencies for both T and G)
- Task 3: Ruling: the step plot also shows the starting-value curve after a change — A_b and k only scale y, so the auto-scaled plot looked unchanged — cost if wrong: one extra faint curve.
- Task 4: complete (browser checks: ALL PASSED at 1440 and 390 px, reduced motion, no WebGL, no console errors or network requests)
- Task 4: Ruling: results sit in a full-width strip below the model, not in the sidebar — the sidebar cut them off — cost if wrong: layout only.
- Tasks 5-6: Ruling: one content file (js/report-content.js) feeds both the HTML and Word reports — stops wording and equations drifting apart — cost if wrong: one extra file.
- Task 5: Ruling: compressible-oil simulation moved into model.js with a test — the report quotes its result — cost if wrong: one extra model function.

- Task 5: complete (block diagram reduced by hand to T(s); report.html printed to PDF, all pages inspected; no sideways scroll at 390 px)
- Task 5: Ruling: sandbox screenshots added to section D as two figures — one tall image was unreadable — cost if wrong: one extra page.
- Task 6: complete (Word opened the file: 17 native equations, 5 pictures, 9 pages; pages inspected; 26/26 tests)
- Task 6: Ruling: US spelling throughout — matches the assignment sheet ("Modeling") — cost if wrong: spelling only.

- Task 7: final check — 26/26 tests; browser checks ALL PASSED on a copy in another folder; final review by a separate agent (Opus): no Critical findings.
- Final: fixed validity panel (load pressure, spring force, weight in valve opening, oil check over the whole response with a stability test) — tests "oil check: ...", "pressure check: ...", "spring check: ...", "valve check includes the weight offset" RED→GREEN; browser check "warning shown for high load pressure".
- Final: Ruling: oil limit is a 3% largest response difference, with a Routh stability test — the 0.15 lag limit missed a 49→60% overshoot case — measured: nominal 1.5%, K1=0.8 4.7%, K2=1e-11 13% — cost if wrong: limit too strict or too loose; the detail line shows the number.
- Final: Ruling: load-pressure limit is two thirds of supply (weight plus peak step pressure) — leaves pressure to accelerate the load — cost if wrong: warnings at a different point.
- Final: fixed weight-offset sign in Table 1 — test "the weight offset is described as below center..." RED→GREEN.
- Final: fixed overdamped Table 3 (both poles, no peak time) — test "an overdamped design lists both poles..." RED→GREEN.
- Final: fixed test claim — new test "the separate blocks of the block diagram reduce to G(s)"; report text narrowed to that.
- Final: fixed typed values applied before Enter — browser check "typed value is not used until Enter..." RED→GREEN (the first version of this check was invalid: triple-click does not select text in a number box).
- Final: fixed open-center explanation (step 1, callout C, C5 leakage 17.9 L/min, 0.6 kW), flow-arrow note, "assignment Figure 2", README zip list, panel renamed "Model checks" with K1/K2 note — browser and report checks RED→GREEN.
- Final: minor (deferred): ζ just below 1 shows overshoot and peak time as "none" although the type is "underdamped" (e.g. ζ = 0.95: 0.0071%, 17.65 ms).
