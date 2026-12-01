/* DEAD BY CASTELLS — personnages : étudiants (survivants) et l'Opérateur (tueur) */
(function () {
  'use strict';
  const TZ = window.TZ;

  const matCache = {};
  function mat(color, o) {
    const key = color + '|' + Object.keys(o || {}).map((k) => k + ':' + (o[k] && o[k].isTexture ? o[k].uuid : String(o[k]))).join(',');
    if (!matCache[key]) matCache[key] = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0 }, o || {}));
    return matCache[key];
  }
  function mesh(geo, m, x, y, z, parent) {
    const me = new THREE.Mesh(geo, m);
    me.position.set(x || 0, y || 0, z || 0);
    me.castShadow = true;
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
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  /* boîte arrondie (via sphère aplatie) pour têtes/mains */
  const R = (w, h, d, s) => {
    const g = new THREE.SphereGeometry(0.5, s || 14, s ? Math.max(6, s - 4) : 10);
    g.scale(w, h, d);
    return g;
  };
  /* membre effilé : cylindre posé sous son pivot */
  const limb = (rTop, rBot, len, m, parent, seg) => {
    const g = new THREE.CylinderGeometry(rTop, rBot, len, seg || 10);
    g.translate(0, -len / 2, 0);
    return mesh(g, m, 0, 0, 0, parent);
  };

  /* ---------- aura (silhouette visible à travers les murs) ---------- */
  const auraMats = {};
  function auraMat(color) {
    if (!auraMats[color]) {
      auraMats[color] = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, depthTest: false, depthWrite: false });
      auraMats[color].userData.lin = true;
    }
    return auraMats[color];
  }
  function addAura(rig) {
    const list = [];
    rig.root.traverse((o) => { if (o.isMesh && !o.userData.noAura) list.push(o); });
    rig.auras = list.map((o) => {
      const a = new THREE.Mesh(o.geometry, auraMat(0xffffff));
      a.renderOrder = 999;
      a.visible = false;
      a.userData.noAura = true;
      a.frustumCulled = false;
      o.add(a);
      return a;
    });
    rig.auraColor = null;
    rig.setAura = function (color) {
      if (color === rig.auraColor) return;
      rig.auraColor = color;
      for (const a of rig.auras) {
        a.visible = color != null;
        if (color != null) a.material = auraMat(color);
      }
    };
  }

  /* ================= étudiant ================= */
  const STUDENTS = [
    { name: 'Léa', style: 'ponytail', coat: 0xeef0f2, pants: 0x2b3d5e, shirt: 0x7a2d3a, skin: 0xf2cdb0, hair: 0x6b3a22, eyes: 0x4b7a3a, accent: 0xe0452b, pitch: 1.25, shoe: 0xf4f4f4, desc: 'Option Conception — rapide pour enjamber' },
    { name: 'Hugo', style: 'overall', coat: 0x2a4a7a, pants: 0x2a4a7a, shirt: 0x333333, skin: 0xe6b690, hair: 0x231a14, eyes: 0x4a3020, accent: 0xf26b1d, pitch: 0.8, shoe: 0x2a2a2a, desc: 'Bleu de travail — répare plus vite' },
    { name: 'Inès', style: 'bun', coat: 0xe9e9e4, pants: 0x1e1e26, shirt: 0x2f6f6a, skin: 0xa8734f, hair: 0x140d0a, eyes: 0x2b1a10, accent: 0x8e3fd0, pitch: 1.15, shoe: 0x8a2a2a, desc: 'Métrologue — tests de cote plus faciles' },
    { name: 'Mathis', style: 'vest', coat: 0x55663a, pants: 0x34404a, shirt: 0x444444, skin: 0xf5d2b8, hair: 0xd3a24f, eyes: 0x3a6a9a, accent: 0xb5442a, pitch: 0.9, shoe: 0x5a4430, desc: 'Alternant — soigne plus vite' }
  ];
  TZ.STUDENTS = STUDENTS;

  /* tour (lathe) : profil [rayon, y] → solide de révolution aplati en z */
  function lathe(pts, sz, seg) {
    const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg || 18);
    g.scale(1, 1, sz || 1);
    g.computeVertexNormals();
    return g;
  }
  /* pan de tissu courbe (arc de cylindre ouvert) qui pend sous son pivot */
  function flap(rTop, rBot, len, start, arc, m, parent, sz) {
    const g = new THREE.CylinderGeometry(rTop, rBot, len, 8, 3, true, start, arc);
    g.translate(0, -len / 2, 0);
    g.scale(1, 1, sz || 1);
    const me = mesh(g, m, 0, 0, 0, parent);
    return me;
  }

  /* ---- tissu procédural (trame fine + coutures) pour les vêtements des étudiants ---- */
  let fabricTex = null;
  function fabric() {
    if (fabricTex) return fabricTex;
    const S = 256, c = TZ.canvas(S), x = c.getContext('2d');
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, S, S);
    const img = x.getImageData(0, 0, S, S), d = img.data;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const weave = ((i + j) % 4 < 2 ? 8 : -8) + ((i % 3) === 0 ? 5 : 0) + (Math.random() - 0.5) * 14;
      const k = (j * S + i) * 4;
      d[k] = d[k + 1] = d[k + 2] = 225 + weave;
    }
    x.putImageData(img, 0, 0);
    // salissures d'atelier (huile, poussière) vers le bas
    for (let n = 0; n < 8; n++) {
      const px = Math.random() * S, py = S * 0.5 + Math.random() * S * 0.5, rad = 10 + Math.random() * 24;
      const g = x.createRadialGradient(px, py, 0, px, py, rad);
      g.addColorStop(0, 'rgba(60,55,45,0.13)'); g.addColorStop(1, 'rgba(60,55,45,0)');
      x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
    fabricTex = new THREE.CanvasTexture(c);
    fabricTex.wrapS = fabricTex.wrapT = THREE.RepeatWrapping;
    fabricTex.repeat.set(3, 3);
    fabricTex.encoding = THREE.sRGBEncoding;
    return fabricTex;
  }
  const cloth = (color, o) => mat(color, Object.assign({ map: fabric(), roughness: 0.92 }, o || {}));

  /* capsule effilée (profil tourné), posée sous son pivot */
  function capsule(r0, r1, len, m, parent, seg) {
    const pts = [];
    const n = 6;
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI / 2; pts.push([Math.sin(a) * r1, -len + r1 - Math.cos(a) * r1]); }
    for (let i = n; i >= 0; i--) { const a = (i / n) * Math.PI / 2; pts.push([Math.sin(a) * r0, -r0 + Math.cos(a) * r0]); }
    const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg || 14);
    g.computeVertexNormals();
    return mesh(g, m, 0, 0, 0, parent);
  }

  TZ.makeStudent = function (def) {
    const root = new THREE.Group();
    const body = group(0, 0, 0, root);
    const hips = group(0, 0.92, 0, body);
    const st = def.style;
    const coatM = cloth(def.coat, { side: THREE.DoubleSide });
    const pantsM = cloth(def.pants);
    const skinM = mat(def.skin, { roughness: 0.48 });
    const hairM = mat(def.hair, { roughness: 0.55, metalness: 0.05 });
    const shoeM = mat(def.shoe, { roughness: 0.5 });
    const soleM = mat(0xe8e4dc, { roughness: 0.7 });
    const darkM = mat(0x1b1c1f, { roughness: 0.6 });
    const accM = mat(def.accent, { roughness: 0.45 });
    const metalM = mat(0xc9ccd0, { roughness: 0.25, metalness: 0.9 });
    const isOverall = st === 'overall';

    // bassin
    mesh(lathe([[0.0, -0.11], [0.13, -0.1], [0.15, -0.02], [0.145, 0.07], [0.0, 0.09]], 0.62, 18), pantsM, 0, -0.02, 0, hips);
    const legs = [];
    for (const s of [-1, 1]) {
      const hip = group(s * 0.088, -0.06, 0, hips);
      capsule(0.07, 0.056, 0.45, pantsM, hip);
      const knee = group(0, -0.43, 0, hip);
      capsule(0.057, 0.045, 0.42, pantsM, knee);
      // pli du pantalon sur la chaussure
      mesh(new THREE.TorusGeometry(0.047, 0.012, 6, 16), pantsM, 0, -0.39, 0, knee).rotation.x = Math.PI / 2;
      // basket : empeigne arrondie, semelle épaisse, lacets
      const shoe = group(0, -0.44, 0.035, knee);
      mesh(R(0.11, 0.09, 0.25, 16), shoeM, 0, 0.012, 0.005, shoe);
      const sole = mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.035, 18), soleM, 0, -0.03, 0.005, shoe);
      sole.scale.set(1, 1, 2.25);
      for (let i = 0; i < 3; i++) mesh(B(0.05, 0.008, 0.012), darkM, 0, 0.055 - i * 0.004, 0.035 + i * 0.025, shoe).rotation.x = -0.5;
      mesh(B(0.012, 0.02, 0.09), accM, s * 0.053, 0.0, -0.02, shoe); // bande latérale
      legs.push({ hip, knee });
    }

    const torso = group(0, 0.02, 0, hips);
    // buste
    mesh(lathe([[0.17, -0.14], [0.168, 0.0], [0.162, 0.12], [0.185, 0.3], [0.195, 0.42], [0.18, 0.5], [0.12, 0.565], [0.055, 0.595], [0.0, 0.6]], 0.64, 22), coatM, 0, 0, 0, torso);
    if (!isOverall) {
      // t-shirt visible dans l'encolure en V
      const vneck = mesh(new THREE.CylinderGeometry(0.05, 0.0, 0.14, 3), mat(def.shirt, { roughness: 0.9 }), 0, 0.5, 0.108, torso);
      vneck.rotation.set(0, Math.PI, 0); vneck.scale.z = 0.25;
      // couture centrale de fermeture
      mesh(B(0.006, 0.4, 0.006), mat(0xb8b8b0), 0.035, 0.22, 0.12, torso);
      const collar = mesh(new THREE.TorusGeometry(0.085, 0.022, 8, 20, Math.PI * 1.3), coatM, 0, 0.57, -0.005, torso);
      collar.rotation.set(Math.PI / 2 + 0.25, 0, Math.PI * 0.35 + Math.PI);
      // boutons
      for (let i = 0; i < 3; i++) mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.006, 10), mat(0xdedad2, { roughness: 0.3 }), 0.052, 0.32 - i * 0.13, 0.121, torso).rotation.x = Math.PI / 2;
      // poches à rabat
      for (const s of [-1, 1]) {
        mesh(B(0.1, 0.09, 0.012), coatM, s * 0.105, -0.02, 0.114, torso);
        mesh(B(0.104, 0.022, 0.016), coatM, s * 0.105, 0.03, 0.118, torso);
      }
      mesh(B(0.075, 0.075, 0.01), coatM, -0.1, 0.36, 0.116, torso); // poche poitrine
      mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.1, 8), mat(0x1f4fd0, { roughness: 0.3 }), -0.08, 0.4, 0.122, torso);
    } else {
      // bleu de travail : bavette, bretelles, ceinture, poche à outils
      mesh(B(0.2, 0.22, 0.016), coatM, 0, 0.32, 0.115, torso);
      for (const s of [-1, 1]) { const b = mesh(B(0.035, 0.32, 0.014), coatM, s * 0.085, 0.42, 0.1, torso); b.rotation.x = -0.25; mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.008, 10), metalM, s * 0.085, 0.42, 0.12, torso).rotation.x = Math.PI / 2; }
      mesh(lathe([[0.172, -0.13], [0.172, -0.06], [0.0, -0.05]], 0.66, 18), darkM, 0, 0, 0, torso);
      mesh(B(0.05, 0.012, 0.03), metalM, 0, -0.095, 0.115, torso);
      mesh(B(0.012, 0.13, 0.012), metalM, 0.06, 0.38, 0.125, torso).rotation.z = 0.3; // tournevis
    }
    // badge orange de l'IUT
    mesh(B(0.06, 0.042, 0.006), mat(0xf26b1d, { roughness: 0.4 }), 0.11, 0.38, 0.12, torso);
    // pans de la blouse
    const flaps = {};
    if (!isOverall) {
      flaps.fl = group(0, -0.12, 0, torso);
      flap(0.172, 0.2, 0.36, -0.04, 1.45, coatM, flaps.fl, 0.64);
      flaps.fr = group(0, -0.12, 0, torso);
      flap(0.172, 0.2, 0.36, -1.41, 1.45, coatM, flaps.fr, 0.64);
      flaps.bk = group(0, -0.12, 0, torso);
      flap(0.172, 0.205, 0.4, Math.PI * 0.5 - 0.15, Math.PI + 0.3, coatM, flaps.bk, 0.64);
    }
    // gilet haute visibilité (Mathis)
    if (st === 'vest') {
      const vestM = mat(0xc9e014, { roughness: 0.6 });
      const v = mesh(lathe([[0.19, 0.02], [0.2, 0.3], [0.205, 0.42], [0.0, 0.43]], 0.67, 18), vestM, 0, 0, 0, torso);
      v.scale.set(1.02, 1, 1.02);
      const refl = mat(0xdddddd, { roughness: 0.2, metalness: 0.6, emissive: 0x444444 });
      for (const y of [0.12, 0.28]) { const r = mesh(lathe([[0.2, y], [0.205, y + 0.035], [0.0, y + 0.036]], 0.68, 18), refl, 0, 0, 0, torso); r.scale.set(1.03, 1, 1.03); }
    }

    // ---- tête stylisée ----
    const neckG = group(0, 0.585, 0, torso);
    capsule(0.048, 0.05, 0.1, skinM, neckG).position.y = 0.09;
    const head = group(0, 0.65, 0.012, torso);
    const skull = mesh(R(0.24, 0.27, 0.245, 24), skinM, 0, 0.13, 0, head);
    mesh(R(0.14, 0.08, 0.13, 16), skinM, 0, 0.045, 0.016, head); // menton
    for (const s of [-1, 1]) {
      mesh(R(0.035, 0.055, 0.025, 10), skinM, s * 0.118, 0.12, -0.005, head); // oreilles
      // grands yeux expressifs (vus derrière les lunettes)
      const eye = group(s * 0.048, 0.14, 0.098, head);
      mesh(R(0.046, 0.054, 0.02, 14), mat(0xfbfaf6, { roughness: 0.15 }), 0, 0, 0, eye);
      mesh(new THREE.SphereGeometry(0.016, 12, 10), mat(def.eyes, { roughness: 0.1 }), 0, -0.003, 0.009, eye);
      mesh(new THREE.SphereGeometry(0.008, 8, 6), mat(0x050505, { roughness: 0.05 }), 0, -0.003, 0.017, eye);
      const glint = mesh(new THREE.SphereGeometry(0.004, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), s * -0.006, 0.006, 0.022, eye);
      glint.castShadow = false; glint.userData.noAura = true;
      const brow = mesh(R(0.045, 0.011, 0.012, 8), hairM, s * 0.05, 0.188, 0.112, head);
      brow.rotation.z = s * -0.18;
    }
    mesh(R(0.026, 0.034, 0.03, 10), skinM, 0, 0.1, 0.122, head); // nez
    const mouth = mesh(R(0.034, 0.012, 0.012, 10), mat(0x5a1f1c, { roughness: 0.4 }), 0, 0.06, 0.108, head); // petite bouche inquiète
    for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.018, 8, 6), mat(0xe58a7a, { roughness: 0.6, transparent: true, opacity: 0.35 }), s * 0.075, 0.085, 0.1, head).userData.noAura = true; // joues

    // cheveux sculptés
    const cap = new THREE.SphereGeometry(0.128, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
    cap.scale(1, 1.02, 1.06);
    const hatted = st === 'overall' || st === 'vest';
    if (!hatted) mesh(cap, hairM, 0, 0.145, -0.01, head);
    else { mesh(R(0.25, 0.12, 0.24, 14), hairM, 0, 0.11, -0.03, head); for (const s of [-1, 1]) mesh(R(0.03, 0.07, 0.05, 8), hairM, s * 0.11, 0.14, 0.02, head); } // nuque + pattes
    // frange : une mèche sculptée qui balaie le front
    const fr = mesh(R(0.2, 0.06, 0.09, 16), hairM, 0.015, 0.228, 0.075, head);
    fr.rotation.set(0.55, 0, -0.18);
    if (st === 'ponytail') {
      mesh(R(0.25, 0.22, 0.13, 16), hairM, 0, 0.12, -0.075, head);
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.2, -0.13), new THREE.Vector3(0, 0.15, -0.21), new THREE.Vector3(0, 0.0, -0.2), new THREE.Vector3(0, -0.14, -0.16)]);
      const tail = new THREE.TubeGeometry(curve, 16, 0.04, 10, false);
      const tp = tail.attributes.position;
      for (let i = 0; i < tp.count; i++) { const y = tp.getY(i); const f = 0.55 + (y + 0.14) / 0.34 * 0.45; const cz = tp.getZ(i); tp.setX(i, tp.getX(i) * f); }
      tail.computeVertexNormals();
      mesh(tail, hairM, 0, 0, 0, head);
      mesh(new THREE.TorusGeometry(0.03, 0.01, 6, 12), accM, 0, 0.19, -0.155, head).rotation.x = 0.8; // chouchou
      // casque anti-bruit autour du cou
      const band = mesh(new THREE.TorusGeometry(0.11, 0.012, 6, 20, Math.PI), accM, 0, 0.57, -0.02, torso);
      band.rotation.set(-0.3, 0, 0);
      for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 16), darkM, s * 0.11, 0.56, 0.0, torso).rotation.z = Math.PI / 2;
    } else if (st === 'overall') {
      // casquette
      const capG = new THREE.SphereGeometry(0.136, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
      capG.scale(1.02, 0.85, 1.08);
      mesh(capG, accM, 0, 0.175, -0.005, head);
      mesh(new THREE.TorusGeometry(0.136, 0.008, 6, 28), mat(0x222222), 0, 0.178, -0.005, head).rotation.x = Math.PI / 2;
      const visor = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.012, 20, 1, false, -1.1, 2.2), accM, 0, 0.182, 0.06, head);
      visor.scale.set(1, 1, 1.25);
      mesh(new THREE.SphereGeometry(0.014, 8, 6), accM, 0, 0.285, 0, head);
    } else if (st === 'bun') {
      mesh(R(0.25, 0.2, 0.14, 16), hairM, 0, 0.1, -0.07, head);
      mesh(new THREE.SphereGeometry(0.06, 14, 12), hairM, 0, 0.25, -0.1, head); // chignon
      mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 18), accM, 0, 0.215, -0.085, head).rotation.x = 0.9; // élastique du chignon
      // pied à coulisse dans la poche poitrine
      mesh(B(0.012, 0.15, 0.004), metalM, -0.115, 0.41, 0.125, torso);
      mesh(B(0.035, 0.012, 0.004), metalM, -0.1, 0.48, 0.125, torso);
    } else if (st === 'vest') {
      // bonnet à revers
      const bon = new THREE.SphereGeometry(0.137, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
      bon.scale(1, 1.2, 1.06);
      mesh(bon, cloth(def.accent), 0, 0.165, -0.005, head);
      mesh(new THREE.TorusGeometry(0.133, 0.026, 8, 28), cloth(def.accent), 0, 0.185, -0.005, head).rotation.x = Math.PI / 2;
      mesh(new THREE.SphereGeometry(0.04, 10, 8), cloth(0xe8e0d0), 0, 0.33, -0.01, head); // pompon
    }
    // lunettes de protection enveloppantes : verre teinté + monture + élastique
    const lensM = new THREE.MeshStandardMaterial({ color: 0x9fdcff, transparent: true, opacity: 0.32, roughness: 0.02, metalness: 0.5, side: THREE.DoubleSide, emissive: 0x0a2a3a });
    const lens = mesh(new THREE.CylinderGeometry(0.124, 0.124, 0.062, 24, 1, true, -1.05, 2.1), lensM, 0, 0.145, 0.0, head);
    lens.castShadow = false;
    const frame = mat(def.accent, { roughness: 0.35 });
    for (const y of [0.115, 0.175]) mesh(new THREE.TorusGeometry(0.125, 0.004, 5, 28, 2.1), frame, 0, y, 0, head).rotation.set(Math.PI / 2, 0, Math.PI / 2 - 1.05);
    mesh(new THREE.TorusGeometry(0.127, 0.008, 5, 28, Math.PI * 2 - 2.1), darkM, 0, 0.145, 0, head).rotation.set(Math.PI / 2, 0, Math.PI / 2 + 1.05);

    // ---- bras ----
    const arms = [];
    for (const s of [-1, 1]) {
      const sh = group(s * 0.172, 0.47, 0, torso);
      mesh(new THREE.SphereGeometry(0.054, 16, 12), coatM, 0, 0, 0, sh);
      capsule(0.052, 0.046, 0.3, coatM, sh);
      const el = group(0, -0.28, 0, sh);
      capsule(0.049, 0.044, 0.25, coatM, el);
      // manche retroussée
      mesh(new THREE.TorusGeometry(0.044, 0.013, 8, 18), coatM, 0, -0.215, 0, el).rotation.x = Math.PI / 2;
      // main : paume + pouce, en forme de moufle soignée
      const hand = group(0, -0.27, 0, el);
      capsule(0.034, 0.03, 0.03, skinM, hand); // poignet
      mesh(R(0.07, 0.095, 0.04, 14), skinM, 0, -0.055, 0.004, hand);
      const thumb = mesh(R(0.024, 0.055, 0.024, 10), skinM, s * -0.034, -0.04, 0.02, hand);
      thumb.rotation.z = s * 0.5;
      arms.push({ sh, el, hand });
    }
    const rig = { root, body, hips, torso, head, legs, arms, flaps, kind: 'student', phase: Math.random() * 6, def, height: 1.72, mouth };
    addAura(rig);
    return rig;
  };


  /* ================= l'Opérateur ================= */
  function twistedDrill(len, w) {
    const g = new THREE.BoxGeometry(w, len, w * 0.35, 1, 48, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + len / 2; // 0..len
      const a = y * 22;
      const taper = y > len * 0.85 ? 1 - (y - len * 0.85) / (len * 0.15) : 1;
      const x = p.getX(i) * taper, z = p.getZ(i) * taper;
      p.setXYZ(i, x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a));
    }
    g.computeVertexNormals();
    return g;
  }
  TZ.twistedDrill = twistedDrill;

  TZ.makeOperator = function () {
    const root = new THREE.Group();
    const body = group(0, 0, 0, root);
    const hips = group(0, 1.26, 0, body);
    const clothM = mat(0x24231f, { roughness: 0.95 });
    const coatM = mat(0x3b3a33, { roughness: 0.95, side: THREE.DoubleSide });
    const apronM = mat(0x17110c, { roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide });
    const stainM = mat(0x3d0404, { roughness: 0.2 });
    const metalM = mat(0x7d8288, { roughness: 0.35, metalness: 0.9 });
    const darkM = mat(0x16181a, { roughness: 0.5, metalness: 0.8 });
    const rustM = mat(0x5a2f18, { roughness: 0.9, metalness: 0.4 });
    const skinM = mat(0x6f7264, { roughness: 0.65 });
    const maskM = mat(0x121510, { roughness: 0.4, metalness: 0.55 });
    const glowM = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1400, emissiveIntensity: 4 });

    mesh(lathe([[0.0, -0.12], [0.18, -0.1], [0.2, 0.0], [0.19, 0.1], [0.0, 0.12]], 0.7, 14), clothM, 0, -0.02, 0, hips);
    const legs = [];
    for (const s of [-1, 1]) {
      const hip = group(s * 0.12, -0.08, 0, hips);
      limb(0.09, 0.07, 0.62, clothM, hip, 10);
      const knee = group(0, -0.62, 0, hip);
      mesh(new THREE.SphereGeometry(0.07, 10, 8), clothM, 0, 0, 0, knee);
      mesh(B(0.12, 0.14, 0.04), rustM, 0, 0, 0.07, knee); // genouillère
      limb(0.07, 0.06, 0.56, clothM, knee, 10);
      mesh(R(0.17, 0.15, 0.36, 12), darkM, 0, -0.56, 0.06, knee);
      mesh(B(0.16, 0.03, 0.34), mat(0x0a0a0a), 0, -0.625, 0.06, knee);
      legs.push({ hip, knee });
    }
    // blouse en lambeaux qui pend des hanches
    const tails = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      if (Math.abs(Math.sin(a)) < 0.25 && Math.cos(a) > 0) continue; // ouverte devant
      const t = group(Math.sin(a) * 0.19, 0.02, Math.cos(a) * 0.13, hips);
      const len = 0.55 + Math.random() * 0.5;
      const strip = limb(0.065, 0.035, len, coatM, t, 4);
      strip.scale.z = 0.25;
      t.rotation.y = a;
      tails.push(t);
    }
    // tablier de cuir (partie basse, suit le bassin)
    const apronLow = group(0, 0.05, 0.02, hips);
    flap(0.2, 0.25, 0.95, -0.85, 1.7, apronM, apronLow, 0.75);
    for (let i = 0; i < 6; i++) {
      const st = mesh(R(0.06 + Math.random() * 0.1, 0.1 + Math.random() * 0.25, 0.01), stainM, (Math.random() - 0.5) * 0.28, -0.2 - Math.random() * 0.6, 0.18, apronLow);
      st.userData.noAura = true;
    }

    const torso = group(0, 0.06, 0, hips);
    torso.rotation.x = 0.4; // voûté
    mesh(lathe([[0.17, -0.06], [0.18, 0.1], [0.24, 0.35], [0.27, 0.55], [0.26, 0.66], [0.18, 0.75], [0.08, 0.8], [0.0, 0.81]], 0.66, 18), coatM, 0, 0, 0, torso);
    // bavette du tablier + bretelles
    const bib = mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.55, 8, 1, true, -0.7, 1.4), apronM, 0, 0.3, 0.0, torso);
    bib.scale.z = 0.72;
    mesh(R(0.12, 0.18, 0.01), stainM, 0.05, 0.25, 0.155, torso).userData.noAura = true;
    for (const s of [-1, 1]) {
      const st = mesh(B(0.035, 0.42, 0.02), apronM, s * 0.12, 0.64, 0.05, torso);
      st.rotation.set(-0.5, 0, s * 0.25);
    }
    // chaînes
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const l = mesh(new THREE.TorusGeometry(0.028, 0.008, 5, 8), metalM, Math.sin(a) * 0.24, 0.2 + Math.sin(a * 2) * 0.03 + a * 0.02, Math.cos(a) * 0.17, torso);
      l.rotation.set(k % 2 ? Math.PI / 2 : 0, a, 0);
    }
    // colonne d'écrous qui perce la blouse
    for (let k = 0; k < 7; k++) {
      const n = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 6), rustM, 0, 0.08 + k * 0.1, -0.17 - Math.sin(k / 6 * Math.PI) * 0.03, torso);
      n.rotation.x = Math.PI / 2;
    }
    // réservoir d'huile de coupe dans le dos + tuyaux vers le masque
    const tank = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 14), rustM, 0.13, 0.45, -0.23, torso);
    tank.rotation.z = 0.12;
    mesh(new THREE.SphereGeometry(0.1, 12, 8), rustM, 0.16, 0.71, -0.23, torso);
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 8), metalM, 0.16, 0.82, -0.23, torso);
    for (const o of [0, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.16 - o * 0.3, 0.8, -0.23), new THREE.Vector3(0.22 - o * 0.4, 0.98, -0.12), new THREE.Vector3(0.12 - o * 0.24, 1.08, 0.05), new THREE.Vector3(0.07 - o * 0.14, 1.0, 0.16)
      ]);
      mesh(new THREE.TubeGeometry(curve, 16, 0.022, 6, false), mat(0x111111, { roughness: 0.5 }), 0, 0, 0, torso);
    }
    const steamPt = group(0.16, 0.85, -0.23, torso);

    // cou étiré
    const neckP = group(0, 0.78, 0.03, torso);
    neckP.rotation.x = -0.45;
    limb(0.05, 0.06, 0.22, skinM, neckP, 8).rotation.x = Math.PI;
    for (let i = 0; i < 3; i++) mesh(new THREE.TorusGeometry(0.058, 0.006, 4, 12), darkM, 0, 0.05 + i * 0.06, 0, neckP).rotation.x = Math.PI / 2;
    const head = group(0, 0.25, 0.03, neckP);
    head.scale.setScalar(1.22);
    // casque de soudeur
    const shell = new THREE.SphereGeometry(0.17, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62);
    shell.scale(1, 1.1, 1.18);
    mesh(shell, maskM, 0, 0.04, -0.01, head);
    const face = mesh(new THREE.CylinderGeometry(0.165, 0.15, 0.32, 16, 1, true, -1.05, 2.1), maskM, 0, 0.02, 0.0, head);
    face.scale.z = 1.25;
    mesh(B(0.17, 0.075, 0.03), mat(0x050505), 0, 0.06, 0.19, head);
    const visor = mesh(B(0.15, 0.045, 0.012), glowM, 0, 0.06, 0.205, head);
    visor.userData.noAura = true;
    // fêlures
    for (let i = 0; i < 3; i++) mesh(B(0.004, 0.06, 0.006), mat(0x000000), -0.04 + i * 0.04, 0.06, 0.212, head).rotation.z = 0.5 - i * 0.6;
    // rivets & articulation du masque
    for (const s of [-1, 1]) {
      mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12), metalM, s * 0.175, 0.06, 0.02, head).rotation.z = Math.PI / 2;
      for (let i = 0; i < 3; i++) mesh(new THREE.SphereGeometry(0.009, 6, 4), metalM, s * 0.12, -0.04 + i * 0.07, 0.17, head);
    }
    // mâchoire mécanique sous le masque
    const jaw = group(0, -0.14, 0.08, head);
    mesh(R(0.17, 0.07, 0.16, 10), skinM, 0, 0.0, 0.0, jaw);
    for (let i = 0; i < 9; i++) {
      const tooth = mesh(new THREE.ConeGeometry(0.009, 0.05, 4), mat(0xb5ab90, { roughness: 0.3, metalness: 0.6 }), -0.06 + i * 0.015, 0.035, 0.065 - Math.abs(i - 4) * 0.004, jaw);
      tooth.userData.noAura = true;
    }
    mesh(R(0.12, 0.05, 0.08), stainM, 0, -0.03, 0.04, jaw).userData.noAura = true;
    // copeaux plantés dans le crâne
    for (let i = 0; i < 11; i++) {
      const sp = mesh(new THREE.ConeGeometry(0.01, 0.12 + Math.random() * 0.14, 4), metalM, (Math.random() - 0.5) * 0.24, 0.12 + Math.random() * 0.1, -0.06 - Math.random() * 0.1, head);
      sp.rotation.set(-0.9 - Math.random() * 0.8, Math.random(), (Math.random() - 0.5) * 1.3);
    }

    const arms = [];
    // bras gauche : main griffue + clé de mandrin géante
    {
      const sh = group(-0.29, 0.62, 0, torso);
      mesh(new THREE.SphereGeometry(0.08, 10, 8), coatM, 0, 0, 0, sh);
      limb(0.07, 0.05, 0.48, coatM, sh, 10);
      const el = group(0, -0.48, 0, sh);
      limb(0.045, 0.035, 0.46, skinM, el, 8);
      for (let i = 0; i < 3; i++) mesh(new THREE.TorusGeometry(0.045, 0.012, 5, 10), clothM, 0, -0.06 - i * 0.12, 0, el).rotation.x = Math.PI / 2 + (Math.random() - 0.5) * 0.4; // bandages
      const hand = group(0, -0.48, 0, el);
      mesh(R(0.085, 0.11, 0.05), skinM, 0, 0, 0, hand);
      for (let i = 0; i < 4; i++) {
        const f = group(-0.035 + i * 0.024, -0.05, 0.015, hand);
        limb(0.01, 0.003, 0.2, mat(0x45473f), f, 5).rotation.x = 0.35;
      }
      const key = group(0, -0.05, 0.03, hand);
      limb(0.022, 0.022, 0.9, metalM, key, 8);
      const tbar = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8), metalM, 0, 0.0, 0, key);
      tbar.rotation.z = Math.PI / 2;
      mesh(B(0.055, 0.08, 0.055), darkM, 0, -0.91, 0, key);
      mesh(R(0.04, 0.2, 0.04), stainM, 0, -0.75, 0, key).userData.noAura = true;
      key.rotation.x = 0.4;
      arms.push({ sh, el, hand });
    }
    // bras droit : avant-bras = moteur + mandrin + foret hélicoïdal
    let drill, chuck;
    {
      const sh = group(0.29, 0.62, 0, torso);
      mesh(new THREE.SphereGeometry(0.085, 10, 8), coatM, 0, 0, 0, sh);
      limb(0.075, 0.06, 0.46, coatM, sh, 10);
      const el = group(0, -0.46, 0, sh);
      limb(0.085, 0.075, 0.3, darkM, el, 12);
      mesh(B(0.13, 0.15, 0.15), rustM, 0, -0.12, -0.05, el);
      for (let i = 0; i < 4; i++) mesh(B(0.15, 0.012, 0.16), darkM, 0, -0.05 - i * 0.04, -0.05, el);
      // câbles plantés dans la chair
      const cab = new THREE.CatmullRomCurve3([new THREE.Vector3(0.05, 0.05, -0.05), new THREE.Vector3(0.1, -0.05, -0.12), new THREE.Vector3(0.06, -0.2, -0.1)]);
      mesh(new THREE.TubeGeometry(cab, 8, 0.012, 5, false), mat(0x111111), 0, 0, 0, el);
      chuck = group(0, -0.35, 0, el);
      mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.1, 20), metalM, 0, 0, 0, chuck);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const jw = mesh(B(0.04, 0.07, 0.05), darkM, Math.cos(a) * 0.07, -0.06, Math.sin(a) * 0.07, chuck);
        jw.rotation.y = -a;
      }
      drill = group(0, -0.08, 0, chuck);
      const dm = mesh(twistedDrill(0.85, 0.06), mat(0x9aa0a8, { roughness: 0.22, metalness: 1 }), 0, 0, 0, drill);
      dm.rotation.x = Math.PI;
      mesh(R(0.05, 0.25, 0.05), stainM, 0, -0.5, 0, drill).userData.noAura = true;
      arms.push({ sh, el, hand: chuck });
    }
    const rig = { root, body, hips, torso, head, neck: neckP, jaw, legs, arms, tails, drill, chuck, steamPt, visor, apronLow, kind: 'killer', phase: 0, height: 2.45, twitch: 0 };
    addAura(rig);
    return rig;
  };


  /* ================= animation procédurale ================= */
  const lerpA = (o, k, v, dt, s) => { o[k] = TZ.damp(o[k], v, s || 14, dt); };

  TZ.animateRig = function (rig, dt, p) {
    const st = p.state || 'idle';
    const spd = p.speed || 0;
    const K = rig.kind === 'killer';
    const legLen = rig.legLen || (K ? 1.0 : 0.86);
    rig.phase += dt * spd * (K ? 2.6 : 3.4) / legLen;
    const ph = rig.phase;
    const moving = spd > 0.2;
    const amp = TZ.clamp(spd / (K ? 4.6 : 4), 0, 1.15) * (p.crouch ? 0.6 : 1);

    // défaut
    let bodyRX = 0, bodyY = 0, hipsY = rig.baseHips || (K ? 1.26 : 0.95), torsoRX = K ? 0.52 : 0.05, torsoRZ = 0;
    let legA = [0, 0], kneeA = [0, 0];
    let shX = [0, 0], shZ = [K ? 0.12 : 0.1, K ? -0.12 : -0.1], elX = [-0.15, -0.15];
    let headX = 0, headY = 0, headZ = 0;

    if (moving && (st === 'idle' || st === 'move' || st === 'carry')) {
      const s = Math.sin(ph), c = Math.cos(ph);
      legA = [s * 0.75 * amp, -s * 0.75 * amp];
      kneeA = [Math.max(0, -c) * 1.1 * amp + 0.05, Math.max(0, c) * 1.1 * amp + 0.05];
      shX = [-s * 0.6 * amp, s * 0.6 * amp];
      elX = [-0.3 - amp * 0.5, -0.3 - amp * 0.5];
      hipsY += Math.abs(c) * 0.05 * amp - 0.02 * amp;
      torsoRX += 0.15 * amp;
      if (K) { torsoRZ = Math.sin(ph) * 0.12; headZ = -Math.sin(ph) * 0.15; }
    }
    if (p.crouch && (st === 'idle' || st === 'move')) {
      hipsY = 0.62;
      legA = legA.map((a) => a - 1.1);
      kneeA = kneeA.map((a) => a + 1.6);
      torsoRX += 0.45;
      headX = -0.35;
    }
    if (p.injured && !K) { torsoRZ += 0.12; shX[0] -= 0.4; elX[0] = -1.4; }

    switch (st) {
      case 'work':
        torsoRX = 0.35; shX = [-1.1 + Math.sin(p.t * 9) * 0.15, -1.0 + Math.cos(p.t * 8) * 0.15]; elX = [-0.7, -0.8];
        if (p.crouch) { hipsY = 0.62; legA = [-1.1, -1.1]; kneeA = [1.6, 1.6]; }
        headX = 0.3;
        break;
      case 'heal':
        hipsY = 0.5; legA = [-1.3, -0.3]; kneeA = [2.1, 1.7]; torsoRX = 0.4;
        shX = [-1.0 + Math.sin(p.t * 6) * 0.1, -1.0 - Math.sin(p.t * 6) * 0.1]; elX = [-0.6, -0.6];
        break;
      case 'down': {
        bodyRX = Math.PI / 2 - 0.12; hipsY = 0.18; bodyY = 0.14;
        const s = Math.sin(ph * 0.6);
        shX = [-2.6 + s * 0.5, -2.6 - s * 0.5]; elX = [-0.3, -0.3]; shZ = [0.25, -0.25];
        legA = [0.1 + s * 0.15, 0.1 - s * 0.15]; kneeA = [0.3, 0.3];
        headX = -0.9;
        break;
      }
      case 'carried': {
        bodyRX = 0; hipsY = 0.95;
        legA = [-0.4 + Math.sin(p.t * 10) * (p.wiggle ? 0.5 : 0.1), -0.2 - Math.sin(p.t * 10) * (p.wiggle ? 0.5 : 0.1)];
        kneeA = [0.8, 0.6];
        shX = [0.6 + Math.sin(p.t * 7) * 0.3, 0.5 - Math.sin(p.t * 7) * 0.3]; elX = [-0.3, -0.3];
        headX = 0.6;
        break;
      }
      case 'clamped':
        shX = [-2.6 + Math.sin(p.t * 11) * 0.3, -2.5 + Math.cos(p.t * 9) * 0.3]; shZ = [0.4, -0.4]; elX = [-0.6, -0.6];
        torsoRX = -0.15 + Math.sin(p.t * 13) * 0.05; torsoRZ = Math.sin(p.t * 7) * 0.12;
        headX = -0.5 + Math.sin(p.t * 5) * 0.2; headY = Math.sin(p.t * 3) * 0.5;
        legA = [Math.sin(p.t * 8) * 0.2, -Math.sin(p.t * 8) * 0.2]; kneeA = [0.2, 0.2];
        break;
      case 'vault':
        legA = [-1.3, -0.4]; kneeA = [1.5, 0.6]; torsoRX = 0.6; shX = [-1.6, -0.6]; elX = [-0.2, -0.4];
        break;
      case 'hide':
        break;
      case 'attack': {
        // estoc du foret
        const a = p.attackT; // 0..1
        const thrust = a < 0.35 ? a / 0.35 : 1 - (a - 0.35) / 0.65;
        shX[1] = -0.6 - thrust * 1.1; elX[1] = -0.2 + thrust * 0.15; shZ[1] = -0.1;
        torsoRX += thrust * 0.3;
        break;
      }
      case 'charge':
        shX[1] = -1.55; elX[1] = 0.0; shZ[1] = -0.05; torsoRX = 0.75; headX = -0.4;
        break;
      case 'stun':
        torsoRX = -0.2; shX = [-0.3, -0.3]; elX = [-2.0, -2.0]; headX = 0.6; headY = Math.sin(p.t * 4) * 0.4;
        break;
      case 'kick':
        legA[1] = -1.2 + Math.sin(p.t * 9) * 0.4; kneeA[1] = 0.3; torsoRX = 0.1;
        break;
      case 'throw':
        shX[0] = -2.0; elX[0] = -0.3; torsoRX += 0.2; shZ[0] = 0.5;
        break;
    }
    if (st === 'carry' && K) { shX[0] = -2.7; shZ[0] = 0.5; elX[0] = -1.8; }

    const sp = 16;
    lerpA(rig.body.rotation, 'x', bodyRX, dt, 8);
    lerpA(rig.hips.position, 'y', hipsY, dt, sp);
    lerpA(rig.torso.rotation, 'x', torsoRX, dt, sp);
    lerpA(rig.torso.rotation, 'z', torsoRZ, dt, sp);
    for (let i = 0; i < 2; i++) {
      lerpA(rig.legs[i].hip.rotation, 'x', legA[i], dt, sp);
      lerpA(rig.legs[i].knee.rotation, 'x', kneeA[i], dt, sp);
      lerpA(rig.arms[i].sh.rotation, 'x', shX[i], dt, sp);
      lerpA(rig.arms[i].sh.rotation, 'z', shZ[i], dt, sp);
      lerpA(rig.arms[i].el.rotation, 'x', elX[i], dt, sp);
    }

    if (K) {
      // tics nerveux de la tête
      rig.twitch -= dt;
      if (rig.twitch <= 0) {
        rig.twitch = 0.6 + Math.random() * 2.5;
        rig.twY = (Math.random() - 0.5) * 1.2;
        rig.twZ = (Math.random() - 0.5) * 0.9;
        rig.twT = 0.18;
      }
      if (rig.twT > 0) { rig.twT -= dt; headY += rig.twY; headZ += rig.twZ; }
      rig.head.rotation.x = TZ.damp(rig.head.rotation.x, headX, rig.twT > 0 ? 40 : 10, dt);
      rig.head.rotation.y = TZ.damp(rig.head.rotation.y, headY, rig.twT > 0 ? 40 : 10, dt);
      rig.head.rotation.z = TZ.damp(rig.head.rotation.z, headZ, rig.twT > 0 ? 40 : 10, dt);
      rig.jaw.rotation.x = 0.15 + Math.max(0, Math.sin(p.t * 1.7)) * 0.25 + (st === 'attack' ? 0.4 : 0);
      rig.drillSpin = (rig.drillSpin || 0) + dt * (p.drillRate || 2);
      rig.drill.rotation.y = rig.drillSpin;
      rig.chuck.rotation.y = rig.drillSpin;
      for (let i = 0; i < rig.tails.length; i++) {
        rig.tails[i].rotation.x = 0.15 + Math.sin(p.t * 3 + i) * 0.08 + amp * 0.5;
      }
      rig.visor.material.emissiveIntensity = 2.6 + Math.sin(p.t * 9) * 0.5 + (Math.random() < 0.03 ? -2 : 0);
    } else {
      rig.head.rotation.x = TZ.damp(rig.head.rotation.x, headX, 10, dt);
      rig.head.rotation.y = TZ.damp(rig.head.rotation.y, headY + (p.look || 0), 6, dt);
    }
    rig.body.position.y = TZ.damp(rig.body.position.y, bodyY, 8, dt);
    // pans de blouse / tablier
    if (rig.flaps && rig.flaps.fl) {
      const a0 = rig.legs[0].hip.rotation.x, a1 = rig.legs[1].hip.rotation.x;
      rig.flaps.fl.rotation.x = Math.min(0, a1) * 0.8;
      rig.flaps.fr.rotation.x = Math.min(0, a0) * 0.8;
      rig.flaps.bk.rotation.x = Math.max(0, Math.max(a0, a1)) * 0.6 + (st === 'down' ? 0 : 0);
    }
    if (rig.apronLow) rig.apronLow.rotation.x = Math.min(0, Math.min(rig.legs[0].hip.rotation.x, rig.legs[1].hip.rotation.x)) * 0.6 - 0.05;
    // respiration
    rig.torso.scale.y = 1 + Math.sin(p.t * (K ? 1.3 : 2.2)) * 0.012;
  };
})();
