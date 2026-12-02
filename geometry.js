// Procedural geometry: rounded boxes, cylinders, transforms and merging.
(function () {
  const { M4 } = window.PC;

  // Coordinates along one axis so that, after projecting onto the rounded
  // corner, vertices sit at evenly spaced angles on the arc.
  function axisCoords(half, r, m, flatSeg) {
    const inner = Math.max(half - r, 0);
    const a = [];
    for (let k = m; k >= 1; k--) a.push(-(inner + r * Math.tan((k / m) * (Math.PI / 4))));
    for (let k = 0; k <= flatSeg; k++) a.push(-inner + (2 * inner * k) / flatSeg);
    for (let k = 1; k <= m; k++) a.push(inner + r * Math.tan((k / m) * (Math.PI / 4)));
    return a;
  }

  function roundedBox(w, h, d, r, m = 5) {
    r = Math.max(0, Math.min(r, w / 2, h / 2, d / 2));
    const half = [w / 2, h / 2, d / 2];
    const inner = half.map((x) => x - r);
    const coords = half.map((hh) => axisCoords(hh, r, m, Math.max(1, Math.ceil(((hh - r) * 2) / 3))));
    const P = [], N = [], I = [];
    const faces = [[0, 1, 2], [1, 2, 0], [2, 0, 1]]; // [normal axis, u axis, v axis]
    for (const [na, u, v] of faces) {
      for (const s of [-1, 1]) {
        const cu = coords[u], cv = coords[v];
        const base = P.length / 3;
        for (let j = 0; j < cv.length; j++) {
          for (let i = 0; i < cu.length; i++) {
            const p = [0, 0, 0];
            p[na] = s * half[na];
            p[u] = cu[i];
            p[v] = cv[j];
            const inn = [0, 1, 2].map((k) => Math.max(-inner[k], Math.min(inner[k], p[k])));
            const o = [p[0] - inn[0], p[1] - inn[1], p[2] - inn[2]];
            const L = Math.hypot(o[0], o[1], o[2]);
            let n;
            if (L < 1e-9 || r === 0) {
              n = [0, 0, 0];
              n[na] = s;
            } else n = [o[0] / L, o[1] / L, o[2] / L];
            if (r === 0) P.push(p[0], p[1], p[2]);
            else P.push(inn[0] + n[0] * r, inn[1] + n[1] * r, inn[2] + n[2] * r);
            N.push(n[0], n[1], n[2]);
          }
        }
        const nu = cu.length;
        for (let j = 0; j < cv.length - 1; j++) {
          for (let i = 0; i < nu - 1; i++) {
            const a = base + j * nu + i, b = a + 1, c = a + nu, e = c + 1;
            I.push(a, b, e, a, e, c);
          }
        }
      }
    }
    return { positions: new Float32Array(P), normals: new Float32Array(N), indices: new Uint32Array(I) };
  }

  // Cylinder along Y, centred on the origin. Optional bevel-free caps.
  function cylinder(r, h, seg = 40, caps = true) {
    const P = [], N = [], I = [];
    const hh = h / 2;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      P.push(c * r, -hh, s * r, c * r, hh, s * r);
      N.push(c, 0, s, c, 0, s);
    }
    for (let i = 0; i < seg; i++) {
      const a = i * 2;
      I.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
    if (caps) {
      for (const sy of [-1, 1]) {
        const centre = P.length / 3;
        P.push(0, sy * hh, 0);
        N.push(0, sy, 0);
        for (let i = 0; i <= seg; i++) {
          const a = (i / seg) * Math.PI * 2;
          P.push(Math.cos(a) * r, sy * hh, Math.sin(a) * r);
          N.push(0, sy, 0);
        }
        for (let i = 0; i < seg; i++) I.push(centre, centre + 1 + i, centre + 2 + i);
      }
    }
    return { positions: new Float32Array(P), normals: new Float32Array(N), indices: new Uint32Array(I) };
  }

  function transform(g, m) {
    const P = new Float32Array(g.positions.length);
    const N = new Float32Array(g.normals.length);
    for (let i = 0; i < g.positions.length; i += 3) {
      const p = M4.point(m, [g.positions[i], g.positions[i + 1], g.positions[i + 2]]);
      P[i] = p[0]; P[i + 1] = p[1]; P[i + 2] = p[2];
      const n = M4.dir(m, [g.normals[i], g.normals[i + 1], g.normals[i + 2]]);
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      N[i] = n[0] / l; N[i + 1] = n[1] / l; N[i + 2] = n[2] / l;
    }
    return { positions: P, normals: N, indices: g.indices };
  }

  function merge(list) {
    let pc = 0, ic = 0;
    for (const g of list) { pc += g.positions.length; ic += g.indices.length; }
    const P = new Float32Array(pc), N = new Float32Array(pc), I = new Uint32Array(ic);
    let po = 0, io = 0;
    for (const g of list) {
      P.set(g.positions, po);
      N.set(g.normals, po);
      const off = po / 3;
      for (let i = 0; i < g.indices.length; i++) I[io + i] = g.indices[i] + off;
      po += g.positions.length;
      io += g.indices.length;
    }
    return { positions: P, normals: N, indices: I };
  }

  function plane(size) {
    const s = size / 2;
    return {
      positions: new Float32Array([-s, 0, -s, s, 0, -s, s, 0, s, -s, 0, s]),
      normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    };
  }

  window.PC.Geo = { roundedBox, cylinder, transform, merge, plane };
})();
