// App: state, camera, animation, picking and the side panel.
(function () {
  const { M4, V3, hexLin, Ease, Renderer, Model } = window.PC;
  const T = M4.translate;
  const $ = (s) => document.querySelector(s);

  const canvas = $('#gl');
  let R;
  try {
    R = new Renderer(canvas);
  } catch (err) {
    console.error(err);
    $('#nogl').hidden = false;
    $('#hint').hidden = true;
    return;
  }

  // ---------- model ----------
  const parts = Model.buildParts();
  parts.forEach((p, i) => {
    p.id = i + 1;
    p.gl = p.meshes.map((m) => ({ ...m, mesh: R.mesh(m.geo), geo: null }));
  });
  const byKey = Object.fromEntries(parts.map((p) => [p.key, p]));
  const components = [];
  parts.forEach((p) => {
    if (!p.prop && !components.find((c) => c.n === p.n)) components.push(p);
  });
  components.sort((a, b) => a.n - b.n);

  // ---------- state ----------
  const HOME = Model.MODULE_HOME;
  const S = {
    edition: 'original',
    colour: 'silver',
    explode: 0,
    handle: 0,
    labels: true,
    autorotate: false,
    selected: 0,
    mode: 'explore',
    step: -1,
    module: { pos: HOME.slice(), rx: 0 },
    eject: 0,
    props: { phone: 0, tray: 0, seat: 0 },
    charge: 0,
    flow: 0,
    padGlow: 0,
    led: 0.5,
    ledGreen: 0,
    float: null,
    timer: null,
  };
  let mats = Model.materials(S.edition, S.colour);

  const VIEWS = {
    home: { target: [0, 30, 0], yaw: 0.62, pitch: 0.2, dist: 158 },
    charge: { target: [-3, 51, 2], yaw: 0.32, pitch: 0.58, dist: 84 },
    eject: { target: [0, 58, 0], yaw: -0.6, pitch: 0.3, dist: 82 },
    tray: { target: [31, 18, 0], yaw: 0.16, pitch: 0.42, dist: 175 },
    seat: { target: [-31, 32, 0], yaw: 0.04, pitch: 0.14, dist: 190 },
  };
  const cam = JSON.parse(JSON.stringify(VIEWS.home));

  // ---------- tweens ----------
  const tweens = [];
  function tween(obj, key, to, dur, ease = Ease.inOut) {
    return new Promise((res) => {
      for (let i = tweens.length - 1; i >= 0; i--) {
        if (tweens[i].obj === obj && tweens[i].key === key) {
          tweens[i].res();
          tweens.splice(i, 1);
        }
      }
      const from = Array.isArray(obj[key]) ? obj[key].slice() : obj[key];
      if (dur <= 0) {
        obj[key] = Array.isArray(to) ? to.slice() : to;
        res();
        return;
      }
      tweens.push({ obj, key, from, to, dur, t0: performance.now(), ease, res });
    });
  }
  function updateTweens(now) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const t = tweens[i];
      const k = Math.min(1, (now - t.t0) / t.dur);
      const e = t.ease(k);
      if (Array.isArray(t.from)) t.obj[t.key] = t.from.map((f, j) => f + (t.to[j] - f) * e);
      else t.obj[t.key] = t.from + (t.to - t.from) * e;
      if (k >= 1) {
        tweens.splice(i, 1);
        t.res();
      }
    }
  }
  function flyCam(v, dur = 1400) {
    let yaw = v.yaw;
    while (yaw - cam.yaw > Math.PI) yaw -= Math.PI * 2;
    while (yaw - cam.yaw < -Math.PI) yaw += Math.PI * 2;
    tween(cam, 'target', v.target, dur);
    tween(cam, 'yaw', yaw, dur);
    tween(cam, 'pitch', v.pitch, dur);
    return tween(cam, 'dist', v.dist, dur);
  }
  const moveModule = (pos, rx, dur) =>
    Promise.all([tween(S.module, 'pos', pos, dur), tween(S.module, 'rx', rx, dur)]);

  // ---------- transforms ----------
  function lift() {
    return 9 * S.explode;
  }
  function moduleMatrix() {
    const m = S.module;
    const ex = byKey.module.explode;
    const e = S.explode;
    return M4.chain(
      T(ex[0] * e, ex[1] * e + lift(), ex[2] * e),
      T(m.pos[0], m.pos[1], m.pos[2]),
      M4.rotX(m.rx)
    );
  }
  function partMatrix(p) {
    const e = S.explode;
    const L = lift();
    if (p.group === 'module') return moduleMatrix();
    if (p.group === 'handle')
      return T(p.pos[0] + p.explode[0] * e, p.pos[1] + S.handle + p.explode[1] * e + L, p.pos[2] + p.explode[2] * e);
    if (p.key === 'guards') {
      const s = 1 + 0.12 * e;
      return M4.mul(T(p.pos[0], p.pos[1] + L, p.pos[2]), M4.scale(s, s, s));
    }
    if (p.key === 'eject') return T(p.pos[0] + p.explode[0] * e, p.pos[1] - S.eject * 0.28 + p.explode[1] * e + L, p.pos[2] + p.explode[2] * e);
    if (p.key === 'tray' || p.key === 'seat') return T(p.pos[0], p.pos[1], p.pos[2]);
    if (p.spark !== undefined) return sparkMatrix(p.spark);
    return T(p.pos[0] + p.explode[0] * e, p.pos[1] + p.explode[1] * e + L, p.pos[2] + p.explode[2] * e);
  }
  function sparkMatrix(i) {
    const a = M4.point(moduleMatrix(), [-4.6, 1.4, 2.7]);
    const pad = byKey.pad;
    const b = [pad.pos[0], pad.pos[1] + 1.4 + lift(), pad.pos[2]];
    const u = (performance.now() / 1000 * 0.55 + i / 6) % 1;
    const mid = V3.add(V3.lerp(a, b, 0.5), [0, 4.5, 0]);
    const p = V3.lerp(V3.lerp(a, mid, u), V3.lerp(mid, b, u), u);
    return T(p[0], p[1], p[2]);
  }
  function sparkAlpha(i) {
    const u = (performance.now() / 1000 * 0.55 + i / 6) % 1;
    return S.flow * Math.sin(u * Math.PI);
  }

  // ---------- frame ----------
  let viewProj = M4.ident();
  let eye = [0, 0, 0];
  function cameraMatrices() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    const cp = Math.cos(cam.pitch);
    eye = V3.add(cam.target, [cam.dist * cp * Math.sin(cam.yaw), cam.dist * Math.sin(cam.pitch), cam.dist * cp * Math.cos(cam.yaw)]);
    const proj = M4.perspective((32 * Math.PI) / 180, w / h, 1, 3000);
    const view = M4.lookAt(eye, cam.target, [0, 1, 0]);
    viewProj = M4.mul(proj, view);
  }

  const GREEN = hexLin('#3FCB72');
  const ORANGE = Model.ACCENT;
  function buildItems(t) {
    const items = [];
    for (const p of parts) {
      let alpha = 1;
      if (p.key === 'phone') alpha = S.props.phone;
      else if (p.key === 'tray') alpha = S.props.tray;
      else if (p.key === 'seat') alpha = S.props.seat;
      else if (p.spark !== undefined) alpha = sparkAlpha(p.spark);
      if (alpha <= 0.003) continue;
      const M = partMatrix(p);
      const hi = S.selected && p.n === S.selected ? 0.55 + 0.35 * Math.sin(t * 4) : 0;
      for (const g of p.gl) {
        const base = g.mat === 'spark' ? { color: ORANGE, metal: 0, rough: 0.4 } : mats[g.mat];
        const mat = Object.assign({}, base, { alpha });
        if (g.mat === 'spark') mat.emis = [2.4, 0.75, 0.25];
        if (g.led) {
          const pulse = S.ledGreen > 0.5 ? 0.65 + 0.35 * Math.sin(t * 5) : 1;
          const c = V3.lerp(ORANGE, GREEN, S.ledGreen);
          mat.emis = V3.mul(c, 2.2 * S.led * pulse);
        }
        if (g.glow) mat.emis = V3.mul(ORANGE, 1.6 * S.padGlow * (0.75 + 0.25 * Math.sin(t * 3)));
        if (g.screen) {
          const c = V3.lerp([0.85, 0.1, 0.04], GREEN, Math.min(1, S.charge * 1.4));
          mat.emis = V3.mul(c, 0.32);
        }
        items.push({ mesh: g.mesh, model: g.local ? M4.mul(M, g.local) : M, mat, hi, pickId: p.prop ? 0 : p.id });
      }
    }
    return items;
  }

  function blobs() {
    const L = lift();
    const k = 1 - Math.min(0.6, L / 20);
    return [
      { x: 0, z: 0, hx: 20.5, hz: 12, k, r: 3 },
      { x: 62, z: 0, hx: 21, hz: 15, k: S.props.tray * 0.9, r: 1 },
      { x: -62, z: -6, hx: 24, hz: 5, k: S.props.seat * 0.9, r: 4 },
    ];
  }

  // ---------- labels ----------
  const labelsEl = $('#labels');
  const tagEls = components.map((p) => {
    const b = document.createElement('button');
    b.className = 'tag';
    b.innerHTML = `<b>${p.n}</b><span>${p.name}</span>`;
    b.setAttribute('aria-label', p.name);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      select(p.n, true);
    });
    labelsEl.appendChild(b);
    return { p, el: b };
  });
  function project(world) {
    const c = M4.point(viewProj, world);
    if (c[3] <= 0) return null;
    return [(c[0] * 0.5 + 0.5) * canvas.clientWidth, (1 - (c[1] * 0.5 + 0.5)) * canvas.clientHeight];
  }
  function anchorWorld(p) {
    return M4.point(partMatrix(p), p.anchor || [0, 0, 0]);
  }
  const floatEl = $('#floattag');
  function updateOverlays() {
    const show = S.labels && S.mode === 'explore';
    for (const { p, el } of tagEls) {
      const s = show ? project(anchorWorld(p)) : null;
      if (!s) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = '';
      el.style.transform = `translate(${s[0] - 13}px, ${s[1] - 13}px)`;
      el.classList.toggle('on', S.selected === p.n);
    }
    if (S.float) {
      let w;
      if (S.float.at === 'phone') w = M4.point(partMatrix(byKey.phone), [0, 1, 0]);
      else w = M4.point(moduleMatrix(), [0, 1.6, 0]);
      const s = project(w);
      const text = typeof S.float.text === 'function' ? S.float.text() : S.float.text;
      if (s) {
        floatEl.hidden = false;
        floatEl.textContent = text;
        floatEl.style.left = s[0] + 'px';
        floatEl.style.top = s[1] + 'px';
      }
    } else floatEl.hidden = true;

    if (S.timer) {
      const k = Math.min(1, (performance.now() - S.timer.t0) / S.timer.dur);
      $('#timer').hidden = false;
      $('#timer-bar').style.strokeDashoffset = String(176 * (1 - k));
      $('#timer-t').textContent = k >= 1 ? '5 s ✓' : (k * 5).toFixed(1) + ' s';
    } else $('#timer').hidden = true;
  }

  // ---------- loop ----------
  let last = performance.now();
  let dragging = false;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    updateTweens(now);
    if (S.autorotate && !dragging && S.mode === 'explore') cam.yaw += dt * 0.18;
    cameraMatrices();
    const items = buildItems(now / 1000);
    R.draw(items, viewProj, eye, blobs(), now / 1000);
    updateOverlays();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---------- input ----------
  const pointers = new Map();
  let downAt = null, pinch0 = 0, dist0 = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 1) downAt = [e.clientX, e.clientY, performance.now()];
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]);
      dist0 = cam.dist;
    }
    dragging = true;
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 1) {
      const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
      stopCamTweens();
      cam.yaw -= dx * 0.008;
      cam.pitch = Math.max(-0.1, Math.min(1.35, cam.pitch + dy * 0.006));
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      stopCamTweens();
      cam.dist = clampDist(dist0 * (pinch0 / Math.max(d, 1)));
    }
  });
  const end = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      dragging = false;
      canvas.classList.remove('dragging');
      if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 5 && performance.now() - downAt[2] < 500) {
        const r = canvas.getBoundingClientRect();
        handleClick(e.clientX - r.left, e.clientY - r.top);
      }
      downAt = null;
    }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    stopCamTweens();
    cam.dist = clampDist(cam.dist * Math.exp(e.deltaY * 0.001));
  }, { passive: false });
  const clampDist = (d) => Math.max(38, Math.min(340, d));
  function stopCamTweens() {
    for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].obj === cam) { tweens[i].res(); tweens.splice(i, 1); }
  }

  function handleClick(x, y) {
    if (S.mode !== 'explore') return;
    const id = R.pickAt(buildItems(performance.now() / 1000), viewProj, x, y);
    const p = parts.find((q) => q.id === id);
    select(p ? p.n : 0, false);
  }

  // ---------- panel: explore ----------
  const infoH = $('#info-h'), infoP = $('#info-p');
  const partsList = $('#parts');
  components.forEach((p) => {
    const li = document.createElement('li');
    li.innerHTML = `<button data-n="${p.n}"><b>${p.n}</b><span>${p.name}</span></button>`;
    li.querySelector('button').addEventListener('click', () => select(p.n, true));
    partsList.appendChild(li);
  });

  function select(n, focus) {
    S.selected = S.selected === n && !focus ? 0 : n;
    partsList.querySelectorAll('button').forEach((b) => b.classList.toggle('on', Number(b.dataset.n) === S.selected));
    const p = components.find((c) => c.n === S.selected);
    if (p) {
      infoH.textContent = p.name;
      infoP.textContent = p.info;
      if (focus) {
        const a = anchorWorld(p);
        flyCam({ target: V3.lerp(VIEWS.home.target, a, 0.55), yaw: cam.yaw, pitch: cam.pitch, dist: Math.min(cam.dist, 105) }, 800);
      }
    } else {
      infoH.textContent = 'Click any part';
      infoP.textContent = 'Click a component on the model or in the list to see what it does.';
    }
  }

  function renderSwatches() {
    const ed = Model.EDITIONS[S.edition];
    const box = $('#swatches');
    box.innerHTML = '';
    ed.colours.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'sw' + (c.key === S.colour ? ' on' : '');
      b.style.background = c.metal
        ? `linear-gradient(135deg, ${c.hex} 0%, #ffffff55 45%, ${c.hex} 60%, ${c.hex} 100%), ${c.hex}`
        : c.hex;
      b.title = c.name;
      b.setAttribute('aria-label', c.name);
      b.addEventListener('click', () => {
        S.colour = c.key;
        applyMaterials();
      });
      box.appendChild(b);
    });
    const cur = ed.colours.find((c) => c.key === S.colour);
    $('#colour-name').textContent = cur ? cur.name : '';
  }
  function applyMaterials() {
    const ed = Model.EDITIONS[S.edition];
    if (!ed.colours.find((c) => c.key === S.colour)) S.colour = ed.colours[0].key;
    mats = Model.materials(S.edition, S.colour);
    renderSwatches();
    document.querySelectorAll('#editions button').forEach((b) => b.classList.toggle('on', b.dataset.edition === S.edition));
  }
  document.querySelectorAll('#editions button').forEach((b) =>
    b.addEventListener('click', () => {
      S.edition = b.dataset.edition;
      applyMaterials();
    })
  );
  renderSwatches();

  $('#explode').addEventListener('input', (e) => {
    if (S.mode !== 'explore') return;
    tween(S, 'explode', Number(e.target.value) / 100, 300, Ease.out);
  });
  $('#btn-handle').addEventListener('click', (e) => {
    const up = S.handle < 15;
    tween(S, 'handle', up ? 32 : 0, 900);
    e.currentTarget.classList.toggle('on', up);
    e.currentTarget.textContent = up ? 'Retract handle' : 'Extend handle';
  });
  $('#btn-labels').addEventListener('click', (e) => {
    S.labels = !S.labels;
    e.currentTarget.classList.toggle('on', S.labels);
    e.currentTarget.textContent = S.labels ? 'Labels on' : 'Labels off';
  });
  $('#btn-rotate').addEventListener('click', (e) => {
    S.autorotate = !S.autorotate;
    e.currentTarget.classList.toggle('on', S.autorotate);
  });
  $('#btn-reset').addEventListener('click', () => flyCam(VIEWS.home, 900));

  // ---------- panel: how it works ----------
  const STEPS = [
    { title: 'Charge everything', short: 'Phone on the lid, laptop on USB-C.',
      text: 'The 99 Wh module powers your phone on the wireless pad and up to three devices through its USB-C PD ports, while you walk to the gate.' },
    { title: 'Eject in five seconds', short: 'One press, module out.',
      text: 'Press the orange button and lift. The module is out in about five seconds: no tools, no unpacking at security.' },
    { title: 'Into the tray', short: '99 Wh is etched on top.',
      text: 'The rating is laser-etched on the module, so security can check it without opening your bag. The case goes through like any other.' },
    { title: 'Seat pocket', short: 'A power bank on its own.',
      text: 'On board, the module works alone as a USB-C power bank, exactly where airline rules want batteries: with you in the cabin.' },
    { title: 'Click back in', short: 'Swap or spare at any boutique.',
      text: 'After the flight it clicks back in. Batteries age, shells don’t: swap the module at a RIMOWA boutique (€150) or carry a spare (€250).' },
  ];
  const stepsEl = $('#steps');
  STEPS.forEach((s, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<button><b>${i + 1}</b><span><strong>${s.title}</strong><small>${s.short}</small></span></button>`;
    li.querySelector('button').addEventListener('click', () => {
      autoplay = false;
      updatePlay();
      runStep(i);
    });
    stepsEl.appendChild(li);
  });

  let stepToken = 0;
  let autoplay = false;
  function updatePlay() {
    $('#btn-play').textContent = autoplay ? '❚❚ Pause' : '▶ Play all';
  }
  function showCaption(i) {
    const c = $('#caption');
    c.hidden = false;
    c.style.animation = 'none';
    void c.offsetWidth;
    c.style.animation = '';
    $('#cap-k').textContent = `Step ${i + 1} of ${STEPS.length}`;
    $('#cap-h').textContent = STEPS[i].title;
    $('#cap-p').textContent = STEPS[i].text;
    stepsEl.querySelectorAll('button').forEach((b, j) => b.classList.toggle('on', j === i));
  }

  async function moduleHome(alive, fast) {
    const p = S.module.pos;
    if (V3.len(V3.sub(p, HOME)) < 0.5 && Math.abs(S.module.rx) < 0.01) return;
    const top = HOME[1] + 11;
    await moveModule([p[0], Math.max(p[1], top), p[2]], 0, fast ? 500 : 900);
    if (!alive()) return;
    await moveModule([HOME[0], top, HOME[2]], 0, fast ? 900 : 1500);
    if (!alive()) return;
    await moveModule(HOME, 0, fast ? 500 : 900);
  }

  async function runStep(i) {
    const tok = ++stepToken;
    const alive = () => tok === stepToken && S.mode === 'how';
    S.step = i;
    S.float = null;
    S.timer = null;
    showCaption(i);
    tween(S, 'explode', 0, 500);
    tween(S, 'handle', 0, 600);
    if (i !== 0) {
      tween(S.props, 'phone', 0, 400);
      tween(S, 'flow', 0, 300);
      tween(S, 'padGlow', 0, 400);
      S.ledGreen = 0;
    }
    if (i !== 2) tween(S.props, 'tray', 0, 600);
    if (i !== 3) tween(S.props, 'seat', 0, 600);

    if (i === 0) {
      flyCam(VIEWS.charge);
      await moduleHome(alive, true);
      if (!alive()) return;
      S.charge = 0.03;
      S.ledGreen = 1;
      tween(S, 'led', 1, 300);
      await tween(S.props, 'phone', 1, 600);
      if (!alive()) return;
      S.float = { at: 'phone', text: () => `Phone ${Math.round(S.charge * 100)}%` };
      tween(S, 'padGlow', 1, 500);
      tween(S, 'flow', 1, 400);
      await tween(S, 'charge', 1, 6000, Ease.lin);
      if (!alive()) return;
      tween(S, 'flow', 0, 600);
      tween(S, 'padGlow', 0.3, 800);
    } else if (i === 1) {
      flyCam(VIEWS.eject);
      await moduleHome(alive, true);
      if (!alive()) return;
      tween(S, 'led', 1, 300);
      S.timer = { t0: performance.now(), dur: 5000 };
      await tween(S, 'eject', 1, 220);
      await tween(S, 'eject', 0, 260);
      if (!alive()) return;
      await moveModule([HOME[0], HOME[1] + 0.7, HOME[2]], 0, 600);
      if (!alive()) return;
      await moveModule([HOME[0], HOME[1] + 9, HOME[2]], 0, 1900);
      if (!alive()) return;
      await moveModule([HOME[0], HOME[1] + 11, HOME[2] + 9], -0.35, 1900);
    } else if (i === 2) {
      flyCam(VIEWS.tray);
      await tween(S.props, 'tray', 1, 600);
      if (!alive()) return;
      const p = S.module.pos;
      await moveModule([p[0], Math.max(p[1], HOME[1] + 11), p[2]], 0, 700);
      if (!alive()) return;
      await moveModule([62, 24, 0], 0, 1700);
      if (!alive()) return;
      await moveModule([62, 2.45, 0], 0, 1000);
      if (!alive()) return;
      S.float = { at: 'module', text: '99 Wh · laser-etched' };
    } else if (i === 3) {
      flyCam(VIEWS.seat);
      tween(S.props, 'seat', 1, 800);
      const p = S.module.pos;
      await moveModule([p[0], Math.max(p[1], HOME[1] + 11), p[2]], 0, 800);
      if (!alive()) return;
      await moveModule([-62, 54, 0.2], -Math.PI / 2, 2000);
      if (!alive()) return;
      await moveModule([-62, 38.5, 0.2], -Math.PI / 2, 1100);
      if (!alive()) return;
      S.float = { at: 'module', text: 'Works alone as a USB-C power bank' };
    } else if (i === 4) {
      flyCam(VIEWS.home);
      await moduleHome(alive, false);
      if (!alive()) return;
      S.float = { at: 'module', text: 'Click. Ready for the next flight.' };
    }
    if (autoplay && alive()) {
      await new Promise((r) => setTimeout(r, 2600));
      if (!autoplay || !alive()) return;
      if (i < STEPS.length - 1) runStep(i + 1);
      else {
        autoplay = false;
        updatePlay();
      }
    }
  }

  $('#btn-prev').addEventListener('click', () => {
    autoplay = false;
    updatePlay();
    runStep(Math.max(0, S.step - 1));
  });
  $('#btn-next').addEventListener('click', () => {
    autoplay = false;
    updatePlay();
    runStep(Math.min(STEPS.length - 1, S.step + 1));
  });
  $('#btn-play').addEventListener('click', () => {
    autoplay = !autoplay;
    updatePlay();
    if (autoplay) runStep(S.step >= STEPS.length - 1 || S.step < 0 ? 0 : S.step + 1);
  });

  // ---------- tabs ----------
  function setTab(tab) {
    document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    document.querySelectorAll('.pane').forEach((p) => (p.hidden = p.dataset.pane !== tab));
    const wasHow = S.mode === 'how';
    S.mode = tab === 'how' ? 'how' : 'explore';
    if (S.mode === 'how' && !wasHow) {
      select(0, false);
      S.autorotate = false;
      $('#btn-rotate').classList.remove('on');
      $('#explode').value = 0;
      $('#hint').hidden = true;
      runStep(0);
    } else if (S.mode === 'explore' && wasHow) {
      stepToken++;
      autoplay = false;
      updatePlay();
      S.step = -1;
      S.float = null;
      S.timer = null;
      $('#caption').hidden = true;
      $('#hint').hidden = false;
      tween(S.props, 'phone', 0, 400);
      tween(S.props, 'tray', 0, 500);
      tween(S.props, 'seat', 0, 500);
      tween(S, 'flow', 0, 300);
      tween(S, 'padGlow', 0, 300);
      S.ledGreen = 0;
      tween(S, 'led', 0.5, 300);
      const tok = stepToken;
      moduleHome(() => tok === stepToken, true);
      flyCam(VIEWS.home);
    }
  }
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));

  // Deep links: #how starts the walkthrough, #specs opens the specs.
  if (location.hash === '#how') setTab('how');
  if (location.hash === '#specs') setTab('specs');

  // for testing / embedding
  window.PC.app = { S, cam, runStep, setTab, select };
})();
