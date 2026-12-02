/* Small math notation shared by the web report (MathML) and the Word report (OMML).
   A node is a string such as "A_pK_1 + s^2", an array of nodes, {frac: [top, bottom]},
   {sqrt: node}, {mat: [[...], ...]} or {text: "plain words"}. Letters may carry dots, as in "ẏ". Subscripts and powers are one character each. */
(function (root) {
  'use strict';

  const TOKEN = /(\p{L})(?:_([\p{L}\d]))?(?:\^(\d))?|(\d[\d.]*)|(\S)/gu;
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function render(node, f) {
    if (Array.isArray(node)) return node.map((n) => render(n, f)).join('');
    if (typeof node === 'string') {
      return [...node.matchAll(TOKEN)].map(([, letter, sub, sup, number, op]) => {
        if (number) return f.number(number);
        if (op) return f.op(op);
        return f.symbol(letter, sub, sup);
      }).join('');
    }
    if (node.frac) return f.frac(...node.frac.map((n) => render(n, f)));
    if (node.sqrt) return f.sqrt(render(node.sqrt, f));
    if (node.mat) return f.matrix(node.mat.map((row) => row.map((n) => render(n, f))));
    return f.text(node.text);
  }

  // Splits "ẏ" into "y" and its dot, so the letter can be italic.
  const splitAccent = (letter) => [...letter.normalize('NFD')];

  // ---------- MathML ----------
  const atom = (c) => (/\d/.test(c) ? `<mn>${c}</mn>` : `<mi>${c}</mi>`);
  const mathml = {
    number: (n) => `<mn>${n}</mn>`,
    op: (o) => (/[()[\]]/.test(o) ? `<mo stretchy="false">${o}</mo>` : `<mo>${esc(o)}</mo>`),
    symbol(l, sub, sup) {
      const [letter, mark] = splitAccent(l);
      const base = mark
        ? `<mover accent="true"><mi>${letter}</mi><mo>${mark === '̈' ? '¨' : '˙'}</mo></mover>`
        : `<mi>${l}</mi>`;
      if (sub && sup) return `<msubsup>${base}${atom(sub)}${atom(sup)}</msubsup>`;
      if (sub) return `<msub>${base}${atom(sub)}</msub>`;
      if (sup) return `<msup>${base}${atom(sup)}</msup>`;
      return base;
    },
    frac: (a, b) => `<mfrac><mrow>${a}</mrow><mrow>${b}</mrow></mfrac>`,
    sqrt: (a) => `<msqrt>${a}</msqrt>`,
    matrix: (rows) => `<mrow><mo>[</mo><mtable displaystyle="true">${rows.map((r) =>
      `<mtr>${r.map((c) => `<mtd><mrow>${c}</mrow></mtd>`).join('')}</mtr>`).join('')}</mtable><mo>]</mo></mrow>`,
    text: (t) => `<mtext>${esc(t).replace(/ /g, ' ')}</mtext>`, // browsers trim ordinary spaces here
  };

  // ---------- OMML (Word) ----------
  const FONT = '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>';
  const run = (t) => `<m:r>${FONT}<m:t xml:space="preserve">${esc(t)}</m:t></m:r>`;
  const omml = {
    number: run,
    op: run,
    symbol(l, sub, sup) {
      const [letter, mark] = splitAccent(l);
      const base = mark ? `<m:acc><m:accPr><m:chr m:val="${mark}"/></m:accPr><m:e>${run(letter)}</m:e></m:acc>` : run(l);
      const e = `<m:e>${base}</m:e>`;
      const lo = sub && `<m:sub>${run(sub)}</m:sub>`, hi = sup && `<m:sup>${run(sup)}</m:sup>`;
      if (sub && sup) return `<m:sSubSup>${e}${lo}${hi}</m:sSubSup>`;
      if (sub) return `<m:sSub>${e}${lo}</m:sSub>`;
      if (sup) return `<m:sSup>${e}${hi}</m:sSup>`;
      return base;
    },
    frac: (a, b) => `<m:f><m:num>${a}</m:num><m:den>${b}</m:den></m:f>`,
    sqrt: (a) => `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${a}</m:e></m:rad>`,
    // rSpRule 1 sets 1.5 line spacing between rows
    matrix: (rows) => '<m:d><m:dPr><m:begChr m:val="["/><m:endChr m:val="]"/></m:dPr><m:e><m:m><m:mPr><m:rSpRule m:val="1"/><m:mcs><m:mc><m:mcPr>'
      + `<m:count m:val="${rows[0].length}"/><m:mcJc m:val="center"/></m:mcPr></m:mc></m:mcs></m:mPr>`
      + rows.map((r) => `<m:mr>${r.map((c) => `<m:e>${c}</m:e>`).join('')}</m:mr>`).join('')
      + '</m:m></m:e></m:d>',
    text: (t) => `<m:r><m:rPr><m:nor/></m:rPr>${FONT}<m:t xml:space="preserve">${esc(t)}</m:t></m:r>`,
  };

  /* Splits running text into pieces. Symbols go between dollar signs: "area $A_b$".
     Letters become italic and the character after "_" becomes a subscript. */
  function inline(text) {
    const out = [];
    text.split('$').forEach((part, i) => {
      if (i % 2 === 0) {
        if (part) out.push({ text: part });
        return;
      }
      for (const [, letter, sub, other] of part.matchAll(/(\p{L})(?:_([\p{L}\d]))?|([^\p{L}]+)/gu)) {
        if (other) { out.push({ text: other }); continue; }
        out.push({ text: letter, italic: true });
        if (sub) out.push({ text: sub, sub: true });
      }
    });
    return out;
  }

  const api = {
    toMathML: (n) => `<math display="block">${render(n, mathml)}</math>`,
    toOMML: (n) => `<m:oMathPara><m:oMath>${render(n, omml)}</m:oMath></m:oMathPara>`,
    inline,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MathText = api;
})(typeof window !== 'undefined' ? window : globalThis);
