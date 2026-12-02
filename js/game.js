/* DEAD BY CASTELLS — boucle de jeu, règles, contrôles */
(function () {
  'use strict';
  const TZ = window.TZ;
  const A = () => TZ.audio;

  const SPEED = { walk: 2.26, run: 4.0, crouch: 1.13, crawl: 0.7, killer: 4.6, carry: 4.1, dash: 10.5 };
  const R_S = 0.32, R_K = 0.42;
  const TERROR = 24;
  const CLAMP_STAGE = 90;
  const MACHINES_NEEDED = 5;

  class Survivor {
    constructor(game, def, idx, isPlayer) {
      this.game = game;
      this.def = def;
      this.idx = idx;
      this.isPlayer = isPlayer;
      this.rig = TZ.makeStudent(def);
      game.scene.add(this.rig.root);
      this.x = 0; this.z = 0; this.yaw = 0;
      this.health = 2;
      this.state = 'normal';
      this.stage = 0; this.clampT = 0;
      this.crouch = false; this.run = false;
      this.moveX = 0; this.moveZ = 0; this.speed = 0; this.curSpeed = 0;
      this.hasteT = 0; this.slowT = 0; this.revealT = 0;
      this.act = null;
      this.wiggle = 0;
      this.footT = 0; this.bloodT = 0; this.stepT = 0;
      this.locker = null; this.clamp = null;
      this.score = { obj: 0, survie: 0, altruisme: 0, audace: 0 };
      this.ai = isPlayer ? null : new TZ.SurvivorAI(game, this);
      this.vault = null;
      this.downT = 0;
    }
    get alive() { return this.state !== 'dead' && this.state !== 'escaped'; }
    get active() { return this.state === 'normal' || this.state === 'act' || this.state === 'vault'; }
  }

  class Killer {
    constructor(game, isPlayer) {
      this.game = game;
      this.isPlayer = isPlayer;
      this.rig = TZ.makeOperator();
      game.scene.add(this.rig.root);
      this.x = 0; this.z = 0; this.yaw = 0; this.pitch = 0;
      this.state = 'normal';
      this.moveX = 0; this.moveZ = 0; this.speed = 0; this.curSpeed = 0;
      this.slowT = 0; this.slowK = 1;
      this.atkT = 0; this.atkHit = false;
      this.chargeT = 0; this.dashT = 0; this.g00CD = 0; this.chipCD = 0; this.throwT = 0;
      this.stunT = 0;
      this.act = null;
      this.carrying = null;
      this.stepT = 0;
      this.ai = isPlayer ? null : new TZ.KillerAI(game, this);
      this.score = { brutalite: 0, chasse: 0, sacrifices: 0 };
      // tache rouge devant le tueur
      this.redLight = new THREE.SpotLight(0xff1a00, isPlayer ? 0 : 3, 12, 0.55, 0.7, 1.5);
      game.scene.add(this.redLight);
      game.scene.add(this.redLight.target);
      this.eyeLight = { position: new THREE.Vector3(), intensity: 0 };
    }
  }

  class Game {
    constructor(renderer, opts) {
      this.renderer = renderer;
      this.opts = opts;
      this.mode = opts.mode; // menu | survivor | killer
      this.quality = opts.quality || 'medium';
      this.diff = opts.diff == null ? 1 : opts.diff; // 0 facile, 1 normal, 2 cauchemar
      const scene = (this.scene = new THREE.Scene());
      scene.background = new THREE.Color(0x07090c);
      this.mapId = opts.map === 'random' || !opts.map ? (this.mode === 'menu' ? 'atelier' : TZ.pick(TZ.MAP_LIST || ['atelier'])) : opts.map;
      const MD = (TZ.MAPS && TZ.MAPS[this.mapId]) || {};
      const fog = MD.fog || { color: 0x05070a, density: 0.052 };
      scene.fog = new THREE.FogExp2(fog.color, this.mode === 'menu' ? fog.density * 0.8 : fog.density);
      scene.background.setHex(fog.color);
      this.camera = new THREE.PerspectiveCamera(this.mode === 'killer' ? 78 : 68, window.innerWidth / window.innerHeight, 0.05, 120);
      scene.add(this.camera);
      this.world = new TZ.World(scene, this.quality, this.mapId);
      this.fx = new TZ.FX(scene);
      this.hud = opts.hud;
      this.time = 0;
      this.over = false;
      this.paused = false;
      this.keys = {};
      this.pressed = {};
      this.mouse = { dx: 0, dy: 0, lmb: false, rmb: false, lmbP: false };
      this.camYaw = 0; this.camPitch = -0.15;
      this.sens = opts.sens || 1;
      this.noises = [];
      this.traces = [];
      this.machinesDone = 0;
      this.powered = false;
      this.collapseT = null;
      this.chaseLoop = null;
      this.siren = null;
      this.spectate = 0;
      this.skill = null;
      this.skillCD = 3;
      this.redPulse = 0;
      this.flash = 0;
      this.shake = 0;
      this.noteMarks = [];
      this.setupComposer();
      this.spawn();
      this.linearize();
    }

    /* les couleurs saisies en hexadécimal sont en sRGB : conversion en linéaire */
    linearize() {
      const conv = (m) => {
        if (!m || m.isShaderMaterial || m.userData.lin) return;
        m.userData.lin = true;
        if (m.color) m.color.convertSRGBToLinear();
        if (m.emissive) m.emissive.convertSRGBToLinear();
      };
      this.scene.traverse((o) => {
        if (!o.material) return;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(conv);
      });
      conv(this.fx.footMat);
      conv(this.fx.bloodMat);
      if (this.scene.fog) this.scene.fog.color.convertSRGBToLinear();
      this.scene.background.convertSRGBToLinear();
    }

    setupComposer() {
      const r = this.renderer;
      const w = window.innerWidth, h = window.innerHeight;
      this.composer = new THREE.EffectComposer(r);
      this.composer.addPass(new THREE.RenderPass(this.scene, this.camera));
      if (this.quality !== 'low') {
        this.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(w, h), 0.75, 0.55, 0.78);
        this.composer.addPass(this.bloom);
      }
      this.final = new THREE.ShaderPass(TZ.FinalShader);
      this.composer.addPass(this.final);
    }
    resize() {
      const w = window.innerWidth, h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.composer.setSize(w, h);
      this.fx.resize();
    }

    /* ---------------- apparition ---------------- */
    spawn() {
      const W = this.world;
      if (this.mode === 'menu') {
        const k = (this.killer = new Killer(this, false));
        k.ai = null;
        k.x = -2.2; k.z = -2.6; k.yaw = 0.5;
        this.menuT = 0;
        return;
      }
      const playerIdx = this.opts.student || 0;
      this.survivors = TZ.STUDENTS.map((def, i) => new Survivor(this, def, i, this.mode === 'survivor' && i === playerIdx));
      const spots = (W.def.spawnS || [[-3, 17.5], [-1, 17.2], [1, 17.6], [-2, 16.2]]).concat([[-26, -16], [24, 15], [-14, 18], [20, -1]]);
      if (this.mode === 'survivor') {
        // tous ensemble au sud, le tueur au nord
        this.survivors.forEach((s, i) => { s.x = spots[i][0]; s.z = spots[i][1]; s.yaw = Math.PI; });
      } else {
        const sp = [[-26, -16], [24, 15], [-14, 18], [-27, 3]];
        this.survivors.forEach((s, i) => { s.x = sp[i][0]; s.z = sp[i][1]; s.yaw = Math.random() * 6; });
      }
      const k = (this.killer = new Killer(this, this.mode === 'killer'));
      if (this.mode === 'killer') { k.x = 4; k.z = -8; k.yaw = Math.PI; }
      else { const sk = W.def.spawnK || [4, -12]; k.x = sk[0]; k.z = sk[1]; k.yaw = 0; }
      if (!W.walkable(k.x, k.z, 'k')) { const p = W.randomPoint('k'); k.x = p.x; k.z = p.z; }
      for (const s of this.survivors) if (!W.walkable(s.x, s.z, 's')) { const p = W.randomPoint(); s.x = p.x; s.z = p.z; }
      this.player = this.mode === 'survivor' ? this.survivors[playerIdx] : k;
      this.camYaw = this.player.yaw;
      if (this.mode === 'killer') k.rig.root.visible = false;
      this.buildViewModel();
      this.hud.show(true, this.mode);
      this.hud.bigText(this.mode === 'survivor' ? 'Usinez 5 pièces conformes.<br><small>Puis fuyez l\'atelier.</small>' : 'Aucun étudiant ne sortira.<br><small>Bridez-les tous.</small>', 4000);
      A().play('powerOn');
    }

    /* bras visibles en vue subjective (tueur) */
    buildViewModel() {
      if (this.mode !== 'killer') return;
      const vm = new THREE.Group();
      const dark = new THREE.MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.5, metalness: 0.8 });
      const rust = new THREE.MeshStandardMaterial({ color: 0x6b3a1e, roughness: 0.85, metalness: 0.4 });
      const steel = new THREE.MeshStandardMaterial({ color: 0xa0a6ae, roughness: 0.25, metalness: 1 });
      const skin = new THREE.MeshStandardMaterial({ color: 0x8c8a7e, roughness: 0.7 });
      const blood = new THREE.MeshStandardMaterial({ color: 0x3a0505, roughness: 0.3 });
      const right = new THREE.Group();
      right.position.set(0.34, -0.36, -0.45);
      vm.add(right);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.5, 14), dark);
      fore.rotation.x = Math.PI / 2;
      fore.position.z = 0.15;
      right.add(fore);
      const motor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.16), rust);
      motor.position.set(0.02, 0.07, 0.22);
      right.add(motor);
      const chuck = new THREE.Group();
      chuck.position.z = -0.12;
      right.add(chuck);
      const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.09, 20), steel);
      ch.rotation.x = Math.PI / 2;
      chuck.add(ch);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const j = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.07), dark);
        j.position.set(Math.cos(a) * 0.06, Math.sin(a) * 0.06, -0.06);
        chuck.add(j);
      }
      const drillGeo = (() => {
        const len = 0.75, w = 0.05;
        const g = new THREE.BoxGeometry(w, len, w * 0.35, 1, 48, 1);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const y = p.getY(i) + len / 2, a = y * 22;
          const taper = y > len * 0.85 ? 1 - (y - len * 0.85) / (len * 0.15) : 1;
          const x = p.getX(i) * taper, z = p.getZ(i) * taper;
          p.setXYZ(i, x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a));
        }
        g.computeVertexNormals();
        g.rotateX(-Math.PI / 2);
        return g;
      })();
      const drill = new THREE.Mesh(drillGeo, steel);
      drill.position.z = -0.08;
      chuck.add(drill);
      const st = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), blood);
      st.scale.set(1, 0.6, 2.5);
      st.position.set(0.012, 0.01, -0.3);
      chuck.add(st);
      const left = new THREE.Group();
      left.position.set(-0.36, -0.42, -0.42);
      vm.add(left);
      vm.scale.setScalar(0.85);
      vm.traverse((o) => { if (o.isMesh) { o.renderOrder = 10; } });
      this.camera.add(vm);
      const vl = new THREE.PointLight(0xffd0a0, 0.4, 1.5, 2);
      vl.position.set(0, 0.2, 0);
      this.camera.add(vl);
      this.vm = { root: vm, right, chuck, left, spin: 0 };
    }

    /* ---------------- entrées ---------------- */
    keyDown(code) {
      if (!this.keys[code]) this.pressed[code] = true;
      this.keys[code] = true;
    }
    keyUp(code) { this.keys[code] = false; }
    mouseMove(dx, dy) { this.mouse.dx += dx; this.mouse.dy += dy; }
    mouseBtn(b, down) {
      if (b === 0) { if (down && !this.mouse.lmb) this.mouse.lmbP = true; this.mouse.lmb = down; }
      if (b === 2) this.mouse.rmb = down;
      const code = 'Mouse' + b;
      if (down) this.keyDown(code); else this.keyUp(code);
    }
    wasPressed(code) { const v = this.pressed[code]; return !!v; }
    /* actions configurables */
    down(a) { return !!this.keys[TZ.binds[a]]; }
    hit(a) { return !!this.pressed[TZ.binds[a]]; }
    axes() {
      const K = this.keys;
      const fwd = (this.down('up') || K.ArrowUp ? 1 : 0) - (this.down('down') || K.ArrowDown ? 1 : 0);
      const str = (this.down('right') || K.ArrowRight ? 1 : 0) - (this.down('left') || K.ArrowLeft ? 1 : 0);
      return [fwd, str];
    }

    /* ---------------- bruit ---------------- */
    noise(x, z, loud, src) {
      this.noises.push({ x, z, loud, t: this.time, src });
      if (this.noises.length > 20) this.noises.shift();
      if (this.mode === 'killer' && loud >= 1) {
        // notification visuelle pour le tueur
        const m = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.6, 24), new THREE.MeshBasicMaterial({ color: 0xffa020, transparent: true, depthTest: false, side: THREE.DoubleSide }));
        m.position.set(x, 2, z);
        m.renderOrder = 998;
        this.scene.add(m);
        this.noteMarks.push({ m, t: 3 });
      }
      if (this.killer && this.killer.ai) this.killer.ai.hear(x, z, loud, src);
    }

    /* ---------------- boucle ---------------- */
    update(dt) {
      if (this.paused) return;
      dt = Math.min(dt, 0.05);
      this.time += dt;
      const W = this.world;
      W.update(dt, this.time);
      W.now = this.time;
      for (const c of W.colliders) if (c.lockMesh && c.lockMesh.visible && !(c.blockedUntil > this.time)) { c.lockMesh.visible = false; this.fx.smoke((c.minX + c.maxX) / 2, 1, (c.minZ + c.maxZ) / 2, 5); }
      if (this.mode === 'menu') { this.updateMenu(dt); this.render(dt); return; }

      if (!this.over) {
        // joueur
        if (this.mode === 'survivor') this.inputSurvivor(dt);
        else this.inputKiller(dt);
        // IA
        for (const s of this.survivors) if (s.ai && s.alive) s.ai.update(dt);
        if (this.killer.ai) this.killer.ai.update(dt);
      }
      // déplacements
      for (const s of this.survivors) this.moveSurvivor(s, dt);
      this.moveKiller(this.killer, dt);
      this.separate();
      // règles
      this.updateRules(dt);
      this.updateSkill(dt);
      // animations
      for (const s of this.survivors) this.animSurvivor(s, dt);
      this.animKiller(this.killer, dt);
      this.updateMachines(dt);
      this.updateProps(dt);
      this.updateCamera(dt);
      this.updateAudio(dt);
      this.updateHUD(dt);
      this.fx.update(dt, this.camera);
      for (let i = this.noteMarks.length - 1; i >= 0; i--) {
        const n = this.noteMarks[i];
        n.t -= dt;
        n.m.scale.setScalar(1 + (3 - n.t) * 0.8);
        n.m.material.opacity = Math.max(0, n.t / 3);
        n.m.lookAt(this.camera.position);
        if (n.t <= 0) { this.scene.remove(n.m); this.noteMarks.splice(i, 1); }
      }
      this.pressed = {};
      this.mouse.dx = this.mouse.dy = 0;
      this.mouse.lmbP = false;
      if (!this.noRender) this.render(dt);
    }

    /* aperçu 3D d'un étudiant dans le menu (éditeur de personnage) */
    setPreview(name) {
      if (this.preview) { this.scene.remove(this.preview.root); this.preview = null; }
      if (!name) return;
      const def = TZ.STUDENTS.find((s) => s.name === name);
      if (!def) return;
      const rig = TZ.makeStudent(def);
      this.scene.add(rig.root);
      this.linearize();
      rig.root.position.set(0.6, 0, -1.3);
      rig.root.rotation.y = 0.35;
      if (rig.setAura) rig.setAura(null);
      this.preview = rig;
    }

    updateMenu(dt) {
      this.menuT += dt;
      const k = this.killer;
      if (this.preview) {
        // éditeur ouvert : la caméra cadre l'étudiant, qui marche sur place de temps en temps
        const r = this.preview, P = r.root.position;
        const walking = Math.sin(this.menuT * 0.5) > 0.3;
        r.root.rotation.y = 0.35 + Math.sin(this.menuT * 0.4) * 0.5;
        TZ.animateRig(r, dt, { state: 'move', speed: walking ? 1.6 : 0, t: this.time, yaw: r.root.rotation.y, look: k ? Math.atan2(k.x - P.x, k.z - P.z) : null, fear: 0.3 });
        TZ.animateRig(k.rig, dt, { state: 'idle', speed: 0, t: this.time, drillRate: 6 });
        this.camera.position.set(P.x - 0.5, 1.5, P.z + 3.0);
        this.camera.lookAt(P.x - 1.2, 1.05, P.z);
        this.fx.update(dt, this.camera);
        return;
      }
      k.rig.root.position.set(k.x, 0, k.z);
      k.rig.root.rotation.y = k.yaw + Math.sin(this.menuT * 0.3) * 0.2;
      TZ.animateRig(k.rig, dt, { state: 'idle', speed: 0, t: this.time, drillRate: 6 });
      const a = Math.sin(this.menuT * 0.05) * 0.7 + 0.5;
      this.camera.position.set(k.x + Math.sin(a) * 4.6, 1.6 + Math.sin(this.menuT * 0.2) * 0.15, k.z + Math.cos(a) * 4.6);
      this.camera.lookAt(k.x - Math.cos(a) * 1.6, 2.0, k.z + Math.sin(a) * 1.6);
      k.redLight.position.set(k.x, 2.2, k.z);
      k.eyeLight.position.set(k.x + Math.sin(k.yaw) * 0.75, 2.2, k.z + Math.cos(k.yaw) * 0.75);
      k.redLight.target.position.set(k.x + Math.sin(k.yaw) * 5, 0, k.z + Math.cos(k.yaw) * 5);
      if (Math.random() < dt * 2) this.fx.steam(k.x - Math.sin(k.yaw) * 0.3, 2.2, k.z - Math.cos(k.yaw) * 0.3);
      this.fx.update(dt, this.camera);
      for (const m of this.world.machines) m.leds.r.material.emissiveIntensity = 2;
    }

    /* ---------------- contrôles : étudiant ---------------- */
    inputSurvivor(dt) {
      const p = this.player;
      const K = this.keys;
      this.camYaw -= this.mouse.dx * 0.0022 * this.sens;
      this.camPitch = TZ.clamp(this.camPitch - this.mouse.dy * 0.0022 * this.sens, -1.1, 0.6);
      if (!p.alive) {
        if (this.hit('action')) this.spectate++;
        return;
      }
      const [fwd, str] = this.axes();
      const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
      const rx = -Math.cos(this.camYaw), rz = Math.sin(this.camYaw);
      let mx = fx * fwd + rx * str, mz = fz * fwd + rz * str;
      const ml = Math.hypot(mx, mz);
      if (ml > 0) { mx /= ml; mz /= ml; }
      p.crouch = this.down('crouch');
      p.run = this.down('run') && !p.crouch;

      if (p.state === 'carried') {
        // se débattre : alterner gauche/droite
        if (this.hit('left') || this.wasPressed('ArrowLeft')) { if (p.lastWig !== 'L') { p.wiggle += 0.035; p.lastWig = 'L'; } }
        if (this.hit('right') || this.wasPressed('ArrowRight')) { if (p.lastWig !== 'R') { p.wiggle += 0.035; p.lastWig = 'R'; } }
        return;
      }
      if (p.state === 'clamped') {
        p.moveX = p.moveZ = 0;
        return;
      }
      if (p.state === 'hidden') {
        if (this.hit('interact')) this.exitLocker(p);
        return;
      }
      if (p.state === 'down') {
        p.moveX = mx; p.moveZ = mz; p.speed = SPEED.crawl;
        return;
      }
      if (p.state === 'vault') return;

      const ctx = this.survivorContext(p);
      this.playerCtx = ctx;
      if (p.state === 'act') {
        p.moveX = p.moveZ = 0;
        // actions maintenues : relâcher E ou bouger interrompt
        const holdTypes = ['repair', 'heal', 'rescue', 'open'];
        if (holdTypes.includes(p.act.type) && (!this.down('interact') || ml > 0)) this.stopAct(p);
        return;
      }
      p.moveX = mx; p.moveZ = mz;
      p.speed = p.crouch ? SPEED.crouch : p.run ? SPEED.run : SPEED.walk;

      // espace : panneau / enjamber
      if (this.hit('action') && !this.skill) {
        if (ctx.pallet) this.dropPallet(p, ctx.pallet);
        else if (ctx.vault) this.startVault(p, ctx.vault);
      }
      if (this.down('interact') && ctx.e) ctx.e.start();
    }

    /* que peut faire l'étudiant ici ? */
    survivorContext(s) {
      const W = this.world;
      const ctx = { e: null, pallet: null, vault: null, text: null };
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      // panneau d'outils debout
      for (const p of W.pallets) {
        if (p.state !== 'up') continue;
        if (TZ.dist(s.x, s.z, p.x, p.z) < 1.25) { ctx.pallet = p; break; }
      }
      // enjambement
      if (!ctx.pallet) ctx.vault = this.findVault(s, s.isPlayer ? (this.axes()[0] !== 0 || this.axes()[1] !== 0) : true);
      // porte
      if (this.powered) {
        for (const d of W.doors) {
          if (!d.open && TZ.dist(s.x, s.z, d.boxX, d.boxZ) < 1.4) {
            ctx.e = { label: 'Ouvrir la porte', start: () => this.startAct(s, 'open', d) };
          }
        }
      }
      // libérer un camarade
      if (!ctx.e) for (const c of W.clamps) {
        if (c.occupant && c.occupant !== s && c.occupant.state === 'clamped' && TZ.dist(s.x, s.z, c.x, c.z + 0.2) < 1.7) {
          ctx.e = { label: `Desserrer l'étau (${c.occupant.def.name})`, start: () => this.startAct(s, 'rescue', c) };
        }
      }
      // soigner
      if (!ctx.e) for (const o of this.survivors) {
        if (o === s || !(o.health < 2) || !(o.state === 'normal' || o.state === 'down' || o.state === 'act')) continue;
        if (TZ.dist(s.x, s.z, o.x, o.z) < 1.3) {
          ctx.e = { label: (o.state === 'down' ? 'Relever ' : 'Soigner ') + o.def.name, start: () => this.startAct(s, 'heal', o) };
          break;
        }
      }
      // usiner
      if (!ctx.e) {
        let best = null, bd = 0.85;
        for (const m of W.machines) {
          if (m.done) continue;
          const px = TZ.clamp(s.x, m.minX, m.maxX), pz = TZ.clamp(s.z, m.minZ, m.maxZ);
          const d = TZ.dist(s.x, s.z, px, pz) - R_S;
          if (d < bd) { bd = d; best = m; }
        }
        if (best && best.workers.size < 4) ctx.e = { label: 'Usiner : ' + best.name, start: () => this.startAct(s, 'repair', best) };
      }
      // armoire
      if (!ctx.e) for (const l of W.lockers) {
        if (!l.occupant && TZ.dist(s.x, s.z, l.fx, l.fz) < 0.9) {
          ctx.e = { label: "Se cacher dans l'armoire", start: () => this.enterLocker(s, l) };
          break;
        }
      }
      return ctx;
    }

    findVault(s, wantMove) {
      if (!wantMove) return null;
      const W = this.world;
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      const isK = s === this.killer;
      const R_S = isK ? R_K : TZ.R_S;
      for (const c of W.colliders) {
        if (!c.vault || !c.active) continue;
        if (isK && c.pallet) continue;                              // un panneau tombé se casse, il ne s'enjambe pas
        if (!isK && c.blockedUntil > this.time) continue;          // passage verrouillé
        const alongZ = (c.maxX - c.minX) > (c.maxZ - c.minZ);
        const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2;
        if (alongZ) {
          if (s.x < c.minX + 0.1 || s.x > c.maxX - 0.1) continue;
          const side = s.z < cz ? -1 : 1;
          const edge = side < 0 ? c.minZ : c.maxZ;
          const d = Math.abs(s.z - edge);
          if (d > R_S + 0.55) continue;
          if (s.isPlayer && fz * -side < 0.35) continue;
          return { c, axis: 'z', from: [s.x, s.z], to: [s.x, side < 0 ? c.maxZ + R_S + 0.15 : c.minZ - R_S - 0.15] };
        } else {
          if (s.z < c.minZ + 0.1 || s.z > c.maxZ - 0.1) continue;
          const side = s.x < cx ? -1 : 1;
          const edge = side < 0 ? c.minX : c.maxX;
          const d = Math.abs(s.x - edge);
          if (d > R_S + 0.55) continue;
          if (s.isPlayer && fx * -side < 0.35) continue;
          return { c, axis: 'x', from: [s.x, s.z], to: [side < 0 ? c.maxX + R_S + 0.15 : c.minX - R_S - 0.15, s.z] };
        }
      }
      return null;
    }

    startVault(s, v) {
      let fast = s.run || (s.ai && s.ai.fleeing);
      let dur = fast ? 0.55 : 1.0;
      // essoufflement : enchaîner les sauts les ralentit
      const since = this.time - (s.lastVault == null ? -99 : s.lastVault);
      if (since < 6) { dur *= 1 + (6 - since) * 0.05; if (since < 2) fast = false; }
      s.lastVault = this.time;
      // l'atelier verrouille un passage trop utilisé pendant une poursuite
      const c = v.c, k = this.killer;
      if (c && !c.pallet && TZ.dist(s.x, s.z, k.x, k.z) < 14) {
        c.vaultLog = (c.vaultLog || []).filter((t) => this.time - t < 40);
        c.vaultLog.push(this.time);
        if (c.vaultLog.length >= 4) this.lockVault(c, s);
      }
      if (s.def.name === 'Léa') dur *= 0.8;
      s.state = 'vault';
      s.vault = { from: v.from, to: v.to, t: 0, dur, fast };
      s.yaw = Math.atan2(v.to[0] - v.from[0], v.to[1] - v.from[1]);
      A().play('vault', s.x, s.z, { loud: fast });
      if (fast) this.noise(s.x, s.z, 1, s);
    }

    /* un passage verrouillé : chaînes rouges, bruit, interdit aux étudiants pendant 30 s */
    lockVault(c, s) {
      c.blockedUntil = this.time + 25;
      c.vaultLog = [];
      const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2;
      const along = (c.maxX - c.minX) > (c.maxZ - c.minZ);
      const len = along ? c.maxX - c.minX : c.maxZ - c.minZ;
      if (!c.lockMesh) {
        const g = new THREE.Group();
        const m = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1a00, emissiveIntensity: 1.6, metalness: 0.6, roughness: 0.4 });
        for (let i = 0; i < 2; i++) {
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len + 0.2, 8), m);
          bar.rotation.z = Math.PI / 2;
          bar.position.y = 1.15 + i * 0.3;
          g.add(bar);
        }
        g.rotation.y = along ? 0 : Math.PI / 2;
        g.position.set(cx, 0, cz);
        this.scene.add(g);
        c.lockMesh = g;
      }
      c.lockMesh.visible = true;
      A().play('chains', cx, cz);
      A().play('clamp', cx, cz);
      this.fx.sparks(cx, 1.2, cz, 25, true);
      if (s.isPlayer || this.mode === 'killer') this.msg('Passage verrouillé : trop de sauts au même endroit', s.isPlayer ? 'bad' : 'good');
    }

    dropPallet(s, p) {
      p.state = 'falling';
      p.anim = 0;
      p.delay = 0.11; // le temps de l'élan avant que le panneau ne bascule
      p.w = 0;
      p.a = p.board.rotation.z;
      p.impacts = 0;
      s.state = 'act';
      s.act = { type: 'drop', t: 0, dur: 0.4, target: p };
      s.yaw = p.axis === 'z' ? (Math.cos(s.yaw) >= 0 ? 0 : Math.PI) : (Math.sin(s.yaw) >= 0 ? Math.PI / 2 : -Math.PI / 2);
      s.score.audace += 100;
      A().play('vault', p.x, p.z, { loud: true });
      this.noise(p.x, p.z, 1.2, s);
      // étourdissement du tueur
      const k = this.killer, c = p.col;
      p.dropper = s;
      p.stunDone = false;
      this.palletStun(p);
      c.active = true;
      // pousse les entités hors du panneau
      for (const e of [...this.survivors, k]) {
        if (e.state === 'carried' || e.state === 'dead') continue;
        if (e.x > c.minX && e.x < c.maxX && e.z > c.minZ && e.z < c.maxZ) {
          if (p.axis === 'z') e.z = e === s ? (Math.cos(s.yaw) > 0 ? c.maxZ + 0.35 : c.minZ - 0.35) : (e.z < p.z ? c.minZ - 0.45 : c.maxZ + 0.45);
          else e.x = e === s ? (Math.sin(s.yaw) > 0 ? c.maxX + 0.35 : c.minX - 0.35) : (e.x < p.x ? c.minX - 0.45 : c.maxX + 0.45);
        }
      }
    }

    /* impact du panneau : bruit, poussière, outils qui volent, écran qui tremble */
    palletImpact(p) {
      A().play('palletDrop', p.x, p.z);
      const c = p.col;
      const along = p.axis === 'z' ? [1, 0] : [0, 1];
      for (let i = 0; i < 5; i++) {
        const u = (i / 4 - 0.5) * 1.8;
        this.fx.dust(p.x + along[0] * u, p.z + along[1] * u, 6, 0.9);
      }
      this.fx.sparks(p.x, 0.5, p.z, 12, false);
      const d = TZ.dist(this.camera.position.x, this.camera.position.z, p.x, p.z);
      this.shake = Math.max(this.shake, TZ.clamp(0.45 * (1 - d / 14), 0, 0.45));
    }

    /* l'Opérateur pris sous le panneau pendant sa chute ? */
    palletStun(p) {
      if (p.stunDone) return;
      const k = this.killer, c = p.col, m = 0.55;
      if (k.state === 'stun') return;
      if (k.x > c.minX - m && k.x < c.maxX + m && k.z > c.minZ - m && k.z < c.maxZ + m) {
        p.stunDone = true;
        this.stunKiller(2.0);
        // il est repoussé du côté d'où il venait
        if (p.axis === 'z') k.z = k.z < p.z ? c.minZ - 0.5 : c.maxZ + 0.5; else k.x = k.x < p.x ? c.minX - 0.5 : c.maxX + 0.5;
        this.fx.sparks(p.x, 1.0, p.z, 25, false);
        if (p.dropper) { p.dropper.score.audace += 300; this.msg(`${p.dropper.def.name} a assommé l'Opérateur !`, 'good'); }
      }
    }

    startAct(s, type, target) {
      if (s.state === 'act' && s.act.type === type && s.act.target === target) return;
      if (s.state !== 'normal') return;
      s.state = 'act';
      s.act = { type, target, t: 0 };
      if (type === 'repair') { target.workers.add(s); target.regress = false; }
      if (type === 'rescue') { s.act.dur = 1.2; }
      if (type === 'heal') { s.act.dur = 1; }
      if (type === 'open') { s.act.dur = 1; }
      if (type === 'hide') { s.act.dur = 0.5; }
      const tx = target.x != null ? target.x : target.boxX, tz = target.z != null ? target.z : target.boxZ;
      if (type === 'open') s.yaw = Math.atan2(target.boxX - s.x, target.boxZ - s.z);
      else if (type === 'rescue') s.yaw = Math.atan2(target.x - s.x, target.z - s.z);
      else s.yaw = Math.atan2(tx - s.x, tz - s.z);
    }
    stopAct(s) {
      if (s.act && s.act.type === 'repair') s.act.target.workers.delete(s);
      if (s.isPlayer && this.skill) this.skill = null;
      s.act = null;
      if (s.state === 'act') s.state = 'normal';
    }

    enterLocker(s, l) {
      if (l.occupant) return;
      this.stopAct(s);
      l.occupant = s;
      s.locker = l;
      s.state = 'hidden';
      s.x = l.x; s.z = l.z;
      l.target = 1;
      setTimeout(() => { l.target = 0; }, 450);
      A().play('locker', l.x, l.z);
      this.noise(l.x, l.z, s.run ? 1 : 0.3, s);
      s.rig.root.visible = false;
      if (s.isPlayer) this.hud.lockerView(true);
    }
    exitLocker(s) {
      const l = s.locker;
      if (!l) return;
      l.occupant = null;
      s.locker = null;
      s.state = 'normal';
      s.x = l.fx; s.z = l.fz;
      s.yaw = l.ry;
      l.target = 1;
      setTimeout(() => { l.target = 0; }, 450);
      A().play('locker', l.x, l.z);
      s.rig.root.visible = true;
      if (s.isPlayer) this.hud.lockerView(false);
    }

    /* ---------------- contrôles : l'Opérateur ---------------- */
    inputKiller(dt) {
      const k = this.player, K = this.keys;
      let sensK = 0.0022 * this.sens;
      if (k.state === 'dash') sensK *= 0.12;
      if (k.state === 'stun') sensK = 0;
      k.yaw -= this.mouse.dx * sensK;
      k.pitch = TZ.clamp(k.pitch - this.mouse.dy * 0.0022 * this.sens, -1.2, 1.0);
      const [fwd, str] = this.axes();
      const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
      const rx = -Math.cos(k.yaw), rz = Math.sin(k.yaw);
      let mx = fx * fwd + rx * str, mz = fz * fwd + rz * str;
      const ml = Math.hypot(mx, mz);
      if (ml > 0) { mx /= ml; mz /= ml; }
      k.moveX = mx; k.moveZ = mz;
      this.killerCtx = null;
      if (k.state === 'stun' || k.state === 'act') return;

      if (k.state === 'normal') {
        if (this.hit('attack')) this.killerAttack(k);
        else if (this.down('g00') && k.g00CD <= 0 && !k.carrying) { k.state = 'charge'; k.chargeT = 0; k.chargeId = (k.chargeId || 0) + 1; k.drillLoop = A().loop('drill'); }
        else if (this.hit('action') && !k.carrying && this.findVault(k, true)) this.startKillerVault(k, this.findVault(k, true));
        else if (this.hit('chips') && k.chipCD <= 0 && !k.carrying) this.killerThrow(k);
        else {
          const ctx = this.killerContext(k);
          this.killerCtx = ctx;
          if (ctx && this.hit('interact')) ctx.start();
        }
      } else if (k.state === 'charge') {
        if (!this.down('g00')) { this.endCharge(k); }
      } else if (k.state === 'dash') {
        if (!this.down('g00') && k.dashT > 0.25) this.endDash(k, false);
      }
    }

    killerContext(k) {
      const W = this.world;
      const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
      const facing = (x, z) => { const dx = x - k.x, dz = z - k.z, d = Math.hypot(dx, dz) || 1; return (dx * fx + dz * fz) / d; };
      if (k.carrying) {
        for (const c of W.clamps) {
          if (!c.occupant && !c.broken && TZ.dist(k.x, k.z, c.x, c.z) < 2.3) return { label: `Brider ${k.carrying.def.name}`, start: () => this.killerAct(k, 'clamp', c, 1.1) };
        }
        return null;
      }
      for (const s of this.survivors) {
        if (s.state === 'down' && TZ.dist(k.x, k.z, s.x, s.z) < 1.8) return { label: `Ramasser ${s.def.name}`, start: () => this.killerAct(k, 'pickup', s, 0.9) };
      }
      for (const p of W.pallets) {
        if (p.state === 'down' && TZ.dist(k.x, k.z, p.x, p.z) < 2.0 && facing(p.x, p.z) > 0.3) return { label: "Détruire le panneau d'outils", start: () => this.killerAct(k, 'break', p, 2.0) };
      }
      for (const l of W.lockers) {
        if (TZ.dist(k.x, k.z, l.fx, l.fz) < 1.2 && facing(l.x, l.z) > 0.3) return { label: "Ouvrir l'armoire", start: () => this.killerAct(k, 'search', l, 0.9) };
      }
      for (const m of W.machines) {
        if (m.done || m.progress <= 0 || m.regress) continue;
        const px = TZ.clamp(k.x, m.minX, m.maxX), pz = TZ.clamp(k.z, m.minZ, m.maxZ);
        if (TZ.dist(k.x, k.z, px, pz) < 1.3) return { label: 'Saboter : ' + m.name, start: () => this.killerAct(k, 'kick', m, 1.8) };
      }
      return null;
    }

    killerAct(k, type, target, dur) {
      k.state = 'act';
      k.act = { type, target, t: 0, dur };
      if (type !== 'clamp' && target.x != null) k.yaw = Math.atan2(target.x - k.x, target.z - k.z);
      if (type === 'search') { target.target = 1; A().play('locker', target.x, target.z); }
      if (type === 'kick') A().play('kick', target.x, target.z);
    }

    /* l'Opérateur passe par-dessus un établi : lent et bruyant */
    startKillerVault(k, v) {
      if (k.state !== 'normal' || k.carrying) return;
      k.state = 'vault';
      k.vault = { from: v.from, to: v.to, t: 0, dur: 2.0 };
      k.yaw = Math.atan2(v.to[0] - v.from[0], v.to[1] - v.from[1]);
      A().play('kick', k.x, k.z);
      A().play('growl', k.x, k.z);
    }

    killerAttack(k) {
      if (k.state !== 'normal') return;
      k.state = 'attack';
      k.atkT = 0;
      k.atkHit = false;
      A().play('drill', k.x, k.z);
    }
    killerThrow(k) {
      k.state = 'throw';
      k.throwT = 0;
      k.thrown = false;
    }
    endCharge(k) {
      if (k.chargeT >= 0.85) {
        k.state = 'dash';
        k.dashT = 0;
        A().play('bang', k.x, k.z);
      } else {
        k.state = 'normal';
        if (k.drillLoop) { k.drillLoop.stop(); k.drillLoop = null; }
      }
    }
    endDash(k, wall) {
      if (k.drillLoop) { k.drillLoop.stop(); k.drillLoop = null; }
      k.g00CD = 7;
      if (wall) {
        this.stunKiller(1.6);
        A().play('bang', k.x, k.z);
        this.fx.sparks(k.x + Math.sin(k.yaw) * 0.6, 1.3, k.z + Math.cos(k.yaw) * 0.6, 40, true);
        this.shake = Math.max(this.shake, 0.6);
      } else {
        k.state = 'normal';
        k.slowT = 1.0; k.slowK = 0.5;
      }
    }
    stunKiller(t) {
      const k = this.killer;
      if (k.drillLoop) { k.drillLoop.stop(); k.drillLoop = null; }
      if (k.state === 'act' && k.act.type === 'search') k.act.target.target = 0;
      k.state = 'stun';
      k.stunT = t;
      k.stunMax = t;
      k.act = null;
      A().play('stun', k.x, k.z);
      A().play('growl', k.x, k.z);
      if (k.isPlayer) { this.hud.bigText('ÉTOURDI', 1200); this.flash = Math.max(this.flash, 0.6); }
      if (k.carrying) this.dropCarried(true);
      if (k.isPlayer) this.shake = 0.5;
    }

    /* coup porté à un étudiant */
    hitSurvivor(s, down, source) {
      const k = this.killer;
      if (s.state === 'act') this.stopAct(s);
      if (s.state === 'vault') { s.x = s.vault.to[0]; s.z = s.vault.to[1]; s.state = 'normal'; s.vault = null; s.vy = 0; }
      A().play('hit', s.x, s.z);
      A().play('scream', s.x, s.z, { pitch: s.def.pitch });
      const hx = s.x - k.x, hz = s.z - k.z, hl = Math.hypot(hx, hz) || 1;
      this.fx.blood(s.x, 1.2, s.z, 90, hx / hl, hz / hl);
      this.fx.decal('splat', s.x + (hx / hl) * 0.6, s.z + (hz / hl) * 0.6, Math.atan2(-hz, hx), 1.6, 90);
      for (let i = 0; i < 3; i++) this.fx.decal('blood', s.x + (Math.random() - 0.5) * 1.2, s.z + (Math.random() - 0.5) * 1.2, Math.random() * 6, 0.5, 60);
      this.hud.bloodSplash(s.isPlayer ? 1 : k.isPlayer && TZ.dist(k.x, k.z, s.x, s.z) < 3 ? 0.7 : 0);
      if (s.isPlayer) { this.flash = 1; this.shake = 0.5; }
      k.chaseTime = 0;
      if (down || s.health <= 1) {
        s.health = 0;
        s.state = 'down';
        s.downT = 0;
        this.msg(`${s.def.name} est à terre`, 'bad');
        k.score.brutalite += 500;
      } else {
        s.health = 1;
        s.hasteT = 2.0;
        k.score.brutalite += 300;
      }
      this.noise(s.x, s.z, 1.5, s);
      if (k.isPlayer) this.flash = 0.35;
    }

    dropCarried(escaped) {
      const k = this.killer, s = k.carrying;
      if (!s) return;
      k.carrying = null;
      s.state = 'normal';
      s.health = 1;
      s.hasteT = 1.8;
      s.wiggle = 0;
      s.rig.root.rotation.set(0, s.yaw, 0);
      s.x = k.x - Math.sin(k.yaw) * 0.9;
      s.z = k.z - Math.cos(k.yaw) * 0.9;
      if (!this.world.walkable(s.x, s.z, 's')) { s.x = k.x; s.z = k.z; }
      this.world.collide(s, R_S);
      if (escaped) { this.msg(`${s.def.name} s'est libéré(e) !`, 'good'); s.score.survie += 500; }
    }

    /* ---------------- déplacements ---------------- */
    moveSurvivor(s, dt) {
      const W = this.world;
      s.hasteT = Math.max(0, s.hasteT - dt);
      s.slowT = Math.max(0, s.slowT - dt);
      s.revealT = Math.max(0, s.revealT - dt);
      if (s.state === 'vault') {
        const v = s.vault;
        v.t += dt / v.dur;
        const t = Math.min(1, v.t);
        // élan (on s'approche et on se ramasse) → vol en arc → réception amortie
        let k;
        if (t < 0.2) k = (t / 0.2) * 0.1;
        else if (t < 0.8) k = 0.1 + TZ.smooth((t - 0.2) / 0.6) * 0.82;
        else k = 0.92 + ((t - 0.8) / 0.2) * 0.08;
        s.x = TZ.lerp(v.from[0], v.to[0], k);
        s.z = TZ.lerp(v.from[1], v.to[1], k);
        s.vy = t > 0.2 && t < 0.8 ? Math.sin(((t - 0.2) / 0.6) * Math.PI) * (v.fast ? 0.42 : 0.62) : 0;
        if (!v.landed && t >= 0.8) {
          v.landed = true;
          s.rig.impulse = v.fast ? 4.5 : 3;
          this.fx.dust(s.x, s.z, v.fast ? 14 : 8, 0.5);
          A().play('step', s.x, s.z, { gain: 0.45 });
          if (s.isPlayer && v.fast) this.shake = Math.max(this.shake, 0.12);
        }
        if (v.t >= 1) { s.state = 'normal'; s.vault = null; s.vy = 0; }
        s.curSpeed = 2;
        return;
      }
      if (s.state === 'carried' || s.state === 'clamped' || s.state === 'dead' || s.state === 'escaped' || s.state === 'hidden') { s.curSpeed = 0; return; }
      if (s.state === 'act') { s.curSpeed = 0; return; }
      let sp = s.speed;
      if (s.state === 'down') sp = SPEED.crawl;
      else {
        if (s.hasteT > 0) sp *= 1.55;
        if (s.slowT > 0) sp *= 0.6;
      }
      const ml = Math.hypot(s.moveX, s.moveZ);
      const tx = s.moveX * sp, tz = s.moveZ * sp;
      s.vx = TZ.damp(s.vx || 0, tx, 12, dt);
      s.vz = TZ.damp(s.vz || 0, tz, 12, dt);
      const ox = s.x, oz = s.z;
      s.x += s.vx * dt; s.z += s.vz * dt;
      W.collide(s, R_S);
      s.curSpeed = Math.hypot(s.x - ox, s.z - oz) / dt;
      if (ml > 0.1) {
        const ty = Math.atan2(s.moveX, s.moveZ);
        s.yaw += TZ.angDiff(s.yaw, ty) * Math.min(1, dt * 12);
      }
      // traces de course & sang
      if (s.state === 'normal' && s.curSpeed > 3.0) {
        s.footT -= dt;
        if (s.footT <= 0) {
          s.footT = 0.32;
          this.traces.push({ x: s.x, z: s.z, t: this.time, s });
          if (this.traces.length > 300) this.traces.shift();
          if (this.mode === 'killer') this.fx.decal('foot', s.x + Math.cos(s.yaw) * 0.12 * (Math.random() < 0.5 ? 1 : -1), s.z, s.yaw + (Math.random() - 0.5) * 0.4, 0.22, 8);
        }
      }
      if (s.health < 2 && s.state !== 'hidden') {
        s.bloodT -= dt;
        if (s.bloodT <= 0) {
          s.bloodT = 1.0 + Math.random();
          this.fx.decal('blood', s.x, s.z, Math.random() * 6, 0.25 + Math.random() * 0.2, 20);
        }
      }
      // pas
      if (s.curSpeed > 0.5) {
        s.stepT -= dt * s.curSpeed;
        if (s.stepT <= 0) {
          s.stepT = 1.4;
          if (!s.crouch) A().play('step', s.x, s.z, { gain: s.isPlayer ? 0.12 : 0.2 });
        }
      }
      // sortie
      if (s.state === 'normal') {
        for (const d of W.doors) {
          if (d.open && ((d.outward < 0 && s.z < d.z - 1.5) || (d.outward > 0 && s.z > d.z + 1.5))) {
            s.state = 'escaped';
            s.rig.root.visible = false;
            s.score.survie += 5000;
            this.msg(`${s.def.name} s'est échappé(e) !`, 'good');
            if (s.isPlayer) this.hud.bigText('Tu t\'es échappé(e)<br><small>Espace : observer les autres</small>', 3500);
          }
        }
      }
    }

    moveKiller(k, dt) {
      const W = this.world;
      k.g00CD = Math.max(0, k.g00CD - dt);
      k.chipCD = Math.max(0, k.chipCD - dt);
      k.slowT = Math.max(0, k.slowT - dt);
      let sp = k.carrying ? SPEED.carry : SPEED.killer;
      if (k.slowT > 0) sp *= k.slowK;
      // cadence infernale : la poursuite qui s'éternise accélère l'Opérateur
      let near = false;
      if (!k.carrying) for (const s of this.survivors) {
        if ((s.state === 'normal' || s.state === 'vault') && TZ.dist(s.x, s.z, k.x, k.z) < 14 && this.world.los(k.x, k.z, s.x, s.z)) { near = true; break; }
      }
      if (near) { k.chaseTime = (k.chaseTime || 0) + dt; k.chaseLost = 0; }
      else { k.chaseLost = (k.chaseLost || 0) + dt; if (k.chaseLost > 5) k.chaseTime = 0; }
      k.rage = Math.min(3, Math.floor((k.chaseTime || 0) / 15));
      if (k.state === 'normal') sp *= 1 + k.rage * 0.05;
      if (!k.isPlayer) sp *= [0.82, 0.86, 0.95][this.diff];
      let mx = k.moveX, mz = k.moveZ;
      switch (k.state) {
        case 'vault': {
          const v = k.vault;
          v.t += dt / v.dur;
          const t = Math.min(1, v.t);
          const e = TZ.smooth(t);
          k.x = TZ.lerp(v.from[0], v.to[0], e);
          k.z = TZ.lerp(v.from[1], v.to[1], e);
          k.curSpeed = 1.5;
          if (t >= 1) { k.state = 'normal'; k.vault = null; A().play('stepKiller', k.x, k.z); }
          return;
        }
        case 'stun':
          k.stunT -= dt;
          sp = 0;
          if (k.stunT <= 0) k.state = 'normal';
          break;
        case 'act': {
          sp = 0;
          const a = k.act;
          a.t += dt;
          if (a.t >= a.dur) this.finishKillerAct(k);
          break;
        }
        case 'attack': {
          k.atkT += dt;
          const t = k.atkT;
          if (t < 0.38) { sp = SPEED.killer * 1.55; mx = Math.sin(k.yaw); mz = Math.cos(k.yaw); }
          else sp *= 0.3;
          if (!k.atkHit && t > 0.1 && t < 0.4) {
            for (const s of this.survivors) {
              if (!(s.state === 'normal' || s.state === 'act' || s.state === 'vault')) continue;
              const dx = s.x - k.x, dz = s.z - k.z, d = Math.hypot(dx, dz);
              if (d > 2.05) continue;
              const dot = (dx * Math.sin(k.yaw) + dz * Math.cos(k.yaw)) / (d || 1);
              if (dot < 0.8 && d > 0.8) continue;
              if (!W.los(k.x, k.z, s.x, s.z)) continue;
              k.atkHit = true;
              this.hitSurvivor(s, false, 'm');
              this.fx.sparks(s.x, 1.2, s.z, 10, false);
              break;
            }
          }
          if (t > 0.6) {
            k.state = 'normal';
            if (k.atkHit) { k.slowT = 2.4; k.slowK = 0.35; }
            else { k.slowT = 1.3; k.slowK = 0.55; A().play('miss', k.x, k.z); }
          }
          break;
        }
        case 'charge':
          k.chargeT += dt;
          sp *= 0.45;
          if (k.drillLoop) k.drillLoop.update(k.x, k.z, 40, 0.5, 300 + k.chargeT * 1400);
          if (Math.random() < dt * 30) this.fx.sparks(k.x + Math.sin(k.yaw) * 0.9, 1.5, k.z + Math.cos(k.yaw) * 0.9, 1, true);
          if (k.isPlayer && k.chargeT >= 0.85 && this.down('g00')) this.endCharge(k);
          break;
        case 'dash': {
          k.dashT += dt;
          sp = SPEED.dash;
          mx = Math.sin(k.yaw); mz = Math.cos(k.yaw);
          if (k.drillLoop) k.drillLoop.update(k.x, k.z, 40, 0.7, 1800);
          if (Math.random() < dt * 40) this.fx.sparks(k.x + mx * 0.9, 1.4, k.z + mz * 0.9, 2, true);
          for (const s of this.survivors) {
            if (!(s.state === 'normal' || s.state === 'act' || s.state === 'vault')) continue;
            if (TZ.dist(s.x, s.z, k.x + mx * 0.5, k.z + mz * 0.5) < 1.15) {
              this.hitSurvivor(s, true, 'g00');
              k.score.brutalite += 400;
              this.msg('Avance rapide G00 !', 'bad');
              this.endDash(k, false);
              k.slowT = 2.6; k.slowK = 0.3;
              break;
            }
          }
          if (k.state === 'dash' && k.dashT > 1.4) this.endDash(k, false);
          break;
        }
        case 'throw':
          k.throwT += dt;
          sp *= 0.3;
          if (!k.thrown && k.throwT > 0.3) { k.thrown = true; this.releaseChips(k); }
          if (k.throwT > 0.6) k.state = 'normal';
          break;
      }
      const ox = k.x, oz = k.z;
      const tx = mx * sp, tz = mz * sp;
      const resp = k.state === 'dash' ? 30 : 10;
      k.vx = TZ.damp(k.vx || 0, tx, resp, dt);
      k.vz = TZ.damp(k.vz || 0, tz, resp, dt);
      k.x += k.vx * dt; k.z += k.vz * dt;
      W.collide(k, R_K);
      const moved = Math.hypot(k.x - ox, k.z - oz);
      k.curSpeed = moved / dt;
      if (k.state === 'dash' && k.dashT > 0.1 && moved < SPEED.dash * dt * 0.45) this.endDash(k, true);
      if (!k.isPlayer && Math.hypot(mx, mz) > 0.1 && k.state !== 'dash' && k.state !== 'attack') {
        const ty = Math.atan2(mx, mz);
        k.yaw += TZ.angDiff(k.yaw, ty) * Math.min(1, dt * 8);
      }
      if (k.curSpeed > 0.5) {
        k.stepT -= dt * k.curSpeed;
        if (k.stepT <= 0) { k.stepT = 1.9; A().play('stepKiller', k.x, k.z); }
      }
    }

    releaseChips(k) {
      k.chipCD = 18;
      const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
      A().play('copeaux', k.x, k.z);
      this.fx.chips(k.x + fx * 0.6, 1.5, k.z + fz * 0.6, fx, fz, 160);
      this.fx.flash(k.x + fx * 0.8, 1.5, k.z + fz * 0.8, 1, 0.5, 0.1, 2.5);
      for (const s of this.survivors) {
        if (!(s.state === 'normal' || s.state === 'act' || s.state === 'vault')) continue;
        const dx = s.x - k.x, dz = s.z - k.z, d = Math.hypot(dx, dz);
        if (d > 8.5) continue;
        if ((dx * fx + dz * fz) / (d || 1) < 0.9) continue;
        if (!this.world.los(k.x, k.z, s.x, s.z)) continue;
        if (s.health >= 2) {
          this.hitSurvivor(s, false, 'chips');
          this.msg(`${s.def.name} est brûlé(e) par les copeaux`, 'bad');
        } else {
          s.slowT = 3; s.revealT = 5;
          A().play('scream', s.x, s.z, { pitch: s.def.pitch * 1.1 });
          if (s.isPlayer) { this.flash = 0.6; }
        }
      }
    }

    finishKillerAct(k) {
      const a = k.act;
      k.state = 'normal';
      k.act = null;
      if (a.type === 'pickup') {
        const s = a.target;
        if (s.state !== 'down') return;
        s.state = 'carried';
        s.wiggle = 0;
        k.carrying = s;
        A().play('scream', s.x, s.z, { pitch: s.def.pitch });
      } else if (a.type === 'clamp') {
        const c = a.target, s = k.carrying;
        if (!s || c.occupant) return;
        k.carrying = null;
        this.clampSurvivor(s, c);
      } else if (a.type === 'break') {
        const p = a.target;
        p.state = 'broken';
        p.col.active = false;
        p.pivot.visible = false;
        A().play('breakPallet', p.x, p.z);
        this.fx.sparks(p.x, 0.6, p.z, 30, false);
        this.fx.smoke(p.x, 0.4, p.z, 10);
      } else if (a.type === 'kick') {
        const m = a.target;
        m.progress = Math.max(0, m.progress - 0.05);
        m.regress = true;
        A().play('bang', m.x, m.z);
        this.fx.sparks(m.sparkPos.x, m.sparkPos.y, m.sparkPos.z, 40, true);
        this.fx.smoke(m.sparkPos.x, m.sparkPos.y, m.sparkPos.z, 8);
        k.score.chasse += 100;
      } else if (a.type === 'search') {
        const l = a.target;
        setTimeout(() => { l.target = 0; }, 500);
        if (l.occupant) {
          const s = l.occupant;
          l.occupant = null;
          s.locker = null;
          s.rig.root.visible = true;
          if (s.isPlayer) this.hud.lockerView(false);
          s.state = 'carried';
          s.health = 0;
          s.wiggle = 0;
          k.carrying = s;
          A().play('scream', s.x, s.z, { pitch: s.def.pitch });
          this.msg(`${s.def.name} a été extirpé(e) de l'armoire`, 'bad');
          k.score.brutalite += 700;
        }
      }
    }

    clampSurvivor(s, c) {
      s.stage++;
      c.occupant = s;
      s.clamp = c;
      s.x = c.x; s.z = c.z;
      s.yaw = 0;
      s.rig.root.rotation.set(0, 0, 0);
      A().play('clamp', c.x, c.z);
      this.fx.sparks(c.x, 1.2, c.z, 30, true);
      this.killer.score.sacrifices += 800;
      if (s.stage >= 3) { s.state = 'clamped'; this.killSurvivor(s); return; }
      s.state = 'clamped';
      s.clampT = CLAMP_STAGE;
      A().play('scream', s.x, s.z, { pitch: s.def.pitch });
      this.msg(`${s.def.name} est bridé(e) dans l'étau !`, 'bad');
      if (s.isPlayer) this.hud.bigText('Bridé(e) !<br><small>Attends qu\'un camarade desserre l\'étau</small>', 3000);
    }

    killSurvivor(s) {
      const c = s.clamp;
      s.state = 'dead';
      A().play('death', s.x, s.z);
      A().play('scream', s.x, s.z, { pitch: s.def.pitch * 0.9 });
      this.fx.blood(s.x, 1.1, s.z, 220);
      this.fx.gore(s.x, 1.1, s.z, 40);
      this.fx.sparks(s.x, 1.1, s.z, 60, true);
      for (let i = 0; i < 5; i++) this.fx.decal('splat', s.x + (Math.random() - 0.5) * 2.5, s.z + (Math.random() - 0.5) * 2.5, Math.random() * 6, 1.2 + Math.random(), 9999);
      if (TZ.dist(this.camera.position.x, this.camera.position.z, s.x, s.z) < 12) { this.shake = Math.max(this.shake, 0.6); this.hud.bloodSplash(0.5); }
      this.fx.smoke(s.x, 1.0, s.z, 12);
      if (c) {
        c.crush = 1.2;
        c.broken = true;
        this.fx.decal('blood', c.x, c.z + 0.2, Math.random() * 6, 2.2, 9999);
        setTimeout(() => { c.occupant = null; }, 1200);
      }
      setTimeout(() => { s.rig.root.visible = false; }, 700);
      this.msg(`${s.def.name} a été mis(e) au rebut.`, 'dead');
      if (s.isPlayer) this.hud.bigText('MIS(E) AU REBUT<br><small>Espace : observer les autres</small>', 4000);
    }

    /* les corps ne se traversent pas */
    separate() {
      const all = this.survivors.filter((s) => s.state === 'normal' || s.state === 'act' || s.state === 'down');
      const k = this.killer;
      for (const s of all) {
        if (k.state === 'dash') continue;
        const dx = s.x - k.x, dz = s.z - k.z, d = Math.hypot(dx, dz), m = R_S + R_K;
        if (d < m && d > 1e-4) {
          const push = (m - d);
          if (s.state === 'down') { k.x -= (dx / d) * push; k.z -= (dz / d) * push; }
          else { s.x += (dx / d) * push * 0.6; s.z += (dz / d) * push * 0.6; k.x -= (dx / d) * push * 0.4; k.z -= (dz / d) * push * 0.4; }
        }
      }
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j];
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = R_S * 2;
        if (d < m && d > 1e-4) {
          const p = (m - d) / 2;
          a.x -= (dx / d) * p; a.z -= (dz / d) * p; b.x += (dx / d) * p; b.z += (dz / d) * p;
        }
      }
      for (const s of all) this.world.collide(s, R_S);
      this.world.collide(k, R_K);
    }

    /* ---------------- règles ---------------- */
    updateRules(dt) {
      const W = this.world;
      for (const s of this.survivors) {
        if (s.state === 'act') {
          const a = s.act;
          a.t += dt;
          switch (a.type) {
            case 'repair': {
              const m = a.target;
              if (m.done) { this.stopAct(s); break; }
              let rate = 1 / 50;
              if (s.def.name === 'Hugo') rate *= 1.15;
              if (this.mode === 'killer') rate *= [0.85, 1, 1.2][this.diff];
              const n = m.workers.size;
              rate *= n > 1 ? 0.85 : 1;
              m.progress += rate * dt;
              m.lastWork = this.time;
              s.score.obj += 12 * dt;
              if (m.progress >= 1) this.completeMachine(m);
              // test de cote
              if (s.isPlayer) {
                this.skillCD -= dt;
                if (!this.skill && this.skillCD <= 0) { if (Math.random() < 0.35) this.startSkill(s, m); this.skillCD = 2.5; }
              } else if (Math.random() < dt * 0.11) {
                const ok = Math.random() < 0.88;
                if (!ok) this.skillFail(s, m);
                else if (Math.random() < 0.15) m.progress += 0.01;
              }
              break;
            }
            case 'heal': {
              const o = a.target;
              const dur = o.state === 'down' ? 16 : 14;
              let rate = 1 / dur;
              if (s.def.name === 'Mathis') rate *= 1.4;
              if (!(o.state === 'normal' || o.state === 'down' || (o.state === 'act' && !o.isPlayer)) || TZ.dist(s.x, s.z, o.x, o.z) > 1.8 || o.health >= 2) { this.stopAct(s); break; }
              if (o.isPlayer && o.curSpeed > 0.3) break; // le joueur doit rester immobile
              o.healP = (o.healP || 0) + rate * dt;
              o.healT = this.time;
              s.score.altruisme += 10 * dt;
              if (s.isPlayer) {
                this.skillCD -= dt;
                if (!this.skill && this.skillCD <= 0) { if (Math.random() < 0.3) this.startSkill(s, null); this.skillCD = 2.5; }
              }
              if (o.healP >= 1) {
                o.healP = 0;
                if (o.state === 'down') { o.state = 'normal'; o.health = 1; this.msg(`${o.def.name} est relevé(e)`, 'good'); }
                else { o.health = 2; }
                s.score.altruisme += 400;
                this.stopAct(s);
              }
              break;
            }
            case 'rescue': {
              const c = a.target;
              if (!c.occupant || c.occupant.state !== 'clamped') { this.stopAct(s); break; }
              if (a.t >= a.dur) {
                const o = c.occupant;
                c.occupant = null;
                o.clamp = null;
                o.state = 'normal';
                o.health = 1;
                o.hasteT = 1.0;
                o.x = c.x; o.z = c.z + 1.0;
                o.yaw = 0;
                s.score.altruisme += 1000;
                A().play('clamp', c.x, c.z);
                this.msg(`${s.def.name} a libéré ${o.def.name}`, 'good');
                this.stopAct(s);
              }
              break;
            }
            case 'open': {
              const d = a.target;
              if (d.open) { this.stopAct(s); break; }
              d.progress += dt / 16;
              if (d.progress >= 1) this.openDoor(d);
              break;
            }
            case 'drop':
              if (a.t >= a.dur) { s.act = null; s.state = 'normal'; }
              break;
          }
        }
        // soin qui s'estompe si interrompu
        if (s.healP > 0 && this.time - (s.healT || 0) > 6) s.healP = Math.max(0, s.healP - dt * 0.02);
        if (s.state === 'clamped') {
          s.clampT -= dt;
          if (s.clampT <= 0) {
            s.stage++;
            if (s.stage >= 3) this.killSurvivor(s);
            else { s.clampT = CLAMP_STAGE; this.msg(`${s.def.name} faiblit dans l'étau…`, 'bad'); A().play('clamp', s.x, s.z); }
          }
        }
        if (s.state === 'carried') {
          if (!s.isPlayer) s.wiggle += dt / 18;
          if (s.wiggle >= 1) { this.dropCarried(true); this.stunKiller(2.5); }
        }
        if (s.state === 'down') {
          s.downT += dt;
          if (s.downT > 200) { s.stage = 3; this.killSurvivor(s); }
        }
      }
      // fermeture de l'atelier
      if (this.collapseT != null && !this.over) {
        this.collapseT -= dt;
        W.powerDim = 0.6 + Math.random() * 0.4;
        if (this.collapseT <= 0) {
          for (const s of this.survivors) if (s.alive) { s.stage = 3; s.state = 'dead'; s.rig.root.visible = false; A().play('death', s.x, s.z); }
          this.msg("L'atelier s'est refermé.", 'dead');
        }
      }
      // dernier étudiant debout, ou minuit passé : les portes s'alimentent d'elles-mêmes
      const left = this.survivors.filter((s) => s.alive);
      if (!this.over && !this.powered && this.time > 600 && left.length > 1) {
        this.powered = true;
        for (const d of W.doors) d.powered = true;
        for (const mm of W.machines) if (!mm.done) mm.dead = true;
        A().play('powerOn');
        this.siren = A().loop('siren');
        if (this.collapseT == null) this.collapseT = 150;
        this.hud.bigText("Minuit<br><small>L'alimentation de secours ouvre les portes… pour un temps</small>", 4000);
      }
      if (!this.over && !this.powered && left.length === 1 && this.survivors.length > 1) {
        this.powered = true;
        for (const d of W.doors) d.powered = true;
        for (const mm of W.machines) if (!mm.done) mm.dead = true;
        A().play('powerOn');
        this.siren = A().loop('siren');
        if (this.collapseT == null) this.collapseT = 150;
        this.hud.bigText(`Dernier étudiant : ${left[0].def.name}<br><small>Les portes s'alimentent… l'atelier va se refermer</small>`, 4000);
      }
      // fin de partie
      if (!this.over && this.survivors.every((s) => !s.alive)) {
        this.over = true;
        setTimeout(() => this.opts.onEnd(this.results()), 2500);
      }
    }

    completeMachine(m) {
      m.done = true;
      m.progress = 1;
      for (const s of [...m.workers]) this.stopAct(s);
      m.workers.clear();
      this.machinesDone++;
      A().play('pieceDone', m.x, m.z);
      this.fx.sparks(m.sparkPos.x, m.sparkPos.y + 0.3, m.sparkPos.z, 30, false);
      const left = MACHINES_NEEDED - this.machinesDone;
      this.noise(m.x, m.z, 0.5, null);
      if (left > 0) this.msg(`Pièce conforme : ${m.name} — encore ${left}`, 'good');
      if (left <= 0 && !this.powered) {
        this.powered = true;
        for (const d of this.world.doors) d.powered = true;
        A().play('powerOn');
        this.siren = A().loop('siren');
        this.hud.bigText('⚡ Les portes sont alimentées ⚡', 3500);
        for (const mm of this.world.machines) if (!mm.done) { mm.dead = true; }
      }
    }

    openDoor(d) {
      d.open = true;
      d.progress = 1;
      A().play('powerOn');
      this.msg('Une porte sectionnelle est ouverte !', 'good');
      if (this.collapseT == null) this.collapseT = 120;
      if (this.mode === 'killer') this.hud.bigText('Une porte est ouverte !', 2500);
    }

    /* ---------------- test de cote ---------------- */
    startSkill(s, m) {
      let len = 0.13;
      if (s.def.name === 'Inès') len *= 1.4;
      this.skill = { s, m, delay: 0.7, started: false, pos: 0, zone: 0.4 + Math.random() * 0.45, len, great: len * 0.28 };
      A().play('skillWarn');
    }
    updateSkill(dt) {
      const sc = this.skill;
      if (!sc) { this.hud.drawSkill(null); return; }
      if (sc.s.state !== 'act') { this.skill = null; this.hud.drawSkill(null); return; }
      if (!sc.started) {
        sc.delay -= dt;
        if (sc.delay <= 0) sc.started = true;
      } else {
        sc.pos += dt / 1.1;
        if (this.hit('action')) {
          const p = sc.pos;
          if (p >= sc.zone && p <= sc.zone + sc.great) {
            A().play('skillGreat');
            if (sc.m) sc.m.progress = Math.min(0.999, sc.m.progress + 0.02);
            sc.s.score.obj += 150;
          } else if (p >= sc.zone && p <= sc.zone + sc.len) {
            A().play('skillGood');
            sc.s.score.obj += 50;
          } else this.skillFail(sc.s, sc.m);
          this.skill = null;
        } else if (sc.pos > sc.zone + sc.len + 0.03) {
          this.skillFail(sc.s, sc.m);
          this.skill = null;
        }
      }
      this.hud.drawSkill(this.skill);
    }
    skillFail(s, m) {
      const x = m ? m.sparkPos.x : s.x, z = m ? m.sparkPos.z : s.z;
      A().play('skillFail', x, z);
      if (m) {
        m.progress = Math.max(0, m.progress - 0.08);
        this.fx.sparks(m.sparkPos.x, m.sparkPos.y, m.sparkPos.z, 50, true);
        this.fx.smoke(m.sparkPos.x, m.sparkPos.y, m.sparkPos.z, 6);
        if (s.isPlayer) this.msg('Pièce hors tolérance ! Casse outil…', 'bad');
      }
      s.revealT = 4;
      this.noise(x, z, 2, s);
      if (s.isPlayer) this.shake = 0.3;
    }

    /* ---------------- machines & décor animé ---------------- */
    updateMachines(dt) {
      for (const m of this.world.machines) {
        const working = m.workers.size > 0;
        if (m.regress && !working && !m.done) m.progress = Math.max(0, m.progress - dt * 0.0025);
        if (m.progress <= 0) m.regress = false;
        const info = m.info;
        if (info && info.spinner) info.spinner.rotation[info.axis] += dt * (working ? 30 : m.done ? 0 : 0);
        if (info && info.probe) info.probe.position.x = info.baseX + (working ? Math.sin(this.time * 1.7) * 0.7 : 0);
        if (working && Math.random() < dt * 14) this.fx.sparks(m.sparkPos.x, m.sparkPos.y, m.sparkPos.z, m.type === 'weld' ? 6 : 2, m.type === 'weld');
        if (working && m.type === 'weld' && Math.random() < dt * 20) this.fx.flash(m.sparkPos.x, m.sparkPos.y + 0.05, m.sparkPos.z, 0.6, 0.8, 1, 1.2);
        // colonne lumineuse
        m.blink += dt;
        const on = (k, v) => { m.leds[k].material.emissiveIntensity = v; };
        if (m.done) { on('g', 3); on('o', 0.05); on('r', 0.05); m.ledLight.color.setHex(0x20ff40); m.ledLight.intensity = 0.8; }
        else if (m.dead) { on('g', 0.05); on('o', 0.05); on('r', 0.05); m.ledLight.intensity = 0; }
        else if (m.regress) { const b = Math.sin(m.blink * 12) > 0; on('r', b ? 3.5 : 0.1); on('o', 0.05); on('g', 0.05); m.ledLight.color.setHex(0xff2010); m.ledLight.intensity = b ? 1 : 0; }
        else if (working) { const b = Math.sin(m.blink * 6) > 0; on('o', b ? 3 : 0.2); on('r', 0.05); on('g', 0.05); m.ledLight.color.setHex(0xff8a00); m.ledLight.intensity = b ? 0.9 : 0.2; }
        else { on('r', 2); on('o', 0.05); on('g', 0.05); m.ledLight.color.setHex(0xff2010); m.ledLight.intensity = 0.5; }
        if (m.lamp) m.lamp.intensity = m.dead ? 0 : working ? 1.6 + Math.random() * 0.3 : 0.9;
        // son de la machine
        if (working && !m.sound) m.sound = A().loop('machine');
        if (!working && m.sound) { m.sound.stop(); m.sound = null; }
        if (m.sound) m.sound.update(m.x, m.z, 30, 0.6, 80 + m.progress * 40);
        // les machines en marche font du bruit pour l'IA
        if (working) {
          m.noiseT -= dt;
          if (m.noiseT <= 0) { m.noiseT = 3; this.noise(m.x, m.z, 0.35, null); }
        }
      }
    }
    updateProps(dt) {
      const W = this.world;
      for (const p of W.pallets) {
        if (p.state === 'falling') {
          if (p.delay > 0) { p.delay -= dt; p.board.rotation.z = 0.06 - Math.sin((1 - p.delay / 0.11) * Math.PI) * 0.03; continue; }
          this.palletStun(p);
          // chute : couple de gravité, rebond amorti sur le mur d'en face
          p.w += (16 * Math.sin(Math.max(0.2, p.a)) + 4) * dt;
          p.a += p.w * dt;
          const REST = 1.13;
          if (p.a >= REST) {
            p.a = REST;
            if (p.w > 1.2) {
              if (p.impacts === 0) this.palletImpact(p);
              p.impacts++;
              p.w = -p.w * 0.28;
            } else { p.w = 0; p.state = 'down'; }
          }
          p.board.rotation.z = p.a;
          // petit tremblement de la planche à l'impact
          p.board.position.y = p.impacts && p.state === 'falling' ? (Math.random() - 0.5) * 0.01 : 0;
        }
      }
      for (const l of W.lockers) {
        l.open = TZ.damp(l.open, l.target, 10, dt);
        l.doorPivot.rotation.y = -l.open * 1.6;
      }
      // sang qui goutte des corps suspendus, de l'étau et du foret
      if (W.cocoons) for (const c of W.cocoons) if (Math.random() < dt * 1.2) this.fx.drip(c.x, c.bottom, c.z);
      if (this.killer && Math.random() < dt * 2.5 && this.mode !== 'killer') {
        const tip = this.killer.rig.drill.localToWorld(this._tip || (this._tip = new THREE.Vector3()).set(0, -0.8, 0));
        this.fx.drip(tip.x, tip.y, tip.z);
      }
      for (const c of W.clamps) {
        if (c.occupant && c.occupant.state === 'clamped') {
          if (Math.random() < dt * 10) this.fx.drip(c.x + (Math.random() - 0.5) * 0.3, 0.9, c.z + (Math.random() - 0.5) * 0.3);
          c.pool = Math.min(2.2, (c.pool || 0) + dt * 0.02);
          if (!c.poolMesh) { this.fx.decal('splat', c.x, c.z + 0.1, Math.random() * 6, 0.3, 9999); c.poolMesh = this.fx.decals[this.fx.decals.length - 1]; }
          c.poolMesh.m.scale.set(0.3 + c.pool, 1, 0.3 + c.pool);
          c.poolMesh.life = 9999;
        }
        let target = c.jawX;
        if (c.occupant && c.occupant.state === 'clamped') target = c.x + 0.42 + Math.sin(this.time * 2) * 0.01;
        if (c.crush > 0) { c.crush -= dt; target = c.x - 0.3; if (Math.random() < dt * 30) this.fx.sparks(c.x, 1.0, c.z, 3, true); }
        else if (c.broken && !c.occupant) target = c.x - 0.3;
        const old = c.jaw.position.x;
        c.jaw.position.x = TZ.damp(c.jaw.position.x, target, c.crush > 0 ? 10 : 3, dt);
        c.wheel.rotation.x += (c.jaw.position.x - old) * 12;
        c.lamp.material.emissiveIntensity = c.broken ? 0.02 : c.occupant ? 1.5 + Math.sin(this.time * 8) * 1.2 : 0.4;
      }
      for (const d of W.doors) {
        if (d.powered) {
          d.beacon.material.emissiveIntensity = 2.5;
          d.beaconLight.intensity = 3;
          const a = this.time * 4 + d.id;
          d.beaconLight.target.position.set(d.beacon.position.x + Math.cos(a) * 5, 0, d.beacon.position.z + Math.sin(a) * 5);
          d.btn.material.emissiveIntensity = d.open ? 0.1 : 1.5;
          d.lights.forEach((l, i) => { l.material.emissive.setHex(d.progress > (i + 1) / 3 - 0.01 ? 0x20ff40 : 0xff2010); l.material.emissiveIntensity = 1.5; });
        }
        if (d.open) {
          d.openT += dt;
          d.panel.position.y = Math.min(4.4, d.openT * 1.5);
          d.outLight.intensity = Math.min(2, d.openT);
        }
      }
    }

    /* ---------------- animation des personnages ---------------- */
    animSurvivor(s, dt) {
      const r = s.rig;
      if (s.state === 'carried') {
        const k = this.killer;
        const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
        const rx = -Math.cos(k.yaw), rz = Math.sin(k.yaw);
        const shp = k.rig.arms[0].sh.getWorldPosition(this._shp || (this._shp = new THREE.Vector3()));
        r.root.rotation.order = 'YXZ';
        r.root.rotation.set(Math.PI / 2, k.yaw + Math.PI, 0);
        r.root.position.set(shp.x + fx * 0.45 + rx * 0.05, shp.y + 0.12 + Math.sin(this.time * 9) * 0.03, shp.z + fz * 0.45 + rz * 0.05);
        s.x = k.x; s.z = k.z;
        TZ.animateRig(r, dt, { state: 'carried', t: this.time, wiggle: s.isPlayer ? s.wiggle > 0 : true });
        return;
      }
      r.root.rotation.order = 'XYZ';
      r.root.rotation.x = 0;
      r.root.position.set(s.x, s.vy || 0, s.z);
      r.root.rotation.y = s.yaw;
      let st = 'move';
      if (s.state === 'act') {
        st = s.act.type === 'heal' ? 'heal' : s.act.type === 'drop' ? 'push' : 'work';
      } else if (s.state === 'down') st = 'down';
      else if (s.state === 'clamped') st = 'clamped';
      else if (s.state === 'vault') st = 'vault';
      // inertie : accélération locale et vitesse de rotation
      const idt = 1 / Math.max(dt, 1e-3);
      const vx = s.state === 'vault' ? 0 : s.vx || 0, vz = s.state === 'vault' ? 0 : s.vz || 0;
      const ax = (vx - (s.pvx || 0)) * idt, az = (vz - (s.pvz || 0)) * idt;
      s.pvx = vx; s.pvz = vz;
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      s.accF = TZ.damp(s.accF || 0, ax * fx + az * fz, 12, dt);
      s.accR = TZ.damp(s.accR || 0, ax * fz - az * fx, 12, dt);
      s.turnRate = TZ.damp(s.turnRate || 0, TZ.angDiff(s.pyaw == null ? s.yaw : s.pyaw, s.yaw) * idt, 10, dt);
      s.pyaw = s.yaw;
      // regard : le danger proche attire les yeux, sinon la direction du mouvement
      const k = this.killer;
      const dK = TZ.dist(s.x, s.z, k.x, k.z);
      let fear = TZ.clamp(1 - dK / 14, 0, 1);
      if (fear > 0 && !this.world.los(s.x, s.z, k.x, k.z)) fear *= 0.45;
      if (s.state === 'clamped' || s.state === 'carried') fear = 1;
      const look = fear > 0.12 ? Math.atan2(k.x - s.x, k.z - s.z) : Math.hypot(vx, vz) > 0.5 ? Math.atan2(vx, vz) : s.yaw;
      TZ.animateRig(r, dt, {
        state: st, speed: s.state === 'down' ? s.curSpeed * 2 : s.curSpeed, crouch: s.crouch && s.state === 'normal', injured: s.health === 1, t: this.time + s.idx,
        accF: s.accF, accR: s.accR, turn: s.turnRate, yaw: s.yaw, look, fear,
        pushT: s.state === 'act' && s.act.type === 'drop' ? s.act.t / s.act.dur : 0,
        vaultT: s.vault ? Math.min(1, s.vault.t) : 0, vaultFast: s.vault ? s.vault.fast : false
      });
      // auras
      let aura = null;
      if (this.mode === 'survivor' && !s.isPlayer && s.alive) {
        const hidden = !this.world.los(this.camera.position.x, this.camera.position.z, s.x, s.z) && TZ.dist(s.x, s.z, this.player.x, this.player.z) > 3;
        if (hidden) aura = (s.state === 'clamped' || s.state === 'down' || s.state === 'carried') ? 0xffd040 : s.health < 2 ? 0xff9020 : 0x60c0ff;
      }
      if (this.mode === 'killer' && s.alive && (s.revealT > 0) && s.state !== 'hidden') aura = 0xff2020;
      if (this.mode === 'killer' && s.state === 'clamped' && !this.world.los(this.killer.x, this.killer.z, s.x, s.z)) aura = 0xff2020;
      r.setAura(aura);
    }
    animKiller(k, dt) {
      const r = k.rig;
      r.root.position.set(k.x, k.vault ? Math.sin(Math.PI * Math.min(1, k.vault.t)) * 0.45 : 0, k.z);
      r.root.rotation.y = k.yaw;
      let st = 'move';
      if (k.state === 'attack') st = 'attack';
      else if (k.state === 'charge' || k.state === 'dash') st = 'charge';
      else if (k.state === 'stun') st = 'stun';
      else if (k.state === 'vault') st = 'kick';
      else if (k.state === 'throw') st = 'throw';
      else if (k.state === 'act') st = k.act.type === 'kick' ? 'kick' : k.act.type === 'break' ? 'attack' : 'move';
      if (k.carrying && st === 'move') st = 'carry';
      const drillRate = k.state === 'charge' ? 20 + k.chargeT * 60 : k.state === 'dash' ? 80 : k.state === 'attack' ? 50 : 3;
      // l'œil unique fixe l'étudiant le plus proche
      let prey = null, pd = 18;
      for (const s of this.survivors) { if (!s.alive || s.state === 'hidden' || s.state === 'carried') continue; const d = TZ.dist(s.x, s.z, k.x, k.z); if (d < pd) { pd = d; prey = s; } }
      TZ.animateRig(r, dt, { state: st, speed: k.curSpeed, t: this.time, attackT: Math.min(1, k.atkT / 0.6), drillRate, yaw: k.yaw, look: prey ? Math.atan2(prey.x - k.x, prey.z - k.z) : null });
      // étourdi : arcs électriques autour de la tête
      if (k.state === 'stun' && Math.random() < dt * 25) {
        const hp = r.head.getWorldPosition(this._hp || (this._hp = new THREE.Vector3()));
        const a = Math.random() * Math.PI * 2;
        this.fx.sparks(hp.x + Math.cos(a) * 0.3, hp.y + 0.1, hp.z + Math.sin(a) * 0.3, 2, true);
        if (Math.random() < 0.3) this.fx.flash(hp.x, hp.y, hp.z, 0.6, 0.8, 1, 0.8);
      }
      // lumière rouge (visière)
      const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
      k.eyeLight.position.set(k.x + fx * 1.1, 2.0, k.z + fz * 1.1);
      k.redLight.position.set(k.x + fx * 0.6, 2.6, k.z + fz * 0.6);
      k.redLight.target.position.set(k.x + fx * 6, 0, k.z + fz * 6);
      k.redLight.target.updateMatrixWorld();
      if (Math.random() < dt * 3) this.fx.steam(k.x - fx * 0.4, 2.15, k.z - fz * 0.4);
      if (this.mode === 'killer') k.eyeLight.intensity = 0;
      // vue subjective
      if (this.vm) {
        const vm = this.vm;
        vm.spin += dt * drillRate * 1.2;
        vm.chuck.rotation.z = vm.spin;
        let tz = -0.45, ty = -0.36, rx = 0;
        if (k.state === 'attack') { const a = k.atkT / 0.6; const th = a < 0.35 ? a / 0.35 : 1 - (a - 0.35) / 0.65; tz = -0.45 - th * 0.4; ty = -0.32 + th * 0.08; }
        if (k.state === 'charge') { tz = -0.5; ty = -0.25 + Math.sin(this.time * 60) * 0.006; }
        if (k.state === 'dash') { tz = -0.62; ty = -0.24 + Math.sin(this.time * 70) * 0.01; }
        if (k.state === 'act' && (k.act.type === 'break' || k.act.type === 'kick')) { tz = -0.5 + Math.sin(this.time * 14) * 0.15; }
        if (k.state === 'stun') { ty = -0.6; }
        const bob = Math.sin(r.phase * 2) * 0.012 * Math.min(1, k.curSpeed / 4);
        vm.right.position.z = TZ.damp(vm.right.position.z, tz, 18, dt);
        vm.right.position.y = TZ.damp(vm.right.position.y, ty + bob, 18, dt);
        vm.left.position.y = TZ.damp(vm.left.position.y, (k.carrying ? -0.2 : -0.42) + bob, 10, dt);
        vm.left.rotation.x = TZ.damp(vm.left.rotation.x, k.state === 'throw' ? 0.9 : 0, 12, dt);
      }
    }

    /* ---------------- caméra ---------------- */
    updateCamera(dt) {
      const cam = this.camera;
      this.shake = Math.max(0, this.shake - dt * 1.5);
      const sh = this.shake * this.shake;
      if (this.mode === 'killer') {
        const k = this.killer;
        const bob = Math.sin(k.rig.phase * 2) * 0.04 * Math.min(1, k.curSpeed / 4);
        const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
        cam.position.set(k.x + fx * 0.25, ((k.rig.height || 2.7) * (k.state === 'stun' ? 0.75 : 0.93)) + bob, k.z + fz * 0.25);
        cam.rotation.order = 'YXZ';
        cam.rotation.set(k.pitch + (Math.random() - 0.5) * sh * 0.1, k.yaw + Math.PI + (Math.random() - 0.5) * sh * 0.1, 0);
        cam.fov = TZ.damp(cam.fov, k.state === 'dash' ? 95 : 78, 6, dt);
        cam.updateProjectionMatrix();
        return;
      }
      let t = this.player;
      if (!t.alive) {
        const others = this.survivors.filter((s) => s.alive);
        if (others.length) t = others[this.spectate % others.length];
        else t = this.killer;
      }
      if (t.state === 'hidden' && t.locker) {
        const l = t.locker;
        cam.position.set(l.x + Math.sin(l.ry) * 0.15, 1.62, l.z + Math.cos(l.ry) * 0.15);
        cam.rotation.order = 'YXZ';
        cam.rotation.set(-0.05 + this.camPitch * 0.2, l.ry + Math.PI + TZ.clamp(TZ.angDiff(l.ry, this.camYaw), -0.6, 0.6) * 0.5, 0);
        return;
      }
      // hauteur de visée proportionnelle à la taille du personnage
      const H = (t.rig && t.rig.height) || 1.25, k = H / 1.25;
      let ty = 1.2 * k;
      if (t.state === 'down') ty = 0.55 * k;
      if (t.state === 'carried') ty = 2.6;
      if (t.crouch) ty = 0.85 * k;
      if (t.state === 'vault') ty = 1.2 * k + (t.vy || 0) * 0.6;
      const tx = t.x, tz = t.z;
      const yaw = this.camYaw, pitch = this.camPitch;
      const fx = Math.sin(yaw) * Math.cos(pitch), fy = Math.sin(pitch), fz = Math.cos(yaw) * Math.cos(pitch);
      const rx = -Math.cos(yaw), rz = Math.sin(yaw);
      const shoulder = 0.4 * Math.min(1.25, k);
      const ax = tx + rx * shoulder, az = tz + rz * shoulder;
      let dist = 2.8 * Math.min(1.2, k);
      const fl = Math.hypot(fx, fz) || 1;
      dist = Math.min(dist, this.world.rayFree(ax, az, -fx / fl, -fz / fl, dist));
      const sx = (Math.random() - 0.5) * sh * 0.3, sy = (Math.random() - 0.5) * sh * 0.3;
      const want = new THREE.Vector3(ax - fx * dist + sx, TZ.clamp(ty - fy * dist + sy, 0.3, 8.5), az - fz * dist);
      if (!this._camInit) { cam.position.copy(want); this._camInit = true; }
      cam.position.lerp(want, 1 - Math.exp(-dt * 18));
      cam.lookAt(ax + fx * 4, ty + fy * 4, az + fz * 4);
    }

    /* ---------------- audio ---------------- */
    updateAudio(dt) {
      const au = A();
      const cam = this.camera;
      au.listener.x = cam.position.x;
      au.listener.z = cam.position.z;
      if (this.mode === 'killer') au.listener.yaw = this.killer.yaw;
      else au.listener.yaw = this.camYaw;
      if (this.mode === 'survivor') {
        const p = this.player, k = this.killer;
        const d = TZ.dist(p.x, p.z, k.x, k.z);
        let I = p.alive ? TZ.clamp(1 - d / TERROR, 0, 1) : 0;
        au.heartbeat(I, dt);
        this.redPulse = TZ.damp(this.redPulse, I > 0 ? I * (0.5 + 0.5 * Math.max(0, Math.sin(this.time * (4 + I * 6)))) : 0, 8, dt);
        const chased = p.alive && k.ai && k.ai.target === p && k.ai.mode === 'chase';
        // « stinger » : l'Opérateur vient de te repérer
        if (chased && !this._wasChased && this.time - (this._stingT || -99) > 20) { au.play('stinger'); this._stingT = this.time; this.flash = Math.max(this.flash, 0.25); }
        this._wasChased = chased;
        if (!this.terrorLoop) this.terrorLoop = au.loop('terror');
        this.terrorLoop.update(null, null, 1, I * I * 0.5);
        if (chased && !this.chaseLoop) this.chaseLoop = au.loop('chase');
        if (this.chaseLoop) {
          this.chaseLoop.update(null, null, 1, chased ? 0.25 : 0);
          if (!chased) { this._chaseOff = (this._chaseOff || 0) + dt; if (this._chaseOff > 3) { this.chaseLoop.stop(); this.chaseLoop = null; this._chaseOff = 0; } }
          else this._chaseOff = 0;
        }
      } else {
        // le tueur entend ses victimes blessées gémir
        this.redPulse = TZ.damp(this.redPulse, this.killer.state === 'dash' ? 0.35 : 0, 6, dt);
        const chasing = this.survivors.some((s) => s.ai && s.ai.fleeing && TZ.dist(s.x, s.z, this.killer.x, this.killer.z) < 15);
        if (chasing && !this.chaseLoop) this.chaseLoop = au.loop('chase');
        if (this.chaseLoop) {
          this.chaseLoop.update(null, null, 1, chasing ? 0.18 : 0);
          if (!chasing) { this._chaseOff = (this._chaseOff || 0) + dt; if (this._chaseOff > 4) { this.chaseLoop.stop(); this.chaseLoop = null; this._chaseOff = 0; } }
        }
      }
      if (this.siren) this.siren.update(null, null, 1, this.over ? 0 : 0.08);
      // présence de l'Opérateur : moteur, respiration dans le masque, grognements
      const k = this.killer;
      if (!this.killerLoop) this.killerLoop = au.loop('killer');
      this.killerLoop.update(k.x, k.z, 22, this.mode === 'killer' ? 0.25 : 0.7);
      this._breathT = (this._breathT || 0) - dt;
      if (this._breathT <= 0) {
        this._breathT = 2.8 + Math.random() * 1.5;
        if (this.mode === 'killer') au.play('breath', k.x, k.z);
        else if (TZ.dist(k.x, k.z, this.camera.position.x, this.camera.position.z) < 18) au.play(Math.random() < 0.25 ? 'growl' : 'breath', k.x, k.z);
      }
      // gémissements des étudiants blessés ou à terre
      for (const s of this.survivors) {
        if (!(s.health < 2) || !s.alive || s.state === 'hidden') continue;
        s.groanT = (s.groanT || Math.random() * 4) - dt;
        if (s.groanT <= 0) { s.groanT = 3 + Math.random() * 4; au.play('groan', s.x, s.z, { pitch: s.def.pitch }); }
      }
    }

    /* ---------------- HUD ---------------- */
    updateHUD(dt) {
      const H = this.hud;
      const left = Math.max(0, MACHINES_NEEDED - this.machinesDone);
      H.objectives(left, this.powered, this.collapseT, this.world.doors.some((d) => d.open));
      H.teamPanel(this.survivors);
      {
        const p = this.player;
        const lvl = this.mode !== 'survivor' || !p.alive ? 0 : p.state === 'down' || p.state === 'carried' || p.state === 'clamped' ? 0.75 : p.health === 1 ? 0.45 : 0;
        H.blood(lvl, this.time);
      }
      if (this.mode === 'survivor') {
        const p = this.player;
        let prompt = null, prog = null, label = '';
        if (p.state === 'normal' && this.playerCtx) {
          const c = this.playerCtx;
          const parts = [];
          if (c.e) parts.push(`${this.kb('interact')} ${c.e.label}`);
          if (c.pallet) parts.push(`${this.kb('action')} Faire tomber le panneau d'outils`);
          else if (c.vault) parts.push(`${this.kb('action')} Enjamber`);
          prompt = parts.join('<br>') || null;
        }
        if (p.state === 'act') {
          const a = p.act;
          if (a.type === 'repair') { prog = a.target.progress; label = a.target.name; }
          if (a.type === 'heal') { prog = a.target.healP || 0; label = 'Soins : ' + a.target.def.name; }
          if (a.type === 'rescue') { prog = a.t / a.dur; label = "Desserrage de l'étau"; }
          if (a.type === 'open') { prog = a.target.progress; label = 'Ouverture de la porte'; }
        }
        if (p.state === 'carried') { prog = p.wiggle; label = 'Débats-toi ! (gauche / droite en alternance)'; prompt = `${this.kb('left')} + ${this.kb('right')} en alternance`; }
        if (p.state === 'hidden') prompt = `${this.kb('interact')} Sortir`;
        if (p.state === 'down') { label = 'À terre — rampe jusqu\'à un camarade'; prog = p.healP || 0; }
        if (p.state === 'clamped') { label = `Bridé(e) — étape ${p.stage}/2`; prog = p.clampT / CLAMP_STAGE; }
        if (p.state === 'normal' && p.healP > 0 && this.time - (p.healT || 0) < 0.3) { prog = p.healP; label = 'On te soigne… ne bouge pas'; }
        if (!p.alive) prompt = this.survivors.some((s) => s.alive) ? `${this.kb('action')} Changer de point de vue` : null;
        H.prompt(prompt);
        H.progress(label, prog, p.state === 'clamped' ? '#c22' : null);
      } else {
        const k = this.killer;
        let prompt = null, prog = null, label = '';
        if (k.state === 'normal' && this.killerCtx) prompt = `${this.kb('interact')} ${this.killerCtx.label}`;
        if (k.state === 'act') { prog = k.act.t / k.act.dur; label = { pickup: 'Ramassage', clamp: 'Bridage', break: 'Destruction', kick: 'Sabotage', search: 'Fouille' }[k.act.type]; }
        if (k.carrying) {
          prog = k.carrying.wiggle; label = `${k.carrying.def.name} se débat`;
          if (!prompt) prompt = 'Amène-le/la à un <b>étau de bridage</b> (lampe rouge)';
        }
        if (k.state === 'stun') prompt = '<b>Étourdi !</b>';
        H.prompt(prompt);
        H.progress(label, prog, '#c22');
        H.abilities({ g00: k.state === 'charge' ? Math.min(1, k.chargeT / 0.85) : 1 - k.g00CD / 7, chip: 1 - k.chipCD / 18, g00Active: k.state === 'charge' || k.state === 'dash' });
      }
    }

    msg(t, cls) { this.hud.msg(t, cls); }
    kb(a) { return `<kbd>${TZ.keyLabel(TZ.binds[a])}</kbd>`; }

    /* ---------------- rendu ---------------- */
    render(dt) {
      const F = this.final.uniforms;
      F.time.value = this.time;
      this.flash = Math.max(0, this.flash - dt * 2.2);
      F.flash.value = this.flash * 0.28;
      F.red.value = this.redPulse * 0.4;
      let desat = 0;
      if (this.mode === 'survivor' && this.player) {
        const p = this.player;
        desat = p.state === 'down' ? 0.6 : p.health === 1 ? 0.25 : 0;
        if (!p.alive) desat = 0.5;
      }
      F.desat.value = TZ.damp(F.desat.value, desat, 3, dt);
      F.vignette.value = this.mode === 'menu' ? 1.25 : 1.05;
      this.composer.render(dt);
    }

    results() {
      const kills = this.survivors.filter((s) => s.state === 'dead').length;
      return {
        mode: this.mode,
        kills,
        survivors: this.survivors.map((s) => ({ name: s.def.name, state: s.state, isPlayer: s.isPlayer, score: Object.values(s.score).reduce((a, b) => a + b, 0) | 0 })),
        killerScore: Object.values(this.killer.score).reduce((a, b) => a + b, 0) + kills * 2000,
        time: this.time,
        machines: this.machinesDone
      };
    }

    dispose() {
      if (this.chaseLoop) this.chaseLoop.stop();
      if (this.siren) this.siren.stop();
      if (this.terrorLoop) this.terrorLoop.stop();
      if (this.killerLoop) this.killerLoop.stop();
      for (const m of this.world.machines) if (m.sound) m.sound.stop();
      if (this.killer && this.killer.drillLoop) this.killer.drillLoop.stop();
      this.scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach((m) => m.dispose());
        }
      });
      this.composer.renderTarget1.dispose();
      this.composer.renderTarget2.dispose();
      if (this.bloom) this.bloom.dispose();
      this.hud.show(false);
      this.hud.lockerView(false);
      this.hud.drawSkill(null);
    }
  }

  TZ.Game = Game;
  TZ.SPEED = SPEED;
  TZ.R_S = R_S;
  TZ.TERROR = TERROR;
})();
