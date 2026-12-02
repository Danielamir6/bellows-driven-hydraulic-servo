/* The Phase 2 report text, shared by report.html and the Word report.
   Every number comes from params.js or model.js. See math-text.js for the notation. */
(function (root) {
  'use strict';

  const sig = (v, n = 4) => String(Number(v.toPrecision(n)));
  function sci(v, n = 3) {
    const a = Math.abs(v);
    if (v === 0 || (a >= 0.01 && a < 1e5)) return sig(v, n);
    const e = Math.floor(Math.log10(a) + 1e-9);
    const power = String(e).replace(/./g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c] || '⁻');
    return `${sig(v / 10 ** e, n)}×10${power}`;
  }

  function buildReport({ PARAMS, CONSTANTS: C, nominalSI, Model }) {
    const p = nominalSI();
    const d = Model.derive(p), m = Model.metrics(p), g = Model.margins(p), s = Model.assumptions(p);
    const softer = Model.compressible(p, 0.7e9), normal = Model.compressible(p, C.beta);
    const mm = 1e3, ms = 1e3;
    const minus = (v) => sig(v).replace('-', '−');
    const poles = d.poles[0].im
      ? `${minus(d.poles[0].re)} ± j${sig(d.poles[0].im)} s⁻¹`
      : `${minus(d.poles[0].re)} and ${minus(d.poles[1].re)} s⁻¹`;
    // The weight holds the spool below center; a positive step then lifts it by x0.
    const afterStep = s.x0 - s.weightOffset;
    const afterText = `${sig(Math.abs(afterStep) * mm, 2)} mm ${afterStep < 0 ? 'below' : 'above'} center`;
    const c1 = sig(d.a1 / d.a2, 6), c0 = sig(d.a0 / d.a2, 6), num = sig((d.b0 / d.a2) * C.displayGain, 6);
    const K1calc = 2 * C.Cd * C.w * Math.sqrt(C.Ps / C.rho), K2calc = (C.Cd * C.w * C.U) / Math.sqrt(C.rho * C.Ps);

    const blocks = [];
    let eqNo = 0, figNo = 0, tabNo = 0;
    const h1 = (text) => blocks.push({ type: 'h1', text });
    const h2 = (text) => blocks.push({ type: 'h2', text });
    const para = (text) => blocks.push({ type: 'p', text });
    const list = (items) => blocks.push({ type: 'list', items });
    const eq = (math) => blocks.push({ type: 'eq', math, no: ++eqNo });
    const fig = (o) => blocks.push({ type: 'fig', ...o, caption: `Figure ${++figNo}. ${o.caption}` });
    const table = (caption, head, rows, widths) =>
      blocks.push({ type: 'table', caption: `Table ${++tabNo}. ${caption}`, head, rows, widths });

    // ---------------------------------------------------------------- A
    h1('A. System description');
    h2('1. How the system operates');
    para('The system is a hydraulic position servo controlled by air pressure. The input is a change in air pressure $p_i$, and the output is the downward displacement $y$ of a power piston carrying a mass $m$. The air only moves a small spool valve. The oil supply provides the power to move the load.');
    fig({ src: 'assets/schematic.svg', png: 'assets/schematic.png', scale: 0.86,
      alt: 'Schematic of the bellows, levers, spring, spool valve, power cylinder and mass',
      caption: 'Schematic, with the positive directions and the symbols used in the model.' });
    list([
      'At equilibrium, the spool is close to its center. Its two lands are slightly narrower than the passages to the cylinder (an open-center valve), so a little oil always flows from the supply to the drains. There is no net flow into either chamber, so the piston does not move.',
      'When the air pressure rises by $p_i$, the bellows pushes down with a force $A_bp_i$. The left joint moves down by $x$ and compresses the spring.',
      'The top lever has equal arms $a$, so it lifts the spool by the same distance $x$.',
      'The raised spool connects the oil supply to the top of the cylinder and the bottom of the cylinder to the drain. The pressure difference moves the piston and mass down by $y$.',
      'The lower lever has equal arms $b$, so it lifts the bottom of the spring by $y$. This pushes the left joint back up and moves the spool back towards its equilibrium position.',
      'The piston settles when the spool is back at its equilibrium position ($x = 0$). The spring force then balances the bellows force, so $y = A_bp_i/k$.',
    ]);
    para('The output movement therefore cancels the valve movement that caused it. This is negative feedback. At steady state, the output displacement is proportional to the air pressure.');
    fig({ src: 'assets/render.png', png: 'assets/render.png', scale: 0.72,
      alt: 'Blueprint-style render of the system shortly after the pressure step',
      caption: 'AI-generated rendered model: an image of the AI-built 3D model, just after a pressure step. A: bellows, B: top lever, C: spool valve (cut away), D: power cylinder (cut away), E: mass, F: spring, G: feedback lever. The motion is enlarged and the parts are not to scale.' });

    // ---------------------------------------------------------------- B
    h1('B. Mathematical modeling');
    h2('Assumptions');
    para('All variables are changes from the equilibrium position. The directions in Figure 1 are positive. The right-hand column shows how much each assumption matters for the values chosen in Section C.');
    table('Modeling assumptions', ['Assumption', 'Check'], [
      ['The weight only changes the equilibrium position.', `It needs ${sig(s.weightPressure / 1e6, 2)} MPa (${sig((100 * s.weightPressure) / C.Ps, 2)}% of the supply pressure) and holds the spool ${sig(s.weightOffset * mm, 3)} mm below center.`],
      ['The valve is linear near its center.', `A 1 kPa step first lifts the spool ${sig(s.x0 * mm, 2)} mm, to ${afterText}. Even adding the two distances (${sig((s.x0 + s.weightOffset) * mm, 2)} mm) stays within the ${sig(C.U * mm, 2)} mm underlap. The peak load pressure plus the weight pressure is ${sig((s.peakPressure + s.weightPressure) / 1e6, 2)} MPa, below two thirds of the supply pressure.`],
      ['The oil is incompressible and does not leak past the piston.', `A separate simulation with compressible oil gives ${sig(normal.overshoot, 3)}% overshoot for a bulk modulus of 1 GPa, and ${sig(softer.overshoot, 3)}% for 0.7 GPa. This model gives ${sig(m.OS, 3)}%. At 1 GPa, the two responses differ by at most ${sig(normal.difference, 2)}% of the final value. Leakage past the piston is not included in this check.`],
      ['The spring force on the piston is neglected.', `It would reduce the final value of $y$ by about ${sig(100 * s.springError, 2)}%.`],
      ['The bellows is much softer than the spring.', `A bellows of about 1 kN/m is ${sig((100 * 1e3) / p.k, 2)}% of $k$. It would reduce the loop gain slightly but not change the final value.`],
      ['Levers are rigid, light and turn through small angles. Joints are frictionless.', 'The lever movements are fractions of a millimeter.'],
      ['The spool mass and flow forces are neglected, and the supply and drain pressures are constant.', 'Not checked in this phase.'],
    ], [42, 58]);

    h2('2. Block diagram');
    para('Each part of the system gives one equation. At the left joint, the bellows force equals the spring force. The spring is compressed by $x$ from above and $y$ from below:');
    eq(['A_bp_i = k(x + y)', { text: '   so   ' }, 'x = ', { frac: ['A_b', 'k'] }, 'p_i − y']);
    para('The valve flow $q$ increases with the spool opening and decreases with the load pressure $Δp = p_1 − p_2$, where $K_1$ is the flow gain and $K_2$ is the flow-pressure coefficient:');
    eq('q = K_1x − K_2Δp');
    para('All of this flow moves the piston, because the oil is incompressible:');
    eq('q = A_pẏ');
    para('The pressure difference on the piston moves the mass against viscous friction $f$:');
    eq('mÿ + fẏ = A_pΔp');
    para('Figure 3 shows the Laplace transforms of these equations with zero initial conditions. The inner loop is the flow used by the moving piston. The outer loop is the feedback lever.');
    fig({ src: 'assets/block-diagram.svg', png: 'assets/block-diagram.png', scale: 1,
      alt: 'Block diagram from air pressure to output displacement with two feedback loops',
      caption: 'Complete block diagram. F is the hydraulic force on the piston.' });

    h2('3. Transfer functions');
    para('Equations (2) and (3) give the load pressure:');
    eq(['ΔP(s) = ', { frac: ['K_1X(s) − A_psY(s)', 'K_2'] }]);
    para('Substituting this into equation (4) and multiplying by $K_2$ gives:');
    eq('[mK_2s^2 + (fK_2 + A_p^2)s]Y(s) = A_pK_1X(s)');
    para('The open-loop transfer function, from spool position to output, is:');
    eq(['G(s) = ', { frac: ['Y(s)', 'X(s)'] }, ' = ', { frac: ['A_pK_1', 's[mK_2s + (fK_2 + A_p^2)]'] }, ' = ', { frac: ['K', 's(τs + 1)'] }]);
    eq(['K = ', { frac: ['A_pK_1', 'fK_2 + A_p^2'] }, { text: ' ,     ' }, 'τ = ', { frac: ['mK_2', 'fK_2 + A_p^2'] }]);
    para('The feedback gain is $H = 1$, and the input passes through $A_b/k$ before the first summing point. The closed-loop transfer function is:');
    eq(['T(s) = ', { frac: ['Y(s)', 'P_i(s)'] }, ' = ', { frac: ['A_b', 'k'] }, '·', { frac: ['G(s)', '1 + G(s)'] }, ' = ',
      { frac: [['A_b', 'A_pK_1'], ['k[', 'mK_2s^2 + (fK_2 + A_p^2)s + A_pK_1', ']']] }]);
    para('Comparing the denominator with $s$² + 2$ζω_n$$s$ + $ω_n$² gives:');
    eq(['ω_n^2 = ', { frac: ['A_pK_1', 'mK_2'] }, { text: ' ,     ' }, '2ζω_n = ', { frac: ['fK_2 + A_p^2', 'mK_2'] }]);
    para('The steady-state gain is $T$(0) = $A_b/k$. $G$($s$) has one integrator, so the spool offset $x$ returns to zero after a step. For positive parameters, every coefficient in the denominator is positive, so this second-order model is stable. Real oil is compressible, which adds a third pole, so the actual system is not guaranteed to be stable.');

    h2('4. State-space representation');
    para('The states are the output position and velocity: $z_1 = y$ and $z_2 = ẏ$. The input is $u = p_i$. They are called $z$ because $x$ is already used for the spool. Equations (1) to (4) give:');
    const A = { mat: [['0', '1'], [['−', { frac: ['A_pK_1', 'mK_2'] }], ['−', { frac: ['fK_2 + A_p^2', 'mK_2'] }]]] };
    const B = { mat: [['0'], [{ frac: ['A_bA_pK_1', 'kmK_2'] }]] };
    eq([{ mat: [['ż_1'], ['ż_2']] }, ' = ', A, { mat: [['z_1'], ['z_2']] }, ' + ', B, 'u']);
    eq(['y = ', { mat: [['1', '0']] }, { mat: [['z_1'], ['z_2']] }, ' + [0]u']);
    para('The matrices are therefore:');
    eq(['A = ', A, { text: ' ,   ' }, 'B = ', B, { text: ' ,   ' }, 'C = ', { mat: [['1', '0']] }, { text: ' ,   ' }, 'D = [0]']);
    para('Calculating $C$($sI − A$)⁻¹$B + D$ gives the same $T$($s$) as equation (9).');

    // ---------------------------------------------------------------- C
    h1('C. Parameter selection and preliminary simulation');
    h2('5. Parameter values');
    table('System parameters', ['Symbol', 'Parameter', 'Value', 'Justification'], PARAMS.map((q) =>
      [`$${q.symbol}$`, q.name, `${sci(p[q.key])} ${q.siUnit}`, q.why]), [10, 23, 23, 44]);
    para(`The flow gain $K_1$ and flow-pressure coefficient $K_2$ describe the same open-center valve near its center. The values used are a discharge coefficient $C_d$ = ${C.Cd}, oil density $ρ$ = ${C.rho} kg/m³, supply pressure $P_s$ = ${sig(C.Ps / 1e6)} MPa, port width $w$ = ${sig(C.w * mm)} mm and underlap $U$ = ${sig(C.U * mm)} mm:`);
    eq(['K_1 = 2C_dw', { sqrt: { frac: ['P_s', 'ρ'] } }, ' = ', sig(K1calc, 3), { text: ' m²/s ,     ' }, 'K_2 = ', { frac: ['C_dwU', { sqrt: 'ρP_s' }] }, ' = ', { text: `${sci(K2calc)} m³/(s·Pa)` }]);
    const leak = K1calc * C.U; // flow from supply to drain at center, m3/s
    para(`Because the valve is open at its center, oil flows from the supply to the drains even when the piston is still: about $K_1U$ = ${sig(leak * 6e4, 3)} L/min, which is ${sig((leak * C.Ps) / 1e3, 2)} kW at the supply pressure. This continuous flow is the cost of choosing an open-center valve, which provides the flow-pressure coefficient $K_2$. Figure 2 of the assignment does not show whether the valve is open or closed at its center. This is a modeling choice.`);
    para('The parameter table uses these results rounded to two significant figures. All parameters are design choices based on these calculations and the stated assumptions, not measurements from a real device.');

    para('With these values, the open-loop transfer function is:');
    eq(['G(s) = ', { frac: [c0, `s(s + ${c1})`] }, ' = ', { frac: [sig(d.K, 5), `s(${sig(d.T, 4)}s + 1)`] }]);
    para('One pascal produces almost no movement, so the input is measured in kPa and the output in mm. A unit step is then 1 kPa, and the response is in mm:');
    eq(['T(s) = ', { frac: [num, `s^2 + ${c1}s + ${c0}`] }, { text: '   mm/kPa' }]);
    para('In the same units, with the states in mm and mm/s:');
    eq(['A = ', { mat: [['0', '1'], [`−${c0}`, `−${c1}`]] }, { text: ' ,   ' }, 'B = ', { mat: [['0'], [num]] },
      { text: ' ,   ' }, 'C = ', { mat: [['1', '0']] }, { text: ' ,   ' }, 'D = [0]']);
    table('Values calculated from the model, for comparison with step 6', ['Quantity', 'Value'], [
      ['Natural frequency $ω_n$', `${sig(d.wn)} rad/s`],
      ['Damping ratio $ζ$', sig(d.zeta)],
      ['Poles', poles],
      ['Overshoot', m.tp === null ? 'none' : `${sig(m.OS)}%`],
      ['Peak time', m.tp === null ? 'none' : `${sig(m.tp * ms)} ms`],
      ['Rise time (10–90%)', `${sig(m.tr * ms)} ms`],
      ['Settling time (2%)', `${sig(m.ts * ms)} ms`],
      ['Final value for a 1 kPa step', `${sig(m.yss * mm)} mm`],
      ['Bandwidth of $T$', `${sig(g.bw)} rad/s`],
      ['Gain crossover and phase margin of $G$', `${sig(g.wc)} rad/s, ${sig(g.pm)}°`],
    ], [60, 40]);

    h2('6. Preliminary unit-step simulation');
    blocks.push({
      type: 'placeholder',
      title: 'Add step 6 here',
      lines: [
        'Add your unit-step simulation from Simulink, a MATLAB transfer function or a MATLAB state-space model. This step has not been done.',
        'Use T(s) or the matrices above in mm and kPa. A unit step is then 1 kPa. Compare the plot with Table 3.',
      ],
    });

    // ---------------------------------------------------------------- D
    h1('D. AI-assisted interactive sandbox');
    para('The sandbox was built with Claude, an AI assistant, using HTML, CSS and JavaScript. The 3D view uses the open-source Three.js library, which is included in the project. Open index.html in a web browser. No installation or internet connection is needed.');
    table('How the sandbox meets the requirements', ['Requirement', 'In the sandbox'], [
      ['Animated physical system', 'A rotating 3D model with moving bellows, levers, spring, spool, piston and mass. Arrows show the oil flow. The valve and cylinder are cut away so the parts inside can be seen.'],
      ['Adjustable physical parameters', `Sliders and number boxes for all ${PARAMS.length} parameters in Table 2. The lever arms are not included because equal arms cancel out. $K_1$ and $K_2$ can be changed separately, even though one valve design links them.`],
      ['Unit-step response', 'A 1 kPa step plot with a time marker that follows the animation. After a change, the response for the starting values is also shown.'],
      ['Transient and steady-state characteristics', 'Rise time, peak time, overshoot, settling time, final value and steady-state error.'],
      ['Interactive Bode plots', 'Magnitude and phase of T(s) or G(s), with one cursor that reads both plots.'],
      ['Automatic updates', 'Changing a parameter updates the animation, plots and results immediately. The sandbox runs five checks: valve opening, load weight, load pressure, spring force on the piston and oil compressibility. It shows a warning if any limit is passed. These checks cover the main neglected effects, not every one.'],
    ], [32, 68]);
    fig({ src: 'assets/sandbox-model.png', png: 'assets/sandbox-model.png', scale: 1,
      alt: 'The sandbox with the 3D model, animation controls, parameter sliders and results',
      caption: 'The sandbox model, parameters and results, with the values from Table 2.' });
    fig({ src: 'assets/sandbox-plots.png', png: 'assets/sandbox-plots.png', scale: 0.9,
      alt: 'The sandbox unit-step response and Bode magnitude and phase plots',
      caption: 'The sandbox unit-step response and the Bode plots of T(s).' });
    para('Automated tests compare the step-response formula with numerical integration of the state-space model. They also check that the transfer function, the state-space model and the separate blocks of the block diagram give the same result. These tests check the calculations, not whether the model matches a real device. The sandbox is preliminary and will be verified in Phases 3 and 4.');

    return {
      title: 'Phase 2: System Representation and AI Sandbox Development',
      subtitle: 'Bellows-driven hydraulic servo (assignment Figure 2)',
      fields: ['Name(s)', 'ID(s)', 'Course', 'Instructor'],
      // Cover page for report.html. The Word report still uses title, subtitle and fields.
      cover: {
        logos: [
          { src: 'assets/cairo-university-logo.png', alt: 'Cairo University logo' },
          { src: 'assets/faculty-logo.png', alt: 'Faculty of Engineering, Cairo University logo' },
        ],
        university: 'Cairo University',
        faculty: 'Faculty of Engineering',
        department: 'Mechanical Design and Production Engineering Department',
        course: 'MDPG341 – System Dynamics and Control',
        project: 'Course Project',
        topic: 'System Representation and AI Sandbox Development',
        system: 'Bellows-Driven Hydraulic Servomechanism',
        submittedTo: 'Prof. Yasser H. Anis',
        group: 'Group 8',
        students: [
          { name: 'علي محمد عبدالتواب', id: '91240480' },
          { name: 'أحمد محمد عبد الفتاح محمد', id: '91240119' },
          { name: 'محمد هشام أحمد حلمي فهمي', id: '91240694' },
          { name: 'دانيال أمير لطفي توفيق', id: '91240281' },
          { name: 'محمد علاء عبد الله علي', id: '91241044' },
        ],
        year: 'Academic Year 2026/2027',
      },
      blocks,
    };
  }

  const api = { buildReport };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
