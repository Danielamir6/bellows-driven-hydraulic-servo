/* Single source of every parameter value. Used by the sandbox, both reports and the tests.
   `value`, `min`, `max` and `step` are in display units; multiply by `toSI` for SI.
   `why` is the report's justification; symbols go between dollar signs (see math-text.js). */
(function (root) {
  'use strict';

  const PARAMS = [
    { key: 'Ab', symbol: 'A_b', name: 'Bellows effective area', unit: 'cm²', siUnit: 'm²', toSI: 1e-4,
      value: 20, min: 5, max: 50, step: 0.5,
      why: 'A mean bellows diameter of about 50.5 mm gives 20.0 cm², a plausible size for an industrial pressure bellows.' },
    { key: 'k', symbol: 'k', name: 'Spring stiffness', unit: 'kN/m', siUnit: 'N/m', toSI: 1e3,
      value: 20, min: 5, max: 60, step: 0.5,
      why: 'Much stiffer than a soft metal bellows (about 1 kN/m), so the bellows stiffness can be neglected. Gives 0.1 mm of output per kPa.' },
    { key: 'K1', symbol: 'K_1', name: 'Valve flow gain', unit: 'm²/s', siUnit: 'm²/s', toSI: 1,
      value: 0.3, min: 0.05, max: 0.8, step: 0.01,
      why: 'Open-center spool valve near its center: $K_1$ = 0.299 m²/s from the calculation below.' },
    { key: 'K2', symbol: 'K_2', name: 'Valve flow-pressure coefficient', unit: '10⁻¹¹ m³/(s·Pa)', siUnit: 'm³/(s·Pa)', toSI: 1e-11,
      value: 7.5, min: 1, max: 20, step: 0.1,
      why: 'Same valve: $K_2$ = 7.47×10⁻¹¹ m³/(s·Pa) from the calculation below.' },
    { key: 'Ap', symbol: 'A_p', name: 'Piston effective area', unit: 'cm²', siUnit: 'm²', toSI: 1e-4,
      value: 10, min: 5, max: 20, step: 0.1,
      why: 'A 40 mm bore with an 18 mm rod on both sides gives 10.02 cm², the same area above and below the piston.' },
    { key: 'm', symbol: 'm', name: 'Load mass', unit: 'kg', siUnit: 'kg', toSI: 1,
      value: 50, min: 10, max: 150, step: 1,
      why: 'Holding its weight needs 0.49 MPa, about 25% of the supply pressure, so enough pressure is left to accelerate it.' },
    { key: 'f', symbol: 'f', name: 'Viscous friction', unit: 'N·s/m', siUnit: 'N·s/m', toSI: 1,
      value: 1000, min: 0, max: 5000, step: 50,
      why: 'Assumed linearized friction of the piston and rod seals. Its effect is small: it adds about 7.5% to the damping term.' },
  ];

  const CONSTANTS = {
    dP: 1000,     // unit step: 1 kPa, in Pa
    Cd: 0.62,     // orifice discharge coefficient
    rho: 860,     // mineral oil density, kg/m3
    Ps: 2e6,      // supply pressure, Pa
    w: 5e-3,      // valve port width (area gradient), m
    U: 1e-3,      // valve underlap, m
    beta: 1e9,    // effective bulk modulus, Pa
    stroke: 0.04, // total piston stroke, m
    Vdead: 1e-5,  // oil volume in ports and passages, m3
    g: 9.81,
  };

  // T(s) is shown in mm/kPa: multiply the SI value (m/Pa) by this.
  CONSTANTS.displayGain = 1e6;

  function nominalSI() {
    const p = {};
    for (const q of PARAMS) p[q.key] = q.value * q.toSI;
    return p;
  }

  const api = { PARAMS, CONSTANTS, nominalSI };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
