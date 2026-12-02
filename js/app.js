/* Connects the controls to the 3D model, charts and results. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const { sig } = Charts;
  const nominal = nominalSI();
  // The input step can be changed on the page. The report always uses the 1 kPa unit step.
  const INPUT = {
    key: 'input', symbol: 'Δp_i', name: 'Air pressure step', unit: 'kPa', toSI: 1e3,
    value: CONSTANTS.dP / 1e3, min: 0.5, max: 10, step: 0.5,
  };
  const CONTROLS = [INPUT, ...PARAMS];
  const values = {};                // display units
  for (const q of CONTROLS) values[q.key] = q.value;

  const scene = createScene($('scene'));
  const stepChart = Charts.createStepChart($('step-chart'));
  const bode = Charts.createBode($('bode-chart'));

  let p = null, dP = CONSTANTS.dP, span = 1, peaks = { v: 1, pL: 1 }, slow = 100, mode = 'T';

  // ---------- parameter controls ----------
  function symbolHTML(symbol) {
    const span = document.createElement('span');
    span.className = 'symbol';
    const [base, sub] = symbol.split('_');
    span.append(base);
    if (sub) {
      const s = document.createElement('sub');
      s.textContent = sub;
      span.append(s);
    }
    return span;
  }

  const inputs = {};
  for (const q of CONTROLS) {
    const box = document.createElement('div');
    box.className = 'control';
    const top = document.createElement('div');
    top.className = 'control-top';
    const label = document.createElement('label');
    label.htmlFor = `num-${q.key}`;
    const unit = document.createElement('span');
    unit.className = 'unit';
    unit.textContent = `${q.unit}, ${q.min}–${q.max}`;
    label.append(symbolHTML(q.symbol), q.name, unit);

    const [number, range] = ['number', 'range'].map((type) => {
      const i = document.createElement('input');
      Object.assign(i, { type, min: q.min, max: q.max, step: q.step });
      return i;
    });
    number.id = `num-${q.key}`;
    range.id = `range-${q.key}`;
    number.inputMode = 'decimal';
    range.setAttribute('aria-label', `${q.name} (${q.unit})`);

    range.addEventListener('input', () => setValue(q, Number(range.value)));
    // A typed value is used on Enter or when leaving the box, so the box never
    // shows one value while the plots use another. Out-of-range values are limited.
    number.addEventListener('change', () => {
      const v = number.valueAsNumber;
      setValue(q, Number.isFinite(v) ? Math.min(Math.max(v, q.min), q.max) : values[q.key]);
    });

    top.append(label, number);
    box.append(top, range);
    $(q === INPUT ? 'input-control' : 'controls').append(box);
    inputs[q.key] = { number, range };
  }

  function showValue(q) {
    inputs[q.key].number.value = values[q.key];
    inputs[q.key].range.value = values[q.key];
  }
  function setValue(q, v) {
    values[q.key] = v;
    showValue(q);
    update();
  }

  // ---------- results ----------
  const num = (v) => `<mn>${sig(v, 6)}</mn>`;
  function equationHTML(d) {
    const gain = (d.b0 / d.a2) * CONSTANTS.displayGain;
    return `<math aria-label="T of s equals ${sig(gain, 6)} over s squared plus ${sig(d.a1 / d.a2, 6)} s plus ${sig(d.a0 / d.a2, 6)}">
      <mi>T</mi><mo stretchy="false">(</mo><mi>s</mi><mo stretchy="false">)</mo><mo>=</mo>
      <mfrac><mrow>${num(gain)}</mrow><mrow><msup><mi>s</mi><mn>2</mn></msup><mo>+</mo>${num(d.a1 / d.a2)}<mi>s</mi><mo>+</mo>${num(d.a0 / d.a2)}</mrow></mfrac>
    </math> <span class="unit">mm/kPa</span>`;
  }

  function poleText(d) {
    const [a, b] = d.poles;
    return a.im ? `${sig(a.re)} ± j${sig(a.im)}` : `${sig(a.re)}, ${sig(b.re)}`;
  }

  function renderResults() {
    const d = Model.derive(p), m = Model.metrics(p, dP), g = Model.margins(p);
    const ms = (t) => `${sig(t * 1e3)} ms`;
    const overshoots = m.OS >= 0.01;
    const peak = m.yss * (1 + m.OS / 100);

    const summary = $('io-summary');
    const strong = document.createElement('strong');
    strong.textContent = `${sig(m.yss * 1e3)} mm`;
    summary.replaceChildren(`${sig(dP / 1e3)} kPa input → y settles at `, strong,
      overshoots ? ` (peak ${sig(peak * 1e3)} mm at ${ms(m.tp)})` : ' (no overshoot)');
    const kind = Math.abs(d.zeta - 1) < 1e-3 ? 'critically damped' : d.zeta < 1 ? 'underdamped' : 'overdamped';
    const groups = {
      Transient: [
        ['Rise time (10–90%)', ms(m.tr)],
        ['Peak time', overshoots ? ms(m.tp) : 'none'],
        ['Peak value', overshoots ? `${sig(peak * 1e3)} mm` : 'none'],
        ['Overshoot', overshoots ? `${sig(m.OS)}%` : 'none'],
        ['Settling time (2%)', ms(m.ts)],
      ],
      'Steady state': [
        ['Final value', `${sig(m.yss * 1e3)} mm`],
        ['Error (remaining x)', `${sig(Math.abs(m.sse) < 1e-12 ? 0 : m.sse * 1e3)} mm`],
      ],
      System: [
        ['Natural frequency ωₙ', `${sig(d.wn)} rad/s`],
        ['Damping ratio ζ', sig(d.zeta)],
        ['Type', kind],
        ['Poles (1/s)', poleText(d)],
      ],
      Frequency: [
        ['Bandwidth of T', `${sig(g.bw)} rad/s`],
        ['Resonant peak of T', g.Mr === null ? 'none' : `${sig(g.Mr, 3)} dB`],
        ['Crossover of G', `${sig(g.wc)} rad/s`],
        ['Phase margin', `${sig(g.pm)}°`],
        ['Gain margin', 'infinite'],
      ],
    };
    $('equation').innerHTML = equationHTML(d);
    const list = $('results');
    list.replaceChildren();
    for (const [title, rows] of Object.entries(groups)) {
      const group = document.createElement('div');
      const h = document.createElement('h3');
      h.textContent = title;
      group.append(h);
      for (const [name, value] of rows) {
        const row = document.createElement('div');
        row.className = 'row';
        const dt = document.createElement('dt'), dd = document.createElement('dd');
        dt.textContent = name;
        dd.textContent = value;
        row.append(dt, dd);
        group.append(row);
      }
      list.append(group);
    }
  }

  function renderChecks() {
    $('checks').replaceChildren(...Model.checks(p, dP).map((c) => {
      const li = document.createElement('li');
      li.className = c.ok ? 'ok' : 'bad';
      const icon = document.createElement('span');
      icon.className = 'icon';
      icon.textContent = c.ok ? '✓' : '!';
      icon.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      const strong = document.createElement('strong');
      strong.textContent = c.ok ? c.label : `${c.label}: outside the valid range`;
      text.append(strong, c.detail);
      li.append(icon, text);
      return li;
    }));
  }

  function fillTable(id, rows) {
    $(id).replaceChildren(...rows.map((cells) => {
      const tr = document.createElement('tr');
      for (const c of cells) {
        const td = document.createElement('td');
        td.textContent = c;
        tr.append(td);
      }
      return tr;
    }));
  }

  function renderBode() {
    bode.update(p, mode);
    fillTable('bode-table', Charts.bodeRows(p, mode));
  }

  // ---------- the one update ----------
  function update() {
    p = {};
    for (const q of PARAMS) p[q.key] = values[q.key] * q.toSI;
    dP = values.input * INPUT.toSI;
    const m = Model.metrics(p, dP);
    span = Charts.timeSpan(p);
    const kPa = sig(dP / 1e3);
    $('step-title').textContent = dP === CONSTANTS.dP ? `Unit-step response (${kPa} kPa)` : `Step response (${kPa} kPa)`;

    peaks = { v: 1e-12, pL: 1e-12 };
    for (let i = 0; i <= 400; i++) {
      const s = Model.step(p, (span * i) / 400, dP);
      peaks.v = Math.max(peaks.v, Math.abs(s.v));
      peaks.pL = Math.max(peaks.pL, Math.abs(s.pL));
    }

    scene.setParams(p, nominal, m.yss * (1 + m.OS / 100));
    const changed = PARAMS.some((q) => values[q.key] !== q.value);
    stepChart.update(p, changed ? nominal : null, dP);
    renderBode();
    renderResults();
    renderChecks();
    fillTable('step-table', Charts.stepRows(p, dP));
    updateSpeed();
    draw();
  }

  function updateSpeed() {
    const choice = $('speed').value;
    const raw = 6 / span; // Auto: the response takes about 6 seconds to play
    slow = choice === 'auto' ? Number(raw.toPrecision(1)) : Number(choice);
    const speed = slow >= 1 ? `${sig(slow)}× slower than` : `${sig(1 / slow)}× faster than`;
    $('scale-note').textContent = scene.ok
      ? `Animation: motion is drawn ${sig(scene.magnification)}× larger and plays ${speed} real time. The parts are not drawn to scale.`
      : `The response plays ${speed} real time.`;
  }

  // ---------- animation ----------
  const HOLD_START = 0.8, HOLD_END = 1.4; // seconds shown before the step and after the response
  let playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let u = playing ? 0 : 1;                // position in the response, 0 to 1
  let hold = playing ? HOLD_START : 0;    // time left before the step
  let rest = 0;                           // time spent at the end
  let phase = 0, last = null;

  function draw() {
    const before = hold > 0;
    const t = u * span;
    const s = before ? { x: 0, y: 0, v: 0, pL: 0 } : Model.step(p, t, dP);
    scene.setState({ x: s.x, y: s.y, q: s.v / peaks.v, pL: s.pL / peaks.pL, phase });
    stepChart.setCursor(before ? null : t);
    $('scrub').value = u;
    $('scrub').setAttribute('aria-valuetext', before ? 'before the step' : `${sig(t * 1e3, 3)} milliseconds`);
    $('live-t').textContent = before ? 'before step' : `${(t * 1e3).toFixed(1)} ms`;
    $('live-x').textContent = `${(s.x * 1e3).toFixed(4)} mm`;
    $('live-y').textContent = `${(s.y * 1e3).toFixed(4)} mm`;
    $('live-p').textContent = `${(s.pL / 1e6).toFixed(3)} MPa`;
    return s;
  }

  function setPlaying(on) {
    playing = on;
    $('play').textContent = on ? 'Pause' : 'Play';
  }
  function restart() {
    u = 0; hold = HOLD_START; rest = 0;
    setPlaying(true);
  }

  function loop(now) {
    const dt = last === null ? 0 : Math.min((now - last) / 1000, 0.1);
    last = now;
    if (playing) {
      if (hold > 0) hold = Math.max(0, hold - dt);
      else if (u < 1) u = Math.min(1, u + dt / slow / span);
      else {
        rest += dt;
        if (rest > HOLD_END) { u = 0; hold = HOLD_START; rest = 0; }
      }
      const s = draw();
      phase = (phase + 0.5 * dt * Math.abs(s.v / peaks.v)) % 1;
    }
    scene.render();
    requestAnimationFrame(loop);
  }

  $('play').addEventListener('click', () => {
    if (!playing && u >= 1) restart(); else setPlaying(!playing);
  });
  $('replay').addEventListener('click', restart);
  $('scrub').addEventListener('input', () => {
    setPlaying(false);
    hold = 0; rest = 0;
    u = Number($('scrub').value);
    draw();
  });
  $('speed').addEventListener('change', updateSpeed);
  $('reset').addEventListener('click', () => {
    for (const q of CONTROLS) { values[q.key] = q.value; showValue(q); }
    update();
  });

  // ---------- view controls ----------
  for (const b of document.querySelectorAll('[data-view]')) {
    b.addEventListener('click', () => scene.setView(b.dataset.view));
  }
  $('zoom-in').addEventListener('click', () => scene.zoom(1.2));
  $('zoom-out').addEventListener('click', () => scene.zoom(1 / 1.2));
  $('labels').addEventListener('click', () => {
    const on = $('labels').getAttribute('aria-pressed') !== 'true';
    $('labels').setAttribute('aria-pressed', String(on));
    scene.setLabels(on);
  });
  if (!scene.ok) {
    for (const b of document.querySelectorAll('.model-panel .panel-head button')) b.disabled = true;
  }

  const showPart = (part) => {
    const info = $('part-info');
    info.replaceChildren();
    if (!part) {
      info.textContent = scene.ok ? 'Drag to rotate. Select a letter to highlight that part and see what it does.' : '';
      return;
    }
    const strong = document.createElement('strong');
    strong.textContent = `${part.key}. ${part.name}. `;
    info.append(strong, part.text);
  };
  scene.onSelect(showPart);
  showPart(null);

  for (const b of document.querySelectorAll('[data-mode]')) {
    b.addEventListener('click', () => {
      mode = b.dataset.mode;
      for (const o of document.querySelectorAll('[data-mode]')) o.setAttribute('aria-pressed', String(o === b));
      renderBode();
    });
  }

  for (const q of CONTROLS) showValue(q);
  setPlaying(playing);
  update();
  requestAnimationFrame(loop);
})();
