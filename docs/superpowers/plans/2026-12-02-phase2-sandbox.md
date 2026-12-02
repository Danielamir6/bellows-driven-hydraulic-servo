# Phase 2 Sandbox and Report Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Approval note:** The user approved a summary of this plan and chose native execution (build in session, then one reviewer). The first attempt to save this file failed, so they had not been able to read the full text when they approved.

**Goal:** An offline blueprint-style sandbox of the Figure 2 servo, plus the Phase 2 written work as a printable page and a Word report.

**Architecture:** Classic scripts share two pure files: `params.js` (values, ranges, justifications) and `model.js` (all mathematics). The 3D scene, charts and both reports read them; none repeats a formula or value. Figures are shared files in `assets/`.

**Tech Stack:** HTML, CSS, JavaScript, Three.js 0.147.0 (MIT; has non-module builds that work from `file://`), Node's built-in test runner. Build-only tools (docx writer, browser driver) stay in the scratchpad.

**Spec:** `docs/superpowers/specs/2026-12-02-phase2-sandbox-design.md`

## Global Constraints
- No React, no ES modules, no CDN, no web fonts, no server. Opens by double-click.
- No MATLAB/Simulink files or invented results. Step 6 is a labelled placeholder.
- SI inside `model.js`; display units only at the edges. Unit step = 1 kPa = 1000 Pa.
- a = a and b = b: no sliders for them.
- Signs: x down, spool up, y down are positive. x = A_b p_i/k - y.
- Not a git repository, so there are no commit steps.

## Parameter values

| Symbol | Nominal | Slider range | Basis |
|---|---|---|---|
| A_b | 20 cm² | 5–50 | about 50.5 mm effective bellows diameter |
| k | 20 kN/m | 5–60 | stiff compared with a soft metal bellows (about 1 kN/m) |
| K1 | 0.30 m²/s | 0.05–0.80 | open-centre valve: 2 C_d w √(P_s/ρ) = 0.299 |
| K2 | 7.5e-11 m³/(s·Pa) | 1e-11–2e-10 | open-centre valve: C_d w U/√(ρP_s) = 7.47e-11 |
| A_p | 10 cm² | 5–20 | 40 mm bore, 18 mm double rod: 10.02 cm² |
| m | 50 kg | 10–150 | weight needs 0.49 MPa, 25% of supply |
| f | 1000 N·s/m | 0–5000 | seal and guide friction, linearised |

Valve data: C_d 0.62, ρ 860 kg/m³, P_s 2 MPa, w 5 mm, underlap U 1 mm. Compressibility check: β 1 GPa, total oil volume 5e-5 m³.

Nominal result: ωn = 282.84 rad/s, ζ = 0.50676, overshoot = 15.775%, peak time = 12.884 ms, y_ss = 0.1 mm.
Independent check already run: the compressible-oil model gives 16.83% overshoot (β = 1 GPa) and 17.35% (0.7 GPa). The spring reaction changes y_ss by 0.5%.

## Review Focus
1. ζ ≥ 1 (heavy damping): no overshoot or peak time, so show "none", never NaN. Test in Task 1.
2. ζ = 1 or very close: the step formula must stay finite and continuous. Test in Task 1.
3. f = 0 and slider extremes: every metric finite, response stable. Test in Task 1.
4. Values outside the linear model (initial spool travel above U, or weight above P_s/3): show a warning. Test in Task 1, seen in Task 4.
5. WebGL unavailable or a narrow screen: show a message in place of the 3D view; controls and plots still work, with no sideways scrolling. Checked in Task 4.

---

### Task 1: Parameters and model
**Files:** Create `js/params.js`, `js/model.js`, `tests/model.test.js`

**Interfaces (browser globals, also `module.exports`):**
- `PARAMS`: array of `{key, symbol, name, unit, toSI, value, min, max, step, why}` (display units); `CONSTANTS`; `nominalSI(): {Ab,k,K1,K2,Ap,m,f}`
- `Model.derive(p)` → `{a2,a1,a0,Kdc,K,T,wn,zeta,poles:[{re,im}]}`
- `Model.step(p,t,dP=1000)` → `{y,v,x,pL}`; `Model.metrics(p)` → `{yss,OS,tp,tr,ts,sse}` with `OS = 0` and `tp = null` if ζ ≥ 1
- `Model.freq(p,w,'T'|'G')` → `{magDb,phaseDeg}`; `Model.margins(p)` → `{wc,pm,gm:Infinity,bw,Mr,wr}` with `Mr` and `wr` null when there is no resonant peak
- `Model.stateSpace(p)` → `{A,B,C,D}`; `Model.checks(p)` → `[{ok,label,detail}]`

- [ ] **Step 1: Write failing tests.** Nominal values match the numbers above. `step` agrees with RK4 integration of `stateSpace` to 1e-4 relative error for ζ of about 0.2, 1 and 2. C(jωI−A)⁻¹B + D equals `freq 'T'`. `freq 'T'` equals (A_b/k)·G/(1+G). Measured 2% settling and 10–90% rise on a dense grid match `metrics` to 0.5%. `pL` satisfies m·y″ + f·y′ = A_p·pL. Review Focus 1–4 pass, including every combination of slider extremes.
- [ ] **Step 2:** `node --test tests/*.test.js` → fails, files missing.
- [ ] **Step 3:** Implement. Find settling time from the last crossing of the 2% band, not 4/(ζωn).
- [ ] **Step 4:** `node --test tests/*.test.js` → all pass.

### Task 2: Blueprint 3D scene
**Files:** Create `js/scene.js`, `vendor/three.min.js`, `vendor/OrbitControls.js`, `vendor/LICENSE-three.txt`

**Interfaces:** `createScene(container)` → `{setState({x,y,pL,spoolDir,pi}), setParams(p), setView(name), setLabels(bool), resize(), ok}`. Lengths are in metres; the scene applies the magnification it reports as `magnification`.

- [ ] **Step 1: Build the parts as in Figure 2.** Air pipe into a fixed plate, corrugated bellows that stretch, top lever on a wedge pivot, coil spring that changes length, bottom lever on its pivot, spool with two lands in a cutaway housing (one supply port, two drains), two angled oil passages, cutaway cylinder with piston and double rod, mass block, output arrow. Translucent blue faces and pale edges. Lettered yellow callouts: A bellows, B top lever, C spool valve, D power cylinder, E mass, F spring, G bottom lever.
- [ ] **Step 2: Connect the motion.** Every joint stays attached. Spool up sends supply oil to the upper passage and upper chamber, the lower chamber drains, and y goes down. Arrows reverse when the spool passes centre.
- [ ] **Step 3: Check.** Screenshots at rest, at first motion (x > 0) and at final position (x = 0, y > 0). No part hides the spool, piston or spring; no gaps at the joints; valve lands cover the passages at centre.

### Task 3: Charts
**Files:** Create `js/charts.js`

**Interfaces:** `createStepChart(el)` → `{update(p), setCursor(t)}`; `createBode(el)` → `{update(p, mode)}`

- [ ] **Step 1:** Load the dataviz skill, then build the step plot with labelled axes, final value, 2% band, and peak and settling markers. Show a time cursor matching the animation.
- [ ] **Step 2:** Build magnitude and phase plots on a shared log-frequency axis. Hovering or using arrow keys moves one linked cursor with a readout. Mark bandwidth and resonance for T, or crossover and phase margin for G.
- [ ] **Step 3: Check.** Plotted values at three times and three frequencies match `Model`.

### Task 4: Sandbox page
**Files:** Create `index.html`, `css/style.css`, `js/app.js`

- [ ] **Step 1:** Lay out the 3D view first, then controls, results, step plot and Bode plots. Add sliders with number entry, reset, play/pause/replay, slow-motion control, view buttons, label toggle, T/G switch, live numeric T(s), metrics and model warnings. Show "animation: N× size, M× slower".
- [ ] **Step 2:** Connect one `update()` that refreshes the scene, plots, values and warnings on every input. Rescale the time axis to the response.
- [ ] **Step 3: Check in Chrome from `file://`.** Every slider updates the scene and plots, with no console errors or network requests. Reset restores the nominal values. Check Review Focus 1–5 at 1440 px and 390 px wide, and with keyboard controls and reduced motion.

### Task 5: Figures and printable report
**Files:** Create `assets/schematic.svg`, `assets/block-diagram.svg`, `assets/render.png`, `report.html`, `css/report.css`, `js/report.js`

- [ ] **Step 1:** Draw a schematic matching Figure 2 and a block diagram that keeps the separate parts: p_i → A_b/k → sum (−y) → x → K1 → sum → 1/K2 → ΔP → A_p → 1/(ms+f) → ẏ → 1/s → y. Show the inner feedback A_p·ẏ to the flow sum and unity outer feedback.
- [ ] **Step 2:** Capture `render.png` from the 3D scene. Caption it as a render of the AI-built 3D model.
- [ ] **Step 3:** Write A1, B2, B3, B4 and C5, showing the derivations, the assumptions with their measured sizes, and a labelled placeholder for step 6. Values come from `params.js` and `model.js`. Write equations in MathML, which needs no library.
- [ ] **Step 4: Check.** Reduce the block diagram by hand to the T(s) in the spec. Print to PDF from Chrome and inspect every page for clipping, split equations and readable figures.

### Task 6: Word report
**Files:** Create `Phase2_Report.docx`, `tools/build-docx.js`, `README.md`

- [ ] **Step 1:** Load the docx skill. The build script loads `js/params.js` and `js/model.js`, reuses the Task 5 figures (as PNG) and writes native, editable Word equations. Add cover fields for name, ID and course, left blank for the user.
- [ ] **Step 2: Check.** Export to PDF with Word and inspect every page. Compare each number and equation with `report.html`.
- [ ] **Step 3:** The README says how to open, print, run the tests and rebuild the Word file, and what the user still has to do (step 6 and cover details).

### Task 7: Final check
- [ ] Run `node --test tests/*.test.js`. Go through each Phase 2 item except step 6 and find it in the finished files. Open the folder from a different path with no network and repeat the Task 4 checks.
- [ ] Have one fresh reviewer check the finished work, then fix and re-test what it finds.
