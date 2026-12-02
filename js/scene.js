/* Blueprint-style 3D model of Figure 2. Needs THREE and THREE.OrbitControls.
   All positions are drawing units (1 unit = 25 mm). Motion is magnified; see `magnification`. */
(function (root) {
  'use strict';

  const UNIT = 0.025;       // metres per drawing unit
  const MAX_TRAVEL = 0.75;  // largest drawn displacement, limited by the valve ports
  const COLORS = {
    face: 0x1f58b8, line: 0xd3e6ff, oil: 0x62d0f5, hotFace: 0xf2c94c, hotLine: 0xfff3c4,
  };

  // Layout, following Figure 2
  const XL = -5.2, YT = 4, XPT = -2.5, XS = 0.2;   // left joint, top lever height, top pivot, spool
  const YB = -4.8, XPB = -0.3, XC = 4.6;           // bottom lever height, bottom pivot, cylinder
  const ARM_A = XPT - XL, ARM_B = XPB - XL;        // equal arms on both sides of each pivot
  const PLATE_Y = 7.4, BELLOWS_H = 1.9;
  const SEAT_TOP = 1.6, SEAT_LOW = -2.2;           // spring seats at rest
  const PORT_Y = 1.2, DRAIN_Y = 2.45, VALVE_H = 5.7, VALVE_W = 0.95, BORE = 0.5;
  const PORT_H = 0.5, LAND_H = 0.46;               // the lands are slightly shorter than the ports (underlap)
  const CYL_H = 2.2, PISTON_H = 0.5, CYL_PORT_Y = 1.75, WALL = 0.16, ROD = 0.3;

  const PARTS = {
    A: { name: 'Bellows', text: 'Air pressure pᵢ stretches the bellows and pushes the left joint down by x.' },
    B: { name: 'Top lever', text: 'Equal arms a, so the spool rises by the same x.' },
    C: { name: 'Spool valve', text: 'Two lands almost cover the cylinder passages at center. They are slightly narrower than the passages (an open-center valve), so a little oil always flows to the drains. Raising the spool sends supply oil to the upper passage. The front is cut away.' },
    D: { name: 'Power cylinder', text: 'Oil above the piston pushes it down while oil below returns to the drain. The front is cut away.' },
    E: { name: 'Load mass m', text: 'Fixed to the top of the piston rod, so it moves by y.' },
    F: { name: 'Spring k', text: 'Compressed by x from above and by y from below. This is where feedback acts.' },
    G: { name: 'Feedback lever', text: 'Equal arms b. When the output moves down by y, the spring seat rises by y.' },
  };

  function niceMagnification(limit) {
    const decade = 10 ** Math.floor(Math.log10(limit));
    const step = [7.5, 5, 3, 2, 1.5, 1].find((s) => s * decade <= limit * (1 + 1e-9));
    return step * decade;
  }

  function unavailable(container) {
    const p = document.createElement('p');
    p.className = 'scene-error';
    p.textContent = 'The 3D view needs WebGL, which is not available in this browser. The controls, plots and results still work.';
    container.appendChild(p);
    const none = () => {};
    return { ok: false, magnification: 1, setState: none, setParams: none, setView: none, setLabels: none, zoom: none, resize: none, render: none, onSelect: none };
  }

  function createScene(container) {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
      console.warn('3D view unavailable:', e.message);
      return unavailable(container);
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.setAttribute('aria-label',
      '3D model of the bellows, levers, spring, spool valve, power cylinder and load mass. Drag to rotate.');
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(15, 1, 1, 400) // long lens, so level parts look level;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x3d66b0, 0.84));
    const sun = new THREE.DirectionalLight(0xffffff, 0.45);
    sun.position.set(4, 9, 12);
    scene.add(sun);

    // ---------- materials: one set per part, so a part can be highlighted ----------
    const sets = {};
    function mats(key) {
      if (!sets[key]) {
        const base = { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
        sets[key] = {
          face: new THREE.MeshLambertMaterial({ ...base, color: COLORS.face }),
          glass: new THREE.MeshLambertMaterial({ ...base, color: COLORS.face, transparent: true, opacity: 0.5, depthWrite: false }),
          wire: new THREE.MeshLambertMaterial({ color: 0x9cc4f7 }),
          line: new THREE.LineBasicMaterial({ color: COLORS.line, transparent: true, opacity: 0.85 }),
        };
      }
      return sets[key];
    }

    function add(parent, key, geometry, opts = {}) {
      const set = mats(key);
      const mesh = new THREE.Mesh(geometry, set[opts.mat || 'face']);
      if (opts.mat === 'glass') mesh.renderOrder = 2;
      if (opts.edges !== false) {
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, opts.angle || 12), set.line));
      }
      if (opts.at) mesh.position.set(...opts.at);
      parent.add(mesh);
      return mesh;
    }

    function clear(group) {
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      group.clear();
    }

    // ---------- shape helpers ----------
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const cyl = (r, h, n = 20, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);
    const pin = (r, len) => cyl(r, len, 16).rotateX(Math.PI / 2);
    const pipeX = (r, len) => cyl(r, len, 14).rotateZ(Math.PI / 2);
    // Vertical bar between two heights
    const bar = (parent, key, r, y0, y1, x = 0) =>
      add(parent, key, cyl(r, Math.abs(y1 - y0), 12), { at: [x, (y0 + y1) / 2, 0] });

    // Extrudes a shape drawn in plan (x, z) into a vertical solid centered on y = 0.
    function extrudeY(shape, height, curveSegments = 12) {
      const g = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments });
      return g.rotateX(Math.PI / 2).translate(0, height / 2, 0); // shape y becomes +z (towards the viewer)
    }

    // Back half of a tube: the front half is cut away.
    function halfTube(ro, ri, height) {
      const s = new THREE.Shape();
      s.absarc(0, 0, ro, Math.PI, 2 * Math.PI, false);
      s.lineTo(ri, 0);
      s.absarc(0, 0, ri, 2 * Math.PI, Math.PI, true);
      s.closePath();
      return extrudeY(s, height, 14);
    }

    // Flat lever with rounded ends and slots, so the pins stay in place as it tilts.
    function leverGeometry(arm) {
      const reach = Math.hypot(arm, MAX_TRAVEL);
      const end = reach + 0.25, h = 0.26, sh = 0.13;
      const s = new THREE.Shape();
      s.moveTo(-end, -h); s.lineTo(end, -h);
      s.absarc(end, 0, h, -Math.PI / 2, Math.PI / 2, false);
      s.lineTo(-end, h);
      s.absarc(-end, 0, h, Math.PI / 2, 1.5 * Math.PI, false);
      for (const side of [-1, 1]) {
        const c = (side * (arm + reach)) / 2, half = (reach - arm) / 2 + 0.06;
        const slot = new THREE.Path();
        slot.moveTo(c - half, -sh); slot.lineTo(c + half, -sh);
        slot.absarc(c + half, 0, sh, -Math.PI / 2, Math.PI / 2, false);
        slot.lineTo(c - half, sh);
        slot.absarc(c - half, 0, sh, Math.PI / 2, 1.5 * Math.PI, false);
        s.holes.push(slot);
      }
      return new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.1);
    }

    // Forked joint around a lever, with a pin through it.
    function clevis(parent, key, x, y, { top, bottom }) {
      for (const z of [-0.2, 0.2]) add(parent, key, box(0.46, 1.16, 0.08), { at: [x, y, z], mat: 'glass' });
      add(parent, key, pin(0.12, 0.62), { at: [x, y, 0] });
      if (top) add(parent, key, box(0.46, 0.16, 0.48), { at: [x, y + 0.6, 0] });
      if (bottom) add(parent, key, box(0.46, 0.16, 0.48), { at: [x, y - 0.6, 0] });
    }

    // Fixed pivot: two triangular cheeks, a pin and a base plate.
    function fulcrum(x, y) {
      const tri = new THREE.Shape();
      tri.moveTo(-0.62, -0.95); tri.lineTo(0.62, -0.95); tri.lineTo(0.17, 0.12);
      tri.absarc(0, 0.06, 0.18, 0.3, Math.PI - 0.3, false);
      tri.closePath();
      for (const z of [-0.28, 0.18]) {
        add(scene, 'frame', new THREE.ExtrudeGeometry(tri, { depth: 0.1, bevelEnabled: false }), { at: [x, y, z], angle: 25 });
      }
      add(scene, 'frame', pin(0.13, 0.76), { at: [x, y, 0] });
      add(scene, 'frame', box(1.8, 0.16, 1.1), { at: [x, y - 1.03, 0] });
    }

    function arrow3d(parent, x, y, dir, len = 0.9) {
      const g = new THREE.Group();
      add(g, 'arrow', cyl(0.06, len, 10), { mat: 'wire', edges: false, at: [0, len / 2, 0] });
      add(g, 'arrow', new THREE.ConeGeometry(0.19, 0.45, 16), { mat: 'wire', edges: false, at: [0, len + 0.2, 0] });
      g.position.set(x, y, 0);
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir));
      parent.add(g);
    }
    mats('arrow').wire.color.set(0x8fe0ff);

    // ---------- fixed frame: ceiling plate, air pipe, pivots ----------
    add(scene, 'frame', box(4.2, 0.22, 2.4), { at: [XL, PLATE_Y + 0.11, 0] });
    const airCurve = new THREE.CurvePath();
    airCurve.add(new THREE.LineCurve3(new THREE.Vector3(XL, PLATE_Y + 0.2, 0), new THREE.Vector3(XL, PLATE_Y + 0.7, 0)));
    airCurve.add(new THREE.QuadraticBezierCurve3(new THREE.Vector3(XL, PLATE_Y + 0.7, 0),
      new THREE.Vector3(XL, PLATE_Y + 1.25, 0), new THREE.Vector3(XL + 0.55, PLATE_Y + 1.25, 0)));
    airCurve.add(new THREE.LineCurve3(new THREE.Vector3(XL + 0.55, PLATE_Y + 1.25, 0), new THREE.Vector3(XL + 2.2, PLATE_Y + 1.25, 0)));
    add(scene, 'frame', new THREE.TubeGeometry(airCurve, 40, 0.22, 12), { angle: 20 });
    add(scene, 'frame', cyl(0.42, 0.14, 20), { at: [XL, PLATE_Y + 0.29, 0] });
    add(scene, 'frame', pipeX(0.32, 0.14), { at: [XL + 2.2, PLATE_Y + 1.25, 0] });
    arrow3d(scene, XL + 3.9, PLATE_Y + 1.25, [-1, 0, 0]);
    fulcrum(XPT, YT);
    fulcrum(XPB, YB);

    // ---------- A: bellows (size follows A_b) ----------
    const bellows = new THREE.Group();
    bellows.position.set(XL, PLATE_Y, 0);
    scene.add(bellows);
    function buildBellows(scale) {
      clear(bellows);
      const folds = 6, crest = 1.0 * scale, rootR = 0.74 * scale, h = BELLOWS_H / folds;
      const profile = [];
      for (let i = 0; i < folds; i++) {
        // Rounded fold: root, shoulder, crest, shoulder
        for (const [f, u] of [[0, 0], [0.2, 0.55], [0.36, 0.92], [0.5, 1], [0.64, 0.92], [0.8, 0.55]]) {
          profile.push(new THREE.Vector2(rootR + (crest - rootR) * u, -(i + f) * h));
        }
      }
      profile.push(new THREE.Vector2(rootR, -BELLOWS_H));
      const set = mats('A');
      const skin = new THREE.Mesh(new THREE.LatheGeometry(profile, 32), set.face);
      bellows.add(skin);
      // Outline each fold's crest and root.
      const pts = [];
      for (let i = 0; i <= folds * 2; i++) {
        const r = (i % 2 ? crest : rootR) * 1.003, y = (-i * h) / 2;
        for (let j = 0; j < 40; j++) {
          for (const q of [j, j + 1]) {
            const a = (q * 2 * Math.PI) / 40;
            pts.push(new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a)));
          }
        }
      }
      bellows.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), set.line));
      add(bellows, 'A', cyl(rootR * 1.08, 0.1, 24), { at: [0, -BELLOWS_H, 0] });
    }

    // ---------- left joint: bellows stem, top lever pin, upper spring rod ----------
    const leftJoint = new THREE.Group();
    scene.add(leftJoint);
    clevis(leftJoint, 'F', XL, YT, { top: true, bottom: true });
    bar(leftJoint, 'A', 0.13, YT + 0.68, PLATE_Y - BELLOWS_H, XL);
    bar(leftJoint, 'F', 0.1, SEAT_TOP, YT - 0.68, XL);
    add(leftJoint, 'F', cyl(0.72, 0.12, 24), { at: [XL, SEAT_TOP, 0] });
    arrow3d(leftJoint, XL - 1.0, YT + 0.55, [0, -1, 0], 0.7);

    // ---------- F: spring (wire thickness follows k) ----------
    const spring = new THREE.Group();
    spring.position.x = XL;
    scene.add(spring);
    const springRest = SEAT_TOP - SEAT_LOW - 0.12;
    function buildSpring(scale) {
      clear(spring);
      const wire = 0.085 * scale, turns = 7, flat = 0.85, R = 0.52;
      const inner = springRest - 2 * wire;
      const pts = [];
      const total = turns + 2 * flat, N = 260;
      for (let i = 0; i <= N; i++) {
        const turn = (total * i) / N;
        // Closed end coils, with an even pitch in between
        const u = Math.min(Math.max((turn - flat) / turns, 0), 1);
        const tail = 0.06 * (Math.min(turn, flat) / flat + Math.max(turn - flat - turns, 0) / flat - 1);
        const y = -inner / 2 + inner * (0.06 + 0.88 * u) + tail * inner;
        const a = turn * 2 * Math.PI;
        pts.push(new THREE.Vector3(R * Math.cos(a), y, R * Math.sin(a)));
      }
      add(spring, 'F', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 420, wire, 8), { mat: 'wire', edges: false });
    }

    // ---------- lower left joint ----------
    const lowJoint = new THREE.Group();
    scene.add(lowJoint);
    clevis(lowJoint, 'F', XL, YB, { top: true });
    bar(lowJoint, 'F', 0.1, YB + 0.68, SEAT_LOW, XL);
    add(lowJoint, 'F', cyl(0.72, 0.12, 24), { at: [XL, SEAT_LOW, 0] });

    // ---------- B and G: levers ----------
    const topLever = new THREE.Group();
    topLever.position.set(XPT, YT, 0);
    add(topLever, 'B', leverGeometry(ARM_A), { angle: 25 });
    const lowLever = new THREE.Group();
    lowLever.position.set(XPB, YB, 0);
    add(lowLever, 'G', leverGeometry(ARM_B), { angle: 25 });
    scene.add(topLever, lowLever);

    // ---------- C: valve body (front cut away), ports and spool ----------
    const oilMat = (opacity) => new THREE.MeshBasicMaterial({
      color: COLORS.oil, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
    });
    const supplyMat = oilMat(0.5), drainMat = oilMat(0.16), upperMat = oilMat(0.2), lowerMat = oilMat(0.2);

    const block = new THREE.Shape();
    block.moveTo(-VALVE_W, 0); block.lineTo(-VALVE_W, -VALVE_W); block.lineTo(VALVE_W, -VALVE_W); block.lineTo(VALVE_W, 0);
    block.lineTo(BORE, 0);
    block.absarc(0, 0, BORE, 2 * Math.PI, Math.PI, true);
    block.closePath();
    add(scene, 'C', extrudeY(block, VALVE_H, 12), { at: [XS, 0, 0], mat: 'face', angle: 20 });
    for (const s of [-1, 1]) { // end seals
      add(scene, 'C', halfTube(VALVE_W * 0.8, 0.15, 0.18), { at: [XS, s * (VALVE_H / 2 + 0.09), 0], angle: 20 });
    }

    // Oil channels seen on the cut face
    function channel(side, y, mat) {
      const len = VALVE_W - BORE;
      const m = new THREE.Mesh(box(len, PORT_H, 0.02), mat);
      m.position.set(XS + side * (BORE + len / 2), y, 0.02);
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), mats('C').line);
      m.add(edge);
      m.renderOrder = 3;
      scene.add(m);
    }
    for (const [y, mat] of [[DRAIN_Y, drainMat], [0, supplyMat], [-DRAIN_Y, drainMat]]) {
      channel(-1, y, mat);
      add(scene, 'C', pipeX(0.25, 1.0), { at: [XS - VALVE_W - 0.5, y, 0], mat: 'glass', angle: 20 });
      add(scene, 'C', pipeX(0.34, 0.12), { at: [XS - VALVE_W - 0.06, y, 0] });
    }
    channel(1, PORT_Y, upperMat);
    channel(1, -PORT_Y, lowerMat);

    const spool = new THREE.Group();
    scene.add(spool);
    clevis(spool, 'C', XS, YT, { bottom: true });
    bar(spool, 'C', 0.13, -3.6, YT - 0.68, XS);
    for (const s of [-1, 1]) {
      add(spool, 'C', cyl(BORE - 0.015, LAND_H, 24), { at: [XS, s * PORT_Y, 0], mat: 'wire' });
    }
    const supplyOil = new THREE.Mesh(cyl(BORE - 0.03, 2 * PORT_Y - LAND_H, 24), oilMat(0.16));
    supplyOil.position.set(XS, 0, 0);
    supplyOil.renderOrder = 3;
    spool.add(supplyOil);
    arrow3d(spool, XS + 0.75, YT - 0.3, [0, 1, 0], 0.7);

    // ---------- D and E: cylinder, passages, piston, load (sizes follow A_p and m) ----------
    const cylinder = new THREE.Group(), ram = new THREE.Group(), load = new THREE.Group();
    scene.add(cylinder, ram);
    let upperOil, lowerOil, ri = 0.95;
    const flows = [];

    function path(points) {
      const c = new THREE.CurvePath();
      for (let i = 1; i < points.length; i++) {
        c.add(new THREE.LineCurve3(new THREE.Vector3(...points[i - 1]), new THREE.Vector3(...points[i])));
      }
      return c;
    }

    function buildCylinder(scale) {
      clear(cylinder);
      ri = 0.95 * scale;
      const ro = ri + WALL, wallX = XC - ro;
      add(cylinder, 'D', halfTube(ro, ri, 2 * CYL_H), { at: [XC, 0, 0], angle: 12 });
      for (const s of [-1, 1]) {
        add(cylinder, 'D', halfTube(ro + 0.1, ROD + 0.02, 0.26), { at: [XC, s * (CYL_H + 0.13), 0], angle: 12 });
        add(cylinder, 'D', cyl(ROD + 0.16, 0.2, 20), { at: [XC, s * (CYL_H + 0.36), 0] });
        // Angled oil passage from valve to cylinder
        const y0 = s * PORT_Y, y1 = s * CYL_PORT_Y, x0 = XS + VALVE_W;
        const bend = new THREE.CatmullRomCurve3([
          [x0, y0], [x0 + 0.35, y0], [x0 + 0.6, y0 + (y1 - y0) * 0.15], [wallX - 0.6, y1 - (y1 - y0) * 0.15],
          [wallX - 0.3, y1], [wallX, y1]].map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal');
        add(cylinder, 'D', new THREE.TubeGeometry(bend, 40, 0.25, 12), { mat: 'glass', angle: 20 });
        const oil = new THREE.Mesh(new THREE.TubeGeometry(bend, 40, 0.19, 10), s > 0 ? upperMat : lowerMat);
        oil.renderOrder = 1;
        cylinder.add(oil);
        add(cylinder, 'D', pipeX(0.34, 0.12), { at: [x0 + 0.06, y0, 0] });
        add(cylinder, 'D', pipeX(0.34, 0.12), { at: [wallX - 0.02, y1, 0] });
      }
      upperOil = new THREE.Mesh(cyl(ri * 0.985, 1, 28), upperMat);
      lowerOil = new THREE.Mesh(cyl(ri * 0.985, 1, 28), lowerMat);
      for (const o of [upperOil, lowerOil]) { o.position.x = XC; o.renderOrder = 3; cylinder.add(o); }

      clear(ram);
      add(ram, 'D', cyl(ri * 0.985, PISTON_H, 28), { at: [XC, 0, 0], mat: 'wire' });
      bar(ram, 'D', ROD, YB + 0.68, 3.7, XC);
      clevis(ram, 'G', XC, YB, { top: true, bottom: true });
      arrow3d(ram, XC, YB - 0.65, [0, -1, 0], 0.9);
      ram.add(load);
      buildFlows(wallX);
    }

    function buildLoad(scale) {
      clear(load);
      const s = 2.0 * scale;
      add(load, 'E', box(s, s, s), { at: [XC, 3.7 + s / 2, 0] });
      load.userData.top = 3.7 + s;
      load.userData.side = s / 2;
    }

    // Moving arrowheads. Paths run in front of the spool rod (z > 0) so they stay visible.
    const flowMat = new THREE.MeshBasicMaterial({ color: 0xeafaff, transparent: true, depthWrite: false });
    const coneGeo = new THREE.ConeGeometry(0.1, 0.28, 10);
    const flowGroup = new THREE.Group();
    scene.add(flowGroup);
    function buildFlows(wallX) {
      flowGroup.clear();
      flows.length = 0;
      const x0 = XS + VALVE_W, xIn = XS - VALVE_W - 1.2, z = 0.36, midIn = XC - ri * 0.55;
      const fromSupply = (s) => path([[xIn, 0, 0], [XS - BORE, 0, 0], [XS, s * 0.25, z], [XS, s * PORT_Y * 0.7, z],
        [XS + BORE, s * PORT_Y, 0], [x0 + 0.5, s * PORT_Y, 0], [wallX - 0.5, s * CYL_PORT_Y, 0], [midIn, s * CYL_PORT_Y, 0.2]]);
      const toDrain = (s) => path([[midIn, s * CYL_PORT_Y, 0.2], [wallX - 0.5, s * CYL_PORT_Y, 0], [x0 + 0.5, s * PORT_Y, 0],
        [XS + BORE, s * PORT_Y, 0], [XS, s * (PORT_Y + 0.35), z], [XS, s * (DRAIN_Y - 0.2), z],
        [XS - BORE, s * DRAIN_Y, 0], [xIn, s * DRAIN_Y, 0]]);
      // sign +1: piston moving down (supply to the upper chamber, lower chamber to drain)
      for (const [curve, sign] of [[fromSupply(1), 1], [toDrain(-1), 1], [fromSupply(-1), -1], [toDrain(1), -1]]) {
        const cones = [];
        for (let i = 0; i < 7; i++) {
          const c = new THREE.Mesh(coneGeo, flowMat);
          c.renderOrder = 5;
          flowGroup.add(c);
          cones.push(c);
        }
        flows.push({ curve, sign, cones });
      }
    }

    // ---------- callouts ----------
    const overlay = document.createElement('div');
    overlay.className = 'callouts';
    container.appendChild(overlay);
    let selected = null, selectHandler = () => {};

    const anchors = {
      A: () => [XL + 0.75, PLATE_Y - 1.0, 0.8],
      B: () => [XPT + 1.2, YT + topLever.rotation.z * 1.2, 0.2],
      C: () => [XS - 0.72, -1.25, 0.1],
      D: () => [XC + ri + 0.1, 1.2, 0.1],
      E: () => [XC, ram.position.y + load.userData.top - load.userData.side, load.userData.side],
      F: () => [XL + 0.6, spring.position.y, 0.4],
      G: () => [XPB + 2.5, YB + Math.tan(lowLever.rotation.z) * 2.5, 0.2],
    };
    // Tags on the left of the valve end at their anchor; the others start there.
    const tags = {
      'pᵢ (input)': () => [XL + 4.1, PLATE_Y + 1.25, 0],
      'x ↓': () => [XL - 1.0, YT + leftJoint.position.y + 0.95, 0],
      'x ↑': () => [XS + 1.05, YT + spool.position.y + 0.5, 0],
      'y (output)': () => [XC + 0.35, YB + ram.position.y - 1.5, 0],
      supply: () => [XS - VALVE_W - 1.6, 0, 0],
      drain: () => [XS - VALVE_W - 1.6, DRAIN_Y, 0],
      'drain ': () => [XS - VALVE_W - 1.6, -DRAIN_Y, 0],
    };
    const floating = [];
    for (const key of Object.keys(anchors)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'callout';
      b.textContent = key;
      b.setAttribute('aria-label', `${key}: ${PARTS[key].name}`);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => select(selected === key ? null : key));
      overlay.appendChild(b);
      floating.push({ el: b, at: anchors[key], key, align: -50 });
    }
    for (const text of Object.keys(tags)) {
      const s = document.createElement('span');
      s.className = 'tag';
      s.textContent = text.trim();
      overlay.appendChild(s);
      const align = /supply|drain/.test(text) ? -100 : text === 'x ↓' ? -50 : 0;
      floating.push({ el: s, at: tags[text], align });
    }

    function select(key) {
      selected = key;
      for (const [k, set] of Object.entries(sets)) {
        if (!PARTS[k]) continue;
        const hot = k === key;
        set.face.color.set(hot ? COLORS.hotFace : COLORS.face);
        set.glass.color.set(hot ? COLORS.hotFace : COLORS.face);
        set.wire.color.set(hot ? COLORS.hotFace : 0x9cc4f7);
        set.line.color.set(hot ? COLORS.hotLine : COLORS.line);
      }
      for (const f of floating) if (f.key) f.el.setAttribute('aria-pressed', String(f.key === key));
      selectHandler(key ? { key, ...PARTS[key] } : null);
    }

    // ---------- camera ----------
    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = false; // the wheel keeps scrolling the page; use the zoom buttons
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI - 0.6;
    renderer.domElement.style.touchAction = 'pan-y';

    const VIEWS = {
      iso: { target: [0, 1.0, 0], dir: [0.3, 0.2, 1], size: [14.5, 17.2] },
      front: { target: [0, 1.0, 0], dir: [0, 0, 1], size: [14, 16.8] },
      valve: { target: [XS, 0.3, 0], dir: [0.18, 0.12, 1], size: [5, 7.6] },
      cylinder: { target: [XC - 0.4, 0.6, 0], dir: [0.22, 0.16, 1], size: [6, 8.2] },
    };
    let view = 'iso', zoomFactor = 1;
    function setView(name) {
      view = VIEWS[name] ? name : 'iso';
      zoomFactor = 1;
      place(new THREE.Vector3(...VIEWS[view].dir).normalize());
    }
    function place(dir) {
      const v = VIEWS[view];
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      const dist = (Math.max(v.size[1], v.size[0] / camera.aspect) / 2 / tan) / zoomFactor + 1.2;
      controls.target.set(...v.target);
      camera.position.copy(controls.target).addScaledVector(dir, dist);
      controls.update();
    }
    function zoom(factor) {
      zoomFactor = Math.min(Math.max(zoomFactor * factor, 0.6), 4);
      place(camera.position.clone().sub(controls.target).normalize());
    }

    let width = 1, height = 1;
    function resize() {
      width = Math.max(container.clientWidth, 1);
      height = Math.max(container.clientHeight, 1);
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      place(camera.position.clone().sub(controls.target).normalize());
    }

    // ---------- state ----------
    const api = { ok: true, magnification: 1 };
    const built = {};
    let state = { x: 0, y: 0, q: 0, pL: 0, phase: 0 };

    // `peak` is the largest real displacement (m). The magnification is chosen from it.
    api.setParams = (p, nominal, peak) => {
      api.magnification = niceMagnification((MAX_TRAVEL * UNIT) / peak);
      const sizes = {
        bellows: Math.min(Math.sqrt(p.Ab / nominal.Ab), 1.6),
        spring: (p.k / nominal.k) ** 0.5,
        cylinder: Math.sqrt(p.Ap / nominal.Ap),
        load: Math.cbrt(p.m / nominal.m),
      };
      const builders = { bellows: buildBellows, spring: buildSpring, cylinder: buildCylinder, load: buildLoad };
      for (const [name, build] of Object.entries(builders)) {
        if (built[name] !== sizes[name]) {
          // The load sits inside the ram, so rebuilding the cylinder clears it too.
          if (name === 'cylinder') built.load = null;
          build(sizes[name]);
          built[name] = sizes[name];
        }
      }
      api.setState(state);
    };

    /* x, y: displacements (m). q: flow relative to its peak (-1..1), positive into the upper chamber.
       pL: load pressure relative to its peak (-1..1). phase: distance travelled by the flow arrows. */
    api.setState = (s) => {
      state = s;
      const k = api.magnification / UNIT;
      const x = s.x * k, y = s.y * k;
      leftJoint.position.y = -x;
      bellows.scale.y = (BELLOWS_H + x) / BELLOWS_H;
      spool.position.y = x;
      topLever.rotation.z = Math.atan(x / ARM_A);
      ram.position.y = -y;
      lowJoint.position.y = y;
      lowLever.rotation.z = -Math.atan(y / ARM_B);
      spring.position.y = (SEAT_TOP - x + SEAT_LOW + y) / 2;
      spring.scale.y = (springRest - x - y) / springRest;

      const top = CYL_H - (PISTON_H / 2 - y), low = CYL_H - (PISTON_H / 2 + y);
      upperOil.scale.y = top; upperOil.position.y = CYL_H - top / 2;
      lowerOil.scale.y = low; lowerOil.position.y = -CYL_H + low / 2;
      upperMat.opacity = 0.2 + 0.4 * Math.max(s.pL, 0);
      lowerMat.opacity = 0.2 + 0.4 * Math.max(-s.pL, 0);

      const strength = Math.abs(s.q);
      flowMat.opacity = Math.min(1, strength * 5);
      for (const f of flows) {
        const active = strength > 0.01 && Math.sign(s.q) === f.sign;
        f.cones.forEach((c, i) => {
          c.visible = active;
          if (!active) return;
          const u = (i / f.cones.length + s.phase) % 1;
          c.position.copy(f.curve.getPointAt(u));
          c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), f.curve.getTangentAt(u));
        });
      }
    };

    const v3 = new THREE.Vector3();
    api.render = () => {
      renderer.render(scene, camera);
      if (overlay.hidden) return;
      for (const f of floating) {
        v3.set(...f.at()).project(camera);
        const px = ((v3.x + 1) / 2) * width, py = ((1 - v3.y) / 2) * height;
        const out = px < 14 || py < 14 || px > width - 14 || py > height - 14;
        f.el.style.visibility = out ? 'hidden' : 'visible';
        f.el.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(${f.align}%, -50%)`;
      }
    };
    api.setView = setView;
    api.setLabels = (on) => { overlay.hidden = !on; };
    api.zoom = zoom;
    api.resize = resize;
    api.onSelect = (fn) => { selectHandler = fn; };
    api.select = select;

    resize();
    setView('iso');
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(container);
    return api;
  }

  root.createScene = createScene;
})(window);
