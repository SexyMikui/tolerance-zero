/* DEAD BY CASTELLS — démarrage, menus */
(function () {
  'use strict';
  const TZ = window.TZ;
  const $ = (s) => document.querySelector(s);
  const params = new URLSearchParams(location.search);

  const settings = { quality: 'medium', sens: 1, volume: 0.8, student: 0, diff: 1, map: 'atelier' };
  try { Object.assign(settings, JSON.parse(localStorage.getItem('tz-settings') || '{}')); } catch (e) {}
  if (settings.binds) Object.assign(TZ.binds, settings.binds);
  const save = () => { try { localStorage.setItem('tz-settings', JSON.stringify(settings)); } catch (e) {} };

  let renderer, game = null, hud, last = performance.now();
  let texQuality = null;

  function makeRenderer() {
    renderer = new THREE.WebGLRenderer({ antialias: settings.quality !== 'low', powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, settings.quality === 'high' ? 1.75 : settings.quality === 'medium' ? 1.25 : 0.85));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = settings.quality !== 'low';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.id = 'view';
    document.body.insertBefore(renderer.domElement, document.body.firstChild);
  }

  function ensureTextures() {
    if (texQuality === settings.quality) return;
    TZ.buildTextures(settings.quality);
    texQuality = settings.quality;
  }

  function startGame(mode) {
    $('#loading').style.display = 'flex';
    $('#menu').style.display = 'none';
    setTimeout(() => {
      applyCustom();
      if (game) game.dispose();
      game = null;
      ensureTextures();
      game = new TZ.Game(renderer, {
        mode, quality: settings.quality, sens: settings.sens, student: settings.student, diff: settings.diff, map: params.get('map') || settings.map, hud,
        onEnd: showEnd
      });
      window.game = game;
      $('#loading').style.display = 'none';
      if (mode !== 'menu') {
        TZ.audio.init();
        lock();
      } else {
        $('#menu').style.display = 'flex';
        if ($('#editor').classList.contains('open')) game.setPreview(curName());
      }
    }, 30);
  }

  function lock() {
    const c = renderer.domElement;
    if (c.requestPointerLock) { try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  }

  function showEnd(r) {
    if (document.exitPointerLock) document.exitPointerLock();
    $('#pause').style.display = 'none';
    const el = $('#end');
    let title, sub;
    if (r.mode === 'killer') {
      title = r.kills >= 4 ? 'REBUT TOTAL' : r.kills === 3 ? 'VICTOIRE IMPLACABLE' : r.kills === 2 ? 'ÉGALITÉ' : 'ÉCHEC';
      sub = `${r.kills} étudiant${r.kills > 1 ? 's' : ''} mis au rebut`;
    } else {
      const me = r.survivors.find((s) => s.isPlayer);
      title = me.state === 'escaped' ? 'TU T\'ES ÉCHAPPÉ(E)' : 'MIS(E) AU REBUT';
      sub = `${r.survivors.filter((s) => s.state === 'escaped').length} étudiant(s) sur 4 ont fui l'atelier`;
    }
    const rows = r.survivors.map((s) => `<tr class="${s.isPlayer ? 'me' : ''}"><td>${s.name}</td><td>${s.state === 'escaped' ? '🏃 Échappé(e)' : '💀 Rebut'}</td><td>${s.score.toLocaleString('fr-FR')} pts</td></tr>`).join('');
    const mm = Math.floor(r.time / 60), ss = Math.floor(r.time % 60).toString().padStart(2, '0');
    el.querySelector('.content').innerHTML = `
      <h1>${title}</h1><h3>${sub}</h3>
      <table>${rows}<tr class="k"><td>L'Opérateur</td><td>${r.kills} rebut(s)</td><td>${(r.killerScore | 0).toLocaleString('fr-FR')} pts</td></tr></table>
      <p class="meta">Durée ${mm}:${ss} · ${r.machines} pièce(s) usinée(s)</p>
      <div class="row"><button id="again">Rejouer</button><button id="tomenu" class="alt">Menu principal</button></div>`;
    el.style.display = 'flex';
    $('#again').onclick = () => { el.style.display = 'none'; startGame(r.mode); };
    $('#tomenu').onclick = () => { el.style.display = 'none'; startGame('menu'); };
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (game) game.update(dt);
    if (game && fpsEl) {
      fpsAcc += dt; fpsN++;
      if (fpsAcc > 0.5) { fpsEl.textContent = Math.round(fpsN / fpsAcc) + ' ips'; fpsAcc = 0; fpsN = 0; }
    }
  }
  let fpsEl = null, fpsAcc = 0, fpsN = 0;

  /* ---------- menu ---------- */
  function buildMenu() {
    const list = $('#students');
    list.innerHTML = TZ.STUDENTS.map((s, i) => `
      <button class="stu ${i === settings.student ? 'sel' : ''}" data-i="${i}">
        <span class="sw" style="background:#${s.coat.toString(16).padStart(6, '0')}"></span>
        <b>${s.name}</b><small>${s.desc}</small>
      </button>`).join('');
    list.querySelectorAll('.stu').forEach((b) => b.onclick = () => {
      settings.student = +b.dataset.i; save();
      if ($('#editor').classList.contains('open')) { fillEditor(); if (game && game.mode === 'menu') game.setPreview(TZ.STUDENTS[settings.student].name); }
      list.querySelectorAll('.stu').forEach((x) => x.classList.toggle('sel', x === b));
      TZ.audio.init(); TZ.audio.play('ui');
    });
    $('#play-s').onclick = () => { TZ.audio.init(); startGame('survivor'); };
    $('#play-k').onclick = () => { TZ.audio.init(); startGame('killer'); };
    const q = $('#opt-q');
    q.value = settings.quality;
    q.onchange = () => { settings.quality = q.value; save(); location.reload(); };
    const mp = $('#opt-m');
    mp.value = settings.map;
    mp.onchange = () => { settings.map = mp.value; save(); };
    const df = $('#opt-d');
    df.value = settings.diff;
    df.onchange = () => { settings.diff = +df.value; save(); };
    const sn = $('#opt-s');
    sn.value = settings.sens;
    sn.oninput = () => { settings.sens = +sn.value; save(); if (game) game.sens = settings.sens; };
    const vo = $('#opt-v');
    vo.value = settings.volume;
    vo.oninput = () => { settings.volume = +vo.value; save(); TZ.audio.setVolume(settings.volume); };
    TZ.audio.volume = settings.volume;
    $('#howto-btn').onclick = () => $('#howto').classList.toggle('open');
    $('#keys-btn').onclick = () => $('#keys').classList.toggle('open');
    $('#edit-btn').onclick = () => { const o = $('#editor').classList.toggle('open'); fillEditor(); if (game && game.mode === 'menu') game.setPreview(o ? TZ.STUDENTS[settings.student].name : null); };
    bindEditor();
    buildKeys();
    TZ.onLayout = buildKeys;
    $('#keys-reset').onclick = () => { Object.assign(TZ.binds, TZ.DEFAULT_BINDS); settings.binds = Object.assign({}, TZ.binds); save(); buildKeys(); };
    $('#resume').onclick = () => { $('#pause').style.display = 'none'; game.paused = false; lock(); };
    $('#quit').onclick = () => { $('#pause').style.display = 'none'; startGame('menu'); };
  }

  /* ---------- éditeur de personnage ---------- */
  const ORIGINAL = {};
  const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');
  function applyCustom() {
    if (!TZ.LOOKS) return;
    for (const name in TZ.LOOKS) {
      if (!ORIGINAL[name]) ORIGINAL[name] = Object.assign({}, TZ.LOOKS[name]);
      Object.assign(TZ.LOOKS[name], ORIGINAL[name], (settings.custom || {})[name] || {});
    }
  }
  function curName() { return TZ.STUDENTS[settings.student].name; }
  function fillEditor() {
    applyCustom();
    const L = TZ.LOOKS && TZ.LOOKS[curName()];
    if (!L) return;
    $('#ed-model').value = L.model; $('#ed-hairStyle').value = L.hairStyle; $('#ed-gear').value = L.gear || 'none';
    for (const k of ['skin', 'hair', 'eyes', 'top', 'pants', 'shoes', 'accent']) $('#ed-' + k).value = hex(L[k] == null ? 0x888888 : L[k]);
    $('#ed-coat').checked = !!L.coat; $('#ed-vest').checked = !!L.vest; $('#ed-reflect').checked = !!L.reflect; $('#ed-gloves').checked = L.hands === 'glove';
  }
  function bindEditor() {
    const changed = (patch) => {
      const n = curName();
      settings.custom = settings.custom || {};
      settings.custom[n] = Object.assign(settings.custom[n] || {}, patch);
      save(); applyCustom();
      if (game && game.mode === 'menu') game.setPreview(n);
    };
    for (const k of ['model', 'hairStyle', 'gear']) $('#ed-' + k).onchange = (e) => changed({ [k]: e.target.value });
    for (const k of ['skin', 'hair', 'eyes', 'top', 'pants', 'shoes', 'accent']) $('#ed-' + k).onchange = (e) => changed({ [k]: parseInt(e.target.value.slice(1), 16) });
    $('#ed-coat').onchange = (e) => changed({ coat: e.target.checked });
    $('#ed-vest').onchange = (e) => changed({ vest: e.target.checked });
    $('#ed-reflect').onchange = (e) => changed({ reflect: e.target.checked });
    $('#ed-gloves').onchange = (e) => changed({ hands: e.target.checked ? 'glove' : 'skin' });
    $('#ed-reset').onclick = () => {
      if (settings.custom) delete settings.custom[curName()];
      save(); applyCustom(); fillEditor();
      if (game && game.mode === 'menu') game.setPreview(curName());
    };
  }

  /* ---------- configuration des touches ---------- */
  let waiting = null;
  function buildKeys() {
    const el = $('#keys-list');
    el.innerHTML = TZ.ACTIONS.map(([a, label]) => `<span>${label}</span><button data-a="${a}" class="${waiting === a ? 'wait' : ''}">${waiting === a ? '…' : TZ.keyLabel(TZ.binds[a])}</button>`).join('');
    el.querySelectorAll('button').forEach((b) => b.onclick = (e) => { e.stopPropagation(); waiting = b.dataset.a; buildKeys(); });
  }
  function assign(code) {
    const a = waiting;
    waiting = null;
    if (code !== 'Escape') {
      // une touche déjà utilisée est échangée avec l'ancienne
      const other = Object.keys(TZ.binds).find((k) => k !== a && TZ.binds[k] === code);
      if (other) TZ.binds[other] = TZ.binds[a];
      TZ.binds[a] = code;
      settings.binds = Object.assign({}, TZ.binds);
      save();
    }
    buildKeys();
  }
  window.addEventListener('keydown', (e) => { if (waiting) { e.preventDefault(); e.stopImmediatePropagation(); assign(e.code); } }, true);
  window.addEventListener('mousedown', (e) => {
    if (!waiting) return;
    e.preventDefault(); e.stopImmediatePropagation(); assign('Mouse' + e.button);
  }, true);

  function bindInput() {
    const isGame = () => game && game.mode !== 'menu' && !game.paused;
    window.addEventListener('keydown', (e) => {
      if (!isGame()) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      game.keyDown(e.code);
    });
    window.addEventListener('keyup', (e) => { if (game) game.keyUp(e.code); });
    window.addEventListener('mousemove', (e) => {
      if (isGame() && document.pointerLockElement) game.mouseMove(e.movementX || 0, e.movementY || 0);
    });
    window.addEventListener('mousedown', (e) => {
      if (!isGame()) return;
      if (!document.pointerLockElement) { lock(); return; }
      game.mouseBtn(e.button, true);
    });
    window.addEventListener('mouseup', (e) => { if (game) game.mouseBtn(e.button, false); });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && game && game.mode !== 'menu' && !game.over && $('#end').style.display !== 'flex') {
        game.paused = true;
        game.keys = {};
        game.mouse.lmb = game.mouse.rmb = false;
        $('#pause').style.display = 'flex';
      }
    });
    window.addEventListener('resize', () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      if (game) game.resize();
    });
    window.addEventListener('blur', () => { if (game) game.keys = {}; });
  }

  window.addEventListener('load', () => {
    if (!window.THREE || !THREE.EffectComposer) { $('#loading').innerHTML = '<p>Impossible de charger Three.js.</p>'; return; }
    makeRenderer();
    hud = new TZ.HUD();
    fpsEl = $('#fps');
    buildMenu();
    bindInput();
    ensureTextures();
    const go = () => {
    if (params.has('debugmap')) {
      const g = new TZ.Game(renderer, { mode: 'menu', quality: settings.quality, hud });
      const c = g.world.debugCanvas();
      c.style.cssText = 'position:fixed;left:0;top:0;z-index:99;width:' + c.width * 1.5 + 'px';
      document.body.appendChild(c);
    }
    const auto = params.get('auto');
    startGame(auto === 'survivor' || auto === 'killer' ? auto : 'menu');
    requestAnimationFrame(loop);
    };
    (TZ.loadModels ? TZ.loadModels() : Promise.resolve(false)).then(go, go);
  });
})();
