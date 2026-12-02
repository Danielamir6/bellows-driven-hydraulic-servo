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

  // Cover page. Text goes in with textContent, so names show exactly as written.
  function coverPage(c) {
    const cover = el('header', 'cover');
    const logos = document.createElement('div');
    logos.className = 'cover-logos';
    for (const l of c.logos) {
      const img = document.createElement('img');
      img.src = l.src;
      img.alt = l.alt;
      logos.append(img);
    }
    const line = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
    const by = line('p', 'cover-by', 'Prepared by | ');
    by.append(line('strong', '', c.group));

    const table = document.createElement('table');
    table.className = 'cover-table';
    const head = table.createTHead().insertRow();
    for (const h of ['Student name', 'Student ID']) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = h;
      head.append(th);
    }
    const body = table.createTBody();
    for (const s of c.students) {
      const row = body.insertRow();
      const name = row.insertCell();
      name.textContent = s.name;
      name.dir = 'auto'; // right-to-left for Arabic names
      row.insertCell().textContent = s.id;
    }

    cover.append(
      logos,
      line('p', 'cover-university', c.university),
      line('p', 'cover-faculty', c.faculty),
      line('p', 'cover-department', c.department),
      line('p', 'cover-course', c.course),
      line('h1', 'cover-project', c.project),
      line('p', 'cover-topic', c.topic),
      line('p', 'cover-system', c.system),
      line('p', 'cover-label', 'Submitted to'),
      line('p', 'cover-name', c.submittedTo),
      by,
      table,
      line('p', 'cover-year', c.year),
    );
    return cover;
  }

  page.append(coverPage(report.cover), ...report.blocks.map((b) => render[b.type](b)));

  document.getElementById('print').addEventListener('click', () => window.print());
})();
