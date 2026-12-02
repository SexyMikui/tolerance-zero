/* DEAD BY CASTELLS — l'Opérateur : géant de 2,5 m au masque d'ours, équipé comme un usineur
   Base : mannequin humain riggé « Xbot » (Mixamo, exemples three.js) — models/tueur.glb.
   Tout l'équipement est construit en code et accroché aux os : masque d'ours cousu, blouse longue,
   tablier de cuir, manchettes de soudeur, ceinture à outils, mandrin + foret, meuleuse d'angle, réservoir. */
(function () {
  'use strict';
  const TZ = window.TZ;
  const HEIGHT = 2.5;

  let base = null;
  const bare = (n) => n.replace(/^mixamorig:?/, '');

  function loadGLB(key) {
    return new Promise((resolve) => {
      if (!TZ.MODEL_DATA || !TZ.MODEL_DATA[key]) return resolve(null);
      new THREE.GLTFLoader().load(TZ.MODEL_DATA[key], resolve, undefined, () => resolve(null));
    });
  }
  // chargé avec les autres modèles
  const prevLoad = TZ.loadModels;
  TZ.loadModels = async function () {
    const ok = prevLoad ? await prevLoad() : false;
    if (!THREE.GLTFLoader || !THREE.SkeletonUtils) return ok;
    const g = await loadGLB('tueur');
    if (!g) return ok;
    g.scene.traverse((o) => { if (o.isBone) o.name = bare(o.name); });
    const clips = {};
    for (const c of g.animations) {
      clips[c.name] = new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => t.name.endsWith('.quaternion')).map((t) => {
        const tt = t.clone(); const d = t.name.lastIndexOf('.'); tt.name = bare(t.name.slice(0, d)) + t.name.slice(d); return tt;
      }));
    }
    const mx = new THREE.AnimationMixer(g.scene);
    mx.clipAction(clips.idle).play(); mx.update(0);
    g.scene.updateMatrixWorld(true);
    const p = new THREE.Vector3(), box = new THREE.Box3();
    g.scene.traverse((o) => { if (o.isBone) box.expandByPoint(o.getWorldPosition(p)); });
    g.scene.getObjectByName('HeadTop_End').getWorldPosition(p);
    mx.stopAllAction(); mx.uncacheRoot(g.scene);
    base = { scene: g.scene, clips, height: (p.y - box.min.y) * 1.03, minY: box.min.y };
    return true;
  };

  /* ---------- peinture de la tenue sur le mannequin (d'après l'os dominant de chaque sommet) ---------- */
  const C = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  function zoneOf(b) {
    if (/Head|Eye/.test(b)) return 'head';
    if (/Neck/.test(b)) return 'neck';
    if (/Hand|Thumb|Index|Middle|Ring|Pinky/.test(b)) return 'hand';
    if (/Foot|Toe/.test(b)) return 'foot';
    if (/UpLeg/.test(b)) return 'thigh';
    if (/Leg/.test(b)) return 'shin';
    if (/ForeArm/.test(b)) return 'forearm';
    if (/Arm|Shoulder/.test(b)) return 'arm';
    return 'torso';
  }
  function paint(mesh) {
    const geo = mesh.geometry.clone(); mesh.geometry = geo;
    const pos = geo.attributes.position, nrm = geo.attributes.normal, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    const bones = mesh.skeleton.bones.map((b) => bare(b.name));
    const col = new Float32Array(pos.count * 3), c = new THREE.Color();
    const coat = C(0x4a463c), coatDark = C(0x2e2b25), skin = C(0x6d6a5c), pants = C(0x211f1b), boots = C(0x121110),
      leather = C(0x2a1a10), glove = C(0x1d140e), blood = C(0x3a0303), oil = C(0x15120c), rust = C(0x5a2f18);
    for (let i = 0; i < pos.count; i++) {
      let best = 0, bw = -1;
      for (let k = 0; k < 4; k++) { const w = sw.getComponent ? sw.getComponent(i, k) : [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)][k]; if (w > bw) { bw = w; best = si.getComponent ? si.getComponent(i, k) : [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)][k]; } }
      const z = zoneOf(bones[best] || '');
      const x = pos.getX(i), y = pos.getY(i), zz = pos.getZ(i), nz = nrm.getZ(i), fy = y / 1.8;
      switch (z) {
        case 'head': case 'neck': c.copy(skin); break;
        case 'hand': c.copy(glove); break;
        case 'foot': c.copy(boots); break;
        case 'shin': c.copy(fy > 0.28 ? coat : (fy > 0.12 ? pants : boots)); break;   // blouse jusqu'aux genoux, bottes hautes
        case 'thigh': c.copy(coat); break;
        case 'forearm': c.copy(Math.abs(x) > 0.5 ? leather : coat); break;            // manchettes de soudeur en cuir
        default: c.copy(coat);
      }
      // tablier de cuir sur le devant, de la poitrine aux genoux
      if (nz > 0.1 && Math.abs(x) < 0.2 && fy > 0.3 && fy < 0.78 && (z === 'torso' || z === 'thigh' || z === 'shin')) c.copy(leather);
      // ceinture
      if ((z === 'torso') && Math.abs(fy - 0.56) < 0.018) c.copy(C(0x0d0b09));
      // usure, huile, sang
      const h = hash(Math.round(x * 13), Math.round(y * 13), Math.round(zz * 13));
      if (h > 0.84) c.lerp(blood, 0.85); else if (h < 0.1) c.lerp(oil, 0.7); else if (h > 0.78) c.lerp(rust, 0.4);
      if (z !== 'head') c.lerp(coatDark, hash(x * 30, y * 30, zz * 30) * 0.25);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, skinning: true, roughness: 0.85, metalness: 0.05 });
    m.userData.lin = true;
    mesh.material = m;
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  }

  /* ---------- outils de construction ---------- */
  const mc = {};
  const mat = (c, o) => { const k = c + JSON.stringify(o || {}); return mc[k] || (mc[k] = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.1 }, o || {}))); };
  const add = (p, geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x || 0, y || 0, z || 0); me.castShadow = true; me.receiveShadow = true; p.add(me); return me; };
  const ell = (rx, ry, rz, s) => { const g = new THREE.SphereGeometry(1, s || 16, Math.max(8, (s || 16) - 4)); g.scale(rx, ry, rz); return g; };
  function socketOn(model, bone) {
    model.updateMatrixWorld(true);
    const s = new THREE.Group();
    const q = new THREE.Quaternion(); bone.getWorldQuaternion(q);
    const mq = new THREE.Quaternion(); model.getWorldQuaternion(mq);
    s.quaternion.copy(q.invert().multiply(mq));
    const ws = new THREE.Vector3(); bone.getWorldScale(ws);
    const ms = new THREE.Vector3(); model.getWorldScale(ms);
    s.scale.set(ms.x / ws.x, ms.y / ws.y, ms.z / ws.z);
    bone.add(s);
    return s; // repère en « unités modèle » (1 ≈ 1 m du mannequin)
  }

  /* masque d'ours cousu : fourrure râpée, museau, gueule ouverte aux crocs jaunis, oreille arrachée, yeux rouges */
  function bearMask(h) {
    const fur = mat(0x3a281b, { roughness: 0.95 }), furDark = mat(0x22170f, { roughness: 1 }), muzzle = mat(0x5e4532, { roughness: 0.9 });
    const black = mat(0x070505, { roughness: 0.4 }), teeth = mat(0xc9b98a, { roughness: 0.35 }), gum = mat(0x4a0a0a, { roughness: 0.3 });
    const blood = mat(0x3d0303, { roughness: 0.15 }), thread = mat(0x0f0c09), metal = mat(0x8a8f96, { roughness: 0.3, metalness: 0.9 });
    const g = new THREE.Group(); g.position.set(0, 0.1, 0.03); g.scale.setScalar(1.25); h.add(g);
    add(g, ell(0.135, 0.13, 0.14, 22), fur, 0, 0, 0);
    add(g, ell(0.14, 0.09, 0.12, 16), furDark, 0, -0.05, -0.02); // joues pendantes
    // museau
    add(g, ell(0.08, 0.065, 0.1, 16), muzzle, 0, -0.035, 0.13);
    add(g, ell(0.035, 0.025, 0.022, 10), black, 0, -0.01, 0.225); // truffe
    // gueule ouverte : mâchoire inférieure décrochée
    const jaw = new THREE.Group(); jaw.position.set(0, -0.07, 0.1); jaw.rotation.x = 0.35; g.add(jaw);
    add(jaw, ell(0.065, 0.025, 0.075, 12), muzzle, 0, -0.01, 0.03);
    add(g, ell(0.055, 0.03, 0.05, 10), gum, 0, -0.075, 0.14);
    for (let i = 0; i < 8; i++) {
      const a = (i / 7 - 0.5) * 2.2;
      const t1 = add(g, new THREE.ConeGeometry(0.008, i === 0 || i === 7 ? 0.05 : 0.028, 5), teeth, Math.sin(a) * 0.05, -0.06, 0.15 + Math.cos(a) * 0.03);
      t1.rotation.x = Math.PI;
      const t2 = add(jaw, new THREE.ConeGeometry(0.007, i === 1 || i === 6 ? 0.04 : 0.022, 5), teeth, Math.sin(a) * 0.045, 0.012, 0.03 + Math.cos(a) * 0.028);
      t2.userData.noAura = true;
    }
    add(jaw, ell(0.03, 0.01, 0.04, 8), blood, 0.01, -0.03, 0.05).userData.noAura = true;
    // oreilles (la gauche à moitié arrachée)
    const earR = add(g, new THREE.CylinderGeometry(0.06, 0.065, 0.025, 14), fur, 0.095, 0.115, -0.01); earR.rotation.set(Math.PI / 2, 0, -0.5);
    add(earR, new THREE.CylinderGeometry(0.035, 0.038, 0.027, 12), muzzle, 0, 0.004, 0);
    const earL = add(g, new THREE.CylinderGeometry(0.03, 0.04, 0.02, 10, 1, false, 0, Math.PI * 1.2), fur, -0.09, 0.105, -0.01); earL.rotation.set(Math.PI / 2, 0, 0.6);
    // orbites vides et yeux rouges
    const glow = new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff1400, emissiveIntensity: 4 });
    const eyes = [];
    for (const s of [-1, 1]) {
      add(g, ell(0.03, 0.024, 0.02, 10), black, s * 0.05, 0.03, 0.115);
      const e = add(g, new THREE.SphereGeometry(s < 0 ? 0.011 : 0.007, 10, 8), glow, s * 0.05, 0.03, 0.128);
      e.userData.noAura = true; eyes.push(e);
    }
    // coutures grossières en croix et agrafes rouillées
    for (let i = 0; i < 9; i++) {
      const st = add(g, new THREE.BoxGeometry(0.004, 0.03, 0.004), thread, -0.07 + i * 0.017, 0.085 - Math.abs(i - 4) * 0.006, 0.105 - Math.abs(i - 4) * 0.008);
      st.rotation.z = 0.7;
    }
    for (let i = 0; i < 5; i++) add(g, new THREE.BoxGeometry(0.012, 0.004, 0.004), metal, 0.11, -0.02 + i * 0.02, 0.06 - i * 0.01).rotation.y = 1.1;
    // touffes de poils hirsutes
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2, b = Math.random() * 1.2;
      const tf = add(g, new THREE.ConeGeometry(0.012, 0.05 + Math.random() * 0.04, 4), i % 3 ? fur : furDark, Math.cos(a) * Math.sin(b) * 0.13, Math.cos(b) * 0.12, -Math.abs(Math.sin(a)) * Math.sin(b) * 0.13);
      tf.lookAt(tf.position.clone().multiplyScalar(3)); tf.rotateX(Math.PI / 2);
    }
    // lunettes de protection relevées sur le front, verre fêlé
    const gog = new THREE.Group(); gog.position.set(0, 0.1, 0.02); gog.rotation.x = -0.7; gog.scale.setScalar(0.7); g.add(gog);
    for (const s of [-1, 1]) {
      add(gog, new THREE.CylinderGeometry(0.03, 0.03, 0.025, 14), mat(0x222222), s * 0.045, 0, 0.09).rotation.x = Math.PI / 2;
      add(gog, new THREE.CircleGeometry(0.024, 14), mat(0x6f8f88, { roughness: 0.05, metalness: 0.6 }), s * 0.045, 0, 0.103);
    }
    // sangle de cuir qui tient le masque
    
    return { eyes, jaw };
  }

  /* ---------- fabrication ---------- */
  const fallback = TZ.makeOperator;
  TZ.makeOperator = function () {
    if (!base) return fallback();
    const root = new THREE.Group();
    const body = new THREE.Group(); root.add(body);
    const model = THREE.SkeletonUtils.clone(base.scene);
    const scale = HEIGHT / base.height;
    model.scale.setScalar(scale);
    model.position.y = -base.minY * scale;
    body.add(model);
    const skinned = [];
    model.traverse((o) => { if (o.isSkinnedMesh) skinned.push(o); });
    skinned.forEach(paint);
    const B = (n) => model.getObjectByName(n);
    const bones = {
      hips: B('Hips'), spine: B('Spine'), spine1: B('Spine1'), spine2: B('Spine2'), neck: B('Neck'), head: B('Head'),
      lSh: B('LeftShoulder'), lArm: B('LeftArm'), lFore: B('LeftForeArm'), lHand: B('LeftHand'),
      rSh: B('RightShoulder'), rArm: B('RightArm'), rFore: B('RightForeArm'), rHand: B('RightHand'),
      lUp: B('LeftUpLeg'), lLeg: B('LeftLeg'), rUp: B('RightUpLeg'), rLeg: B('RightLeg')
    };
    const metal = mat(0x7d838a, { roughness: 0.3, metalness: 0.9 }), dark = mat(0x1d1f21, { roughness: 0.5, metalness: 0.7 });
    const rust = mat(0x5a2f18, { roughness: 0.85, metalness: 0.4 }), blood = mat(0x3d0303, { roughness: 0.15 });
    const leather = mat(0x24170e, { roughness: 0.5, side: THREE.DoubleSide }), orange = mat(0xc4501a, { roughness: 0.6 });

    // masque d'ours
    const mask = bearMask(socketOn(model, bones.head));

    // pans de blouse déchirés qui battent derrière les jambes
    const hipS = socketOn(model, bones.hips);
    const tails = [];
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.55 + (i / 8) * 0.9);
      const t = new THREE.Group(); t.position.set(Math.cos(a) * 0.17, -0.02, Math.sin(a) * -0.12); t.rotation.y = -a + Math.PI / 2; hipS.add(t);
      const len = 0.3 + Math.random() * 0.3;
      const strip = add(t, new THREE.PlaneGeometry(0.05, len), mat(0x403c33, { roughness: 0.95, side: THREE.DoubleSide }), 0, -len / 2, 0);
      strip.userData.noAura = true;
      tails.push(t);
    }
    // ceinture à outils : clés plates, marteau, lime, pied à coulisse, clé de mandrin
    const belt = new THREE.Group(); belt.position.set(0, 0.06, 0); hipS.add(belt);
    add(belt, new THREE.TorusGeometry(0.17, 0.022, 6, 28), leather, 0, 0, 0).rotation.x = Math.PI / 2;
    add(belt, new THREE.BoxGeometry(0.06, 0.05, 0.02), metal, 0, 0, 0.165);
    const hangTool = (ang, build) => { const t = new THREE.Group(); t.position.set(Math.sin(ang) * 0.175, -0.03, Math.cos(ang) * 0.13); t.rotation.y = ang; belt.add(t); build(t); };
    hangTool(1.2, (t) => { add(t, new THREE.BoxGeometry(0.025, 0.22, 0.008), metal, 0, -0.1, 0.01); add(t, new THREE.TorusGeometry(0.022, 0.008, 5, 10), metal, 0, -0.22, 0.01); });
    hangTool(1.6, (t) => { add(t, new THREE.CylinderGeometry(0.012, 0.012, 0.25, 6), mat(0x5a3a22), 0, -0.12, 0.01); add(t, new THREE.BoxGeometry(0.08, 0.035, 0.035), metal, 0, -0.25, 0.01); });
    hangTool(-1.3, (t) => { add(t, new THREE.BoxGeometry(0.02, 0.24, 0.006), metal, 0, -0.12, 0.01); add(t, new THREE.BoxGeometry(0.06, 0.012, 0.006), metal, 0.02, -0.01, 0.01); });
    hangTool(-1.7, (t) => { add(t, new THREE.CylinderGeometry(0.015, 0.015, 0.4, 8), metal, 0, -0.2, 0.02); add(t, new THREE.CylinderGeometry(0.014, 0.014, 0.18, 8), metal, 0, 0, 0.02).rotation.z = Math.PI / 2; });
    hangTool(2.6, (t) => { add(t, new THREE.BoxGeometry(0.1, 0.12, 0.05), leather, 0, -0.06, 0.02); }); // sacoche

    // dos : réservoir d'huile de coupe, tuyaux, chaînes
    const back = socketOn(model, bones.spine2);
    add(back, new THREE.CylinderGeometry(0.075, 0.075, 0.42, 14), rust, 0.09, 0.02, -0.17);
    add(back, new THREE.CylinderGeometry(0.075, 0.075, 0.42, 14), rust, -0.09, 0.02, -0.17);
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.09, 0.24, -0.17), new THREE.Vector3(s * 0.14, 0.38, -0.08), new THREE.Vector3(s * 0.1, 0.45, 0.06), new THREE.Vector3(s * 0.05, 0.38, 0.13)]);
      add(back, new THREE.TubeGeometry(curve, 14, 0.016, 6, false), mat(0x111111, { roughness: 0.5 }), 0, 0, 0);
    }
    for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2; const l = add(back, new THREE.TorusGeometry(0.024, 0.007, 5, 8), metal, Math.sin(a) * 0.2, -0.05 + Math.cos(a) * 0.12, Math.cos(a) * 0.15); l.rotation.set(k % 2 ? Math.PI / 2 : 0, a, 0.6); }
    // copeaux métalliques plantés dans la blouse
    for (let i = 0; i < 10; i++) {
      const c = add(back, new THREE.TorusKnotGeometry(0.02, 0.004, 24, 4, 2, 5), mat(0x9a7a4a, { metalness: 1, roughness: 0.3 }), (Math.random() - 0.5) * 0.3, -0.1 + Math.random() * 0.3, 0.14 + Math.random() * 0.04);
      c.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    }

    // bras droit : mandrin de tour + long foret hélicoïdal ensanglanté
    const rh = socketOn(model, bones.rHand);
    const chuck = new THREE.Group(); chuck.position.set(0, 0.06, 0); rh.add(chuck);
    add(chuck, new THREE.CylinderGeometry(0.075, 0.07, 0.09, 20), metal, 0, 0, 0);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; add(chuck, new THREE.BoxGeometry(0.03, 0.06, 0.035), dark, Math.cos(a) * 0.05, -0.06, Math.sin(a) * 0.05).rotation.y = -a; }
    add(chuck, new THREE.BoxGeometry(0.09, 0.14, 0.09), rust, 0, 0.1, 0);       // moteur sur l'avant-bras
    for (let i = 0; i < 4; i++) add(chuck, new THREE.BoxGeometry(0.1, 0.008, 0.1), dark, 0, 0.05 + i * 0.03, 0);
    const drill = new THREE.Group(); drill.position.y = -0.07; chuck.add(drill);
    const dm = add(drill, TZ.twistedDrill(0.85, 0.055), mat(0x9aa0a8, { roughness: 0.22, metalness: 1 }), 0, 0, 0);
    dm.rotation.x = Math.PI;
    const bl = add(drill, new THREE.SphereGeometry(0.03, 8, 6), blood, 0, -0.5, 0); bl.scale.set(1, 5, 1); bl.userData.noAura = true;

    // main gauche : meuleuse d'angle avec disque qui tourne
    const lh = socketOn(model, bones.lHand);
    const grinder = new THREE.Group(); grinder.position.set(0, -0.08, 0.04); grinder.rotation.x = -0.3; lh.add(grinder);
    add(grinder, new THREE.CylinderGeometry(0.035, 0.04, 0.3, 14), orange, 0, -0.05, 0);
    add(grinder, new THREE.BoxGeometry(0.08, 0.08, 0.08), dark, 0, -0.22, 0);
    const disc = new THREE.Group(); disc.position.set(0, -0.24, 0.07); grinder.add(disc);
    const dg = add(disc, new THREE.CylinderGeometry(0.11, 0.11, 0.008, 28), mat(0x4a4a4a, { roughness: 0.6, metalness: 0.6 }), 0, 0, 0); dg.rotation.x = Math.PI / 2;
    add(disc, new THREE.CylinderGeometry(0.115, 0.115, 0.02, 28, 1, true, 0, Math.PI), orange, 0, 0, -0.01).rotation.x = Math.PI / 2; // carter
    add(grinder, new THREE.CylinderGeometry(0.012, 0.012, 0.12, 8), dark, 0.07, -0.18, 0).rotation.z = Math.PI / 2; // poignée

    // épaulières en cuir rivetées
    for (const k of ['lSh', 'rSh']) {
      const s = socketOn(model, bones[k]);
      add(s, ell(0.09, 0.05, 0.09, 12), leather, k === 'lSh' ? -0.06 : 0.06, 0.05, 0);
      for (let i = 0; i < 4; i++) add(s, new THREE.SphereGeometry(0.008, 6, 4), metal, (k === 'lSh' ? -0.06 : 0.06) + (i - 1.5) * 0.03, 0.1, 0.02);
    }

    const mixer = new THREE.AnimationMixer(model);
    const actions = {};
    for (const n in base.clips) actions[n] = mixer.clipAction(base.clips[n]);
    const auraM = {};
    const auraMat = (c) => { if (!auraM[c]) { auraM[c] = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.32, depthTest: false, depthWrite: false, skinning: true }); auraM[c].userData.lin = true; } return auraM[c]; };
    const auras = skinned.map((o) => { const a = new THREE.SkinnedMesh(o.geometry, auraMat(0xffffff)); a.bind(o.skeleton, o.bindMatrix); a.renderOrder = 999; a.visible = false; a.frustumCulled = false; o.parent.add(a); return a; });

    const rig = {
      root, body, model, mixer, actions, bones, height: HEIGHT, kind: 'killerBear',
      head: bones.head, drill, chuck, disc, tails, mask, arms: [{ sh: bones.lArm }, { sh: bones.rArm }],
      visor: { material: { emissiveIntensity: 0 } }, twitch: 1, glitch: 2, freeze: 0, phase: 0, cur: null, auraColor: null
    };
    rig.setAura = (c) => { if (c === rig.auraColor) return; rig.auraColor = c; for (const a of auras) { a.visible = c != null; if (c != null) a.material = auraMat(c); } };
    rig.eyeLight = new THREE.PointLight(0xff2200, 0.8, 2.5, 2);
    mask.eyes[0].parent.add(rig.eyeLight); rig.eyeLight.position.set(0, 0.03, 0.2);
    play(rig, 'idle', 0);
    return rig;
  };

  /* ---------- animation ---------- */
  function play(rig, name, fade) {
    const a = rig.actions[name];
    if (!a || rig.cur === a) return a;
    a.reset(); a.setEffectiveWeight(1); a.play();
    if (rig.cur) rig.cur.crossFadeTo(a, fade == null ? 0.25 : fade, false);
    rig.cur = a;
    return a;
  }
  const qD = new THREE.Quaternion(), qM = new THREE.Quaternion(), qMi = new THREE.Quaternion(), qP = new THREE.Quaternion(), qW = new THREE.Quaternion(), eD = new THREE.Euler();
  function rot(rig, bone, rx, ry, rz) {
    if (!bone) return;
    eD.set(rx || 0, ry || 0, rz || 0); qD.setFromEuler(eD);
    rig.model.getWorldQuaternion(qM); qMi.copy(qM).invert();
    qD.premultiply(qM).multiply(qMi);
    bone.parent.getWorldQuaternion(qP);
    qW.copy(qP).multiply(bone.quaternion).premultiply(qD);
    bone.quaternion.copy(qP.invert().multiply(qW));
    bone.updateMatrixWorld(true);
  }
  const ORDER = ['hips', 'spine', 'spine1', 'spine2', 'neck', 'head', 'lArm', 'lFore', 'rArm', 'rFore', 'lUp', 'lLeg', 'rUp', 'rLeg'];
  function mixerUpdate(rig, dt) {
    if (rig.raw) for (const k of ORDER) { const b = rig.bones[k]; if (b && rig.raw[k]) b.quaternion.copy(rig.raw[k]); }
    rig.mixer.update(dt);
    if (!rig.raw) rig.raw = {};
    for (const k of ORDER) { const b = rig.bones[k]; if (b) (rig.raw[k] || (rig.raw[k] = new THREE.Quaternion())).copy(b.quaternion); }
  }
  function pose(rig, T, dt, speed) {
    if (!rig.poseCur) rig.poseCur = {};
    const P = rig.poseCur, k = 1 - Math.exp(-(speed || 12) * dt);
    for (const key of ORDER) {
      const t = T[key] || [0, 0, 0], c = P[key] || (P[key] = [0, 0, 0]);
      for (let i = 0; i < 3; i++) c[i] += (t[i] - c[i]) * k;
      if (Math.abs(c[0]) + Math.abs(c[1]) + Math.abs(c[2]) > 1e-3) rot(rig, rig.bones[key], c[0], c[1], c[2]);
    }
  }

  function animateBear(rig, dt, p) {
    const st = p.state || 'move', spd = p.speed || 0, t = p.t || 0;
    rig.phase += dt * spd * 1.3;
    rig.drillSpin = (rig.drillSpin || 0) + dt * (p.drillRate || 2);
    rig.drill.rotation.y = rig.drillSpin;
    rig.disc.rotation.z += dt * (st === 'attack' || st === 'charge' ? 60 : 8);
    const glow = (v) => { for (const e of rig.mask.eyes) e.material.emissiveIntensity = v; rig.eyeLight.intensity = v * 0.25; };
    // arrêts sur image brusques, puis reprise d'un coup
    rig.glitch -= dt;
    if (rig.glitch <= 0 && st !== 'attack' && st !== 'charge') { rig.glitch = 2 + Math.random() * 4; rig.freeze = 0.06 + Math.random() * 0.15; }
    if (rig.freeze > 0) { rig.freeze -= dt; glow(Math.random() < 0.5 ? 0.3 : 7); return; }
    glow(3.5 + Math.sin(t * 9) * 0.8);
    let clip = 'idle', ts = 0.8;
    // voûté, tête basse et penchée, bras qui pendent lourdement
    const T = { spine: [0.18, 0, 0], spine2: [0.12, 0, 0], neck: [0.15, 0, 0], head: [0.05, 0, 0.22], lArm: [0.05, 0, 0.1], rArm: [-0.2, 0, -0.1], rFore: [-0.6, 0, 0], lFore: [-0.3, 0, 0] };
    if (st === 'move' || st === 'carry') {
      if (spd > 3.2) { clip = 'run'; ts = TZ.clamp(spd / 5.5, 0.55, 1.2); T.spine = [0.35, 0, 0]; }
      else if (spd > 0.2) {
        // démarche lourde qui boite : une jambe traîne
        clip = 'walk'; ts = TZ.clamp(spd / 2.0, 0.45, 1.1);
        T.spine = [0.22, 0, Math.sin(rig.phase * 2) * 0.12]; T.head = [0.05, 0, 0.22 - Math.sin(rig.phase * 2) * 0.15];
        T.rUp = [Math.max(0, Math.sin(rig.phase)) * 0.15, 0, 0];
      }
    }
    switch (st) {
      case 'attack': {
        // estoc du foret : armé en arrière puis plongé vers l'avant
        const a = p.attackT || 0, th = a < 0.35 ? a / 0.35 : 1 - (a - 0.35) / 0.65, wind = a < 0.15 ? a / 0.15 : 0;
        T.rArm = [-0.2 + wind * 0.6 - 1.4 * th, 0, -0.15]; T.rFore = [-1.2 * (1 - th) - 0.1, 0, 0];
        T.spine = [0.2 + 0.4 * th, 0.35 * th, 0]; T.head = [0.2 * th, 0, 0.1];
        break;
      }
      case 'charge':
        clip = 'run'; ts = 1.2;
        T.spine = [0.55, 0, 0]; T.rArm = [-1.5, 0, 0]; T.rFore = [0, 0, 0]; T.lArm = [-1.2, 0, 0.3]; T.head = [-0.3, 0, 0];
        break;
      case 'throw':
        T.lArm = [-2.3, 0, 0.3]; T.lFore = [-0.2, 0, 0]; T.spine = [0.35, -0.45, 0];
        break;
      case 'stun':
        clip = 'headShake'; ts = 1.4; T.spine = [-0.15, 0, 0.1]; T.lArm = [-2.0, 0, 0.5]; T.lFore = [-1.9, 0, 0]; T.rArm = [-1.3, 0, -0.4];
        break;
      case 'kick':
        T.rUp = [-1.2 + Math.sin(t * 9) * 0.3, 0, 0]; T.rLeg = [0.25, 0, 0]; T.spine = [0.0, 0, 0]; T.lArm = [-0.4, 0, 0.4];
        break;
    }
    if (st === 'carry') { T.lArm = [-2.75, 0, 0.35]; T.lFore = [-1.5, 0, 0]; }
    // tics de la tête et mâchoire du masque qui claque
    rig.twitch -= dt;
    if (rig.twitch <= 0) { rig.twitch = 0.7 + Math.random() * 2.3; rig.twY = (Math.random() - 0.5) * 1.2; rig.twZ = (Math.random() - 0.5) * 0.9; rig.twT = 0.15; }
    if (rig.twT > 0) { rig.twT -= dt; T.head = [T.head[0], rig.twY, T.head[2] + rig.twZ]; }
    else if (p.look != null) T.head = [T.head[0], TZ.clamp(TZ.angDiff(p.yaw || 0, p.look), -1, 1) * 0.7, T.head[2]];
    rig.mask.jaw.rotation.x = 0.35 + Math.max(0, Math.sin(t * 1.6)) * 0.25 + (st === 'attack' ? 0.35 : 0);
    // pans de blouse
    for (let i = 0; i < rig.tails.length; i++) rig.tails[i].rotation.x = 0.05 + Math.sin(t * 3 + i) * 0.06 + TZ.clamp(spd / 5, 0, 1) * 0.3;
    const a = play(rig, clip);
    if (a) a.timeScale = ts;
    mixerUpdate(rig, dt);
    rig.root.updateMatrixWorld(true);
    pose(rig, T, dt, rig.twT > 0 ? 40 : 12);
  }

  const prevAnimate = TZ.animateRig;
  TZ.animateRig = function (rig, dt, p) {
    if (rig.kind === 'killerBear') return animateBear(rig, dt, p);
    return prevAnimate(rig, dt, p);
  };
})();
