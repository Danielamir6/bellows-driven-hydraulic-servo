'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const params = require('../js/params.js');
const Model = require('../js/model.js');
const MathText = require('../js/math-text.js');
const { buildReport } = require('../js/report-content.js');

const report = buildReport({ ...params, Model });

test('subscripts take one character, so neighbouring symbols stay separate', () => {
  const ml = MathText.toMathML('A_pK_1');
  assert.match(ml, /<msub><mi>A<\/mi><mi>p<\/mi><\/msub><msub><mi>K<\/mi><mn>1<\/mn><\/msub>/);
  const om = MathText.toOMML('A_pK_1');
  assert.equal((om.match(/<m:sSub>/g) || []).length, 2);
});

test('a symbol can have both a subscript and a power', () => {
  assert.match(MathText.toMathML('A_p^2'), /<msubsup><mi>A<\/mi><mi>p<\/mi><mn>2<\/mn><\/msubsup>/);
  assert.match(MathText.toOMML('A_p^2'), /<m:sSubSup>/);
});

test('fractions and matrices render in both formats', () => {
  const node = [{ frac: ['1', 'K_2'] }, { mat: [['0', '1'], ['s', '2']] }];
  assert.match(MathText.toMathML(node), /<mfrac>.*<mtable.*<mtr>.*<mtr>/);
  const om = MathText.toOMML(node);
  assert.match(om, /<m:f>/);
  assert.equal((om.match(/<m:mr>/g) || []).length, 2);
});

test('dotted letters become an italic base letter with an accent', () => {
  assert.match(MathText.toMathML('ẏ'), /<mover accent="true"><mi>y<\/mi><mo>˙<\/mo><\/mover>/);
  assert.match(MathText.toMathML('ÿ'), /<mi>y<\/mi><mo>¨<\/mo>/);
  assert.match(MathText.toOMML('ż_1'), /<m:sSub><m:e><m:acc>.*<\/m:acc><\/m:e><m:sub>/);
});

test('square roots use a real radical in both formats', () => {
  assert.match(MathText.toMathML({ sqrt: 'ρP_s' }), /<msqrt>.*<\/msqrt>/);
  assert.match(MathText.toOMML({ sqrt: 'ρP_s' }), /<m:rad>.*<\/m:rad>/);
  assert.ok(!JSON.stringify(report.blocks.filter((b) => b.type === 'eq')).includes('√'));
});

test('spaces around words in web equations are kept', () => {
  // Browsers trim ordinary spaces at the ends of <mtext>.
  assert.equal(MathText.toMathML({ text: ' so ' }), '<math display="block"><mtext> so </mtext></math>');
});

test('inline text splits into plain, italic and subscript pieces', () => {
  assert.deepEqual(MathText.inline('area $A_b$ is'), [
    { text: 'area ' }, { text: 'A', italic: true }, { text: 'b', sub: true }, { text: ' is' },
  ]);
});

test('report numbers come from the model', () => {
  const all = JSON.stringify(report);
  const d = Model.derive(params.nominalSI());
  for (const v of [d.a1 / d.a2, d.a0 / d.a2, (d.b0 / d.a2) * params.CONSTANTS.displayGain]) {
    assert.ok(all.includes(String(Number(v.toPrecision(6)))), `missing ${v}`);
  }
  // Change a parameter: the old numbers must disappear.
  const changed = buildReport({ ...params, nominalSI: () => ({ ...params.nominalSI(), m: 80 }), Model });
  assert.ok(!JSON.stringify(changed).includes('286.667'));
});

test('report has no broken values, and every figure file exists', () => {
  assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(report)));
  for (const b of report.blocks.filter((x) => x.type === 'fig')) {
    for (const f of [b.src, b.png]) assert.ok(fs.existsSync(path.join(__dirname, '..', f)), f);
    assert.ok(b.alt && b.caption);
  }
});

test('an overdamped design lists both poles and no peak time', () => {
  const heavy = buildReport({ ...params, nominalSI: () => ({ ...params.nominalSI(), Ap: 2e-3, K1: 0.05 }), Model });
  const rows = Object.fromEntries(heavy.blocks.find((b) => /Table 3/.test(b.caption || '')).rows);
  assert.equal(rows['Peak time'], 'none');
  assert.equal(rows.Overshoot, 'none');
  assert.match(rows.Poles, /^−25\.12 and −1062 s⁻¹$/);
});

test('the weight offset is described as below center, with the correct net position', () => {
  const text = JSON.stringify(report);
  assert.match(text, /0\.123 mm below center/);
  assert.match(text, /0\.023 mm below center/);
});

test('the report names the assignment figure and the five sandbox checks', () => {
  assert.match(report.subtitle, /assignment Figure 2/);
  assert.match(JSON.stringify(report), /five checks/);
  assert.equal(Model.checks(params.nominalSI()).length, 5);
});

test('cover page has the course, group and students, without "Phase 2"', () => {
  const c = report.cover;
  assert.equal(c.project, 'Course Project');
  assert.equal(c.course, 'MDPG341 – System Dynamics and Control');
  assert.equal(c.submittedTo, 'Prof. Yasser H. Anis');
  assert.equal(c.group, 'Group 8');
  assert.equal(c.students.length, 5);
  assert.deepEqual(c.students.map((s) => s.id), ['91240480', '91240119', '91240694', '91240281', '91241044']);
  assert.ok(!/phase\s*2/i.test(JSON.stringify(c)));
  assert.deepEqual(c.logos.map((l) => l.src), ['assets/cairo-university-logo.png', 'assets/faculty-logo.png']);
  for (const l of c.logos) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', l.src)), l.src);
    assert.ok(l.alt);
  }
});

test('step 6 is a placeholder with no simulation results', () => {
  const holders = report.blocks.filter((b) => b.type === 'placeholder');
  assert.equal(holders.length, 1);
  assert.match(holders[0].title, /step 6/i);
});
