/* DEAD BY CASTELLS — étudiants humains en modèles 3D externes (glTF / .glb, squelette « Mixamo »)
   Modèles fournis (dossier models/, voir models/CREDITS.md) :
   - etudiante.glb : « Michelle » (personnage Mixamo, exemples Three.js)
   - etudiant.glb  : avatar Ready Player Me (exemples Three.js)
   - animations.glb : animations du mannequin « Xbot » (Mixamo, exemples Three.js), maillage retiré
   Pour changer un étudiant : déposer un .glb (squelette Mixamo) dans models/, lancer
   « node tools/embed-models.js », puis indiquer son nom dans STUDENT_LOOKS ci-dessous. */
(function () {
  'use strict';
  const TZ = window.TZ;

  /* ---------- réglages ---------- */
  const CONFIG = {
    height: 1.72,                 // taille des étudiants en mètres
    anims: 'animations',          // modèle qui fournit les animations
    clips: { idle: 'idle', walk: 'walk', run: 'run', crouch: 'sneak_pose', sad: 'sad_pose', no: 'headShake', yes: 'agree' },
    walkRef: 1.5, runRef: 4.4     // vitesses (m/s) où marche et course tournent à vitesse normale
  };
  // apparence de chaque étudiant : modèle de base + accessoire + couleur d'accent
  const STUDENT_LOOKS = {
    'Léa': { model: 'etudiante', gear: 'phones', accent: 0xd9483b },
    'Hugo': { model: 'etudiant', gear: 'none', accent: 0x2f6fc4 },
    'Inès': { model: 'etudiante', gear: 'caliper', accent: 0x8d52d6, tint: 0xd8c8ff },
    'Mathis': { model: 'etudiant', gear: 'helmet', accent: 0xe6b323, tint: 0xfff0c8 }
  };
  TZ.MODEL_CONFIG = CONFIG;
  TZ.STUDENT_LOOKS = STUDENT_LOOKS;

  const bases = {};   // nom → { scene, height }

  function loadOne(key) {
    return new Promise((resolve) => {
      if (!TZ.MODEL_DATA || !TZ.MODEL_DATA[key]) return resolve(null);
      new THREE.GLTFLoader().load(TZ.MODEL_DATA[key], resolve, undefined, (e) => { console.warn('Modèle non chargé :', key, e); resolve(null); });
    });
  }
  /* un os Mixamo s'appelle « mixamorigHips » ou « Hips » selon l'export : on retire le préfixe */
  const bare = (name) => name.replace(/^mixamorig:?/, '');

  /* ---------- reciblage des animations ----------
     Les os de deux personnages Mixamo n'ont pas les mêmes axes : on ne copie pas les rotations,
     on copie le MOUVEMENT de chaque os (écart à sa pose en T, en repère monde), image par image. */
  const FPS = 30;
  function restWorld(root) {
    root.updateMatrixWorld(true);
    const m = {};
    root.traverse((o) => { if (o.isBone) m[o.name] = o.getWorldQuaternion(new THREE.Quaternion()); });
    return m;
  }
  function retarget(srcRoot, srcRest, clip, dstRoot, dstRest) {
    const srcBones = {}; srcRoot.traverse((o) => { if (o.isBone) srcBones[o.name] = o; });
    const dstBones = []; dstRoot.traverse((o) => { if (o.isBone && srcBones[o.name]) dstBones.push(o); });
    const saved = new Map(); srcRoot.traverse((o) => { if (o.isBone) saved.set(o, o.quaternion.clone()); });
    const savedDst = new Map(); dstBones.forEach((o) => savedDst.set(o, o.quaternion.clone()));
    const mx = new THREE.AnimationMixer(srcRoot);
    const act = mx.clipAction(clip); act.play();
    const n = Math.max(2, Math.round(clip.duration * FPS) + 1);
    const times = new Float32Array(n);
    const vals = new Map(dstBones.map((b) => [b, new Float32Array(n * 4)]));
    const q = new THREE.Quaternion(), pw = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      const tt = Math.min(clip.duration, i / FPS);
      times[i] = tt;
      act.time = tt; mx.update(0);
      srcRoot.updateMatrixWorld(true);
      // du haut vers le bas : le parent de chaque os cible est déjà à jour
      for (const b of dstBones) {
        const sb = srcBones[b.name];
        sb.getWorldQuaternion(q);
        q.multiply(srcRest[b.name].clone().invert());          // mouvement en repère monde
        q.multiply(dstRest[b.name]);                           // appliqué à la pose de repos cible
        b.parent.getWorldQuaternion(pw);
        b.quaternion.copy(pw.invert().multiply(q));
        b.updateMatrixWorld(true);
        b.quaternion.toArray(vals.get(b), i * 4);
      }
    }
    mx.stopAllAction(); mx.uncacheRoot(srcRoot);
    saved.forEach((v, o) => o.quaternion.copy(v));
    savedDst.forEach((v, o) => o.quaternion.copy(v));
    dstRoot.updateMatrixWorld(true);
    const tracks = dstBones.map((b) => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, vals.get(b)));
    return new THREE.AnimationClip(clip.name, clip.duration, tracks);
  }

  TZ.loadModels = async function () {
    if (!THREE.GLTFLoader || !TZ.MODEL_DATA) return false;
    const anim = await loadOne(CONFIG.anims);
    if (!anim) return false;
    // dans le fichier d'animations allégé (sans maillage), les os sont de simples nœuds : on les marque
    anim.scene.traverse((o) => { if (/^mixamorig/.test(o.name) || o.isBone) { o.name = bare(o.name); o.isBone = true; } });
    // les pistes du mannequin, renommées sans préfixe, rotations seulement
    const srcClips = anim.animations.map((c) => new THREE.AnimationClip(c.name, c.duration, c.tracks
      .filter((t) => t.name.endsWith('.quaternion'))
      .map((t) => { const tt = t.clone(); const d = t.name.lastIndexOf('.'); tt.name = bare(t.name.slice(0, d)) + t.name.slice(d); return tt; })));
    const srcRest = restWorld(anim.scene);
    const needed = new Set(Object.values(STUDENT_LOOKS).map((l) => l.model));
    for (const key of needed) {
      const g = await loadOne(key);
      if (!g) continue;
      g.scene.traverse((o) => {
        if (o.isBone) o.name = bare(o.name);
        if (o.isMesh) {
          o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
          [].concat(o.material).forEach((m) => { m.userData.lin = true; });
        }
      });
      const dstRest = restWorld(g.scene);
      // taille mesurée en pose de repos (pieds → sommet du crâne)
      const top = g.scene.getObjectByName('HeadTop_End') || g.scene.getObjectByName('Head');
      const v = new THREE.Vector3(); top.getWorldPosition(v);
      const box = new THREE.Box3();
      g.scene.traverse((o) => { if (o.isBone) box.expandByPoint(o.getWorldPosition(new THREE.Vector3())); });
      const h = (v.y - box.min.y) * (top.name === 'Head' ? 1.12 : 1.04);
      const clips = {};
      for (const c of srcClips) clips[c.name] = retarget(anim.scene, srcRest, c, g.scene, dstRest);
      bases[key] = { scene: g.scene, height: h, clips, minY: box.min.y };
    }
    return Object.keys(bases).length > 0;
  };
  TZ.modelsReady = () => Object.keys(bases).length > 0;

  /* ---------- accessoires (en mètres, repère de la tête : +y haut, +z avant) ---------- */
  const mcache = {};
  const mat = (c, o) => { const k = c + JSON.stringify(o || {}); return mcache[k] || (mcache[k] = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.45, metalness: 0.2 }, o || {}))); };
  const add = (p, geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x || 0, y || 0, z || 0); me.castShadow = true; p.add(me); return me; };
  function headGear(look, g) {
    // lunettes de protection pour tout le monde (c'est l'atelier !)
    const lens = add(g, new THREE.CylinderGeometry(0.098, 0.098, 0.05, 24, 1, true, -1.0, 2.0), new THREE.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.4, side: THREE.DoubleSide }), 0, 0.075, 0.0);
    lens.castShadow = false;
    add(g, new THREE.TorusGeometry(0.1, 0.006, 5, 28), mat(0x1a1a1a), 0, 0.075, -0.005).rotation.x = Math.PI / 2;
    if (look.gear === 'phones') {
      const arc = add(g, new THREE.TorusGeometry(0.115, 0.012, 8, 24, Math.PI), mat(look.accent), 0, 0.06, -0.01);
      arc.rotation.y = Math.PI / 2;
      for (const s of [-1, 1]) add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.04, 18), mat(look.accent), s * 0.1, 0.03, -0.01).rotation.z = Math.PI / 2;
    } else if (look.gear === 'caliper') {
      // pied à coulisse coincé derrière l'oreille
      const cal = new THREE.Group(); cal.position.set(0.09, 0.07, -0.02); cal.rotation.set(0.2, 0, -0.5); g.add(cal);
      const st = mat(0xc9ccd0, { roughness: 0.25, metalness: 0.9 });
      add(cal, new THREE.BoxGeometry(0.012, 0.17, 0.004), st, 0, 0, 0);
      add(cal, new THREE.BoxGeometry(0.035, 0.01, 0.004), st, 0.012, 0.08, 0);
    } else if (look.gear === 'helmet') {
      const hg = new THREE.SphereGeometry(0.125, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
      hg.scale(1, 0.8, 1.08);
      add(g, hg, mat(0xf0f0ea, { roughness: 0.35 }), 0, 0.11, 0);
      add(g, new THREE.TorusGeometry(0.127, 0.01, 6, 28), mat(0xf0f0ea), 0, 0.11, 0).rotation.x = Math.PI / 2;
    }
  }

  /* ---------- aura (silhouette à travers les murs), compatible squelette ---------- */
  const auraMats = {};
  function auraMat(c) {
    if (!auraMats[c]) { auraMats[c] = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.32, depthTest: false, depthWrite: false, skinning: true }); auraMats[c].userData.lin = true; }
    return auraMats[c];
  }

  /* ---------- fabrication ---------- */
  const fallback = TZ.makeStudent;
  TZ.makeStudent = function (def) {
    const look = STUDENT_LOOKS[def.name] || STUDENT_LOOKS['Léa'];
    const base = bases[look.model] || bases[Object.keys(bases)[0]];
    if (!base) return fallback(def);
    const root = new THREE.Group();
    const body = new THREE.Group(); root.add(body);
    const model = THREE.SkeletonUtils.clone(base.scene);
    const scale = CONFIG.height / base.height;
    model.scale.setScalar(scale);
    model.position.y = -base.minY * scale; // pieds au sol
    body.add(model);
    // légère teinte pour distinguer deux étudiants partageant le même modèle
    const skinned = [];
    model.traverse((o) => {
      if (o.isSkinnedMesh) skinned.push(o);
      if (o.isMesh && look.tint) {
        o.material = [].concat(o.material).map((m) => { const c = m.clone(); c.color.setHex(look.tint).convertSRGBToLinear(); c.userData.lin = true; return c; });
        if (o.material.length === 1) o.material = o.material[0];
      }
    });
    const bone = (n) => model.getObjectByName(n);
    const head = bone('Head'), spine = bone('Spine2') || bone('Spine1');
    const hips = bone('Hips'), neck = bone('Neck');
    // accessoires sur la tête : repère remis droit et à l'échelle du mètre
    if (head) {
      model.updateMatrixWorld(true);
      const socket = new THREE.Group();
      const q = new THREE.Quaternion(); head.getWorldQuaternion(q);
      socket.quaternion.copy(q.invert());
      const ws = new THREE.Vector3(); head.getWorldScale(ws);
      socket.scale.setScalar(1 / ws.x);
      head.add(socket);
      headGear(look, socket);
    }
    // voyant de santé : un petit badge lumineux sur la poitrine
    let led = null;
    if (spine) {
      const s2 = new THREE.Group();
      const q = new THREE.Quaternion(); spine.getWorldQuaternion(q); s2.quaternion.copy(q.invert());
      const ws = new THREE.Vector3(); spine.getWorldScale(ws); s2.scale.setScalar(1 / ws.x);
      spine.add(s2);
      const badge = add(s2, new THREE.BoxGeometry(0.06, 0.045, 0.01), mat(0xf26b1d), 0.08, 0.05, 0.13);
      badge.userData.noAura = true;
      led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: 0x22ff55 }));
      led.position.set(0.08, 0.05, 0.14);
      s2.add(led);
    }
    const mixer = new THREE.AnimationMixer(model);
    const actions = {};
    for (const n in base.clips) actions[n] = mixer.clipAction(base.clips[n]);
    // auras
    const auras = skinned.map((o) => {
      const a = new THREE.SkinnedMesh(o.geometry, auraMat(0xffffff));
      a.bind(o.skeleton, o.bindMatrix);
      a.renderOrder = 999; a.visible = false; a.frustumCulled = false;
      o.parent.add(a);
      a.position.copy(o.position); a.quaternion.copy(o.quaternion); a.scale.copy(o.scale);
      return a;
    });
    const rig = { root, body, model, mixer, actions, head, neck, spine, hips, led, def, kind: 'human', height: CONFIG.height, cur: null, spr: null, auraColor: null, phase: 0 };
    rig.setAura = (c) => { if (c === rig.auraColor) return; rig.auraColor = c; for (const a of auras) { a.visible = c != null; if (c != null) a.material = auraMat(c); } };
    play(rig, 'idle', 0);
    return rig;
  };

  function play(rig, what, fade) {
    const name = CONFIG.clips[what] || what;
    const a = rig.actions[name];
    if (!a || rig.cur === a) return a;
    a.reset(); a.setEffectiveWeight(1); a.play();
    if (rig.cur) rig.cur.crossFadeTo(a, fade == null ? 0.22 : fade, false);
    rig.cur = a;
    return a;
  }

  /* ---------- animation : clips + poses du jeu + inertie ---------- */
  function spring(o, t, k, d, dt) { o.v += (t - o.x) * k * dt; o.v *= Math.exp(-d * dt); o.x += o.v * dt; return o.x; }
  const S0 = (x) => ({ x: x || 0, v: 0 });
  const tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();
  /* rotation ajoutée par-dessus l'animation (x = pencher en avant) */
  function addRot(bone, rx, ry, rz) {
    if (!bone || (!rx && !ry && !rz)) return;
    tmpE.set(rx, ry, rz);
    tmpQ.setFromEuler(tmpE);
    bone.quaternion.multiply(tmpQ);
  }

  function animateHuman(rig, dt, p) {
    if (!rig.spr) rig.spr = { lean: S0(), side: S0(), sq: S0(1), look: S0(), bodyX: S0(), bodyY: S0() };
    const S = rig.spr;
    const st = p.state || 'move';
    const spd = p.speed || 0;
    const t = p.t || 0;

    let what = 'idle', ts = 1, bodyX = 0, bodyY = 0, extraLean = 0, headDown = 0;
    if (st === 'move' || st === 'idle') {
      if (p.crouch) { what = spd > 0.2 ? 'walk' : 'crouch'; ts = TZ.clamp(spd / CONFIG.walkRef, 0.3, 1.2); extraLean = 0.35; }
      else if (spd > 2.9) { what = 'run'; ts = TZ.clamp(spd / CONFIG.runRef, 0.6, 1.5); }
      else if (spd > 0.2) { what = 'walk'; ts = TZ.clamp(spd / CONFIG.walkRef, 0.4, 1.6); }
    } else if (st === 'work') { what = 'idle'; extraLean = 0.3; headDown = 0.35; }
    else if (st === 'heal') { what = 'crouch'; extraLean = 0.25; headDown = 0.3; }
    else if (st === 'push') { what = 'run'; ts = 0; extraLean = 0.15 + 0.45 * Math.min(1, (p.pushT || 0) * 2); }
    else if (st === 'vault') { what = 'run'; ts = 0; }
    else if (st === 'down') { what = 'sad'; bodyX = Math.PI / 2 - 0.1; bodyY = 0.18; }
    else if (st === 'clamped') { what = 'no'; ts = 1.8; }
    else if (st === 'carried') { what = 'no'; ts = p.wiggle ? 2.4 : 0.6; }
    const a = play(rig, what);
    if (a) { a.timeScale = ts; if (ts === 0 && st === 'vault') a.time = 0.15; }
    rig.mixer.update(dt);

    // corps allongé (à terre), avec ressort
    spring(S.bodyX, bodyX, 60, 10, dt);
    spring(S.bodyY, bodyY, 60, 10, dt);
    rig.body.rotation.x = S.bodyX.x;
    rig.body.position.y = S.bodyY.x;

    // inertie : inclinaison (accélération, virages) et squash à la réception
    const moving = spd > 0.2 && (st === 'move' || st === 'idle');
    const accF = TZ.clamp(p.accF || 0, -30, 30), accR = TZ.clamp(p.accR || 0, -30, 30), turn = TZ.clamp(p.turn || 0, -8, 8);
    const amp = TZ.clamp(spd / 4, 0, 1.2);
    spring(S.lean, (moving ? accF * 0.008 : 0) + extraLean, 80, 9, dt);
    spring(S.side, moving ? -turn * 0.035 * amp - accR * 0.006 : 0, 80, 9, dt);
    if (rig.impulse) { S.sq.v -= rig.impulse * 0.6; rig.impulse = 0; }
    spring(S.sq, 1, 220, 14, dt);
    const sq = TZ.clamp(S.sq.x, 0.8, 1.12);
    rig.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    // saut : élan, corps penché en avant en l'air, réception
    let vaultLean = 0;
    if (st === 'vault') {
      const v = p.vaultT || 0;
      vaultLean = v < 0.2 ? 0.3 * (v / 0.2) : v < 0.8 ? (p.vaultFast ? 0.75 : 0.45) * Math.sin(Math.PI * (v - 0.2) / 0.6) + 0.15 : 0.3 * (1 - (v - 0.8) / 0.2);
    }
    rig.root.rotation.x = 0;
    rig.body.rotation.x += vaultLean * 0.5;
    rig.body.rotation.z = S.side.x;
    addRot(rig.spine, S.lean.x * 0.8, 0, 0);
    // la tête se tourne vers le danger
    const fear = TZ.clamp(p.fear || 0, 0, 1);
    if (p.look != null && (st === 'move' || st === 'work' || st === 'heal' || st === 'idle')) {
      spring(S.look, TZ.clamp(TZ.angDiff(p.yaw || 0, p.look), -1.1, 1.1) * (0.25 + fear * 0.6), 80, 10, dt);
      addRot(rig.neck, headDown * 0.5, S.look.x * 0.4, 0);
      addRot(rig.head, headDown * 0.5 + (fear > 0.6 ? Math.sin(t * 30) * 0.01 : 0), S.look.x * 0.6, 0);
    } else if (headDown) addRot(rig.head, headDown, 0, 0);
    // voyant de santé
    if (rig.led) {
      const hp = st === 'down' ? 0 : p.injured ? 1 : 2;
      rig.led.material.color.setHex(hp === 2 ? 0x22ff55 : hp === 1 ? 0xffa020 : (Math.sin(t * 10) > 0 ? 0xff2020 : 0x220000));
    }
  }

  const prevAnimate = TZ.animateRig;
  TZ.animateRig = function (rig, dt, p) {
    if (rig.kind === 'human') return animateHuman(rig, dt, p);
    return prevAnimate(rig, dt, p);
  };
})();
