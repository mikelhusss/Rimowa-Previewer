// The RIMOWA Power Cabin concept, built from primitives. Units: centimetres.
// Origin: floor, centre of the case. +Y up, +Z front, +X right.
(function () {
  const { M4, hexLin, Geo } = window.PC;
  const T = M4.translate;

  // ---------- editions & colours ----------
  const EDITIONS = {
    original: {
      label: 'Original',
      material: 'Anodised aluminium',
      price: '€1,490',
      colours: [
        { key: 'silver', name: 'Silver', hex: '#C9CBCE', metal: 1, rough: 0.26 },
        { key: 'black', name: 'Matte Black', hex: '#2A2B2F', metal: 1, rough: 0.42 },
        { key: 'titanium', name: 'Titanium', hex: '#B3A58F', metal: 1, rough: 0.3 },
        { key: 'sage', name: 'Sage (concept)', hex: '#8D9A86', metal: 1, rough: 0.34 },
      ],
    },
    essential: {
      label: 'Essential',
      material: 'Polycarbonate',
      price: '€990',
      colours: [
        { key: 'black', name: 'Gloss Black', hex: '#1C1D20', metal: 0, rough: 0.16 },
        { key: 'cream', name: 'Cream', hex: '#E6DFD0', metal: 0, rough: 0.22 },
        { key: 'cactus', name: 'Cactus', hex: '#5F7360', metal: 0, rough: 0.2 },
        { key: 'orange', name: 'Signal Orange', hex: '#E2552D', metal: 0, rough: 0.2 },
      ],
    },
  };

  const ACCENT = hexLin('#E2552D');

  function materials(editionKey, colourKey) {
    const ed = EDITIONS[editionKey];
    const c = ed.colours.find((x) => x.key === colourKey) || ed.colours[0];
    const shellColor = hexLin(c.hex);
    const isAlu = editionKey === 'original';
    const darkShell = colourKey === 'black';
    return {
      shell: {
        color: shellColor, metal: c.metal, rough: c.rough,
        ribs: [1, 3.3, 0.55, 0], ribBox: [17.2, 21.6, 1.6, 0], seam: 1.5,
      },
      trim: isAlu
        ? { color: darkShell ? hexLin('#1E1F22') : shellColor.map((x) => x * 0.82), metal: 1, rough: c.rough + 0.08 }
        : { color: hexLin('#1B1C1F'), metal: 0, rough: 0.55 },
      rubber: { color: hexLin('#18181A'), metal: 0, rough: 0.75 },
      leather: { color: hexLin('#2B2420'), metal: 0, rough: 0.55 },
      tube: { color: hexLin('#9A9CA0'), metal: 1, rough: 0.22 },
      module: {
        color: hexLin('#3A3C42'), metal: 1, rough: 0.33,
        ribs: [1, 1.1, 0.35, 1], ribBox: [6.6, 3.3, 0.6, 0],
      },
      accent: { color: ACCENT, metal: 0, rough: 0.3 },
      port: { color: hexLin('#0D0D0F'), metal: 0, rough: 0.6 },
      led: { color: hexLin('#1A1A1A'), metal: 0, rough: 0.3 },
      pad: { color: hexLin('#141417'), metal: 0, rough: 0.08 },
      padRing: { color: hexLin('#2A2A2E'), metal: 0, rough: 0.3 },
      tray: { color: hexLin('#8E9298'), metal: 0, rough: 0.5 },
      seat: { color: hexLin('#2B3139'), metal: 0, rough: 0.9 },
      pocket: { color: hexLin('#3D4550'), metal: 0, rough: 0.95 },
      phone: { color: hexLin('#202124'), metal: 1, rough: 0.3 },
      screen: { color: hexLin('#050506'), metal: 0, rough: 0.05 },
      button: { color: ACCENT, metal: 0, rough: 0.25 },
    };
  }

  // ---------- parts ----------
  // anchor: local point for the numbered label. explode: offset at full explode.
  function buildParts() {
    const rb = Geo.roundedBox, cyl = Geo.cylinder;
    const parts = [];
    const add = (p) => { parts.push(p); return p; };

    add({
      key: 'shell', n: 1, name: 'Grooved shell',
      info: 'The signature RIMOWA grooves, in anodised aluminium (Original) or polycarbonate (Essential). Same cabin size as today: about 55 × 40 × 23 cm.',
      group: 'case', pos: [0, 30, 0], explode: [0, 0, 0], anchor: [12, 10, 11.6],
      meshes: [{ geo: rb(40, 48, 23, 3, 7), mat: 'shell' }],
    });

    const guardGeo = rb(6.6, 5, 6.6, 3.1, 6);
    const guards = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const yy of [8.3, 51.7]) {
      guards.push(Geo.transform(guardGeo, T(sx * 17.3, yy - 30, sz * 8.8)));
    }
    add({
      key: 'guards', n: 9, name: 'Corner guards',
      info: 'Eight reinforced corners take the knocks at the gate and on the belt.',
      group: 'case', pos: [0, 30, 0], explode: [0, 0, 0], explodeScale: 1.12, anchor: [17.3, 21.7, 8.8],
      meshes: [{ geo: Geo.merge(guards), mat: 'trim' }],
    });

    // wheels: 4 units
    const housing = rb(5.2, 4, 5.2, 1.4, 4);
    const wheel = Geo.transform(cyl(2.2, 1.25, 28), M4.rotZ(Math.PI / 2));
    const axle = Geo.transform(cyl(0.45, 3.6, 16), M4.rotZ(Math.PI / 2));
    const hous = [], wheels = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * 15.5, z = sz * 7.5;
      hous.push(Geo.transform(housing, T(x, 4.6, z)));
      hous.push(Geo.transform(axle, T(x, 2.2, z)));
      wheels.push(Geo.transform(wheel, T(x - 1.05, 2.2, z)));
      wheels.push(Geo.transform(wheel, T(x + 1.05, 2.2, z)));
    }
    add({
      key: 'wheels', n: 7, name: 'Multiwheel system',
      info: 'Four double wheels that turn 360°. Gen 2 (in R&D): a small generator in the wheels tops up the module while you walk.',
      group: 'case', pos: [0, 0, 0], explode: [0, -7, 0], anchor: [16.6, 2.2, 7.5],
      meshes: [{ geo: Geo.merge(hous), mat: 'trim' }, { geo: Geo.merge(wheels), mat: 'rubber' }],
    });

    add({
      key: 'handleBase', n: 6, name: 'Telescopic handle',
      info: 'Multi-stage telescopic handle. The power module sits right in front of its base, so it is always within reach.',
      group: 'case', pos: [0, 54.6, -8.6], explode: [0, 4, -3], anchor: [9, 0.8, 0], link: 'handle',
      meshes: [{ geo: rb(22, 1.6, 3.6, 0.7, 4), mat: 'trim' }],
    });
    const tubes = Geo.merge([
      Geo.transform(cyl(0.85, 36, 20), T(-9, -18.8, 0)),
      Geo.transform(cyl(0.85, 36, 20), T(9, -18.8, 0)),
    ]);
    add({
      key: 'handle', n: 6, name: 'Telescopic handle', hideLabel: true,
      info: 'Multi-stage telescopic handle. The power module sits right in front of its base, so it is always within reach.',
      group: 'handle', pos: [0, 56.6, -8.6], explode: [0, 16, -3], anchor: [0, 1.3, 0],
      meshes: [{ geo: rb(22, 2.6, 3.8, 1.2, 5), mat: 'leather' }, { geo: tubes, mat: 'tube' }],
    });

    add({
      key: 'module', n: 2, name: 'Power Module · 99 Wh',
      info: 'One removable 99 Wh battery, just under the 100 Wh airline limit. Certified cells (UN 38.3, IEC 62133), rating laser-etched on top. Works on its own as a power bank. Spare €250 · swap €150.',
      group: 'module', pos: [0, 0, 0], explode: [0, 12, 4], anchor: [0, 1.4, 0],
      meshes: [
        { geo: rb(15, 2.4, 8, 0.9, 5), mat: 'module' },
        { geo: rb(15.12, 0.3, 8.12, 0.9, 4), mat: 'accent', local: T(0, -0.55, 0) },
        { geo: rb(3.6, 0.16, 0.5, 0.07, 2), mat: 'led', local: T(-4.6, 1.2, 2.7), led: true },
      ],
    });
    const ports = Geo.merge([-1.7, 0, 1.7].map((x) => Geo.transform(rb(1.0, 0.38, 0.3, 0.15, 3), T(x, 0.1, 4.0))));
    add({
      key: 'ports', n: 5, name: '3 × USB-C PD ports',
      info: 'Three USB-C Power Delivery ports on the module: laptop, phone and earbuds at once, in the case or out of it.',
      group: 'module', pos: [0, 0, 0], explode: [0, 12, 4], anchor: [1.7, 0.1, 4.2],
      meshes: [{ geo: ports, mat: 'port' }],
    });

    add({
      key: 'eject', n: 3, name: 'Eject button',
      info: 'One press releases the module. It is out in about five seconds, before the security tray even reaches you.',
      group: 'case', pos: [0, 54.15, 3.4], explode: [0, 9, 3], anchor: [0, 0.3, 0],
      meshes: [{ geo: cyl(0.95, 0.5, 28), mat: 'button' }],
    });

    add({
      key: 'pad', n: 4, name: 'Wireless charging pad',
      info: 'Put your phone on the lid while you wait at the gate. Powered by the module.',
      group: 'case', pos: [-8.6, 54.08, 5.6], explode: [-3, 7, 3], anchor: [0, 0.2, 0],
      meshes: [
        { geo: cyl(4.15, 0.16, 48), mat: 'padRing', glow: true },
        { geo: cyl(3.75, 0.24, 48), mat: 'pad' },
      ],
    });

    const handleSide = Geo.merge([
      Geo.transform(rb(2.2, 2.6, 2.4, 0.8, 3), T(-1.0, 0, -6.2)),
      Geo.transform(rb(2.2, 2.6, 2.4, 0.8, 3), T(-1.0, 0, 6.2)),
    ]);
    add({
      key: 'sideHandle', n: 10, name: 'Side carry handle',
      info: 'Leather-wrapped grip for lifting the case into the overhead bin.',
      group: 'case', pos: [21.9, 44, 0], explode: [8, 0, 0], anchor: [0.6, 0, 0],
      meshes: [{ geo: rb(2.4, 2.0, 13, 1.0, 4), mat: 'leather' }, { geo: handleSide, mat: 'trim' }],
    });

    const lock = rb(4.2, 2.4, 1.0, 0.45, 3);
    add({
      key: 'locks', n: 8, name: 'TSA-approved locks',
      info: 'Two TSA locks keep the case closed. The battery never has to be inside a locked bag at security.',
      group: 'case', pos: [0, 49.5, 11.9], explode: [0, 0, 6], anchor: [10.5, 0, 0.6],
      meshes: [{ geo: Geo.merge([Geo.transform(lock, T(-10.5, 0, 0)), Geo.transform(lock, T(10.5, 0, 0))]), mat: 'trim' }],
    });

    // ---------- props for "How it works" (not in the component list) ----------
    add({
      key: 'phone', prop: true, group: 'prop', pos: [-8.6, 54.75, 5.6], explode: [-3, 7, 3],
      meshes: [
        { geo: rb(14.6, 0.78, 7.1, 0.38, 4), mat: 'phone' },
        { geo: rb(13.8, 0.06, 6.4, 0.3, 3), mat: 'screen', local: T(0, 0.4, 0), screen: true },
      ],
    });
    const trayGeo = Geo.merge([
      rb(42, 0.8, 30, 0.4, 3),
      Geo.transform(rb(42, 5, 0.8, 0.4, 3), T(0, 2.5, 14.6)),
      Geo.transform(rb(42, 5, 0.8, 0.4, 3), T(0, 2.5, -14.6)),
      Geo.transform(rb(0.8, 5, 30, 0.4, 3), T(20.6, 2.5, 0)),
      Geo.transform(rb(0.8, 5, 30, 0.4, 3), T(-20.6, 2.5, 0)),
    ]);
    add({ key: 'tray', prop: true, group: 'prop', pos: [62, 0.4, 0], meshes: [{ geo: trayGeo, mat: 'tray' }] });
    add({
      key: 'seat', prop: true, group: 'prop', pos: [-62, 37, -6],
      meshes: [
        { geo: rb(46, 72, 10, 4.5, 6), mat: 'seat' },
        { geo: rb(38, 22, 1.4, 0.6, 3), mat: 'pocket', local: T(0, -11, 8.2) },
      ],
    });

    // energy particles (charging animation)
    const dot = rb(0.7, 0.7, 0.7, 0.35, 4);
    for (let i = 0; i < 6; i++) {
      add({ key: 'spark' + i, prop: true, spark: i, group: 'prop', pos: [0, 0, 0], meshes: [{ geo: dot, mat: 'spark' }] });
    }
    return parts;
  }

  const MODULE_HOME = [0, 55.0, -2.4];

  window.PC.Model = { EDITIONS, materials, buildParts, MODULE_HOME, ACCENT };
})();
