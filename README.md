# Phase 2: bellows-driven hydraulic servo

| Open | What it is |
|---|---|
| `index.html` | Interactive sandbox (part D). Double-click to open it. The **Input** box at the top right sets the air-pressure step (0.5–10 kPa) and shows the output it produces. |
| `report.html` | Shows the group's submitted report, `MDPG341_Phase2_Submission_Group 8.pdf`, with buttons to open it in a new tab or download it. Keep the PDF next to `report.html` with the same name. |
| `Phase2_Report.docx` | An earlier draft report generated from the sandbox model. It is not shown on the website. |

Neither page needs an internet connection or a server. Keep the `css`, `js`, `vendor` and `assets` folders next to the HTML files.

To submit the sandbox, zip `index.html`, `report.html`, `MDPG341_Phase2_Submission_Group 8.pdf` and the `css`, `js`, `vendor` and `assets` folders. Leave out `docs`, `.superpowers`, `tests`, `tools` and `node_modules`. They hold work notes, tests and build tools.

## Updating the report
To update the website report, save the new PDF over `MDPG341_Phase2_Submission_Group 8.pdf` with exactly the same name, then reload `report.html`.

## Files
- `js/params.js`: parameter values, slider ranges and justifications
- `js/model.js`: all calculations
- `js/scene.js`: 3D model
- `js/charts.js`: step and Bode plots
- `js/app.js`: sandbox controls
- `js/report-content.js` and `js/math-text.js`: text and equations for the draft Word report
- `js/report.js`: the earlier generated report page; `report.html` no longer uses it
- `tools/build-docx.js`: builds the draft Word report
- `vendor/`: Three.js 0.147.0 (MIT license)

## If you change a parameter value
The sandbox uses the new values when you reload it. These do not update automatically:
- **Your submitted PDF:** update its numbers yourself.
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
