# Phase 2: bellows-driven hydraulic servo

| Open | What it is |
|---|---|
| `index.html` | Interactive sandbox (part D). Double-click to open it. The **Input** box at the top right sets the air-pressure step (0.5–10 kPa) and shows the output it produces. |
| `report.html` | Written report. Choose **Print or save as PDF** to export it. |
| `Phase2_Report.docx` | The same report in Word, with editable equations. |

Neither page needs an internet connection or a server. Keep the `css`, `js`, `vendor` and `assets` folders next to the HTML files.

To submit the sandbox, zip `index.html`, `report.html` and the `css`, `js`, `vendor` and `assets` folders, and add `Phase2_Report.docx` if needed. Leave out `docs`, `.superpowers`, `tests`, `tools` and `node_modules`. They hold work notes, tests and build tools.

## Still to do
1. **Step 6:** run the MATLAB or Simulink unit-step simulation and add it to the Word report where marked. Use `T(s) = 8000 / (s^2 + 286.667 s + 80000)` in mm/kPa, so a unit step is 1 kPa. Table 3 lists the values to compare it with. `report.html` has no space to add the plot, so submit the Word report if you need step 6 in the same document.
2. Fill in the name, ID, course and instructor fields. Text typed into `report.html` is not saved, so print it before closing the page.
3. Check that the parameter values and assumptions match what your instructor expects.

## Files
- `js/params.js`: parameter values, slider ranges and justifications
- `js/model.js`: all calculations
- `js/scene.js`: 3D model
- `js/charts.js`: step and Bode plots
- `js/app.js`: sandbox controls
- `js/report-content.js`: text for both reports
- `js/math-text.js`: equation formatting for both reports
- `js/report.js`: builds the report web page
- `tools/build-docx.js`: builds the Word report
- `vendor/`: Three.js 0.147.0 (MIT license)

## If you change a parameter value or the report text
The sandbox and `report.html` use the new values when you reload them. These do not update automatically:
- **Word report:** it must be rebuilt. **Rebuilding replaces `Phase2_Report.docx`, including anything you added to it, so save your copy under another name first.**
- **Images:** the render and sandbox screenshots in `assets/` must be captured again.
- **Fixed text:** the numbers written in the `why` explanations in `js/params.js`, and the T(s) above, must be edited by hand. Some tests check the original design values, so they will fail until you update them.

To rebuild the Word report, install [Node.js](https://nodejs.org) and run this in the project folder:

```
npm install --no-save docx@9.16.2 jszip@3.10.2
node tools/build-docx.js
```

To run the tests (no installation needed beyond Node.js):

```
node --test tests/model.test.js tests/report.test.js
```
