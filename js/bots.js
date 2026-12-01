/* DEAD BY CASTELLS — étape 1 : personnages façon « petits robots-pantins »
   - étudiants : robots compacts à visage-écran, yeux vivants, corps à ressorts (inertie, squash & stretch)
   - l'Opérateur : géant mécanique détraqué, membres trop longs, tête-écran à œil unique, mouvements saccadés
   Ce fichier remplace TZ.makeStudent / TZ.makeOperator et ajoute l'animation « bot ». */
(function () {
  'use strict';
  const TZ = window.TZ;

  /* ---------- outils de modelage ---------- */
  const cache = {};
  function mat(color, o) {
    const key = 'b' + color + '|' + Object.keys(o || {}).map((k) => k + ':' + (o[k] && o[k].isTexture ? o[k].uuid : String(o[k]))).join(',');
    if (!cache[key]) cache[key] = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.5, metalness: 0.1 }, o || {}));
    return cache[key];
  }
  function basic(color, o) {
    const key = 'B' + color + JSON.stringify(o || {});
    if (!cache[key]) cache[key] = new THREE.MeshBasicMaterial(Object.assign({ color }, o || {}));
    return cache[key];
  }
  function mesh(geo, m, x, y, z, parent, noShadow) {
    const me = new THREE.Mesh(geo, m);
    me.position.set(x || 0, y || 0, z || 0);
    me.castShadow = !noShadow;
    me.receiveShadow = true;
    if (parent) parent.add(me);
    return me;
  }
  function group(x, y, z, parent) {
    const g = new THREE.Group();
    g.position.set(x || 0, y || 0, z || 0);
    if (parent) parent.add(g);
    return g;
  }
  /* boîte aux arêtes arrondies (normales lissées exactes) */
  function rbox(w, h, d, r, seg) {
    seg = seg || 5;
    const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
    const p = g.attributes.position, n = g.attributes.normal;
    const v = new THREE.Vector3(), c = new THREE.Vector3();
    const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      c.set(TZ.clamp(v.x, -hx, hx), TZ.clamp(v.y, -hy, hy), TZ.clamp(v.z, -hz, hz));
      v.sub(c);
      if (v.lengthSq() < 1e-9) v.set(0, 1, 0);
      v.normalize();
      n.setXYZ(i, v.x, v.y, v.z);
      v.multiplyScalar(r).add(c);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  }
  /* capsule suspendue sous son pivot (membres) */
  function capsule(r0, r1, len, seg) {
    const pts = [];
    const n = 6;
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI / 2; pts.push(new THREE.Vector2(Math.sin(a) * r1, -len + r1 - Math.cos(a) * r1)); }
    for (let i = n; i >= 0; i--) { const a = (i / n) * Math.PI / 2; pts.push(new THREE.Vector2(Math.sin(a) * r0, -r0 + Math.cos(a) * r0)); }
    const g = new THREE.LatheGeometry(pts, seg || 14);
    g.computeVertexNormals();
    return g;
  }
  function lathe(pts, sz, seg) {
    const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg || 20);
    g.scale(1, 1, sz || 1);
    g.computeVertexNormals();
    return g;
  }

  /* ---------- aura (reprend le principe de characters.js) ---------- */
  const auraMats = {};
  function auraMat(color) {
    if (!auraMats[color]) { auraMats[color] = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, depthTest: false, depthWrite: false }); auraMats[color].userData.lin = true; }
    return auraMats[color];
  }
  function addAura(rig) {
    const list = [];
    rig.root.traverse((o) => { if (o.isMesh && !o.userData.noAura) list.push(o); });
    rig.auras = list.map((o) => {
      const a = new THREE.Mesh(o.geometry, auraMat(0xffffff));
      a.renderOrder = 999; a.visible = false; a.userData.noAura = true; a.frustumCulled = false;
      o.add(a);
      return a;
    });
    rig.auraColor = null;
    rig.setAura = function (color) {
      if (color === rig.auraColor) return;
      rig.auraColor = color;
      for (const a of rig.auras) { a.visible = color != null; if (color != null) a.material = auraMat(color); }
    };
  }

  /* ---------- texture de l'écran-visage du tueur : œil unique fêlé ---------- */
  let eyeTex = null;
  function killerEyeTexture() {
    if (eyeTex) return eyeTex;
    const S = 256, c = TZ.canvas(S), x = c.getContext('2d');
    x.fillStyle = '#020000'; x.fillRect(0, 0, S, S);
    const g = x.createRadialGradient(128, 128, 10, 128, 128, 110);
    g.addColorStop(0, 'rgba(255,60,20,1)'); g.addColorStop(0.35, 'rgba(220,20,10,0.95)'); g.addColorStop(0.7, 'rgba(90,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.beginPath(); x.arc(128, 128, 110, 0, Math.PI * 2); x.fill();
    // iris strié
    x.strokeStyle = 'rgba(255,140,60,0.5)'; x.lineWidth = 2;
    for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; x.beginPath(); x.moveTo(128 + Math.cos(a) * 26, 128 + Math.sin(a) * 26); x.lineTo(128 + Math.cos(a) * 70, 128 + Math.sin(a) * 70); x.stroke(); }
    // lignes de balayage
    x.fillStyle = 'rgba(0,0,0,0.35)';
    for (let y = 0; y < S; y += 4) x.fillRect(0, y, S, 2);
    // fêlures
    x.strokeStyle = 'rgba(230,230,230,0.55)'; x.lineWidth = 1.5;
    const crack = (sx, sy, n) => { x.beginPath(); x.moveTo(sx, sy); let px = sx, py = sy; for (let i = 0; i < n; i++) { px += (Math.random() - 0.5) * 50; py += Math.random() * 30; x.lineTo(px, py); } x.stroke(); };
    crack(40, 0, 7); crack(190, 20, 6); crack(160, 120, 5);
    eyeTex = new THREE.CanvasTexture(c);
    eyeTex.encoding = THREE.sRGBEncoding;
    return eyeTex;
  }

  /* =====================================================================
     ÉTUDIANTS : petits robots-pantins
     ===================================================================== */
  const BOTS = [
    { name: 'Léa', main: 0xd9483b, dark: 0x5a1712, gear: 'phones', pitch: 1.25, desc: 'Option Conception — rapide pour enjamber' },
    { name: 'Hugo', main: 0x2f6fc4, dark: 0x13284a, gear: 'cap', pitch: 0.8, desc: 'Bleu de travail — répare plus vite' },
    { name: 'Inès', main: 0x8d52d6, dark: 0x30184f, gear: 'caliper', pitch: 1.15, desc: 'Métrologue — tests de cote plus faciles' },
    { name: 'Mathis', main: 0xe6b323, dark: 0x5a4208, gear: 'helmet', pitch: 0.9, desc: 'Alternant — soigne plus vite' }
  ];
  // on garde les champs utilisés ailleurs (menu : coat = pastille de couleur)
  TZ.STUDENTS = BOTS.map((b) => Object.assign({ coat: b.main }, b));

  TZ.makeStudent = function (def) {
    const root = new THREE.Group();
    const body = group(0, 0, 0, root);
    const hips = group(0, 0.5, 0, body);
    const mainM = mat(def.main, { roughness: 0.38, metalness: 0.25 });
    const darkM = mat(def.dark, { roughness: 0.55, metalness: 0.35 });
    const jointM = mat(0x2a2c31, { roughness: 0.4, metalness: 0.7 });
    const steelM = mat(0x9aa1aa, { roughness: 0.3, metalness: 0.85 });
    const screenM = mat(0x050608, { roughness: 0.08, metalness: 0.6 });
    const coatM = mat(0xe8e6df, { roughness: 0.85, side: THREE.DoubleSide });

    // bassin
    mesh(rbox(0.25, 0.11, 0.18, 0.045), darkM, 0, -0.01, 0, hips);
    const legs = [];
    for (const s of [-1, 1]) {
      const hip = group(s * 0.075, -0.04, 0, hips);
      mesh(new THREE.SphereGeometry(0.045, 14, 10), jointM, 0, 0, 0, hip);
      mesh(capsule(0.046, 0.04, 0.22, 12), steelM, 0, 0, 0, hip);
      const knee = group(0, -0.215, 0, hip);
      mesh(new THREE.SphereGeometry(0.05, 14, 10), mainM, 0, 0, 0, knee);
      mesh(capsule(0.042, 0.036, 0.2, 12), steelM, 0, 0, 0, knee);
      const foot = group(0, -0.205, 0.03, knee);
      mesh(rbox(0.1, 0.07, 0.165, 0.03), mainM, 0, 0, 0, foot);
      mesh(rbox(0.105, 0.022, 0.17, 0.01), jointM, 0, -0.033, 0, foot);
      legs.push({ hip, knee, foot });
    }

    // tronc : capsule ronde + bande + plaque de poitrine
    const torso = group(0, 0.02, 0, hips);
    const chassis = group(0, 0, 0, torso); // reçoit le squash & stretch
    mesh(lathe([[0.0, 0.0], [0.12, 0.005], [0.165, 0.04], [0.175, 0.12], [0.172, 0.27], [0.155, 0.35], [0.11, 0.395], [0.0, 0.405]], 0.86, 26), mainM, 0, 0, 0, chassis);
    const band = mesh(lathe([[0.178, 0.11], [0.18, 0.14], [0.0, 0.141]], 0.87, 26), darkM, 0, 0, 0, chassis);
    band.userData.noAura = true;
    mesh(rbox(0.16, 0.12, 0.03, 0.015), darkM, 0, 0.24, 0.135, chassis);
    // jauge de santé sur la poitrine (3 diodes)
    const leds = [];
    for (let i = 0; i < 3; i++) {
      const l = mesh(new THREE.CircleGeometry(0.014, 12), basic(0x22ff55), -0.04 + i * 0.04, 0.24, 0.152, chassis, true);
      l.userData.noAura = true;
      leds.push(l);
    }
    // badge orange IUT
    mesh(rbox(0.05, 0.035, 0.012, 0.005), mat(0xf26b1d), 0.09, 0.3, 0.13, chassis);
    // petite blouse blanche en lambeaux (rappel de l'atelier)
    const coat = group(0, 0.13, 0, chassis);
    const cg = new THREE.CylinderGeometry(0.183, 0.205, 0.16, 20, 2, true, Math.PI * 0.18, Math.PI * 1.64);
    cg.translate(0, -0.08, 0); cg.scale(1, 1, 0.88);
    mesh(cg, coatM, 0, 0, 0, coat);
    // batterie dorsale avec voyant d'état
    mesh(rbox(0.18, 0.2, 0.08, 0.025), darkM, 0, 0.21, -0.165, chassis);
    for (let i = 0; i < 3; i++) mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 10), steelM, -0.05 + i * 0.05, 0.21, -0.21, chassis).rotation.x = 0;
    const statusLed = mesh(new THREE.SphereGeometry(0.018, 10, 8), basic(0x22ff55), 0, 0.33, -0.2, chassis, true);
    statusLed.userData.noAura = true;

    // cou + tête
    const neck = group(0, 0.4, 0, chassis);
    mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.07, 12), jointM, 0, 0.03, 0, neck);
    const head = group(0, 0.07, 0, neck);
    const headShell = mesh(rbox(0.34, 0.27, 0.29, 0.085, 6), mainM, 0, 0.13, 0, head);
    // visage-écran
    mesh(rbox(0.275, 0.185, 0.05, 0.04, 5), screenM, 0, 0.13, 0.13, head);
    const face = group(0, 0.13, 0.157, head);
    const eyes = [];
    for (const s of [-1, 1]) {
      const eye = group(s * 0.063, 0.008, 0, face);
      const white = mesh(new THREE.CircleGeometry(0.043, 28), basic(0xe9f6ff), 0, 0, 0, eye, true);
      white.scale.set(0.92, 1.12, 1);
      const pupil = mesh(new THREE.CircleGeometry(0.02, 22), basic(0x05070a), 0, 0, 0.002, eye, true);
      const glint = mesh(new THREE.CircleGeometry(0.0065, 10), basic(0xffffff), 0.009, 0.012, 0.004, eye, true);
      // paupière (même noir que l'écran) qui descend du haut
      const lid = mesh(new THREE.PlaneGeometry(0.1, 0.07), basic(0x050608), 0, 0.075, 0.006, eye, true);
      // paupière basse (plisse les yeux)
      const lidLow = mesh(new THREE.PlaneGeometry(0.1, 0.07), basic(0x050608), 0, -0.08, 0.006, eye, true);
      [white, pupil, glint, lid, lidLow].forEach((m) => { m.userData.noAura = true; });
      eyes.push({ eye, pupil, glint, lid, lidLow, side: s });
    }
    // haut-parleur / bouche
    for (let i = 0; i < 4; i++) mesh(rbox(0.05, 0.008, 0.008, 0.003), darkM, 0, 0.012 - i * 0.012, 0.15, head, true);
    // oreilles-boulons
    for (const s of [-1, 1]) {
      const bolt = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 16), darkM, s * 0.175, 0.13, 0, head);
      bolt.rotation.z = Math.PI / 2;
    }
    // ---- équipement propre à chacun ----
    const accM = mat(def.dark, { roughness: 0.45 });
    if (def.gear === 'phones') {
      // casque anti-bruit rouge
      const arc = mesh(new THREE.TorusGeometry(0.17, 0.016, 8, 28, Math.PI), darkM, 0, 0.14, 0, head);
      arc.rotation.y = Math.PI / 2;
      for (const s of [-1, 1]) {
        const cup = mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 20), mat(0xe8e2d6, { roughness: 0.4 }), s * 0.19, 0.13, 0, head);
        cup.rotation.z = Math.PI / 2;
      }
    } else if (def.gear === 'cap') {
      const capG = new THREE.SphereGeometry(0.17, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.42);
      capG.scale(1.05, 0.8, 0.95);
      mesh(capG, mat(0xf26b1d, { roughness: 0.6 }), 0, 0.2, -0.01, head);
      const vis = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.014, 22, 1, false, -1.1, 2.2), mat(0xf26b1d, { roughness: 0.6 }), 0, 0.235, 0.09, head);
      vis.scale.set(1, 1, 1.2);
      // bretelles de bleu de travail
      for (const s of [-1, 1]) { const b = mesh(rbox(0.035, 0.26, 0.015, 0.006), accM, s * 0.075, 0.25, 0.145, chassis); b.rotation.x = -0.12; }
    } else if (def.gear === 'caliper') {
      // pied à coulisse planté comme une antenne
      const cal = group(0.11, 0.26, -0.04, head);
      cal.rotation.z = -0.25;
      mesh(rbox(0.018, 0.26, 0.008, 0.003), steelM, 0, 0.13, 0, cal);
      mesh(rbox(0.06, 0.016, 0.008, 0.003), steelM, 0.022, 0.255, 0, cal);
      mesh(rbox(0.05, 0.03, 0.012, 0.004), steelM, 0.015, 0.16, 0.004, cal);
      const tip = mesh(new THREE.SphereGeometry(0.014, 8, 6), basic(0xb27bff), 0, 0.27, 0, cal, true);
      tip.userData.noAura = true;
    } else if (def.gear === 'helmet') {
      const hg = new THREE.SphereGeometry(0.19, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.48);
      hg.scale(1, 0.75, 1.02);
      mesh(hg, mat(0xf0f0ea, { roughness: 0.35 }), 0, 0.2, 0, head);
      mesh(new THREE.TorusGeometry(0.19, 0.012, 6, 30), mat(0xf0f0ea, { roughness: 0.35 }), 0, 0.205, 0, head).rotation.x = Math.PI / 2;
      // bandes réfléchissantes sur le tronc
      for (const y of [0.06, 0.2]) {
        const r = mesh(lathe([[0.181, y], [0.183, y + 0.028], [0.0, y + 0.029]], 0.875, 26), mat(0xd9dc4a, { roughness: 0.2, metalness: 0.5, emissive: 0x3a3a10 }), 0, 0, 0, chassis);
        r.userData.noAura = true;
      }
    }

    // bras
    const arms = [];
    for (const s of [-1, 1]) {
      const sh = group(s * 0.185, 0.31, 0, chassis);
      mesh(new THREE.SphereGeometry(0.048, 14, 10), mainM, 0, 0, 0, sh);
      mesh(capsule(0.03, 0.027, 0.17, 10), steelM, 0, 0, 0, sh);
      const el = group(0, -0.165, 0, sh);
      mesh(new THREE.SphereGeometry(0.035, 12, 8), jointM, 0, 0, 0, el);
      mesh(capsule(0.027, 0.025, 0.15, 10), steelM, 0, 0, 0, el);
      const hand = group(0, -0.16, 0, el);
      mesh(new THREE.SphereGeometry(0.042, 14, 10), mainM, 0, -0.01, 0, hand);
      // pince à trois doigts
      for (let i = 0; i < 3; i++) {
        const f = mesh(rbox(0.016, 0.05, 0.016, 0.006), jointM, (i - 1) * 0.022, -0.048, 0.012, hand);
        f.rotation.x = 0.3;
      }
      arms.push({ sh, el, hand });
    }

    const rig = {
      root, body, hips, torso, chassis, coat, head, headShell, neck, legs, arms, eyes, leds, statusLed,
      kind: 'bot', def, phase: Math.random() * 6, height: 1.2, baseHips: 0.5,
      spr: null, blinkT: 1 + Math.random() * 3, blink: 0
    };
    addAura(rig);
    return rig;
  };

  /* =====================================================================
     L'OPÉRATEUR : géant mécanique détraqué
     ===================================================================== */
  TZ.makeOperator = function () {
    const root = new THREE.Group();
    const body = group(0, 0, 0, root);
    const hips = group(0, 1.62, 0, body);
    const ironM = mat(0x2b2d30, { roughness: 0.55, metalness: 0.8 });
    const rustM = mat(0x5a2f18, { roughness: 0.9, metalness: 0.4 });
    const steelM = mat(0x7d838a, { roughness: 0.35, metalness: 0.9 });
    const coatM = mat(0x3a3933, { roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
    const apronM = mat(0x16100b, { roughness: 0.4, metalness: 0.15, side: THREE.DoubleSide });
    const bloodM = mat(0x3d0303, { roughness: 0.15 });
    const fleshM = mat(0x6b6b5e, { roughness: 0.6 });

    // bassin : cadre rouillé
    mesh(rbox(0.42, 0.18, 0.26, 0.05), rustM, 0, 0, 0, hips);
    const legs = [];
    for (const s of [-1, 1]) {
      const hip = group(s * 0.15, -0.08, 0, hips);
      mesh(new THREE.SphereGeometry(0.08, 12, 10), ironM, 0, 0, 0, hip);
      mesh(capsule(0.065, 0.05, 0.8, 10), ironM, 0, 0, 0, hip);
      // vérin hydraulique le long de la cuisse
      mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.6, 8), steelM, s * 0.07, -0.38, 0.05, hip);
      const knee = group(0, -0.78, 0, hip);
      mesh(new THREE.SphereGeometry(0.075, 12, 10), rustM, 0, 0, 0, knee);
      mesh(capsule(0.05, 0.04, 0.74, 10), ironM, 0, 0, 0, knee);
      // pied-griffe
      const foot = group(0, -0.75, 0.04, knee);
      mesh(rbox(0.16, 0.08, 0.2, 0.03), ironM, 0, 0, 0, foot);
      for (let i = 0; i < 3; i++) { const c = mesh(new THREE.ConeGeometry(0.022, 0.14, 6), steelM, (i - 1) * 0.055, -0.01, 0.15, foot); c.rotation.x = Math.PI / 2; }
      legs.push({ hip, knee, foot });
    }
    // lambeaux de blouse
    const tails = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      if (Math.cos(a) > 0.8) continue;
      const t = group(Math.sin(a) * 0.2, 0.05, Math.cos(a) * 0.14, hips);
      const len = 0.6 + Math.random() * 0.6;
      const strip = mesh(capsule(0.06, 0.03, len, 4), coatM, 0, 0, 0, t);
      strip.scale.z = 0.22;
      t.rotation.y = a;
      tails.push(t);
    }
    const apronLow = group(0, 0.05, 0.03, hips);
    const ag = new THREE.CylinderGeometry(0.21, 0.27, 1.05, 10, 3, true, -0.8, 1.6);
    ag.translate(0, -0.52, 0); ag.scale(1, 1, 0.75);
    mesh(ag, apronM, 0, 0, 0, apronLow);
    for (let i = 0; i < 5; i++) { const b = mesh(new THREE.SphereGeometry(0.08, 8, 6), bloodM, (Math.random() - 0.5) * 0.25, -0.2 - Math.random() * 0.7, 0.19, apronLow); b.scale.set(0.6 + Math.random() * 0.8, 1 + Math.random() * 1.6, 0.03); b.userData.noAura = true; }

    // torse décharné : cage thoracique de barres sous une blouse ouverte
    const torso = group(0, 0.08, 0, hips);
    torso.rotation.x = 0.55;
    mesh(lathe([[0.16, 0.0], [0.2, 0.2], [0.26, 0.45], [0.28, 0.62], [0.2, 0.75], [0.08, 0.8], [0.0, 0.81]], 0.62, 18), coatM, 0, 0, -0.02, torso);
    for (let i = 0; i < 6; i++) {
      const rib = mesh(new THREE.TorusGeometry(0.17 + i * 0.012, 0.012, 5, 16, Math.PI * 1.1), steelM, 0, 0.18 + i * 0.08, 0.03, torso);
      rib.rotation.set(Math.PI / 2, 0, Math.PI * 0.95 - Math.PI);
      rib.scale.y = 0.7;
    }
    mesh(rbox(0.12, 0.2, 0.08, 0.03), mat(0x8a0d0d, { roughness: 0.3, emissive: 0x220000 }), 0, 0.45, 0.07, torso).userData.noAura = true; // « cœur » moteur
    const bib = mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.5, 8, 1, true, -0.7, 1.4), apronM, 0, 0.32, 0.0, torso);
    bib.scale.z = 0.72;
    // chaînes et tuyaux
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; const l = mesh(new THREE.TorusGeometry(0.03, 0.009, 5, 8), steelM, Math.sin(a) * 0.25, 0.25 + a * 0.02, Math.cos(a) * 0.17, torso); l.rotation.set(k % 2 ? Math.PI / 2 : 0, a, 0); }
    mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.55, 14), rustM, 0.14, 0.45, -0.24, torso).rotation.z = 0.12;
    const steamPt = group(0.16, 0.8, -0.24, torso);

    // cou : colonne de vertèbres-câbles, tête pendante vers l'avant
    const neckP = group(0, 0.78, 0.04, torso);
    neckP.rotation.x = -0.75;
    for (let i = 0; i < 5; i++) mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.05, 8), i % 2 ? ironM : rustM, 0, 0.03 + i * 0.06, 0, neckP);
    const head = group(0, 0.33, 0.02, neckP);
    // tête : boîtier de commande numérique cabossé, écran fêlé à œil unique
    mesh(rbox(0.42, 0.36, 0.34, 0.06), mat(0x1c1e21, { roughness: 0.5, metalness: 0.6 }), 0, 0.02, 0, head);
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: killerEyeTexture(), emissiveIntensity: 2.2, roughness: 0.1 });
    const visor = mesh(new THREE.PlaneGeometry(0.32, 0.27), screenMat, 0, 0.03, 0.172, head, true);
    visor.userData.noAura = true;
    const pupil = mesh(new THREE.CircleGeometry(0.022, 16), basic(0x000000), 0, 0.03, 0.174, head, true);
    pupil.scale.set(0.45, 1.6, 1);
    pupil.userData.noAura = true;
    // grille de dents sous l'écran (mâchoire)
    const jaw = group(0, -0.17, 0.12, head);
    mesh(rbox(0.3, 0.06, 0.12, 0.02), ironM, 0, -0.02, 0, jaw);
    for (let i = 0; i < 11; i++) { const t = mesh(new THREE.ConeGeometry(0.011, 0.07, 4), mat(0xb5ab90, { roughness: 0.3, metalness: 0.6 }), -0.12 + i * 0.024, 0.03, 0.05, jaw); t.userData.noAura = true; }
    // antennes tordues, câbles arrachés, copeaux plantés
    for (const s of [-1, 1]) { const an = mesh(new THREE.CylinderGeometry(0.008, 0.004, 0.35, 5), steelM, s * 0.15, 0.32, -0.05, head); an.rotation.z = s * -0.4; an.rotation.x = -0.3; }
    for (let i = 0; i < 9; i++) { const sp = mesh(new THREE.ConeGeometry(0.01, 0.12 + Math.random() * 0.12, 4), steelM, (Math.random() - 0.5) * 0.35, 0.18 + Math.random() * 0.05, -0.08 - Math.random() * 0.1, head); sp.rotation.set(-0.9 - Math.random() * 0.7, Math.random(), (Math.random() - 0.5) * 1.2); }

    const arms = [];
    // bras gauche démesuré : trois longs doigts-griffes + clé de mandrin qui traîne
    {
      const sh = group(-0.31, 0.66, 0, torso);
      mesh(new THREE.SphereGeometry(0.085, 10, 8), rustM, 0, 0, 0, sh);
      mesh(capsule(0.06, 0.045, 0.66, 8), ironM, 0, 0, 0, sh);
      const el = group(0, -0.64, 0, sh);
      mesh(new THREE.SphereGeometry(0.06, 10, 8), steelM, 0, 0, 0, el);
      mesh(capsule(0.04, 0.032, 0.62, 8), fleshM, 0, 0, 0, el);
      const hand = group(0, -0.62, 0, el);
      mesh(rbox(0.1, 0.1, 0.06, 0.02), ironM, 0, 0, 0, hand);
      for (let i = 0; i < 3; i++) { const f = group(-0.035 + i * 0.035, -0.04, 0.01, hand); mesh(capsule(0.012, 0.004, 0.28, 5), steelM, 0, 0, 0, f).rotation.x = 0.3; }
      const key = group(0, -0.05, 0.03, hand);
      mesh(capsule(0.022, 0.022, 0.95, 8), steelM, 0, 0, 0, key);
      mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 8), steelM, 0, 0, 0, key).rotation.z = Math.PI / 2;
      mesh(rbox(0.06, 0.09, 0.06, 0.01), ironM, 0, -0.95, 0, key);
      key.rotation.x = 0.4;
      arms.push({ sh, el, hand });
    }
    // bras droit : moteur + mandrin + foret hélicoïdal
    let drill, chuck;
    {
      const sh = group(0.31, 0.66, 0, torso);
      mesh(new THREE.SphereGeometry(0.09, 10, 8), rustM, 0, 0, 0, sh);
      mesh(capsule(0.065, 0.05, 0.64, 8), ironM, 0, 0, 0, sh);
      const el = group(0, -0.62, 0, sh);
      mesh(capsule(0.085, 0.075, 0.34, 12), ironM, 0, 0, 0, el);
      mesh(rbox(0.14, 0.16, 0.16, 0.02), rustM, 0, -0.13, -0.05, el);
      chuck = group(0, -0.38, 0, el);
      mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.11, 20), steelM, 0, 0, 0, chuck);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; mesh(rbox(0.045, 0.08, 0.055, 0.01), ironM, Math.cos(a) * 0.075, -0.065, Math.sin(a) * 0.075, chuck).rotation.y = -a; }
      drill = group(0, -0.09, 0, chuck);
      const dm = mesh(TZ.twistedDrill(0.95, 0.065), mat(0x9aa0a8, { roughness: 0.22, metalness: 1 }), 0, 0, 0, drill);
      dm.rotation.x = Math.PI;
      const st = mesh(new THREE.SphereGeometry(0.05, 8, 6), bloodM, 0, -0.55, 0, drill);
      st.scale.set(1, 5, 1); st.userData.noAura = true;
      arms.push({ sh, el, hand: chuck });
    }
    const rig = {
      root, body, hips, torso, head, neck: neckP, jaw, legs, arms, tails, drill, chuck, steamPt, visor, pupil, apronLow,
      kind: 'killer', phase: 0, height: 2.9, twitch: 0, baseHips: 1.62, legLen: 1.3, glitchT: 2, freeze: 0
    };
    addAura(rig);
    return rig;
  };

  /* =====================================================================
     ANIMATION DES ROBOTS-ÉTUDIANTS (ressorts, inertie, squash & stretch)
     ===================================================================== */
  function spring(o, target, k, d, dt) {
    o.v += (target - o.x) * k * dt;
    o.v *= Math.exp(-d * dt);
    o.x += o.v * dt;
    return o.x;
  }
  const S0 = (x) => ({ x: x || 0, v: 0 });
  const ease = (a, b, k, dt) => TZ.damp(a, b, k, dt);

  function animateBot(rig, dt, p) {
    if (!rig.spr) rig.spr = { lean: S0(), side: S0(), hx: S0(), hz: S0(), sq: S0(1), bob: S0(), hy: S0(), eye: S0(), dil: S0(1), lid: S0(1) };
    const S = rig.spr;
    const st = p.state || 'move';
    const spd = p.speed || 0;
    const t = p.t || 0;
    const crouch = !!p.crouch;
    // cadence : petits pas rapides
    const prevPh = rig.phase;
    rig.phase += dt * spd * 4.6 / 0.45;
    const ph = rig.phase;
    const amp = TZ.clamp(spd / 4, 0, 1.25) * (crouch ? 0.7 : 1);
    const moving = spd > 0.15;

    // impulsion de squash à chaque appui de pied
    if (moving && Math.floor(prevPh / Math.PI) !== Math.floor(ph / Math.PI)) S.sq.v -= 0.9 * amp;
    if (rig.impulse) { S.sq.v -= rig.impulse; rig.impulse = 0; }

    let hipsY = 0.5, bodyRX = 0, bodyY = 0;
    let torsoRX = 0.04, torsoRZ = 0, headX = 0, headY = 0, headZ = 0;
    let legA = [0, 0], kneeA = [0, 0], footA = [0, 0];
    let shX = [0.05, 0.05], shZ = [0.12, -0.12], elX = [-0.25, -0.25];
    let openness = 1, worried = 0;

    // respiration au repos
    const breathe = Math.sin(t * 2.4) * 0.012;
    if (moving) {
      const s = Math.sin(ph), c = Math.cos(ph);
      legA = [s * 0.85 * amp, -s * 0.85 * amp];
      kneeA = [Math.max(0, -c) * 1.3 * amp + 0.05, Math.max(0, c) * 1.3 * amp + 0.05];
      footA = [-legA[0] * 0.4, -legA[1] * 0.4];
      shX = [-s * 0.9 * amp, s * 0.9 * amp];
      elX = [-0.4 - amp * 0.9, -0.4 - amp * 0.9];
      hipsY += Math.abs(c) * 0.045 * amp - 0.015 * amp;
    } else hipsY += breathe;
    if (crouch && (st === 'move' || st === 'idle')) {
      hipsY = 0.36; legA = legA.map((a) => a - 0.95); kneeA = kneeA.map((a) => a + 1.6); footA = [-0.55, -0.55];
      torsoRX += 0.35; shX = shX.map((a) => a - 0.3); openness = 0.8;
    }
    if (p.injured) { torsoRZ += 0.1; shX[0] = -0.2; elX[0] = -1.3; openness = Math.min(openness, 0.62); }

    switch (st) {
      case 'work':
        torsoRX = 0.32; headX = 0.35;
        shX = [-1.2 + Math.sin(t * 11) * 0.18, -1.1 + Math.cos(t * 9) * 0.18]; elX = [-0.6, -0.7];
        hipsY = 0.47 + Math.abs(Math.sin(t * 5.5)) * 0.01;
        openness = Math.min(openness, 0.85);
        break;
      case 'heal':
        hipsY = 0.3; legA = [-1.4, -0.25]; kneeA = [2.2, 1.6]; torsoRX = 0.45;
        shX = [-1.1 + Math.sin(t * 7) * 0.12, -1.1 - Math.sin(t * 7) * 0.12]; elX = [-0.5, -0.5]; headX = 0.3;
        break;
      case 'down': {
        bodyRX = Math.PI / 2 - 0.1; hipsY = 0.12; bodyY = 0.13;
        const s = Math.sin(ph * 0.7);
        shX = [-2.7 + s * 0.6, -2.7 - s * 0.6]; elX = [-0.3, -0.3]; shZ = [0.3, -0.3];
        legA = [0.1 + s * 0.2, 0.1 - s * 0.2]; kneeA = [0.3, 0.3]; headX = -1.0;
        openness = 0.45;
        break;
      }
      case 'carried': {
        const w = p.wiggle ? 0.7 : 0.15;
        legA = [-0.3 + Math.sin(t * 12) * w, -0.2 - Math.sin(t * 12) * w]; kneeA = [0.7, 0.5];
        shX = [0.8 + Math.sin(t * 9) * w, 0.7 - Math.sin(t * 9) * w]; elX = [-0.3, -0.3]; headX = 0.5;
        openness = 1.15; worried = 1;
        break;
      }
      case 'clamped':
        shX = [-2.8 + Math.sin(t * 13) * 0.35, -2.7 + Math.cos(t * 11) * 0.35]; shZ = [0.5, -0.5]; elX = [-0.5, -0.5];
        torsoRX = -0.15 + Math.sin(t * 15) * 0.06; torsoRZ = Math.sin(t * 8) * 0.14;
        headX = -0.45 + Math.sin(t * 6) * 0.2; headY = Math.sin(t * 3.3) * 0.6;
        legA = [Math.sin(t * 9) * 0.3, -Math.sin(t * 9) * 0.3];
        openness = 1.2; worried = 1;
        break;
      case 'push': {
        // élan puis poussée bras tendus
        const a = p.pushT || 0;
        const wind = a < 0.3 ? a / 0.3 : 1, thrust = a < 0.3 ? 0 : Math.min(1, (a - 0.3) / 0.25);
        torsoRX = -0.15 * wind * (1 - thrust) + 0.55 * thrust;
        shX = [-0.4 - 1.1 * thrust + 0.5 * wind * (1 - thrust), -0.4 - 1.1 * thrust + 0.5 * wind * (1 - thrust)];
        elX = [-1.2 * (1 - thrust) - 0.05, -1.2 * (1 - thrust) - 0.05];
        legA = [-0.6 * thrust, 0.5 * thrust]; kneeA = [0.4 + 0.3 * wind, 0.2];
        hipsY = 0.47 - 0.05 * wind;
        openness = 1.15; worried = 0.6;
        break;
      }
      case 'vault': {
        // anticipation → vol → réception
        const a = p.vaultT || 0, fast = !!p.vaultFast;
        if (a < 0.2) {
          const k = a / 0.2;
          hipsY = 0.5 - 0.12 * k; legA = [-0.6 * k, -0.6 * k]; kneeA = [1.1 * k, 1.1 * k]; torsoRX = 0.4 * k;
          shX = [0.6 * k, 0.6 * k];
        } else if (a < 0.8) {
          const k = (a - 0.2) / 0.6;
          if (fast) {
            // plongeon : corps presque à l'horizontale, bras devant
            torsoRX = 0.9; legA = [0.5, 0.9]; kneeA = [0.6, 0.3]; shX = [-2.6, -2.6]; elX = [-0.1, -0.1]; headX = -0.7;
          } else {
            // passage prudent : mains sur l'établi, jambes repliées sur le côté
            torsoRX = 0.5; legA = [-1.5, -1.2]; kneeA = [1.9, 1.7]; shX = [-1.0, -1.0]; elX = [-0.2, -0.2];
            torsoRZ = Math.sin(k * Math.PI) * 0.3;
          }
        } else {
          const k = (a - 0.8) / 0.2;
          hipsY = 0.4 + 0.1 * k; legA = [-0.7 * (1 - k), -0.4 * (1 - k)]; kneeA = [1.2 * (1 - k), 0.9 * (1 - k)];
          torsoRX = 0.45 * (1 - k); shX = [0.5, 0.5];
        }
        openness = 1.1;
        break;
      }
    }

    // ---- inertie : inclinaison et tête à ressort ----
    const accF = TZ.clamp(p.accF || 0, -30, 30), accR = TZ.clamp(p.accR || 0, -30, 30), turn = TZ.clamp(p.turn || 0, -8, 8);
    const leanT = (moving && st === 'move' ? 0.12 + amp * 0.18 : 0) + accF * 0.012;
    const sideT = -turn * 0.035 * amp - accR * 0.008;
    spring(S.lean, leanT, 90, 9, dt);
    spring(S.side, sideT, 90, 9, dt);
    spring(S.hx, -accF * 0.02 - (moving ? 0 : 0), 140, 7, dt);
    spring(S.hz, turn * 0.04 + accR * 0.01, 140, 7, dt);
    spring(S.sq, 1, 260, 14, dt);
    const sq = TZ.clamp(S.sq.x, 0.7, 1.25);

    // ---- regard : yeux vers la direction du mouvement ou vers le danger ----
    const fear = TZ.clamp(p.fear || 0, 0, 1);
    let lookLocal = 0;
    if (p.look != null) lookLocal = TZ.angDiff(p.yaw || 0, p.look);
    // la tête se tourne vers le danger quand il est proche
    const turnHead = (st === 'move' || st === 'work' || st === 'heal') ? TZ.clamp(lookLocal, -1.1, 1.1) * (0.25 + fear * 0.55) : 0;
    headY += turnHead;
    spring(S.eye, TZ.clamp((lookLocal - turnHead) * 0.6, -1, 1), 120, 12, dt);
    spring(S.dil, 1 + fear * 0.65, 60, 10, dt);
    // clignement
    rig.blinkT -= dt;
    if (rig.blinkT <= 0) { rig.blink = 0.13; rig.blinkT = 1.8 + Math.random() * 3.5; }
    if (rig.blink > 0) rig.blink -= dt;
    if (fear > 0.5) worried = Math.max(worried, fear);
    let open = rig.blink > 0 ? 0.05 : Math.min(1.2, openness + fear * 0.2);
    spring(S.lid, open, 400, 22, dt);
    for (const e of rig.eyes) {
      const px = TZ.clamp(S.eye.x, -1, 1) * 0.017;
      e.pupil.position.x = TZ.damp(e.pupil.position.x, px, 20, dt);
      e.glint.position.x = e.pupil.position.x + 0.009;
      e.pupil.position.y = TZ.damp(e.pupil.position.y, (st === 'down' ? -0.01 : 0) - fear * 0.004, 20, dt);
      e.glint.position.y = e.pupil.position.y + 0.012;
      const d = S.dil.x;
      e.pupil.scale.setScalar(d);
      // tremblement des pupilles quand la peur est forte
      if (fear > 0.7) e.pupil.position.x += (Math.random() - 0.5) * 0.004;
      const o = TZ.clamp(S.lid.x, 0, 1.25);
      e.lid.position.y = 0.035 + 0.045 * o;
      e.lid.rotation.z = e.side * worried * -0.35;
      e.lidLow.position.y = -0.085 + (o < 0.7 ? (0.7 - o) * 0.05 : 0);
    }
    // diodes de santé
    const hp = p.state === 'down' ? 0 : p.injured ? 1 : 2;
    const ledCol = hp === 2 ? 0x22ff55 : hp === 1 ? 0xffa020 : 0xff2020;
    rig.leds.forEach((l, i) => { l.material = basic(i <= hp ? ledCol : 0x1a1a1a); });
    rig.statusLed.material = basic(hp === 0 && Math.sin(t * 10) < 0 ? 0x220000 : ledCol);

    // ---- application ----
    const sp = 18;
    rig.body.rotation.x = ease(rig.body.rotation.x, bodyRX, 9, dt);
    rig.body.position.y = ease(rig.body.position.y, bodyY, 9, dt);
    rig.hips.position.y = ease(rig.hips.position.y, hipsY, sp, dt);
    rig.torso.rotation.x = ease(rig.torso.rotation.x, torsoRX, sp, dt) ;
    rig.torso.rotation.z = ease(rig.torso.rotation.z, torsoRZ, sp, dt);
    rig.chassis.rotation.x = S.lean.x;
    rig.chassis.rotation.z = S.side.x;
    rig.chassis.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    rig.coat.rotation.x = TZ.clamp(-S.lean.x * 0.8 + Math.max(0, -legA[0], -legA[1]) * 0.25, -0.4, 0.6);
    for (let i = 0; i < 2; i++) {
      rig.legs[i].hip.rotation.x = ease(rig.legs[i].hip.rotation.x, legA[i], sp, dt);
      rig.legs[i].knee.rotation.x = ease(rig.legs[i].knee.rotation.x, kneeA[i], sp, dt);
      rig.legs[i].foot.rotation.x = ease(rig.legs[i].foot.rotation.x, footA[i], sp, dt);
      rig.arms[i].sh.rotation.x = ease(rig.arms[i].sh.rotation.x, shX[i], sp, dt);
      rig.arms[i].sh.rotation.z = ease(rig.arms[i].sh.rotation.z, shZ[i], sp, dt);
      rig.arms[i].el.rotation.x = ease(rig.arms[i].el.rotation.x, elX[i], sp, dt);
    }
    rig.head.rotation.x = ease(rig.head.rotation.x, headX, 12, dt) + S.hx.x * 0.0;
    rig.neck.rotation.x = S.hx.x;
    rig.neck.rotation.z = S.hz.x;
    rig.head.rotation.y = ease(rig.head.rotation.y, headY, 8, dt);
    rig.head.rotation.z = ease(rig.head.rotation.z, headZ, 10, dt);
  }

  /* ---------- l'Opérateur : saccades, gel d'image, écran qui grésille ---------- */
  const baseAnimate = TZ.animateRig;
  TZ.animateRig = function (rig, dt, p) {
    if (rig.kind === 'bot') return animateBot(rig, dt, p);
    if (rig.kind === 'killer' && rig.baseHips) {
      // gel brutal puis rattrapage d'un coup : mécanique détraquée
      rig.glitchT -= dt;
      if (rig.glitchT <= 0 && p.state !== 'attack' && p.state !== 'charge') {
        rig.glitchT = 1.5 + Math.random() * 3.5;
        rig.freeze = 0.07 + Math.random() * 0.16;
      }
      if (rig.freeze > 0) {
        rig.freeze -= dt;
        rig.visor.material.emissiveIntensity = Math.random() < 0.5 ? 0.2 : 4;
        rig.visor.material.emissiveMap.offset.set((Math.random() - 0.5) * 0.08, 0);
        return; // pose figée
      }
      rig.visor.material.emissiveMap.offset.set(0, 0);
      baseAnimate(rig, dt * (1 + (Math.random() < 0.03 ? 6 : 0)), p); // à-coups de servo
      // tremblement des servomoteurs
      for (const a of rig.arms) a.el.rotation.z = (Math.random() - 0.5) * 0.05;
      // l'œil suit sa proie
      if (rig.pupil && p.look != null) {
        const l = TZ.clamp(TZ.angDiff(p.yaw || 0, p.look), -1, 1);
        rig.pupil.position.x = TZ.damp(rig.pupil.position.x, l * 0.08, 10, dt);
      }
      rig.pupil.scale.x = p.state === 'charge' ? 0.2 : 0.45;
      return;
    }
    return baseAnimate(rig, dt, p);
  };
})();
