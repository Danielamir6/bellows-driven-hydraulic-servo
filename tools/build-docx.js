/* Builds Phase2_Report.docx from the same content as report.html.
   Needs Node.js and the "docx" package. See README.md. */
'use strict';
const fs = require('fs');
const path = require('path');
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, BorderStyle,
  ShadingType, AlignmentType, HeadingLevel, LevelFormat, VerticalAlign, Footer, PageNumber,
} = require('docx');
const JSZip = require('jszip');

const ROOT = path.join(__dirname, '..');
const params = require('../js/params.js');
const Model = require('../js/model.js');
const MathText = require('../js/math-text.js');
const { buildReport } = require('../js/report-content.js');

const report = buildReport({ ...params, Model });
const NAVY = '12336F', SOFT = '475A7D', RULE = 'B9C9E2';
const PAGE_W = 11906, PAGE_H = 16838, MARGIN = 1134;
const TEXT_W = PAGE_W - 2 * MARGIN;             // in twentieths of a point (DXA)
const TEXT_PX = (TEXT_W / 1440) * 96;
const MAX_FIG_PX = 800;                         // leaves room for the caption on the page

const runs = (text, base = {}) => MathText.inline(text).map((p) => new TextRun({
  ...base, text: p.text,
  ...(p.italic || p.sub ? { italics: true, font: 'Cambria' } : {}),
  subScript: Boolean(p.sub),
}));
const para = (text, opts = {}, base = {}) => new Paragraph({ ...opts, children: runs(text, base) });

// Equations are put in as markers, then replaced with native Word equations.
const equations = [];
function marker(math) {
  equations.push(MathText.toOMML(math));
  return new TextRun(`@@EQ${equations.length - 1}@@`);
}

const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noBorders = { top: none, bottom: none, left: none, right: none };
const line = { style: BorderStyle.SINGLE, size: 4, color: RULE };
const lines = { top: line, bottom: line, left: line, right: line };

function grid(widths, rows, opts = {}) {
  return new Table({
    width: { size: TEXT_W, type: WidthType.DXA },
    columnWidths: widths,
    ...opts,
    rows,
  });
}
const split = (percents) => {
  const w = percents.map((p) => Math.round((TEXT_W * p) / 100));
  w[w.length - 1] += TEXT_W - w.reduce((a, b) => a + b, 0);
  return w;
};

function pngSize(file) {
  const b = fs.readFileSync(file);
  return { data: b, w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const render = {
  h1: (b) => [new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(b.text)] })],
  h2: (b) => [new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(b.text)] })],
  // Text that introduces an equation or table stays on the same page as it.
  p: (b, next) => [para(b.text, { spacing: { before: 80, after: 100 }, keepNext: Boolean(next && /eq|table/.test(next.type)) })],
  list: (b) => b.items.map((t) => para(t, { numbering: { reference: 'steps', level: 0 }, spacing: { after: 80 } })),
  eq(b) {
    const widths = split([8, 84, 8]);
    const cell = (i, child, alignment) => new TableCell({
      width: { size: widths[i], type: WidthType.DXA }, borders: noBorders, verticalAlign: VerticalAlign.CENTER,
      margins: { left: 0, right: 0, top: 40, bottom: 40 },
      children: [new Paragraph({ alignment, spacing: { before: 0, after: 0 }, children: child ? [child] : [] })],
    });
    return [grid(widths, [new TableRow({
      cantSplit: true,
      children: [cell(0), cell(1, marker(b.math), AlignmentType.CENTER),
        cell(2, new TextRun({ text: `(${b.no})`, color: SOFT }), AlignmentType.RIGHT)],
    })], { borders: { ...noBorders, insideHorizontal: none, insideVertical: none } })];
  },
  fig(b) {
    const img = pngSize(path.join(ROOT, b.png));
    let w = TEXT_PX * b.scale, h = (w * img.h) / img.w;
    if (h > MAX_FIG_PX) { w *= MAX_FIG_PX / h; h = MAX_FIG_PX; }
    return [
      new Paragraph({
        alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 160, after: 60 },
        children: [new ImageRun({
          type: 'png', data: img.data, transformation: { width: Math.round(w), height: Math.round(h) },
          altText: { name: b.caption.split('.')[0], title: b.caption.split('.')[0], description: b.alt },
        })],
      }),
      para(b.caption, { alignment: AlignmentType.CENTER, spacing: { after: 200 } }, { size: 19, color: SOFT }),
    ];
  },
  table(b) {
    const widths = split(b.widths);
    const row = (cells, head) => new TableRow({
      tableHeader: head, cantSplit: true,
      children: cells.map((c, i) => new TableCell({
        width: { size: widths[i], type: WidthType.DXA }, borders: lines,
        margins: { left: 100, right: 100, top: 60, bottom: 60 },
        ...(head ? { shading: { type: ShadingType.CLEAR, fill: 'E6F0FC', color: 'auto' } } : {}),
        children: [para(c, { spacing: { before: 0, after: 0 } }, head ? { bold: true, color: NAVY, size: 20 } : { size: 20 })],
      })),
    });
    return [
      para(b.caption, { keepNext: true, spacing: { before: 200, after: 80 } }, { size: 19, color: SOFT }),
      grid(widths, [row(b.head, true), ...b.rows.map((r) => row(r, false))]),
      new Paragraph({ spacing: { before: 0, after: 60 }, children: [] }),
    ];
  },
  placeholder(b) {
    const dash = { style: BorderStyle.DASHED, size: 12, color: 'C08A00' };
    return [
      grid([TEXT_W], [new TableRow({
        cantSplit: true,
        children: [new TableCell({
          width: { size: TEXT_W, type: WidthType.DXA },
          borders: { top: dash, bottom: dash, left: dash, right: dash },
          shading: { type: ShadingType.CLEAR, fill: 'FFF8E1', color: 'auto' },
          margins: { left: 200, right: 200, top: 140, bottom: 140 },
          children: [para(b.title, {}, { bold: true }), ...b.lines.map((l) => para(l))],
        })],
      })]),
      new Paragraph({ spacing: { before: 0, after: 60 }, children: [] }),
    ];
  },
};

const fieldWidths = split([18, 82]);
const header = [
  new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(report.title)] }),
  para(report.subtitle, { spacing: { after: 200 } }, { size: 26, color: SOFT }),
  grid(fieldWidths, report.fields.map((name) => new TableRow({
    children: [name, ''].map((t, i) => new TableCell({
      width: { size: fieldWidths[i], type: WidthType.DXA },
      borders: { ...noBorders, bottom: i ? line : none },
      margins: { left: 0, right: 80, top: 60, bottom: 40 },
      children: [para(t, { spacing: { before: 0, after: 0 } }, { color: i ? undefined : SOFT })],
    })),
  }))),
];

const heading = (size, before, after) => ({
  run: { font: 'Calibri', size, bold: true, color: NAVY },
  paragraph: { spacing: { before, after }, keepNext: true },
});

const doc = new Document({
  title: report.title,
  description: report.subtitle,
  creator: '',
  styles: {
    default: {
      document: { run: { font: 'Calibri', size: 22 }, paragraph: { spacing: { after: 120, line: 269 } } },
      title: heading(40, 0, 60),
      heading1: {
        ...heading(32, 360, 140),
        paragraph: {
          spacing: { before: 360, after: 140 }, keepNext: true,
          border: { bottom: { style: BorderStyle.SINGLE, size: 10, color: NAVY, space: 4 } },
        },
      },
      heading2: heading(26, 260, 100),
    },
  },
  numbering: {
    config: [{
      reference: 'steps',
      levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 440, hanging: 440 } } } }],
    }],
  },
  sections: [{
    properties: {
      page: { size: { width: PAGE_W, height: PAGE_H }, margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN } },
    },
    footers: {
      default: new Footer({ children: [new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ children: ['Page ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES], size: 18, color: SOFT })],
      })] }),
    },
    children: [...header, ...report.blocks.flatMap((b, i) => render[b.type](b, report.blocks[i + 1]))],
  }],
});

async function main() {
  const zip = await JSZip.loadAsync(await Packer.toBuffer(doc));
  let xml = await zip.file('word/document.xml').async('string');
  equations.forEach((omml, i) => {
    const run = new RegExp(`<w:r>(?:(?!</w:r>).)*@@EQ${i}@@(?:(?!</w:r>).)*</w:r>`);
    if (!run.test(xml)) throw new Error(`Equation ${i + 1} was not placed`);
    xml = xml.replace(run, () => omml);
  });
  if (xml.includes('@@EQ')) throw new Error('An equation marker was left in the document');
  if (!xml.includes('xmlns:m=')) throw new Error('The Word maths namespace is missing');
  zip.file('word/document.xml', xml);
  for (const name of Object.keys(zip.files)) if (zip.files[name].dir) delete zip.files[name];

  const out = path.join(ROOT, 'Phase2_Report.docx');
  fs.writeFileSync(out, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
  console.log(`Wrote ${out} with ${equations.length} equations`);
}

main().catch((e) => { console.error(e); process.exit(1); });
