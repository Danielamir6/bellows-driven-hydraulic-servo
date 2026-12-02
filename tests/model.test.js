'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { PARAMS, nominalSI } = require('../js/params.js');
const Model = require('../js/model.js');

const close = (actual, expected, rel, msg) => {
  const tol = Math.max(Math.abs(expected) * rel, 1e-15);
  assert.ok(Math.abs(actual - expected) <= tol, `${msg || ''} got ${actual}, expected ${expected} (tol ${tol})`);
};

// Same plant, but K2 is chosen to give the requested damping ratio with f = 0:
// zeta = Ap^2 / (2 sqrt(m K2 Ap K1))
function withZeta(z) {
  const p = { ...nominalSI(), f: 0 };
  p.K2 = p.Ap ** 3 / (4 * z * z * p.m * p.K1);
  return p;
}

// Integrates x' = A x + B u without using Model.step.
function rk4(p, tEnd, n, u) {
  const { A, B } = Model.stateSpace(p);
  const h = tEnd / n;
  const d = (s) => [0, 1].map((i) => A[i][0] * s[0] + A[i][1] * s[1] + B[i][0] * u);
  const add = (a, b, c) => a.map((v, i) => v + c * b[i]);
  let s = [0, 0];
  const out = [s];
  for (let i = 0; i < n; i++) {
    const k1 = d(s), k2 = d(add(s, k1, h / 2)), k3 = d(add(s, k2, h / 2)), k4 = d(add(s, k3, h));
    s = s.map((v, j) => v + (h / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
    out.push(s);
  }
  return out;
}

function extremes() {
  let combos = [{}];
  for (const q of PARAMS) {
    combos = combos.flatMap((c) => [
      { ...c, [q.key]: q.min * q.toSI },
      { ...c, [q.key]: q.max * q.toSI },
    ]);
  }
  return combos;
}

test('nominal values match the design numbers', () => {
  const p = nominalSI();
  const d = Model.derive(p);
  close(d.wn, 282.8427, 1e-5);
  close(d.zeta, 0.50676, 1e-5);
  close(d.Kdc, 1e-7, 1e-9);
  const m = Model.metrics(p);
  close(m.OS, 15.7754, 1e-5);
  close(m.tp, 12.8841e-3, 1e-5);
  close(m.yss, 1e-4, 1e-9);
  close(m.sse, 0, 1e-9);
});

test('valve coefficients follow from the open-centre valve data', () => {
  const { CONSTANTS: c } = require('../js/params.js');
  const p = nominalSI();
  close(2 * c.Cd * c.w * Math.sqrt(c.Ps / c.rho), p.K1, 0.01);
  close((c.Cd * c.w * c.U) / Math.sqrt(c.rho * c.Ps), p.K2, 0.01);
});

for (const z of [0.2, 1, 2]) {
  test(`step matches RK4 integration of the state-space model, zeta=${z}`, () => {
    const p = withZeta(z);
    const d = Model.derive(p);
    close(d.zeta, z, 1e-9);
    const tEnd = 12 / d.wn, n = 4000;
    const sim = rk4(p, tEnd, n, 1000);
    for (let i = 200; i <= n; i += 200) {
      const s = Model.step(p, (i * tEnd) / n);
      assert.ok(Math.abs(s.y - sim[i][0]) < 1e-4 * d.Kdc * 1000, `y at ${i}`);
      assert.ok(Math.abs(s.v - sim[i][1]) < 1e-4 * d.Kdc * 1000 * d.wn, `v at ${i}`);
    }
  });
}

test('step starts from rest and follows the bellows force balance', () => {
  const p = nominalSI();
  const s0 = Model.step(p, 0);
  close(s0.y, 0, 0); close(s0.v, 0, 0);
  close(s0.x, (p.Ab * 1000) / p.k, 1e-9);
  for (const t of [0.001, 0.005, 0.02]) {
    const s = Model.step(p, t);
    close(p.k * (s.x + s.y), p.Ab * 1000, 1e-9, 'bellows force');
  }
});

test('load pressure satisfies both the load and valve equations', () => {
  for (const z of [0.3, 1, 1.8]) {
    const p = { ...withZeta(z), f: 700 };
    for (const t of [0.002, 0.006, 0.015]) {
      const h = 1e-7;
      const s = Model.step(p, t);
      const acc = (Model.step(p, t + h).v - Model.step(p, t - h).v) / (2 * h);
      assert.ok(Math.abs(p.m * acc + p.f * s.v - p.Ap * s.pL) < 1e-3 * p.Ap * 1e5, 'load');
      assert.ok(Math.abs(p.K1 * s.x - p.K2 * s.pL - p.Ap * s.v) < 1e-9 * p.K1, 'valve');
    }
  }
});

test('the separate blocks of the block diagram reduce to G(s)', () => {
  // Complex arithmetic on the blocks in Figure 3, without using derive()
  const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const div = (a, b) => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  for (const p of [nominalSI(), withZeta(0.2), { ...withZeta(2), f: 3000 }]) {
    for (const w of [3, 80, 400, 5000]) {
      const s = [0, w];
      const forward = div([p.Ap / p.K2, 0], [p.f, p.m * w]);                  // (1/K2) Ap / (ms + f)
      const inner = div(forward, [1 + mul(forward, [p.Ap, 0])[0], mul(forward, [p.Ap, 0])[1]]);
      const g = div(mul([p.K1, 0], inner), s);                                  // K1 ... 1/s
      const G = Model.freq(p, w, 'G');
      close(20 * Math.log10(Math.hypot(...g)), G.magDb, 1e-9, 'magnitude');
      close((Math.atan2(g[1], g[0]) * 180) / Math.PI, G.phaseDeg, 1e-9, 'phase');
    }
  }
});

test('transfer function, state space and block reduction agree', () => {
  for (const p of [nominalSI(), withZeta(0.2), withZeta(2)]) {
    const { A, B, C, D } = Model.stateSpace(p);
    const { wn } = Model.derive(p);
    for (const r of [0.01, 0.3, 1, 3, 50]) {
      const w = r * wn;
      // C (jwI - A)^-1 B + D for a 2x2 companion form with C = [1 0]
      const re = -w * w - A[1][0], im = -A[1][1] * w;
      const den = re * re + im * im;
      const H = [(B[1][0] * re) / den, (-B[1][0] * im) / den];
      assert.deepEqual(C, [[1, 0]]); assert.deepEqual(D, [[0]]); assert.equal(A[0][1], 1);
      const T = Model.freq(p, w, 'T');
      close(T.magDb, 20 * Math.log10(Math.hypot(...H)), 1e-9, 'mag');
      close(T.phaseDeg, (Math.atan2(H[1], H[0]) * 180) / Math.PI, 1e-9, 'phase');
      // (Ab/k) G / (1 + G)
      const G = Model.freq(p, w, 'G');
      const g = 10 ** (G.magDb / 20), a = (G.phaseDeg * Math.PI) / 180;
      const gr = g * Math.cos(a), gi = g * Math.sin(a);
      const cl = ((p.Ab / p.k) * g) / Math.hypot(1 + gr, gi);
      close(20 * Math.log10(cl), T.magDb, 1e-9, 'closed loop');
    }
  }
});

test('rise and settling times match a dense-grid measurement', () => {
  for (const p of [nominalSI(), withZeta(0.2), withZeta(0.78), withZeta(1), withZeta(2)]) {
    const m = Model.metrics(p);
    const { wn } = Model.derive(p);
    const tEnd = 40 / wn, n = 200000;
    let t10 = null, t90 = null, last = 0;
    for (let i = 0; i <= n; i++) {
      const t = (i * tEnd) / n;
      const y = Model.step(p, t).y / m.yss;
      if (t10 === null && y >= 0.1) t10 = t;
      if (t90 === null && y >= 0.9) t90 = t;
      if (Math.abs(y - 1) > 0.02) last = t;
    }
    close(m.tr, t90 - t10, 5e-3, 'rise');
    close(m.ts, last, 5e-3, 'settling');
  }
});

test('margins match their definitions', () => {
  for (const p of [nominalSI(), withZeta(0.2), withZeta(2)]) {
    const g = Model.margins(p);
    const at = Model.freq(p, g.wc, 'G');
    assert.ok(Math.abs(at.magDb) < 1e-6, 'crossover at 0 dB');
    close(g.pm, 180 + at.phaseDeg, 1e-6);
    assert.equal(g.gm, Infinity);
    const dc = 20 * Math.log10(Model.derive(p).Kdc);
    assert.ok(Math.abs(Model.freq(p, g.bw, 'T').magDb - (dc - 10 * Math.log10(2))) < 1e-6, 'bandwidth');
    if (g.wr !== null) {
      const pk = Model.freq(p, g.wr, 'T').magDb;
      assert.ok(pk > Model.freq(p, g.wr * 1.01, 'T').magDb && pk > Model.freq(p, g.wr * 0.99, 'T').magDb);
      close(g.Mr, pk - dc, 1e-6);
    }
  }
  assert.equal(Model.margins(withZeta(0.8)).Mr, null);
  assert.equal(Model.margins(withZeta(0.8)).wr, null);
});

test('Review Focus 1: no overshoot or peak time when zeta >= 1', () => {
  for (const z of [1.2, 2, 8]) {
    const m = Model.metrics(withZeta(z));
    assert.equal(m.OS, 0);
    assert.equal(m.tp, null);
    for (const k of ['yss', 'tr', 'ts', 'sse']) assert.ok(Number.isFinite(m[k]), k);
  }
});

test('Review Focus 2: response is finite and continuous around zeta = 1', () => {
  const ref = withZeta(1);
  const t = 2 / Model.derive(ref).wn;
  const y1 = Model.step(ref, t).y;
  for (const eps of [1e-3, 1e-5, 1e-7, 1e-9, 1e-12]) {
    for (const z of [1 - eps, 1 + eps]) {
      const s = Model.step(withZeta(z), t);
      assert.ok(Number.isFinite(s.y) && Number.isFinite(s.v));
      close(s.y, y1, 5 * eps + 1e-7, `zeta=${z}`);
      const m = Model.metrics(withZeta(z));
      assert.ok(Number.isFinite(m.ts) && Number.isFinite(m.tr));
    }
  }
});

test('Review Focus 3: all combinations of slider extremes stay stable and finite', () => {
  const all = extremes();
  assert.equal(all.length, 2 ** PARAMS.length);
  assert.ok(all.some((p) => p.f === 0));
  for (const p of all) {
    const d = Model.derive(p);
    assert.ok(d.poles.every((q) => q.re < 0), 'stable');
    const m = Model.metrics(p), g = Model.margins(p);
    for (const k of ['yss', 'OS', 'tr', 'ts']) assert.ok(Number.isFinite(m[k]), `${k} ${JSON.stringify(p)}`);
    for (const k of ['wc', 'pm', 'bw']) assert.ok(Number.isFinite(g[k]) && g[k] > 0, k);
    for (const t of [0, m.tr, m.ts, 5 * m.ts]) {
      const s = Model.step(p, t);
      for (const k of ['y', 'v', 'x', 'pL']) assert.ok(Number.isFinite(s[k]), k);
    }
    // After settling, the response must stay inside the 2% band.
    for (let i = 0; i <= 50; i++) {
      const y = Model.step(p, m.ts * (1 + i / 10) * (1 + 1e-9)).y;
      assert.ok(Math.abs(y / m.yss - 1) <= 0.02 + 1e-6, `left band ${JSON.stringify(p)}`);
    }
  }
});

test('Review Focus 4: warnings appear outside the linear model', () => {
  assert.ok(Model.checks(nominalSI()).every((c) => c.ok), 'nominal is clean');
  const bad = (change) => Model.checks({ ...nominalSI(), ...change }).filter((c) => !c.ok).length;
  // 5e-3 * 1000 / 4e3 = 1.25 mm of initial spool travel, above the 1 mm underlap
  assert.ok(bad({ Ab: 5e-3, k: 4e3 }) > 0, 'spool travel');
  // 150 kg on 5 cm2 needs 2.94 MPa, above P_s / 3
  assert.ok(bad({ m: 150, Ap: 5e-4 }) > 0, 'weight');
});

const failing = (change) => Model.checks({ ...nominalSI(), ...change }).filter((c) => !c.ok).map((c) => c.label);

test('oil check: compares the whole response, with a 3% limit', () => {
  // Differences from a separate RK4 script: nominal 1.51%, K1 = 0.8 4.65%, K2 = 5e-11 2.36%, K2 = 1e-11 13.2%
  assert.ok(!failing({}).some((l) => /compress/i.test(l)), 'nominal passes');
  assert.ok(!failing({ K2: 5e-11 }).some((l) => /compress/i.test(l)), '2.36% passes');
  for (const change of [{ K1: 0.8 }, { K2: 1e-11 }, { K2: 4e-11, Ap: 5e-4, K1: 0.8, m: 20, f: 0 }]) {
    assert.ok(failing(change).some((l) => /compress/i.test(l)), JSON.stringify(change));
  }
});

test('oil check: flags settings where compressible oil makes the system unstable', () => {
  const p = { ...nominalSI(), K2: 1e-11, Ap: 5e-4, K1: 0.8, m: 150, f: 0 };
  assert.equal(Model.compressible(p).stable, false);
  assert.ok(Model.checks(p).some((c) => !c.ok && /unstable/i.test(c.detail)));
});

test('compressible-oil simulation matches the independent check and tends to the ideal model', () => {
  const p = nominalSI();
  // From separate RK4 scripts run before this model was written
  close(Model.compressible(p, 1e9).overshoot, 16.8286, 2e-3);
  close(Model.compressible(p, 7e8).overshoot, 17.3485, 2e-3);
  close(Model.compressible(p, 1e9).difference, 1.5059, 1e-2);
  close(Model.compressible(p, 2e10).overshoot, Model.metrics(p).OS, 1e-2);
  assert.equal(Model.compressible(p).stable, true);
});

test('weight offset and spring error formulas give the reviewed values', () => {
  const s = Model.assumptions(nominalSI());
  close(s.weightOffset, 0.12263e-3, 1e-4);
  close(s.springError, 0.005, 1e-9);
});

test('pressure check: the load pressure is largest just after the step', () => {
  // So the check can use K1 x0 / K2 in place of a search over time.
  for (const change of [{}, { K1: 0.8, f: 0 }, { K2: 2e-10, f: 5000 }, { m: 150, K2: 1e-11 }]) {
    const p = { ...nominalSI(), ...change };
    const p0 = Model.step(p, 0).pL, ts = Model.metrics(p).ts;
    for (let i = 1; i <= 2000; i++) assert.ok(Math.abs(Model.step(p, (ts * 2 * i) / 2000).pL) <= p0 * (1 + 1e-9));
  }
});

test('pressure check: weight plus peak load pressure must stay within two thirds of supply', () => {
  assert.ok(!failing({}).includes('Load pressure'));
  // Ab = 50 cm2, k = 5 kN/m: 4 MPa at the start, twice the supply
  assert.ok(failing({ Ab: 5e-3, k: 5e3 }).includes('Load pressure'));
});

test('spring check: warns when the neglected spring force changes the final value by more than 5%', () => {
  assert.ok(!failing({}).includes('Spring force on piston'));
  assert.ok(failing({ k: 6e4, K1: 0.05, K2: 2e-10, Ap: 5e-4, m: 10, f: 0 }).includes('Spring force on piston'));
});

test('checks use the chosen input step size', () => {
  const p = nominalSI();
  const labels = (dP) => Model.checks(p, dP).filter((c) => !c.ok).map((c) => c.label);
  assert.deepEqual(labels(1000), []);
  // 3 kPa: 0.49 MPa weight + 3 x 0.4 MPa step pressure = 1.69 MPa, above 1.33 MPa
  assert.ok(labels(3000).includes('Load pressure'));
  // 9 kPa: 0.9 mm + 0.12 mm weight offset passes the 1 mm underlap
  assert.ok(labels(9000).includes('Valve opening'));
  assert.match(Model.checks(p, 3000)[0].detail, /0\.42 mm/);
});

test('output scales with the input step, times and overshoot do not', () => {
  const p = nominalSI(), a = Model.metrics(p, 1000), b = Model.metrics(p, 3000);
  close(b.yss, 3 * a.yss, 1e-12);
  for (const k of ['OS', 'tp', 'tr', 'ts']) close(b[k], a[k], 1e-12, k);
  close(Model.step(p, 0.01, 3000).y, 3 * Model.step(p, 0.01).y, 1e-12);
});

test('valve check includes the weight offset', () => {
  // K1 = 0.05, K2 = 2e-10: the weight alone needs 1.96 mm of spool offset
  assert.ok(failing({ K1: 0.05, K2: 2e-10 }).includes('Valve opening'));
});
