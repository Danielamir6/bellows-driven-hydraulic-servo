/* Step and Bode charts drawn as SVG. All values come from Model. */
(function (root) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const DB_SHIFT = 20 * Math.log10(CONSTANTS.displayGain); // m/Pa to mm/kPa

  function el(tag, attrs = {}, text) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  const sig = (v, n = 4) => String(Number(v.toPrecision(n)));
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

  function niceStep(range, count) {
    const raw = range / count, mag = 10 ** Math.floor(Math.log10(raw));
    return mag * [1, 2, 5, 10].find((s) => s * mag >= raw * (1 - 1e-9));
  }
  function ticks(lo, hi, step) {
    const out = [];
    for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + step * 1e-9; i++) out.push(i * step);
    return out;
  }

  // Time window that shows the whole transient. The animation uses the same one.
  function timeSpan(p) {
    const raw = Model.metrics(p).ts * 1.5;
    const step = niceStep(raw, 6);
    return Math.ceil(raw / step - 1e-9) * step;
  }

  /* Shared frame: a responsive SVG, a text readout, and a cursor that follows the pointer or arrow keys.
     draw(svg, width) must return {x0, x1, showCursor(u)}, where u runs from 0 to 1 across the plot. */
  function frame(container, { label, hint, keyStep, draw }) {
    container.replaceChildren();
    const readout = document.createElement('p');
    readout.className = 'readout';
    readout.textContent = hint;
    const svg = el('svg', { class: 'chart', tabindex: '0', role: 'img' });
    container.append(readout, svg);

    let layout = null, u = null, width = 0;
    function redraw() {
      width = container.clientWidth;
      if (!width) return;
      svg.replaceChildren();
      svg.setAttribute('aria-label', label());
      layout = draw(svg, width);
      if (u !== null) showAt(u);
    }
    function showAt(value) {
      u = clamp(value, 0, 1);
      readout.textContent = layout.showCursor(u);
    }
    function fromPointer(e) {
      if (!layout) return;
      const px = e.clientX - svg.getBoundingClientRect().left;
      showAt((px - layout.x0) / (layout.x1 - layout.x0));
    }
    svg.addEventListener('pointermove', fromPointer);
    svg.addEventListener('pointerdown', fromPointer);
    svg.addEventListener('keydown', (e) => {
      const now = u === null ? 0.5 : u;
      const next = { ArrowLeft: now - keyStep(), ArrowRight: now + keyStep(), Home: 0, End: 1 }[e.key];
      if (next === undefined || !layout) return;
      e.preventDefault();
      showAt(next);
      svg.setAttribute('aria-label', `${label()} ${readout.textContent}`);
    });
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => { if (container.clientWidth !== width) redraw(); }).observe(container);
    }
    return { redraw };
  }

  function axes(svg, { x0, x1, y0, y1, xs, ys, X, Y, fx, fy, xTitle, yTitle, width }) {
    for (const v of ys) {
      svg.append(el('line', { class: 'grid', x1: x0, x2: x1, y1: Y(v), y2: Y(v) }));
      svg.append(el('text', { class: 'tick', x: x0 - 8, y: Y(v) + 4, 'text-anchor': 'end' }, fy(v)));
    }
    for (const v of xs) {
      svg.append(el('line', { class: 'grid', x1: X(v), x2: X(v), y1: y0, y2: y1 }));
      if (fx) svg.append(el('text', { class: 'tick', x: X(v), y: y1 + 18, 'text-anchor': 'middle' }, fx(v)));
    }
    svg.append(el('rect', { class: 'plot-frame', x: x0, y: y0, width: x1 - x0, height: y1 - y0 }));
    svg.append(el('text', { class: 'axis-title', x: 4, y: y0 - 10 }, yTitle));
    if (xTitle) svg.append(el('text', { class: 'axis-title', x: width - 14, y: y1 + 36, 'text-anchor': 'end' }, xTitle));
  }

  function polyline(svg, pts, cls = 'series') {
    svg.append(el('path', { class: cls, d: pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('') }));
  }
  const dot = (svg, x, y, cls = 'mark') => svg.append(el('circle', { class: cls, cx: x, cy: y, r: 4.5 }));

  // Label kept inside the plot horizontally. With atEnd, the text ends at x.
  function note(svg, x, y, text, x0, x1, atEnd = false) {
    const t = el('text', { class: 'note', x, y }, text);
    svg.append(t);
    const w = t.getComputedTextLength();
    t.setAttribute('x', clamp(atEnd ? x - w : x, x0 + 6, x1 - w - 6));
  }

  // ---------- step response ----------
  function createStepChart(container) {
    let p = null, start = null, dP = CONSTANTS.dP, time = null, X = null, timeLine = null, plot = null;

    const f = frame(container, {
      hint: 'Hover, or focus the plot and use the arrow keys, to read values.',
      keyStep: () => 0.01,
      label: () => {
        const m = Model.metrics(p, dP);
        return `Step response to ${sig(dP / 1e3)} kPa. Final value ${sig(m.yss * 1e3)} mm, overshoot ${sig(m.OS, 3)}%, settling time ${sig(m.ts * 1e3, 3)} ms.`;
      },
      draw(svg, width) {
        const height = 300, x0 = 62, x1 = width - 16, y0 = 30, y1 = height - 46;
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        svg.style.height = `${height}px`;
        const m = Model.metrics(p, dP), tEnd = timeSpan(p) * 1e3, yss = m.yss * 1e3;
        const peakOf = (q) => { const r = Model.metrics(q, dP); return r.yss * 1e3 * (1 + r.OS / 100) * 1.16; };
        // Fit the starting-value curve too, unless that would squash the current one.
        const top = start ? Math.max(peakOf(p), Math.min(peakOf(start), 3 * peakOf(p))) : peakOf(p);
        X = (ms) => x0 + (ms / tEnd) * (x1 - x0);
        const Y = (mm) => y1 - (mm / top) * (y1 - y0);
        const yAt = (ms) => Model.step(p, ms / 1e3, dP).y * 1e3;

        svg.append(el('rect', { class: 'band', x: x0, width: x1 - x0, y: Y(yss * 1.02), height: Y(yss * 0.98) - Y(yss * 1.02) }));
        axes(svg, {
          x0, x1, y0, y1, X, Y, width,
          xs: ticks(0, tEnd, niceStep(tEnd, width < 460 ? 4 : 6)), ys: ticks(0, top, niceStep(top, 5)),
          fx: (v) => sig(v, 3), fy: (v) => sig(v, 3), xTitle: 'Time (ms)', yTitle: 'Output y (mm)',
        });
        svg.append(el('line', { class: 'ref', x1: x0, x2: x1, y1: Y(yss), y2: Y(yss) }));
        timeLine = el('line', { class: 'time-line', y1: y0, y2: y1 });
        svg.append(timeLine);

        const N = 800, pts = [];
        if (start) {
          const old = [];
          for (let i = 0; i <= N; i++) {
            const ms = (tEnd * i) / N, y = Model.step(start, ms / 1e3, dP).y * 1e3;
            if (y > top) break; // off the top of the plot
            old.push([X(ms), Y(y)]);
          }
          polyline(svg, old, 'series start');
          const keys = [['series', 'Current', 190], ['series start', 'Starting values', 108]];
          for (const [cls, text, dx] of keys) {
            polyline(svg, [[x1 - dx - 20, 14], [x1 - dx - 5, 14]], cls);
            svg.append(el('text', { class: 'legend', x: x1 - dx, y: 18 }, text));
          }
        }
        for (let i = 0; i <= N; i++) pts.push([X((tEnd * i) / N), Y(yAt((tEnd * i) / N))]);
        polyline(svg, pts);

        const ts = m.ts * 1e3;
        dot(svg, X(ts), Y(yAt(ts)));
        note(svg, X(ts) + 4, Y(yss * 0.98) + 22, `Settles (2%) at ${sig(ts, 4)} ms`, x0, x1);
        if (m.OS > 0.1 && m.tp * 1e3 < tEnd) {
          const tp = m.tp * 1e3;
          dot(svg, X(tp), Y(yAt(tp)));
          note(svg, X(tp) + 10, Y(yAt(tp)) - 6, `Peak ${sig(yAt(tp))} mm at ${sig(tp)} ms`, x0, x1);
        }
        note(svg, x1, Y(yss * 0.98) + 40, `Final value ${sig(yss)} mm`, x0, x1);

        const line = el('line', { class: 'cursor', y1: y0, y2: y1, visibility: 'hidden' });
        const point = el('circle', { class: 'cursor-dot', r: 4.5, visibility: 'hidden' });
        svg.append(line, point);
        plot = true;
        moveTime();
        return {
          x0, x1,
          showCursor(u) {
            const ms = u * tEnd, y = yAt(ms);
            line.setAttribute('x1', X(ms)); line.setAttribute('x2', X(ms));
            point.setAttribute('cx', X(ms)); point.setAttribute('cy', Y(y));
            for (const e of [line, point]) e.setAttribute('visibility', 'visible');
            return `t = ${sig(ms)} ms   y = ${sig(y)} mm   (${sig((y / yss) * 100, 4)}% of final)`;
          },
        };
      },
    });

    function moveTime() {
      if (!plot) return;
      timeLine.setAttribute('visibility', time === null ? 'hidden' : 'visible');
      if (time !== null) {
        timeLine.setAttribute('x1', X(time * 1e3));
        timeLine.setAttribute('x2', X(time * 1e3));
      }
    }
    return {
      // `startValues` draws a faint comparison curve; pass null to hide it.
      // inputStep is the step size in Pa (1 kPa when left out).
      update(next, startValues, inputStep = CONSTANTS.dP) { p = next; start = startValues; dP = inputStep; f.redraw(); },
      setCursor(t) { time = t; moveTime(); }, // animation time in seconds, or null
    };
  }

  // ---------- Bode ----------
  function bodeRange(p) {
    const d = Model.derive(p);
    const rates = [d.wn, d.K, 1 / d.T, Model.margins(p).wc, ...d.poles.map((q) => Math.hypot(q.re, q.im))];
    return [Math.floor(Math.log10(Math.min(...rates) / 5)), Math.ceil(Math.log10(Math.max(...rates) * 5))];
  }
  const shift = (mode) => (mode === 'T' ? DB_SHIFT : 0);

  function createBode(container) {
    let p = null, mode = 'T';

    const f = frame(container, {
      hint: 'Hover, or focus the plot and use the arrow keys, to read both curves.',
      keyStep: () => { const [a, b] = bodeRange(p); return 1 / (40 * (b - a)); },
      label: () => {
        const g = Model.margins(p);
        return mode === 'T'
          ? `Closed-loop Bode plot. Bandwidth ${sig(g.bw)} rad/s.`
          : `Open-loop Bode plot. Gain crossover ${sig(g.wc)} rad/s, phase margin ${sig(g.pm)} degrees.`;
      },
      draw(svg, width) {
        const x0 = 62, x1 = width - 16;
        const m0 = 30, m1 = 210, p0 = 254, p1 = 404, height = 450;
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        svg.style.height = `${height}px`;
        const [a, b] = bodeRange(p);
        const X = (w) => x0 + ((Math.log10(w) - a) / (b - a)) * (x1 - x0);
        const wAt = (u) => 10 ** (a + u * (b - a));
        const at = (w) => {
          const r = Model.freq(p, w, mode);
          return { mag: r.magDb + shift(mode), phase: r.phaseDeg };
        };

        const N = 600, data = [];
        for (let i = 0; i <= N; i++) { const w = wAt(i / N); data.push({ w, ...at(w) }); }
        const mags = data.map((d) => d.mag);
        const top = Math.ceil((Math.max(...mags) + 4) / 20) * 20, low = Math.floor((Math.min(...mags) - 1) / 20) * 20;
        const YM = (v) => m1 - ((v - low) / (top - low)) * (m1 - m0);
        const pTop = mode === 'T' ? 0 : -90;
        const YP = (v) => p1 - ((v + 180) / (pTop + 180)) * (p1 - p0);

        // Minor log gridlines
        for (let e = a; e < b; e++) {
          for (let i = 2; i < 10; i++) {
            const x = X(i * 10 ** e);
            svg.append(el('line', { class: 'grid minor', x1: x, x2: x, y1: m0, y2: m1 }));
            svg.append(el('line', { class: 'grid minor', x1: x, x2: x, y1: p0, y2: p1 }));
          }
        }
        const decades = ticks(a, b, 1).map((e) => 10 ** e);
        const sup = (v) => String(Math.round(Math.log10(v))).replace(/./g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c] || '⁻');
        axes(svg, {
          x0, x1, y0: m0, y1: m1, X, Y: YM, width, xs: decades,
          ys: ticks(low, top, Math.max(20, niceStep(top - low, 6))), fy: (v) => sig(v),
          yTitle: mode === 'T' ? 'Magnitude of T (dB, mm/kPa)' : 'Magnitude of G (dB)',
        });
        axes(svg, {
          x0, x1, y0: p0, y1: p1, X, Y: YP, width, xs: decades, ys: ticks(-180, pTop, mode === 'T' ? 45 : 15),
          fx: (v) => `10${sup(v)}`, fy: (v) => `${v}°`, xTitle: 'Frequency (rad/s)', yTitle: 'Phase',
        });
        const g = Model.margins(p);
        if (mode === 'G' && low <= 0 && top >= 0) {
          svg.append(el('line', { class: 'ref', x1: x0, x2: x1, y1: YM(0), y2: YM(0) }));
          svg.append(el('line', { class: 'mark-line', x1: X(g.wc), x2: X(g.wc), y1: YP(at(g.wc).phase), y2: YP(-180) }));
        }
        polyline(svg, data.map((d) => [X(d.w), YM(d.mag)]));
        polyline(svg, data.map((d) => [X(d.w), YP(d.phase)]));

        if (mode === 'T') {
          dot(svg, X(g.bw), YM(at(g.bw).mag));
          note(svg, X(g.bw) + 10, YM(at(g.bw).mag) + 2, `Bandwidth ${sig(g.bw)} rad/s`, x0, x1);
          if (g.Mr !== null && g.Mr > 0.05) {
            dot(svg, X(g.wr), YM(at(g.wr).mag));
            note(svg, X(g.wr) + 4, YM(at(g.wr).mag) - 12, `Resonance +${sig(g.Mr, 3)} dB`, x0, x1, true);
          }
        } else {
          dot(svg, X(g.wc), YM(0));
          note(svg, X(g.wc) + 10, YM(0) - 8, `Crossover ${sig(g.wc)} rad/s`, x0, x1);
          dot(svg, X(g.wc), YP(at(g.wc).phase));
          note(svg, X(g.wc) + 10, YP(at(g.wc).phase) - 6, `Phase margin ${sig(g.pm)}°`, x0, x1);
        }

        const lines = [[m0, m1], [p0, p1]].map(([y1a, y2a]) => el('line', { class: 'cursor', y1: y1a, y2: y2a, visibility: 'hidden' }));
        const dots = [0, 1].map(() => el('circle', { class: 'cursor-dot', r: 4.5, visibility: 'hidden' }));
        svg.append(...lines, ...dots);
        return {
          x0, x1,
          showCursor(u) {
            const w = wAt(u), v = at(w), x = X(w);
            for (const l of lines) { l.setAttribute('x1', x); l.setAttribute('x2', x); }
            dots[0].setAttribute('cy', YM(v.mag));
            dots[1].setAttribute('cy', YP(v.phase));
            for (const d of dots) d.setAttribute('cx', x);
            for (const e of [...lines, ...dots]) e.setAttribute('visibility', 'visible');
            return `ω = ${sig(w)} rad/s   ${v.mag.toFixed(2)} dB   ${v.phase.toFixed(2)}°`;
          },
        };
      },
    });

    return { update(next, which) { p = next; mode = which; f.redraw(); } };
  }

  // Rows for the text tables, so plotted values are also available without the charts.
  function stepRows(p, dP = CONSTANTS.dP) {
    const end = timeSpan(p);
    return Array.from({ length: 11 }, (_, i) => {
      const t = (end * i) / 10;
      return [sig(t * 1e3), sig(Model.step(p, t, dP).y * 1e3)];
    });
  }
  function bodeRows(p, mode) {
    const [a, b] = bodeRange(p), rows = [];
    for (let e = a; e <= b; e++) {
      for (const k of e < b ? [1, 3] : [1]) {
        const w = k * 10 ** e, r = Model.freq(p, w, mode);
        rows.push([sig(w), (r.magDb + shift(mode)).toFixed(2), r.phaseDeg.toFixed(2)]);
      }
    }
    return rows;
  }

  root.Charts = { createStepChart, createBode, timeSpan, stepRows, bodeRows, sig };
})(window);
