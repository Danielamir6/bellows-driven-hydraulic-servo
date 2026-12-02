/* Shows the shared report content as a web page. */
(function () {
  'use strict';

  const report = buildReport({ PARAMS, CONSTANTS, nominalSI, Model });
  const page = document.getElementById('report');

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.append(...pieces(text));
    return e;
  }
  function pieces(text) {
    return MathText.inline(text).map((part) => {
      if (!part.italic && !part.sub) return part.text;
      const e = document.createElement(part.italic ? 'i' : 'sub');
      e.textContent = part.text;
      return e;
    });
  }

  const render = {
    h1: (b) => el('h2', '', b.text),
    h2: (b) => el('h3', '', b.text),
    p: (b) => el('p', '', b.text),
    list(b) {
      const ol = el('ol');
      ol.append(...b.items.map((t) => el('li', '', t)));
      return ol;
    },
    eq(b) {
      const div = el('div', 'eq');
      div.innerHTML = MathText.toMathML(b.math);
      div.append(el('span', 'eq-no', `(${b.no})`));
      return div;
    },
    fig(b) {
      const f = el('figure');
      const img = document.createElement('img');
      img.src = b.src;
      img.alt = b.alt;
      img.style.width = `${b.scale * 100}%`;
      f.append(img, el('figcaption', '', b.caption));
      return f;
    },
    table(b) {
      const wrap = el('div', 'table-wrap');
      const t = el('table');
      const head = el('thead'), body = el('tbody'), row = el('tr');
      t.append(el('caption', '', b.caption), head, body);
      b.head.forEach((h, i) => {
        const th = el('th', '', h);
        th.scope = 'col';
        th.style.width = `${b.widths[i]}%`;
        row.append(th);
      });
      head.append(row);
      for (const cells of b.rows) {
        const tr = el('tr');
        tr.append(...cells.map((c) => el('td', '', c)));
        body.append(tr);
      }
      wrap.append(t);
      return wrap;
    },
    placeholder(b) {
      const box = el('div', 'placeholder');
      box.append(el('strong', '', b.title), ...b.lines.map((l) => el('p', '', l)));
      return box;
    },
  };

  const header = el('header');
  header.append(el('h1', '', report.title), el('p', 'subtitle', report.subtitle));
  const fields = el('div', 'fields');
  for (const name of report.fields) {
    const label = el('label', '', name);
    const input = document.createElement('input');
    input.type = 'text';
    input.autocomplete = 'off';
    label.append(input);
    fields.append(label);
  }
  header.append(fields);
  page.append(header, ...report.blocks.map((b) => render[b.type](b)));

  document.getElementById('print').addEventListener('click', () => window.print());
})();
