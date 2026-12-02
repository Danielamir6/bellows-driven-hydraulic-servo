/* Mathematical model of the bellows-driven hydraulic servo. Pure functions, SI units only.

   Bellows:    k (x + y) = Ab pi            (massless joint)
   Valve:      q  = K1 x - K2 pL            (linearized about the center)
   Cylinder:   q  = Ap y'                   (incompressible oil)
   Load:       m y'' + f y' = Ap pL
   Positive directions: x down at the bellows (spool up), y down at the output. */
(function (root) {
  'use strict';

  const C = typeof module !== 'undefined' && module.exports
    ? require('./params.js').CONSTANTS
    : root.CONSTANTS;

  const DEG = 180 / Math.PI;
  const db = (v) => 20 * Math.log10(v);

  function derive(p) {
    const a2 = p.m * p.K2;
    const a1 = p.f * p.K2 + p.Ap * p.Ap;
    const a0 = p.Ap * p.K1;
    const wn = Math.sqrt(a0 / a2);
    const zeta = a1 / (2 * Math.sqrt(a2 * a0));
    const sigma = zeta * wn;
    const disc = wn * wn * (zeta - 1) * (zeta + 1);
    const r = Math.sqrt(Math.abs(disc));
    const poles = disc < 0
      ? [{ re: -sigma, im: r }, { re: -sigma, im: -r }]
      // The slow pole is written as a quotient to avoid subtracting nearly equal numbers.
      : [{ re: -(wn * wn) / (sigma + r), im: 0 }, { re: -(sigma + r), im: 0 }];
    return { a2, a1, a0, b0: (p.Ab / p.k) * a0, Kdc: p.Ab / p.k, K: a0 / a1, T: a2 / a1, wn, zeta, sigma, disc, r, poles };
  }

  // e^(-sigma t) times cos/cosh, and times sin/r or sinh/r. Finite through zeta = 1.
  function modes(d, t) {
    const z = d.r * t;
    if (z < 1e-4) {
      const e = Math.exp(-d.sigma * t), s = d.disc < 0 ? -1 : 1;
      return { c: e * (1 + (s * z * z) / 2), s: e * t * (1 + (s * z * z) / 6) };
    }
    if (d.disc < 0) {
      const e = Math.exp(-d.sigma * t);
      return { c: e * Math.cos(z), s: (e * Math.sin(z)) / d.r };
    }
    const slow = Math.exp(d.poles[0].re * t), fast = Math.exp(d.poles[1].re * t);
    return { c: (slow + fast) / 2, s: (slow - fast) / (2 * d.r) };
  }

  // 1 - y/yss
  function error(d, t) {
    const q = modes(d, t);
    return q.c + d.sigma * q.s;
  }

  function step(p, t, dP = C.dP) {
    const d = derive(p);
    const yss = d.Kdc * dP;
    const y = yss * (1 - error(d, t));
    const v = yss * d.wn * d.wn * modes(d, t).s;
    const x = (p.Ab * dP) / p.k - y;
    return { y, v, x, pL: (p.K1 * x - p.Ap * v) / p.K2 };
  }

  // Root of fn on [lo, hi], where fn(lo) > 0 >= fn(hi).
  function bisect(fn, lo, hi) {
    for (let i = 0; i < 200 && hi - lo > 1e-13 * hi; i++) {
      const mid = (lo + hi) / 2;
      if (fn(mid) > 0) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  function metrics(p, dP = C.dP) {
    const d = derive(p);
    const under = d.zeta < 1;
    const half = under ? Math.PI / d.r : Infinity; // time between response extrema

    // Time at which the error first falls to `level`. The error falls steadily until the first peak.
    const firstBelow = (level) => {
      let hi = 1 / d.wn;
      while (hi < half && error(d, hi) > level) hi *= 2;
      return bisect((t) => error(d, t) - level, 0, Math.min(hi, half));
    };

    // Error extrema shrink by a fixed ratio, so find the last one outside the 2% band.
    // The response enters the band for good just after it.
    const band = 0.02;
    const n = under ? Math.floor((Math.log(1 / band) * d.r) / (d.sigma * Math.PI)) : 0;
    const sign = n % 2 === 0 ? 1 : -1;
    const ts = n === 0
      ? firstBelow(band)
      : bisect((t) => sign * error(d, t) - band, n * half, (n + 1) * half);

    const yss = (d.b0 / d.a0) * dP;
    return {
      yss,
      OS: under ? 100 * Math.exp((-Math.PI * d.sigma) / d.r) : 0,
      tp: under ? half : null,
      tr: firstBelow(0.1) - firstBelow(0.9),
      ts,
      sse: (p.Ab * dP) / p.k - yss, // the spool offset x left at the end
    };
  }

  function freq(p, w, which) {
    const d = derive(p);
    if (which === 'G') {
      const u = d.T * w;
      return { magDb: db(d.K / (w * Math.hypot(1, u))), phaseDeg: -90 - Math.atan(u) * DEG };
    }
    const r = w / d.wn, re = 1 - r * r, im = 2 * d.zeta * r;
    return { magDb: db(d.Kdc / Math.hypot(re, im)), phaseDeg: -Math.atan2(im, re) * DEG };
  }

  function margins(p) {
    const d = derive(p);
    const KT = d.K * d.T;
    const wc = d.K * Math.sqrt(2 / (1 + Math.sqrt(1 + 4 * KT * KT)));
    const a = 1 - 2 * d.zeta * d.zeta;
    const h = Math.hypot(a, 1);
    const resonant = a > 0;
    return {
      wc,
      pm: 90 - Math.atan(d.T * wc) * DEG,
      gm: Infinity, // the phase of G never reaches -180 degrees at a finite frequency
      bw: d.wn * Math.sqrt(a >= 0 ? a + h : 1 / (h - a)),
      Mr: resonant ? -db(2 * d.zeta * Math.sqrt(1 - d.zeta * d.zeta)) : null,
      wr: resonant ? d.wn * Math.sqrt(a) : null,
    };
  }

  function stateSpace(p) {
    const d = derive(p);
    return {
      A: [[0, 1], [-d.a0 / d.a2, -d.a1 / d.a2]],
      B: [[0], [d.b0 / d.a2]],
      C: [[1, 0]],
      D: [[0]],
    };
  }

  // How far each modelling assumption is from breaking down.
  function assumptions(p, dP = C.dP) {
    return {
      x0: (p.Ab * dP) / p.k,
      weightPressure: (p.m * C.g) / p.Ap,
      weightOffset: ((p.m * C.g) / p.Ap) * (p.K2 / p.K1), // spool distance below center that holds the weight
      peakPressure: (p.K1 * ((p.Ab * dP) / p.k)) / p.K2,  // load pressure just after the step, its largest value
      springError: (p.k * p.K2) / (p.Ap * p.K1),          // relative change in yss from the spring reaction
    };
  }

  /* Step response when the oil can compress: (V / 4 beta) pL' = K1 x - K2 pL - Ap y'.
     Integrated with RK4 and compared with the incompressible model. Only used as a check.
     Returns the overshoot (%), the largest difference from the ideal response (% of final value),
     and whether this third-order model is stable (Routh). */
  function compressible(p, beta = C.beta) {
    const c = (p.Ap * C.stroke + C.Vdead) / (4 * beta);
    const yss = (p.Ab * C.dP) / p.k;
    const d = derive(p);
    const stable = (p.m * p.K2 + c * p.f) * (p.Ap * p.Ap + p.f * p.K2) > c * p.m * p.Ap * p.K1;
    const rate = (y, v, pL) => [v, (p.Ap * pL - p.f * v) / p.m, (p.K1 * (yss - y) - p.K2 * pL - p.Ap * v) / c];
    const wh = Math.sqrt((p.Ap * p.Ap) / (c * p.m)); // oil-column resonance
    const h = Math.min(1 / (1000 * d.wn), c / p.K2 / 10, 1 / (50 * wh));
    let y = 0, v = 0, pL = 0, peak = 0, worst = 0;
    for (let t = 0; t < 12 / d.wn;) {
      const k1 = rate(y, v, pL);
      const k2 = rate(y + (h / 2) * k1[0], v + (h / 2) * k1[1], pL + (h / 2) * k1[2]);
      const k3 = rate(y + (h / 2) * k2[0], v + (h / 2) * k2[1], pL + (h / 2) * k2[2]);
      const k4 = rate(y + h * k3[0], v + h * k3[1], pL + h * k3[2]);
      y += (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
      v += (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
      pL += (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
      t += h;
      peak = Math.max(peak, y);
      worst = Math.max(worst, Math.abs(y / yss - (1 - error(d, t))));
    }
    return { overshoot: Math.max(0, (peak / yss - 1) * 100), difference: 100 * worst, stable };
  }

  // Each check compares one neglected effect with a stated limit. They do not cover every effect.
  // dP is the input step (Pa). The oil check compares relative responses, so it does not need it.
  function checks(p, dP = C.dP) {
    const s = assumptions(p, dP), oil = compressible(p);
    const MPa = (v) => (v / 1e6).toFixed(2), pct = (v) => Number(v.toPrecision(2));
    return [
      { ok: s.x0 + s.weightOffset <= C.U, label: 'Valve opening',
        detail: `Up to ${((s.x0 + s.weightOffset) * 1e3).toFixed(2)} mm from center, including ${(s.weightOffset * 1e3).toFixed(2)} mm to hold the weight; limit ${(C.U * 1e3).toFixed(1)} mm` },
      { ok: s.weightPressure <= C.Ps / 3, label: 'Load weight',
        detail: `Needs ${MPa(s.weightPressure)} MPa; limit ${MPa(C.Ps / 3)} MPa (a third of supply)` },
      { ok: s.weightPressure + s.peakPressure <= (2 * C.Ps) / 3, label: 'Load pressure',
        detail: `Weight plus peak step pressure: ${MPa(s.weightPressure + s.peakPressure)} MPa; limit ${MPa((2 * C.Ps) / 3)} MPa (two thirds of supply)` },
      { ok: s.springError <= 0.05, label: 'Spring force on piston',
        detail: `Would lower the final value by ${pct(100 * s.springError)}%; limit 5%` },
      { ok: oil.stable && oil.difference <= 3, label: 'Oil compressibility',
        detail: oil.stable
          ? `Changes the response by up to ${pct(oil.difference)}% of the final value; limit 3%`
          : 'With compressible oil this setting would be unstable' },
    ];
  }

  const api = { derive, step, metrics, freq, margins, stateSpace, assumptions, compressible, checks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Model = api;
})(typeof window !== 'undefined' ? window : globalThis);
