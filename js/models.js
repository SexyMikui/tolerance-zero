/* DEAD BY CASTELLS — personnages 3D (étudiants et Opérateur)
   Modèles : « Ultimate Animated Character Pack » de Quaternius, licence CC0 (domaine public) — voir models/CREDITS.md.
   Chaque modèle a ses propres animations et des matériaux séparés par vêtement (Skin, Shirt, Vest, Pants, Hat,
   Hair, Main…) : on change une tenue en changeant les couleurs de LOOKS ci-dessous.
   Les poses de jeu (saut, poussée, usinage, coup de foret…) sont ajoutées par-dessus les animations. */
(function () {
  'use strict';
  const TZ = window.TZ;

  const CONFIG = { studentHeight: 1.7, killerHeight: 2.05 };

  /* ---------------- tenues ----------------
     model : fichier de models/ ; colors : couleur par nom de matériau du modèle ; gear : accessoire ajouté */
  const LOOKS = {
    'Léa': {   // blouse blanche, jean, cheveux roux, casque anti-bruit
      model: 'blouse-femme', gear: 'phones', accent: 0xd9483b,
      colors: { Skin: 0xf1c7a5, Hair: 0x8a3b1c, Main: 0xf2f2ee, Black: 0x2a3b5e, Brown: 0x1c1c1c }
    },
    'Hugo': {  // bleu de travail, casque de chantier orange
      model: 'ouvrier', gear: 'none', accent: 0xf26b1d,
      colors: { Skin: 0xd9a47c, Shirt: 0xdedede, Vest: 0x22437a, Pants: 0x22437a, Hat: 0xf26b1d }
    },
    'Inès': {  // combinaison de travail grise, casque blanc, pied à coulisse
      model: 'ouvriere', gear: 'caliper', accent: 0x8d52d6,
      colors: { Skin: 0x9a6a48, Hair: 0x140d0a, Shirt: 0x8d52d6, Vest: 0x50555c, Pants: 0x3a3e44, Hat: 0xf4f4f0 }
    },
    'Mathis': { // blouse blanche sur sweat gris, jean, blond
      model: 'blouse-homme', gear: 'none', accent: 0xe6b323,
      colors: { Skin: 0xf3cfb3, Hair: 0xd2a24a, Main: 0xf0f0ec, Black: 0x5a5f66, Brown: 0x2a3550 }
    }
  };
  const KILLER_LOOK = {   // l'Opérateur : chauve, peau grise, vieille blouse sale, tablier, gants, masque de soudeur relevé
    model: 'operateur',
    colors: { Skin: 0x5e5a4e, Shirt: 0x4d4a42, Pants: 0x1f1d19, Belt: 0x2b1a0e, Face: 0xff2a10 },
    glowFace: true
  };
  TZ.LOOKS = LOOKS;
  TZ.KILLER_LOOK = KILLER_LOOK;

  /* correspondance os du jeu → os du modèle */
  const BONES = {
    hips: 'Hips', spine: 'Abdomen', spine2: 'Torso', neck: 'Neck', head: 'Head',
    lArm: 'UpperArmL', lFore: 'LowerArmL', lHand: 'FistL', rArm: 'UpperArmR', rFore: 'LowerArmR', rHand: 'FistR',
    lUp: 'UpperLegL', lLeg: 'LowerLegL', rUp: 'UpperLegR', rLeg: 'LowerLegR'
  };

  const bases = {};
  function loadGLB(key) {
    return new Promise((resolve) => {
      if (!TZ.MODEL_DATA || !TZ.MODEL_DATA[key]) return resolve(null);
      new THREE.GLTFLoader().load(TZ.MODEL_DATA[key], resolve, undefined, (e) => { console.warn('Modèle non chargé', key, e); resolve(null); });
    });
  }

  TZ.loadModels = async function () {
    if (!THREE.GLTFLoader || !THREE.SkeletonUtils || !TZ.MODEL_DATA) return false;
    const needed = new Set([...Object.values(LOOKS).map((l) => l.model), KILLER_LOOK.model]);
    for (const key of needed) {
      const g = await loadGLB(key);
      if (!g) continue;
      const clips = {};
      // rotations seulement : le jeu gère les déplacements (pas de dérive de la racine)
      // rotations + déplacements des pieds et du corps (les pieds de ces modèles avancent par déplacement :
      // sans ces pistes, les pieds restent plantés pendant que le corps marche) ; la racine « Bone » ne bouge pas
      for (const c of g.animations) clips[c.name] = new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => !t.name.endsWith('.scale') && !/^Bone\./.test(t.name)));
      // mesures au repos
      const mx = new THREE.AnimationMixer(g.scene);
      if (clips.Idle) { mx.clipAction(clips.Idle).play(); mx.update(0); }
      g.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g.scene);
      const head = g.scene.getObjectByName('Head');
      const hp = head.getWorldPosition(new THREE.Vector3());
      // le visage (yeux) donne la hauteur et l'avant de la tête
      const face = new THREE.Box3();
      g.scene.traverse((o) => { if (o.isMesh && [].concat(o.material).some((m) => m.name === 'Face')) face.expandByObject(o); });
      mx.stopAllAction(); mx.uncacheRoot(g.scene);
      bases[key] = { scene: g.scene, clips, height: box.max.y - box.min.y, minY: box.min.y, top: box.max.y, headPos: hp, face };
    }
    return Object.keys(bases).length > 0;
  };
  TZ.modelsReady = () => Object.keys(bases).length > 0;

  /* ---------------- petits outils ---------------- */
  const mcache = {};
  const mat = (c, o) => { const k = c + JSON.stringify(o || {}); return mcache[k] || (mcache[k] = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55, metalness: 0.1 }, o || {}))); };
  const add = (p, geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x || 0, y || 0, z || 0); me.castShadow = true; p.add(me); return me; };
  /* repère « droit » en mètres, accroché à un os */
  function socketOn(model, bone) {
    model.updateMatrixWorld(true);
    const s = new THREE.Group();
    const q = new THREE.Quaternion(); bone.getWorldQuaternion(q);
    const mq = new THREE.Quaternion(); model.getWorldQuaternion(mq);
    s.quaternion.copy(q.invert().multiply(mq));
    const ws = new THREE.Vector3(); bone.getWorldScale(ws);
    s.scale.set(1 / ws.x, 1 / ws.y, 1 / ws.z);
    bone.add(s);
    // origine du repère = position de l'os ; on la ramène en repère monde-modèle
    return s;
  }
  /* position (en mètres, repère du personnage) d'un point du modèle de base, relative à un os */
  function localTo(model, bone, base, worldPt, scale) {
    const p = worldPt.clone().sub(new THREE.Vector3(0, base.minY, 0)).multiplyScalar(scale);
    const b = bone.getWorldPosition(new THREE.Vector3()).sub(model.parent.getWorldPosition(new THREE.Vector3()));
    return p.sub(b);
  }

  const auraMats = {};
  function auraMat(c) {
    if (!auraMats[c]) { auraMats[c] = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.32, depthTest: false, depthWrite: false, skinning: true }); auraMats[c].userData.lin = true; }
    return auraMats[c];
  }

  function makeCharacter(look, height) {
    const base = bases[look.model] || bases[Object.keys(bases)[0]];
    const root = new THREE.Group();
    const body = new THREE.Group(); root.add(body);
    const model = THREE.SkeletonUtils.clone(base.scene);
    const scale = height / base.height;
    model.scale.setScalar(scale);
    model.position.y = -base.minY * scale;
    body.add(model);
    // recoloration par vêtement
    const meshes = [];
    model.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      o.material = [].concat(o.material).map((m) => {
        const c = m.clone();
        const want = look.colors && look.colors[m.name];
        if (want != null) c.color.setHex(want).convertSRGBToLinear();
        if (m.name === 'Face' && look.glowFace) { c.emissive = new THREE.Color(0xff1a00); c.emissiveIntensity = 3; }
        c.roughness = 0.7; c.metalness = 0.05;
        c.userData.lin = true;
        return c;
      });
      if (o.material.length === 1) o.material = o.material[0];
    }
    const bones = {};
    for (const k in BONES) bones[k] = model.getObjectByName(BONES[k]);
    const mixer = new THREE.AnimationMixer(model);
    const actions = {};
    for (const n in base.clips) actions[n] = mixer.clipAction(base.clips[n]);
    const auras = meshes.filter((o) => o.isSkinnedMesh).map((o) => {
      const a = new THREE.SkinnedMesh(o.geometry, auraMat(0xffffff));
      a.bind(o.skeleton, o.bindMatrix);
      a.renderOrder = 999; a.visible = false; a.frustumCulled = false;
      o.parent.add(a);
      return a;
    });
    // repères de la tête : centre des yeux, en mètres
    const faceC = base.face.isEmpty() ? base.headPos.clone().add(new THREE.Vector3(0, 0.3 * base.height / 1.7, 0.2)) : base.face.getCenter(new THREE.Vector3());
    const faceZ = base.face.isEmpty() ? faceC.z : base.face.max.z;
    const rig = { root, body, model, mixer, actions, bones, base, scale, height, cur: null, spr: null, auraColor: null, phase: 0, faceC, faceZ };
    rig.setAura = (c) => { if (c === rig.auraColor) return; rig.auraColor = c; for (const a of auras) { a.visible = c != null; if (c != null) a.material = auraMat(c); } };
    return rig;
  }
  /* repère posé au niveau des yeux, avant de la tête, en mètres */
  function eyeSocket(rig) {
    const s = socketOn(rig.model, rig.bones.head);
    const hb = rig.base.headPos, sc = rig.scale;
    s.position.set(0, 0, 0);
    const off = new THREE.Vector3(rig.faceC.x - hb.x, rig.faceC.y - hb.y, rig.faceZ - hb.z).multiplyScalar(sc);
    const g = new THREE.Group(); g.position.copy(off); s.add(g);
    // largeur de tête approchée : grosse tête stylisée ≈ 0,3 × la taille
    g.userData.r = 0.155 * rig.height / 1.7;
    return g;
  }

  /* ---------------- étudiants ---------------- */
  const fallbackStudent = TZ.makeStudent;
  TZ.makeStudent = function (def) {
    if (!TZ.modelsReady()) return fallbackStudent(def);
    const look = LOOKS[def.name] || LOOKS['Léa'];
    const rig = makeCharacter(look, CONFIG.studentHeight);
    rig.kind = 'human'; rig.def = def;
    const e = eyeSocket(rig), r = e.userData.r;
    // lunettes de protection enveloppantes (c'est l'atelier)
    const lens = add(e, new THREE.CylinderGeometry(r * 1.02, r * 1.02, r * 0.42, 28, 1, true, -1.05, 2.1),
      new THREE.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.4, side: THREE.DoubleSide }), 0, 0, -r * 0.92);
    lens.castShadow = false;
    add(e, new THREE.TorusGeometry(r * 1.03, r * 0.035, 5, 32), mat(0x1a1a1a), 0, r * 0.2, -r * 0.95).rotation.x = Math.PI / 2;
    if (look.gear === 'phones') {
      const arc = add(e, new THREE.TorusGeometry(r * 1.1, r * 0.09, 8, 24, Math.PI), mat(look.accent), 0, r * 0.1, -r * 1.05);
      arc.rotation.y = Math.PI / 2;
      for (const s of [-1, 1]) add(e, new THREE.CylinderGeometry(r * 0.38, r * 0.38, r * 0.3, 18), mat(look.accent), s * r * 1.08, -r * 0.1, -r * 1.05).rotation.z = Math.PI / 2;
    } else if (look.gear === 'caliper') {
      const cal = new THREE.Group(); cal.position.set(r * 0.95, r * 0.1, -r * 1.1); cal.rotation.set(0.2, 0, -0.5); e.add(cal);
      const st = mat(0xc9ccd0, { roughness: 0.25, metalness: 0.9 });
      add(cal, new THREE.BoxGeometry(0.014, 0.2, 0.005), st, 0, 0, 0);
      add(cal, new THREE.BoxGeometry(0.04, 0.012, 0.005), st, 0.014, 0.095, 0);
    }
    // badge IUT + voyant de santé sur la poitrine
    const chest = socketOn(rig.model, rig.bones.spine2);
    rig.led = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshBasicMaterial({ color: 0x22ff55 }));
    const front = 0.16 * rig.height / 1.7;
    add(chest, new THREE.BoxGeometry(0.06, 0.045, 0.01), mat(0xf26b1d), 0.07, 0.05, front).userData.noAura = true;
    rig.led.position.set(0.07, 0.05, front + 0.008); chest.add(rig.led);
    play(rig, 'Idle', 0);
    return rig;
  };

  /* ---------------- l'Opérateur ---------------- */
  const fallbackKiller = TZ.makeOperator;
  TZ.makeOperator = function () {
    if (!TZ.modelsReady()) return fallbackKiller();
    const look = KILLER_LOOK;
    const rig = makeCharacter(look, CONFIG.killerHeight);
    rig.kind = 'killerHuman';
    const metal = mat(0x7d838a, { roughness: 0.3, metalness: 0.9 });
    const dark = mat(0x1d1f21, { roughness: 0.5, metalness: 0.7 });
    const rust = mat(0x5a2f18, { roughness: 0.85, metalness: 0.4 });
    const blood = mat(0x3d0303, { roughness: 0.15 });
    const leather = mat(0x221710, { roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide });
    // masque de soudeur relevé sur le front, verre fêlé
    const e = eyeSocket(rig), r = e.userData.r;
    const maskP = new THREE.Group(); maskP.position.set(0, r * 0.85, -r * 0.5); maskP.rotation.x = -1.0; e.add(maskP);
    add(maskP, new THREE.BoxGeometry(r * 1.6, r * 1.5, r * 0.18), mat(0x15181a, { roughness: 0.45, metalness: 0.5 }), 0, r * 0.4, r * 0.55);
    add(maskP, new THREE.BoxGeometry(r * 1.0, r * 0.32, r * 0.05), mat(0x050505), 0, r * 0.55, r * 0.66);
    for (let i = 0; i < 3; i++) add(maskP, new THREE.BoxGeometry(0.004, r * 0.35, 0.004), mat(0xcccccc), -r * 0.2 + i * r * 0.2, r * 0.55, r * 0.7).rotation.z = 0.6 - i * 0.5;
    add(e, new THREE.TorusGeometry(r * 1.06, r * 0.07, 6, 28), dark, 0, r * 0.75, -r * 1.0).rotation.x = Math.PI / 2 + 0.2;
    // lueur des yeux
    rig.eyeGlow = new THREE.PointLight(0xff2200, 0.6, 2.2, 2);
    rig.eyeGlow.position.set(0, 0, r * 0.3); e.add(rig.eyeGlow);
    // tablier de cuir taché sur la poitrine et le bassin
    const torso = socketOn(rig.model, rig.bones.spine2);
    const front = 0.2 * rig.height / 1.7;
    const ap = add(torso, new THREE.PlaneGeometry(0.42, 0.5), leather, 0, -0.05, front + 0.02);
    ap.userData.noAura = true;
    const hipsS = socketOn(rig.model, rig.bones.hips);
    const apL = add(hipsS, new THREE.PlaneGeometry(0.46, 0.62), leather, 0, -0.25, front + 0.03);
    apL.userData.noAura = true;
    for (let i = 0; i < 6; i++) add(i < 3 ? torso : hipsS, new THREE.CircleGeometry(0.03 + Math.random() * 0.05, 10), blood, (Math.random() - 0.5) * 0.3, (i < 3 ? -0.1 : -0.3) + (Math.random() - 0.5) * 0.3, front + 0.035).scale.set(1, 1.5 + Math.random() * 2, 1);
    // chaîne en bandoulière, réservoir dans le dos
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; const l = add(torso, new THREE.TorusGeometry(0.025, 0.007, 5, 8), metal, Math.sin(a) * 0.24, 0.05 + Math.cos(a) * 0.06, Math.cos(a) * front * 1.05); l.rotation.set(k % 2 ? Math.PI / 2 : 0, a, 0); }
    add(torso, new THREE.CylinderGeometry(0.08, 0.08, 0.42, 14), rust, 0.08, 0.05, -front - 0.04);
    // gants noirs
    for (const k of ['lHand', 'rHand']) { const s = socketOn(rig.model, rig.bones[k]); add(s, new THREE.SphereGeometry(0.075, 10, 8), mat(0x161412, { roughness: 0.6 }), 0, 0, 0); }
    // mandrin + foret dans le poing droit (pointé vers l'avant du bras)
    const rh = socketOn(rig.model, rig.bones.rHand);
    const chuck = new THREE.Group(); chuck.position.set(0, -0.05, 0.06); chuck.rotation.x = Math.PI / 2; rh.add(chuck);
    add(chuck, new THREE.CylinderGeometry(0.07, 0.065, 0.08, 18), metal, 0, 0, 0);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; add(chuck, new THREE.BoxGeometry(0.028, 0.055, 0.034), dark, Math.cos(a) * 0.045, 0.05, Math.sin(a) * 0.045).rotation.y = -a; }
    add(chuck, new THREE.BoxGeometry(0.08, 0.1, 0.08), rust, 0, -0.08, 0);
    const drill = new THREE.Group(); drill.position.y = 0.06; chuck.add(drill);
    add(drill, TZ.twistedDrill(0.7, 0.05), mat(0x9aa0a8, { roughness: 0.22, metalness: 1 }), 0, 0, 0);
    add(drill, new THREE.SphereGeometry(0.03, 8, 6), blood, 0, 0.45, 0).scale.set(1, 4, 1);
    // clé de mandrin géante dans le poing gauche, qui traîne au sol
    const lh = socketOn(rig.model, rig.bones.lHand);
    const key = new THREE.Group(); key.position.set(0, -0.04, 0.02); lh.add(key);
    add(key, new THREE.CylinderGeometry(0.017, 0.017, 0.8, 8), metal, 0, -0.4, 0);
    add(key, new THREE.CylinderGeometry(0.016, 0.016, 0.32, 8), metal, 0, 0, 0).rotation.z = Math.PI / 2;
    add(key, new THREE.BoxGeometry(0.05, 0.08, 0.05), dark, 0, -0.82, 0);
    rig.head = rig.bones.head; rig.drill = drill; rig.chuck = chuck;
    rig.arms = [{ sh: rig.bones.lArm }, { sh: rig.bones.rArm }];
    rig.visor = { material: { emissiveIntensity: 0 } };
    rig.faceMats = [];
    rig.model.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach((m) => { if (m.name === 'Face') rig.faceMats.push(m); }); });
    rig.twitch = 1; rig.glitch = 2; rig.freeze = 0;
    play(rig, 'Idle', 0);
    return rig;
  };

  /* ---------------- lecture des animations ---------------- */
  const ONCE = new Set(['Death', 'Jump', 'PickUp', 'Punch', 'SwordSlash', 'RecieveHit', 'SitDown', 'Defeat', 'Shoot_OneHanded', 'Roll']);
  function play(rig, name, fade) {
    let a = rig.actions[name];
    if (!a && name === 'Run') a = rig.actions.Run_Carry || rig.actions.Walk;
    if (!a || rig.cur === a) return a;
    a.reset(); a.setEffectiveWeight(1);
    a.setLoop(ONCE.has(name) ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = true;
    a.play();
    if (rig.cur) rig.cur.crossFadeTo(a, fade == null ? 0.2 : fade, false);
    rig.cur = a;
    return a;
  }

  /* rotation ajoutée par-dessus l'animation, en repère du personnage :
     x négatif = membre envoyé vers l'avant ; x positif sur le tronc = penché en avant */
  const qD = new THREE.Quaternion(), qM = new THREE.Quaternion(), qMi = new THREE.Quaternion(), qP = new THREE.Quaternion(), qW = new THREE.Quaternion(), eD = new THREE.Euler();
  function rot(rig, bone, rx, ry, rz) {
    if (!bone) return;
    eD.set(rx || 0, ry || 0, rz || 0);
    qD.setFromEuler(eD);
    rig.model.getWorldQuaternion(qM);
    qMi.copy(qM).invert();
    qD.premultiply(qM).multiply(qMi);
    bone.parent.getWorldQuaternion(qP);
    qW.copy(qP).multiply(bone.quaternion);
    qW.premultiply(qD);
    bone.quaternion.copy(qP.invert().multiply(qW));
    bone.updateMatrixWorld(true);
  }
  function spring(o, t, k, d, dt) { o.v += (t - o.x) * k * dt; o.v *= Math.exp(-d * dt); o.x += o.v * dt; return o.x; }
  const S0 = (x) => ({ x: x || 0, v: 0 });
  // pas de rotations de jambes : sur ces modèles, les pieds sont des os à part guidés par l'animation
  const ORDER = ['hips', 'spine', 'spine2', 'neck', 'head', 'lArm', 'lFore', 'rArm', 'rFore'];
  /* le mélangeur ne réécrit un os que si sa valeur change : on remet la pose brute avant chaque mise à jour */
  function mixerUpdate(rig, dt) {
    if (rig.raw) for (const key of ORDER) { const b = rig.bones[key]; if (b && rig.raw[key]) b.quaternion.copy(rig.raw[key]); }
    rig.mixer.update(dt);
    if (!rig.raw) rig.raw = {};
    for (const key of ORDER) { const b = rig.bones[key]; if (b) (rig.raw[key] || (rig.raw[key] = new THREE.Quaternion())).copy(b.quaternion); }
  }
  function pose(rig, target, dt, speed) {
    if (!rig.poseCur) rig.poseCur = {};
    const P = rig.poseCur, k = 1 - Math.exp(-(speed || 14) * dt);
    for (const key of ORDER) {
      const t = target[key] || [0, 0, 0];
      const c = P[key] || (P[key] = [0, 0, 0]);
      for (let i = 0; i < 3; i++) c[i] += (t[i] - c[i]) * k;
      if (Math.abs(c[0]) + Math.abs(c[1]) + Math.abs(c[2]) > 1e-3) rot(rig, rig.bones[key], c[0], c[1], c[2]);
    }
  }
  /* une animation « une fois » calée sur une progression 0..1 (saut, poussée…) */
  function scrub(a, k, from, to) {
    if (!a) return;
    const d = a.getClip().duration;
    a.paused = true;
    a.time = d * (from + (to - from) * TZ.clamp(k, 0, 1));
  }

  /* ---------------- animation des étudiants ---------------- */
  function animateStudent(rig, dt, p) {
    if (!rig.spr) rig.spr = { lean: S0(), side: S0(), sq: S0(1), look: S0(), bodyX: S0(), bodyY: S0() };
    const S = rig.spr, st = p.state || 'move', spd = p.speed || 0, t = p.t || 0;
    let clip = 'Idle', ts = 1, bodyX = 0, bodyY = 0, scrubK = null, scrubRange = [0, 1];
    const T = {};
    if (st === 'move' || st === 'idle') {
      if (spd > 2.9) { clip = 'Run'; ts = TZ.clamp(spd / 4.6, 0.6, 1.5); }
      else if (spd > 0.2) { clip = 'Walk'; ts = TZ.clamp(spd / 1.7, 0.4, 1.6); }
      if (p.crouch) {
        // accroupi : à l'arrêt, posture « à moitié assis » de l'animation ; en marche, dos courbé
        if (spd <= 0.2) { clip = 'SitDown'; scrubK = 0.45; }
        else { ts *= 0.8; T.spine = [0.4, 0, 0]; T.head = [-0.2, 0, 0]; }
      }
      if (p.injured && !p.crouch) { T.spine = [0.2, 0, 0.12]; T.lArm = [-0.5, 0, 0.2]; T.lFore = [-1.0, 0, 0]; }
    } else if (st === 'work') {
      // usinage : penché sur la machine, mains aux manivelles
      const w = Math.sin(t * 7), w2 = Math.cos(t * 6);
      T.spine = [0.35, 0, 0]; T.head = [0.25, 0, 0];
      T.lArm = [-1.1 + w * 0.15, 0, 0]; T.rArm = [-1.0 + w2 * 0.15, 0, 0];
      T.lFore = [-0.5, 0, 0]; T.rFore = [-0.6, 0, 0];
    } else if (st === 'heal') {
      clip = 'PickUp'; scrubK = 0.5; scrubRange = [0.35, 0.55];
      T.lArm = [-0.8 + Math.sin(t * 6) * 0.12, 0, 0]; T.rArm = [-0.8 - Math.sin(t * 6) * 0.12, 0, 0];
    } else if (st === 'push') {
      // élan puis poussée bras tendus, en s'appuyant sur l'animation de coup
      clip = 'Punch'; scrubK = p.pushT || 0;
      const thrust = TZ.clamp(((p.pushT || 0) - 0.3) / 0.25, 0, 1);
      T.spine = [0.45 * thrust, 0, 0]; T.lArm = [-1.4 * thrust, 0, 0]; T.rArm = [-1.4 * thrust, 0, 0];
    } else if (st === 'vault') {
      // le vrai saut du modèle, calé sur la progression du franchissement
      clip = 'Jump'; scrubK = p.vaultT || 0; scrubRange = [0.0, 0.95];
      const v = p.vaultT || 0, k = v > 0.2 && v < 0.8 ? Math.sin(Math.PI * (v - 0.2) / 0.6) : 0;
      if (p.vaultFast) { T.spine = [0.55 * k, 0, 0]; T.lArm = [-1.8 * k, 0, 0]; T.rArm = [-1.8 * k, 0, 0]; }
      else { T.spine = [0.3 * k, 0, 0.2 * k]; T.lArm = [-1.0 * k, 0, 0.3 * k]; T.rArm = [-0.6 * k, 0, -0.3 * k]; }
      bodyY = -0.35 * k; // le saut de l'animation monte déjà le corps : on compense l'arc du jeu
    } else if (st === 'down') {
      // à terre : on rampe sur les coudes
      bodyX = Math.PI / 2 - 0.08; bodyY = 0.16;
      const c = Math.sin(t * 2.2);
      T.head = [-0.8, 0, 0];
      T.lArm = [-2.4 + c * 0.4, 0, 0.3]; T.rArm = [-2.4 - c * 0.4, 0, -0.3]; T.lFore = [-0.6, 0, 0]; T.rFore = [-0.6, 0, 0];
    } else if (st === 'clamped') {
      clip = 'RecieveHit'; scrubK = 0.5 + Math.sin(t * 9) * 0.3;
      T.lArm = [-2.4 + Math.sin(t * 11) * 0.3, 0, 0.4]; T.rArm = [-2.3 + Math.cos(t * 9) * 0.3, 0, -0.4];
    } else if (st === 'carried') {
      const w = p.wiggle ? 0.6 : 0.12;
      T.lArm = [0.6 + Math.sin(t * 8) * w, 0, 0]; T.rArm = [0.5 - Math.sin(t * 8) * w, 0, 0]; T.head = [0.5, 0, 0];
    }
    const a = play(rig, clip, clip === 'Jump' ? 0.08 : 0.2);
    if (a) { a.timeScale = ts; if (scrubK != null) scrub(a, scrubK, scrubRange[0], scrubRange[1]); else a.paused = false; }
    mixerUpdate(rig, dt);
    rig.root.updateMatrixWorld(true);

    spring(S.bodyX, bodyX, 60, 10, dt); spring(S.bodyY, bodyY, 60, 10, dt);
    const moving = spd > 0.2 && (st === 'move' || st === 'idle');
    const accF = TZ.clamp(p.accF || 0, -30, 30), accR = TZ.clamp(p.accR || 0, -30, 30), turn = TZ.clamp(p.turn || 0, -8, 8);
    const amp = TZ.clamp(spd / 4, 0, 1.2);
    spring(S.lean, moving ? accF * 0.008 + amp * 0.06 : 0, 80, 9, dt);
    spring(S.side, moving ? -turn * 0.035 * amp - accR * 0.006 : 0, 80, 9, dt);
    if (rig.impulse) { S.sq.v -= rig.impulse * 0.5; rig.impulse = 0; }
    spring(S.sq, 1, 220, 14, dt);
    const sq = TZ.clamp(S.sq.x, 0.85, 1.1);
    rig.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    rig.body.rotation.x = S.bodyX.x;
    rig.body.position.y = S.bodyY.x;
    rig.body.rotation.z = S.side.x;
    rig.root.updateMatrixWorld(true);
    const sp = T.spine || [0, 0, 0];
    T.spine = [sp[0] + S.lean.x, sp[1], sp[2]];
    const fear = TZ.clamp(p.fear || 0, 0, 1);
    if (p.look != null && (st === 'move' || st === 'idle' || st === 'work' || st === 'heal')) {
      spring(S.look, TZ.clamp(TZ.angDiff(p.yaw || 0, p.look), -1.1, 1.1) * (0.25 + fear * 0.6), 80, 10, dt);
      const hd = T.head || [0, 0, 0];
      T.neck = [0, S.look.x * 0.4, 0];
      T.head = [hd[0] + (fear > 0.6 ? Math.sin(t * 30) * 0.015 : 0), S.look.x * 0.6, 0];
    }
    pose(rig, T, dt, st === 'vault' ? 30 : 14);
    if (rig.led) {
      const hp = st === 'down' ? 0 : p.injured ? 1 : 2;
      rig.led.material.color.setHex(hp === 2 ? 0x22ff55 : hp === 1 ? 0xffa020 : (Math.sin(t * 10) > 0 ? 0xff2020 : 0x220000));
    }
  }

  /* ---------------- l'Opérateur : démarche lourde et voûtée, tics, arrêts sur image ---------------- */
  function animateKiller(rig, dt, p) {
    const st = p.state || 'move', spd = p.speed || 0, t = p.t || 0;
    rig.phase += dt * spd * 1.6;
    rig.drillSpin = (rig.drillSpin || 0) + dt * (p.drillRate || 2);
    rig.drill.rotation.y = rig.drillSpin;
    const glow = (v) => { for (const m of rig.faceMats) m.emissiveIntensity = v; rig.eyeGlow.intensity = v * 0.2; };
    rig.glitch -= dt;
    if (rig.glitch <= 0 && st !== 'attack' && st !== 'charge') { rig.glitch = 2 + Math.random() * 4; rig.freeze = 0.06 + Math.random() * 0.14; }
    if (rig.freeze > 0) { rig.freeze -= dt; glow(Math.random() < 0.5 ? 0.3 : 6); return; }
    glow(3 + Math.sin(t * 9) * 0.8);
    let clip = 'Idle', ts = 1, scrubK = null;
    const T = { spine: [0.3, 0, 0], neck: [0.2, 0, 0], head: [-0.15, 0, 0.15], rArm: [-0.35, 0, 0], rFore: [-0.5, 0, 0] };
    if (st === 'move' || st === 'carry') {
      if (spd > 3.2) { clip = st === 'carry' ? 'Run_Carry' : 'Run'; ts = TZ.clamp(spd / 4.8, 0.6, 1.4); }
      else if (spd > 0.2) { clip = st === 'carry' ? 'Walk_Carry' : 'Walk'; ts = TZ.clamp(spd / 1.6, 0.5, 1.4); T.spine = [0.35, 0, Math.sin(rig.phase * 2) * 0.1]; }
    }
    switch (st) {
      case 'attack': clip = 'SwordSlash'; scrubK = p.attackT || 0; T.spine = [0.3, 0, 0]; break;
      case 'charge': clip = 'Run'; T.spine = [0.6, 0, 0]; T.rArm = [-1.5, 0, 0]; T.rFore = [0, 0, 0]; T.head = [-0.4, 0, 0]; break;
      case 'throw': clip = 'Shoot_OneHanded'; scrubK = 0.5; T.lArm = [-1.8, 0, 0.3]; break;
      case 'stun': clip = 'RecieveHit'; scrubK = 0.45 + Math.sin(t * 5) * 0.1; T.spine = [-0.1, 0, 0]; break;
      case 'kick': clip = 'Punch'; scrubK = (t * 1.3) % 1; break;
    }
    if (st === 'carry' && spd <= 0.2) clip = 'Walk_Carry', ts = 0.001;
    rig.twitch -= dt;
    if (rig.twitch <= 0) { rig.twitch = 0.8 + Math.random() * 2.5; rig.twY = (Math.random() - 0.5) * 1.1; rig.twZ = (Math.random() - 0.5) * 0.8; rig.twT = 0.16; }
    if (rig.twT > 0) { rig.twT -= dt; T.head = [T.head[0], rig.twY, T.head[2] + rig.twZ]; }
    else if (p.look != null) T.head = [T.head[0], TZ.clamp(TZ.angDiff(p.yaw || 0, p.look), -1, 1) * 0.7, T.head[2]];
    const a = play(rig, clip);
    if (a) { a.timeScale = ts; if (scrubK != null) scrub(a, scrubK, 0, 1); else a.paused = false; }
    mixerUpdate(rig, dt);
    rig.root.updateMatrixWorld(true);
    pose(rig, T, dt, rig.twT > 0 ? 40 : 12);
  }

  const prevAnimate = TZ.animateRig;
  TZ.animateRig = function (rig, dt, p) {
    if (rig.kind === 'human') return animateStudent(rig, dt, p);
    if (rig.kind === 'killerHuman') return animateKiller(rig, dt, p);
    return prevAnimate(rig, dt, p);
  };
  TZ.HUMAN_CONFIG = CONFIG;
})();
