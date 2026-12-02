/* DEAD BY CASTELLS — personnages humains (étudiants et Opérateur) à partir d'un modèle 3D externe
   Base : mannequin humain riggé « Xbot » (Mixamo, exemples three.js) — models/humain.glb.
   Les vêtements sont peints sur le maillage, zone par zone (d'après l'os qui déforme chaque sommet) :
   on change une tenue en modifiant les couleurs de LOOKS ci-dessous, sans logiciel 3D.
   Cheveux, lunettes, casques, masque de soudeur, foret… sont des pièces accrochées aux os.
   Les poses de jeu (saut, poussée, usinage, coup de foret…) sont ajoutées par-dessus les animations. */
(function () {
  'use strict';
  const TZ = window.TZ;

  const CONFIG = { anims: 'animations', studentHeight: 1.74, killerHeight: 1.98, walkRef: 1.5, runRef: 4.3 };

  /* ---------------- tenues ---------------- */
  const LOOKS = {
    'Léa': {
      model: 'etudiante',
      skin: 0xf0c6a6, hair: 0x6b3a22, hairStyle: 'ponytail', eyes: 0x3f6a33,
      top: 0xeceeee, coat: true, pants: 0x2a3a58, shoes: 0x1a1a1a, hands: 'skin',
      gear: 'phones', accent: 0xd9483b, build: 0.94
    },
    'Hugo': {
      model: 'etudiant',
      skin: 0xd9a47c, hair: 0x1e1712, hairStyle: 'short', eyes: 0x3b2618,
      top: 0x23447a, coat: false, pants: 0x23447a, shoes: 0x161616, hands: 'skin', reflect: true,
      gear: 'cap', accent: 0xf26b1d, build: 1.04
    },
    'Inès': {
      model: 'etudiante',
      skin: 0x9a6a48, hair: 0x120c09, hairStyle: 'bun', eyes: 0x24160e,
      top: 0xe6e6e1, coat: true, pants: 0x1d1d24, shoes: 0x5a1e1e, hands: 'skin',
      gear: 'caliper', accent: 0x8d52d6, build: 0.95
    },
    'Mathis': {
      model: 'etudiant', beard: false,
      skin: 0xf3cfb3, hair: 0xc89a4a, hairStyle: 'short', eyes: 0x3a6a9a,
      top: 0x4d5a3a, coat: false, pants: 0x30393f, shoes: 0x3a2a1c, hands: 'glove', vest: true,
      gear: 'helmet', accent: 0xe6b323, build: 1.0
    }
  };
  const KILLER_LOOK = {
    model: 'etudiant', beard: true,
    skin: 0x8f8b7d, hair: 0x2a2620, hairStyle: 'none', top: 0x5a564c, coat: true, coatLong: true, apron: 0x231811,
    pants: 0x26241f, shoes: 0x121212, hands: 'glove', glove: 0x1b1714, blood: true, build: 1.12
  };
  TZ.LOOKS = LOOKS;
  TZ.KILLER_LOOK = KILLER_LOOK;

  const bases = {};   // nom du modèle → { scene, clips, height, minY, headH }

  function loadGLB(key) {
    return new Promise((resolve) => {
      if (!TZ.MODEL_DATA || !TZ.MODEL_DATA[key]) return resolve(null);
      new THREE.GLTFLoader().load(TZ.MODEL_DATA[key], resolve, undefined, (e) => { console.warn('Modèle non chargé', key, e); resolve(null); });
    });
  }
  const bare = (n) => n.replace(/^mixamorig:?/, '');

  /* reciblage : on copie le mouvement de chaque os (écart à la pose de référence, en repère monde) */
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
      times[i] = tt; act.time = tt; mx.update(0);
      srcRoot.updateMatrixWorld(true);
      for (const b of dstBones) {
        srcBones[b.name].getWorldQuaternion(q);
        q.multiply(srcRest[b.name].clone().invert());
        q.multiply(dstRest[b.name]);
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
    return new THREE.AnimationClip(clip.name, clip.duration, dstBones.map((b) => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, vals.get(b))));
  }

  TZ.loadModels = async function () {
    if (!THREE.GLTFLoader || !THREE.SkeletonUtils) return false;
    const anim = await loadGLB(CONFIG.anims);
    if (!anim) return false;
    // fichier d'animations allégé : les os sont de simples nœuds, on les marque
    anim.scene.traverse((o) => { if (/^mixamorig/.test(o.name) || o.isBone) { o.name = bare(o.name); o.isBone = true; } });
    const srcClips = anim.animations.map((c) => new THREE.AnimationClip(c.name, c.duration, c.tracks
      .filter((t) => t.name.endsWith('.quaternion'))
      .map((t) => { const tt = t.clone(); const d = t.name.lastIndexOf('.'); tt.name = bare(t.name.slice(0, d)) + t.name.slice(d); return tt; })));
    const srcRest = restWorld(anim.scene);
    const needed = new Set([...Object.values(LOOKS).map((l) => l.model), KILLER_LOOK.model]);
    for (const key of needed) {
      const g = await loadGLB(key);
      if (!g) continue;
      g.scene.traverse((o) => { if (o.isBone) o.name = bare(o.name); });
      const dstRest = restWorld(g.scene);
      const p = new THREE.Vector3(), box = new THREE.Box3();
      g.scene.traverse((o) => { if (o.isBone) box.expandByPoint(o.getWorldPosition(p)); });
      const top = g.scene.getObjectByName('HeadTop_End');
      const head = g.scene.getObjectByName('Head');
      top.getWorldPosition(p);
      const hp = head.getWorldPosition(new THREE.Vector3());
      const clips = {};
      for (const c of srcClips) clips[c.name] = retarget(anim.scene, srcRest, c, g.scene, dstRest);
      bases[key] = { scene: g.scene, clips, height: (p.y - box.min.y) * 1.02, minY: box.min.y, headH: p.y - hp.y, bottom: box.min.y, top: p.y, headPos: hp.clone() };
    }
    return Object.keys(bases).length > 0;
  };
  TZ.modelsReady = () => Object.keys(bases).length > 0;

  /* ---------------- peinture des vêtements sur le maillage ---------------- */
  const C = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  function zoneOf(bone) {
    if (/Head|Neck|Eye/.test(bone)) return /Neck/.test(bone) ? 'neck' : 'head';
    if (/Hand|Thumb|Index|Middle|Ring|Pinky/.test(bone)) return 'hand';
    if (/Foot|Toe/.test(bone)) return 'foot';
    if (/UpLeg/.test(bone)) return 'thigh';
    if (/Leg/.test(bone)) return 'shin';
    if (/ForeArm/.test(bone)) return 'forearm';
    if (/Arm|Shoulder/.test(bone)) return 'arm';
    if (/Spine2/.test(bone)) return 'chest';
    if (/Spine/.test(bone)) return 'belly';
    return 'hips';
  }
  // bruit déterministe pour taches et usure
  const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

  /* version en niveaux de gris d'une texture : on garde le grain du tissu et les traits du visage,
     la couleur vient ensuite de la tenue choisie */
  const grayCache = new Map();
  function grayTex(tex) {
    if (!tex || !tex.image) return null;
    if (grayCache.has(tex)) return grayCache.get(tex);
    const img = tex.image, w = img.width, h = img.height;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, w, h), a = d.data;
    for (let i = 0; i < a.length; i += 4) {
      // luminance remontée vers le clair, contraste adouci, pour que la couleur de tenue domine
      const l = (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) / 255;
      const v = Math.round(255 * (0.55 + 0.45 * Math.pow(l, 0.6)));
      a[i] = a[i + 1] = a[i + 2] = v;
    }
    x.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.flipY = tex.flipY; t.encoding = THREE.sRGBEncoding; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
    grayCache.set(tex, t);
    return t;
  }

  /* peint chaque sommet selon la zone du corps (os dominant) et sa hauteur ; info = repère du modèle au repos */
  function paint(mesh, look, info) {
    const geo = mesh.geometry.clone();
    mesh.geometry = geo;
    const pos = geo.attributes.position, nrm = geo.attributes.normal, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    const bones = mesh.skeleton.bones.map((b) => bare(b.name));
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const skin = C(look.skin), top = C(look.top), pants = C(look.pants), shoes = C(look.shoes);
    const glove = C(look.glove || 0x2a2622), hair = C(look.hair || 0x222222), apron = look.apron != null ? C(look.apron) : null;
    const vestC = C(0xc9e014), refl = C(0xdcdcdc), blood = C(0x3a0303);
    const v = new THREE.Vector3(), n = new THREE.Vector3();
    // position de repos réelle d'un sommet : celle que calcule le squelette (os dominant)
    const src = info.src, mats = new Map(), nms = new Map();
    const boneMat = (bi) => {
      if (mats.has(bi)) return mats.get(bi);
      const m = new THREE.Matrix4().copy(src.matrixWorld).multiply(src.bindMatrixInverse)
        .multiply(src.skeleton.bones[bi].matrixWorld).multiply(src.skeleton.boneInverses[bi]).multiply(src.bindMatrix);
      mats.set(bi, m); nms.set(bi, new THREE.Matrix3().getNormalMatrix(m));
      return m;
    };
    const H = info.top - info.bottom;
    const meshName = mesh.name || '';
    for (let i = 0; i < pos.count; i++) {
      let best = 0, bw = -1;
      const ws4 = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)], is4 = [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)];
      for (let k = 0; k < 4; k++) if (ws4[k] > bw) { bw = ws4[k]; best = is4[k]; }
      let z = zoneOf(bones[best] || '');
      v.fromBufferAttribute(pos, i).applyMatrix4(boneMat(best));
      n.fromBufferAttribute(nrm, i).applyMatrix3(nms.get(best)).normalize();
      const fy = (v.y - info.bottom) / H, ax = Math.abs(v.x) / H, nz = n.z;
      // pièces de vêtement séparées (avatar) : la pièce décide
      if (/Outfit_Top/.test(meshName) && z !== 'hand') z = z === 'head' || z === 'neck' ? 'chest' : z;
      if (/Footwear/.test(meshName)) z = 'foot';
      if (/Outfit_Bottom/.test(meshName) && z !== 'foot') z = fy > 0.45 ? 'hips' : 'shin';
      switch (z) {
        case 'head': {
          // cheveux : tout ce qui dépasse du crâne (au-dessus du front, derrière, ou loin de l'axe de la tête)
          const hy = (v.y - info.headPos.y) / info.headH;
          const hr = Math.hypot(v.x - info.headPos.x, v.z - (info.headPos.z + 0.02 * info.headH / 0.2)) / info.headH;
          const isHair = hy > 0.62 || hr > 0.62 || (nz < -0.35 && hy > 0.15) || (hy > 0.45 && nz < 0.4);
          c.copy(look.hairStyle !== 'none' && isHair ? hair : skin);
          break;
        }
        case 'neck': c.copy(skin); break;
        case 'hand': c.copy(look.hands === 'glove' ? glove : skin); break;
        case 'foot': c.copy(shoes); break;
        case 'shin': c.copy(look.coatLong && fy > 0.3 ? top : pants); if (fy < 0.06) c.copy(shoes); break;
        case 'thigh': c.copy(look.coat && fy > (look.coatLong ? 0.0 : 0.4) ? top : pants); break;
        case 'hips': c.copy(look.coat ? top : (fy > 0.5 ? top : pants)); if (!look.coat && fy < 0.52 && fy > 0.49) c.copy(C(0x161616)); break;
        case 'forearm':
          c.copy(look.coat && !look.coatLong && ax > 0.29 ? skin : top);
          if (look.hands === 'glove' && ax > 0.33) c.copy(glove);
          break;
        default: c.copy(top);
      }
      if (look.vest && (z === 'chest' || z === 'belly' || z === 'hips') && fy > 0.5 && fy < 0.78) {
        c.copy(vestC);
        if (Math.abs(fy - 0.6) < 0.012 || Math.abs(fy - 0.7) < 0.012) c.copy(refl);
      }
      if (look.reflect && z === 'shin' && Math.abs(fy - 0.17) < 0.012) c.copy(refl);
      if (apron && nz > 0.15 && ax < 0.11 && fy > 0.3 && fy < 0.8 && z !== 'arm' && z !== 'forearm' && z !== 'hand') c.copy(apron);
      if (look.blood && z !== 'head' && hash(Math.round(v.x * 14), Math.round(v.y * 14), Math.round(v.z * 14)) > 0.86) c.lerp(blood, 0.85);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const srcMat = [].concat(mesh.material)[0];
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, skinning: true, roughness: 0.85, metalness: 0.02, map: grayTex(srcMat && srcMat.map), normalMap: srcMat && srcMat.normalMap || null });
    m.userData.lin = true;
    mesh.material = m;
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  }

  /* ---------------- pièces accrochées aux os ---------------- */
  const mcache = {};
  const mat = (c, o) => { const k = c + JSON.stringify(o || {}); return mcache[k] || (mcache[k] = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.5, metalness: 0.1 }, o || {}))); };
  const add = (p, geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x || 0, y || 0, z || 0); me.castShadow = true; p.add(me); return me; };
  /* repère « droit » en mètres attaché à un os (indépendant de l'orientation propre de l'os) */
  function socketOn(model, bone) {
    model.updateMatrixWorld(true);
    const s = new THREE.Group();
    const q = new THREE.Quaternion(); bone.getWorldQuaternion(q);
    const mq = new THREE.Quaternion(); model.getWorldQuaternion(mq);
    s.quaternion.copy(q.invert().multiply(mq));
    const ws = new THREE.Vector3(); bone.getWorldScale(ws);
    const ms = new THREE.Vector3(); model.getWorldScale(ms);
    s.scale.set(ms.x / ws.x, ms.y / ws.y, ms.z / ws.z);
    s.scale.multiplyScalar(1 / ms.y);
    bone.add(s);
    return s;
  }

  function dressHead(g, look) {
    // visage : yeux, sourcils, nez, bouche
    const skinM = mat(look.skin, { roughness: 0.55 });
    for (const s of [-1, 1]) {
      add(g, new THREE.SphereGeometry(0.014, 10, 8), mat(0xf6f4ee, { roughness: 0.2 }), s * 0.032, 0.075, 0.088);
      add(g, new THREE.SphereGeometry(0.0075, 8, 6), mat(look.eyes || 0x2a1a10, { roughness: 0.1 }), s * 0.032, 0.075, 0.1);
      const br = add(g, new THREE.BoxGeometry(0.03, 0.006, 0.008), mat(look.hair || 0x222222), s * 0.033, 0.097, 0.095);
      br.rotation.z = s * -0.15;
    }
    add(g, new THREE.SphereGeometry(0.016, 8, 6), skinM, 0, 0.055, 0.1).scale.set(0.8, 1.1, 1);
    add(g, new THREE.BoxGeometry(0.03, 0.005, 0.006), mat(0x7a3a32), 0, 0.028, 0.094);
    // cheveux en volume
    const hairM = mat(look.hair, { roughness: 0.65 });
    if (look.hairStyle === 'ponytail') {
      add(g, new THREE.SphereGeometry(0.035, 10, 8), hairM, 0, 0.12, -0.1);
      const t = add(g, new THREE.CylinderGeometry(0.03, 0.012, 0.2, 10), hairM, 0, 0.02, -0.12);
      t.rotation.x = 0.35;
    } else if (look.hairStyle === 'bun') {
      add(g, new THREE.SphereGeometry(0.048, 12, 10), hairM, 0, 0.17, -0.06);
    } else if (look.hairStyle === 'short') {
      const f = add(g, new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.32), hairM, 0, 0.095, 0.012);
      f.scale.set(1.0, 0.9, 1.05);
    }
    // lunettes de protection (tout le monde, c'est l'atelier)
    const lens = add(g, new THREE.CylinderGeometry(0.088, 0.088, 0.04, 24, 1, true, -0.95, 1.9), new THREE.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.4, side: THREE.DoubleSide }), 0, 0.077, 0.0);
    lens.castShadow = false;
    add(g, new THREE.TorusGeometry(0.089, 0.004, 5, 28), mat(0x1a1a1a), 0, 0.077, -0.005).rotation.x = Math.PI / 2;
    // accessoires
    if (look.gear === 'phones') {
      const arc = add(g, new THREE.TorusGeometry(0.1, 0.01, 8, 24, Math.PI), mat(look.accent), 0, 0.07, -0.01);
      arc.rotation.y = Math.PI / 2;
      for (const s of [-1, 1]) add(g, new THREE.CylinderGeometry(0.042, 0.042, 0.035, 18), mat(look.accent), s * 0.088, 0.05, -0.01).rotation.z = Math.PI / 2;
    } else if (look.gear === 'cap') {
      const cg = new THREE.SphereGeometry(0.105, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.45);
      cg.scale(1.03, 0.85, 1.05);
      add(g, cg, mat(look.accent, { roughness: 0.7 }), 0, 0.105, -0.005);
      const v = add(g, new THREE.CylinderGeometry(0.075, 0.075, 0.01, 20, 1, false, -1.1, 2.2), mat(look.accent, { roughness: 0.7 }), 0, 0.115, 0.07);
      v.scale.set(1, 1, 1.3);
    } else if (look.gear === 'caliper') {
      const cal = new THREE.Group(); cal.position.set(0.085, 0.05, -0.02); cal.rotation.set(0.2, 0, -0.5); g.add(cal);
      const st = mat(0xc9ccd0, { roughness: 0.25, metalness: 0.9 });
      add(cal, new THREE.BoxGeometry(0.01, 0.15, 0.004), st, 0, 0, 0);
      add(cal, new THREE.BoxGeometry(0.03, 0.009, 0.004), st, 0.01, 0.07, 0);
    } else if (look.gear === 'helmet') {
      const hg = new THREE.SphereGeometry(0.115, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
      hg.scale(1, 0.85, 1.1);
      add(g, hg, mat(0xf0f0ea, { roughness: 0.35 }), 0, 0.1, 0);
      add(g, new THREE.TorusGeometry(0.117, 0.008, 6, 28), mat(0xf0f0ea), 0, 0.1, 0).rotation.x = Math.PI / 2;
    }
  }

  const auraMats = {};
  function auraMat(c) {
    if (!auraMats[c]) { auraMats[c] = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.32, depthTest: false, depthWrite: false, skinning: true }); auraMats[c].userData.lin = true; }
    return auraMats[c];
  }

  function makeHuman(look, height) {
    const base = bases[look.model] || bases[Object.keys(bases)[0]];
    const root = new THREE.Group();
    const body = new THREE.Group(); root.add(body);
    const model = THREE.SkeletonUtils.clone(base.scene);
    const scale = height / base.height;
    model.scale.setScalar(scale);
    model.position.y = -base.minY * scale;
    body.add(model);
    const skinned = [];
    model.traverse((o) => { if (o.isSkinnedMesh) skinned.push(o); });
    // repère de repos (avant toute animation) pour situer chaque sommet sur le corps
    base.scene.updateMatrixWorld(true);
    const srcSkinned = [];
    base.scene.traverse((o) => { if (o.isSkinnedMesh) srcSkinned.push(o); });
    skinned.forEach((o, idx) => {
      if (/Headwear/.test(o.name) || (/Beard/.test(o.name) && !look.beard)) { o.visible = false; return; }
      if (/Eye|Teeth/.test(o.name)) { o.frustumCulled = false; return; }
      const src = srcSkinned[idx] || o;
      paint(o, look, { src, bottom: base.bottom, top: base.top, headPos: base.headPos, headH: base.headH });
    });
    const B = (n) => model.getObjectByName(n);
    const bones = {
      hips: B('Hips'), spine: B('Spine'), spine1: B('Spine1'), spine2: B('Spine2'), neck: B('Neck'), head: B('Head'),
      lArm: B('LeftArm'), lFore: B('LeftForeArm'), lHand: B('LeftHand'), rArm: B('RightArm'), rFore: B('RightForeArm'), rHand: B('RightHand'),
      lUp: B('LeftUpLeg'), lLeg: B('LeftLeg'), rUp: B('RightUpLeg'), rLeg: B('RightLeg')
    };
    const mixer = new THREE.AnimationMixer(model);
    const actions = {};
    for (const n in base.clips) actions[n] = mixer.clipAction(base.clips[n]);
    const auras = skinned.filter((o) => o.visible).map((o) => {
      const a = new THREE.SkinnedMesh(o.geometry, auraMat(0xffffff));
      a.bind(o.skeleton, o.bindMatrix);
      a.renderOrder = 999; a.visible = false; a.frustumCulled = false;
      o.parent.add(a);
      return a;
    });
    const rig = { root, body, model, mixer, actions, bones, scale, height, cur: null, spr: null, auraColor: null, phase: 0, headK: (base.headH * scale) / 0.2 };
    rig.setAura = (c) => { if (c === rig.auraColor) return; rig.auraColor = c; for (const a of auras) { a.visible = c != null; if (c != null) a.material = auraMat(c); } };
    return rig;
  }

  /* ---------------- étudiants ---------------- */
  const fallbackStudent = TZ.makeStudent;
  TZ.makeStudent = function (def) {
    if (!TZ.modelsReady()) return fallbackStudent(def);
    const look = LOOKS[def.name] || LOOKS['Léa'];
    const rig = makeHuman(look, CONFIG.studentHeight);
    rig.kind = 'human'; rig.def = def;
    const hs = socketOn(rig.model, rig.bones.head);
    hs.scale.multiplyScalar(rig.headK);
    dressHead(hs, look);
    // badge IUT + voyant de santé sur la poitrine
    const chest = socketOn(rig.model, rig.bones.spine2);
    add(chest, new THREE.BoxGeometry(0.055, 0.04, 0.008), mat(0xf26b1d), 0.075, 0.07, 0.125).userData.noAura = true;
    rig.led = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), new THREE.MeshBasicMaterial({ color: 0x22ff55 }));
    rig.led.position.set(0.075, 0.07, 0.132); chest.add(rig.led);
    if (look.coat) add(chest, new THREE.CylinderGeometry(0.005, 0.005, 0.08, 6), mat(0x1f4fd0), -0.08, 0.08, 0.12);
    play(rig, 'idle', 0);
    return rig;
  };

  /* ---------------- l'Opérateur ---------------- */
  const fallbackKiller = TZ.makeOperator;
  TZ.makeOperator = function () {
    if (!TZ.modelsReady()) return fallbackKiller();
    const look = KILLER_LOOK;
    const rig = makeHuman(look, CONFIG.killerHeight);
    rig.kind = 'killerHuman';
    const metal = mat(0x7d838a, { roughness: 0.3, metalness: 0.9 });
    const dark = mat(0x1d1f21, { roughness: 0.5, metalness: 0.7 });
    const rust = mat(0x5a2f18, { roughness: 0.85, metalness: 0.4 });
    const blood = mat(0x3d0303, { roughness: 0.15 });
    // masque de soudeur baissé, verre fêlé, œil rouge derrière
    const h = socketOn(rig.model, rig.bones.head);
    h.scale.multiplyScalar(rig.headK);
    const shell = new THREE.SphereGeometry(0.125, 20, 14, -Math.PI * 0.75, Math.PI * 1.5, 0.15, Math.PI * 0.7);
    shell.scale(1.0, 1.15, 1.1);
    add(h, shell, mat(0x15181a, { roughness: 0.45, metalness: 0.5, side: THREE.DoubleSide }), 0, 0.07, 0.015);
    add(h, new THREE.BoxGeometry(0.15, 0.2, 0.03), mat(0x15181a, { roughness: 0.45, metalness: 0.5 }), 0, 0.06, 0.115);
    add(h, new THREE.BoxGeometry(0.1, 0.035, 0.012), mat(0x050505), 0, 0.085, 0.132);
    const glow = new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff1400, emissiveIntensity: 3.5 });
    const eye = add(h, new THREE.SphereGeometry(0.012, 10, 8), glow, -0.025, 0.085, 0.13); eye.userData.noAura = true;
    const eye2 = add(h, new THREE.SphereGeometry(0.006, 8, 6), glow, 0.028, 0.083, 0.13); eye2.userData.noAura = true;
    for (let i = 0; i < 3; i++) add(h, new THREE.BoxGeometry(0.003, 0.04, 0.004), mat(0xcccccc), -0.02 + i * 0.022, 0.085, 0.139).rotation.z = 0.6 - i * 0.5;
    for (const s of [-1, 1]) add(h, new THREE.CylinderGeometry(0.022, 0.022, 0.02, 12), metal, s * 0.12, 0.08, 0.0).rotation.z = Math.PI / 2;
    add(h, new THREE.TorusGeometry(0.115, 0.01, 6, 24), dark, 0, 0.14, -0.01).rotation.x = Math.PI / 2 + 0.4;
    // mandrin + foret dans la main droite
    const rh = socketOn(rig.model, rig.bones.rHand);
    const chuck = new THREE.Group(); chuck.position.set(-0.02, -0.07, 0.02); rh.add(chuck);
    add(chuck, new THREE.CylinderGeometry(0.06, 0.055, 0.07, 18), metal, 0, 0, 0);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; add(chuck, new THREE.BoxGeometry(0.025, 0.05, 0.03), dark, Math.cos(a) * 0.04, -0.045, Math.sin(a) * 0.04).rotation.y = -a; }
    add(chuck, new THREE.BoxGeometry(0.07, 0.09, 0.07), rust, 0, 0.07, 0);
    const drill = new THREE.Group(); drill.position.y = -0.06; chuck.add(drill);
    const dm = add(drill, TZ.twistedDrill(0.62, 0.045), mat(0x9aa0a8, { roughness: 0.22, metalness: 1 }), 0, 0, 0);
    dm.rotation.x = Math.PI;
    add(drill, new THREE.SphereGeometry(0.03, 8, 6), blood, 0, -0.38, 0).scale.set(1, 4, 1);
    // clé de mandrin géante dans la main gauche
    const lh = socketOn(rig.model, rig.bones.lHand);
    const key = new THREE.Group(); key.position.set(0.02, -0.06, 0.03); lh.add(key);
    add(key, new THREE.CylinderGeometry(0.016, 0.016, 0.7, 8), metal, 0, -0.35, 0);
    add(key, new THREE.CylinderGeometry(0.015, 0.015, 0.3, 8), metal, 0, 0, 0).rotation.z = Math.PI / 2;
    add(key, new THREE.BoxGeometry(0.045, 0.07, 0.045), dark, 0, -0.72, 0);
    // chaîne autour du torse, réservoir dans le dos
    const ch = socketOn(rig.model, rig.bones.spine2);
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; const l = add(ch, new THREE.TorusGeometry(0.022, 0.006, 5, 8), metal, Math.sin(a) * 0.17, -0.05 + a * 0.012, Math.cos(a) * 0.12); l.rotation.set(k % 2 ? Math.PI / 2 : 0, a, 0); }
    add(ch, new THREE.CylinderGeometry(0.07, 0.07, 0.36, 14), rust, 0.08, 0.05, -0.17);
    rig.head = rig.bones.head; rig.drill = drill; rig.chuck = chuck;
    rig.arms = [{ sh: rig.bones.lArm }, { sh: rig.bones.rArm }];
    rig.visor = eye; rig.twitch = 1; rig.glitch = 2; rig.freeze = 0;
    play(rig, 'idle', 0);
    return rig;
  };

  /* ---------------- lecture des animations ---------------- */
  function play(rig, name, fade) {
    const a = rig.actions[name];
    if (!a || rig.cur === a) return a;
    a.reset(); a.setEffectiveWeight(1); a.play();
    if (rig.cur) rig.cur.crossFadeTo(a, fade == null ? 0.22 : fade, false);
    rig.cur = a;
    return a;
  }

  /* rotation ajoutée par-dessus l'animation, exprimée dans le repère du personnage :
     x négatif = membre qui pend envoyé vers l'avant ; x positif sur la colonne = penché en avant */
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
  const ORDER = ['hips', 'spine', 'spine1', 'spine2', 'neck', 'head', 'lArm', 'lFore', 'rArm', 'rFore', 'lUp', 'lLeg', 'rUp', 'rLeg'];
  /* le mélangeur d'animations ne réécrit un os que si sa valeur change (animation figée = rien
     n'est réécrit) : on remet donc la pose brute avant chaque mise à jour, sinon les poses s'additionnent */
  function mixerUpdate(rig, dt) {
    if (rig.raw) for (const key of ORDER) { const b = rig.bones[key]; if (b && rig.raw[key]) b.quaternion.copy(rig.raw[key]); }
    rig.mixer.update(dt);
    if (!rig.raw) rig.raw = {};
    for (const key of ORDER) { const b = rig.bones[key]; if (b) (rig.raw[key] || (rig.raw[key] = new THREE.Quaternion())).copy(b.quaternion); }
  }
  /* pose de jeu = rotations par os, lissées dans le temps */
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

  /* ---------------- animation des étudiants ---------------- */
  function animateStudent(rig, dt, p) {
    if (!rig.spr) rig.spr = { lean: S0(), side: S0(), sq: S0(1), look: S0(), bodyX: S0(), bodyY: S0() };
    const S = rig.spr, st = p.state || 'move', spd = p.speed || 0, t = p.t || 0;
    let clip = 'idle', ts = 1, bodyX = 0, bodyY = 0;
    const T = {};
    if (st === 'move' || st === 'idle') {
      if (p.crouch) { clip = spd > 0.2 ? 'walk' : 'sneak_pose'; ts = TZ.clamp(spd / 1.1, 0.3, 1.1); T.spine = [0.35, 0, 0]; T.lUp = [-0.6, 0, 0]; T.rUp = [-0.6, 0, 0]; T.lLeg = [1.0, 0, 0]; T.rLeg = [1.0, 0, 0]; }
      else if (spd > 2.9) { clip = 'run'; ts = TZ.clamp(spd / CONFIG.runRef, 0.6, 1.5); }
      else if (spd > 0.2) { clip = 'walk'; ts = TZ.clamp(spd / CONFIG.walkRef, 0.4, 1.6); }
      if (p.injured && !p.crouch) { T.spine = [0.15, 0, 0.12]; T.lArm = [-0.7, 0, 0.3]; T.lFore = [-1.2, 0, 0]; }
    } else if (st === 'work') {
      // usinage : penché sur la machine, mains sur les manivelles
      const w = Math.sin(t * 7), w2 = Math.cos(t * 6);
      T.spine = [0.25, 0, 0]; T.spine2 = [0.15, 0, 0]; T.head = [0.35, 0, 0];
      T.lArm = [-1.05 + w * 0.15, 0, 0.15]; T.rArm = [-1.0 + w2 * 0.15, 0, -0.15];
      T.lFore = [-0.7, 0, 0]; T.rFore = [-0.8, 0, 0];
    } else if (st === 'heal') {
      clip = 'sneak_pose';
      T.spine = [0.4, 0, 0]; T.lUp = [-1.2, 0, 0]; T.lLeg = [1.9, 0, 0]; T.rUp = [-0.2, 0, 0]; T.rLeg = [1.7, 0, 0];
      T.lArm = [-1.0 + Math.sin(t * 6) * 0.1, 0, 0]; T.rArm = [-1.0 - Math.sin(t * 6) * 0.1, 0, 0]; T.lFore = [-0.5, 0, 0]; T.rFore = [-0.5, 0, 0];
    } else if (st === 'push') {
      // élan (bras repliés) puis poussée bras tendus, jambe arrière en appui
      const a = p.pushT || 0, wind = Math.min(1, a / 0.3), thrust = TZ.clamp((a - 0.3) / 0.25, 0, 1);
      T.spine = [-0.1 * wind * (1 - thrust) + 0.45 * thrust, 0, 0];
      T.lArm = [-0.6 - 0.9 * thrust, 0, 0]; T.rArm = [-0.6 - 0.9 * thrust, 0, 0];
      T.lFore = [-1.4 * (1 - thrust) - 0.1, 0, 0]; T.rFore = [-1.4 * (1 - thrust) - 0.1, 0, 0];
      T.lUp = [-0.5 * thrust, 0, 0]; T.rUp = [0.4 * thrust, 0, 0]; T.lLeg = [0.5, 0, 0];
    } else if (st === 'vault') {
      // saut adapté au corps humain : élan accroupi → passage (plongeon ou jambes repliées) → réception amortie
      const v = p.vaultT || 0, fast = !!p.vaultFast;
      clip = 'run'; ts = 0;
      if (v < 0.2) {
        const k = v / 0.2;
        T.spine = [0.35 * k, 0, 0]; T.lUp = [-0.7 * k, 0, 0]; T.rUp = [-0.7 * k, 0, 0]; T.lLeg = [1.2 * k, 0, 0]; T.rLeg = [1.2 * k, 0, 0];
        T.lArm = [0.5 * k, 0, 0]; T.rArm = [0.5 * k, 0, 0];
      } else if (v < 0.8) {
        const k = Math.sin(Math.PI * (v - 0.2) / 0.6);
        if (fast) {
          T.spine = [0.9 * k, 0, 0]; T.spine2 = [0.2 * k, 0, 0]; T.head = [-0.5 * k, 0, 0];
          T.lArm = [-2.5 * k, 0, 0]; T.rArm = [-2.3 * k, 0, 0]; T.lFore = [-0.2, 0, 0]; T.rFore = [-0.2, 0, 0];
          T.lUp = [0.5 * k, 0, 0]; T.rUp = [0.2 * k, 0, 0]; T.lLeg = [0.6 * k, 0, 0]; T.rLeg = [0.3 * k, 0, 0];
        } else {
          T.spine = [0.45 * k, 0, 0.25 * k]; T.lArm = [-1.2 * k, 0, 0.3 * k]; T.rArm = [-0.6 * k, 0, -0.5 * k];
          T.lUp = [-1.5 * k, 0, 0.3 * k]; T.rUp = [-1.3 * k, 0, 0.3 * k]; T.lLeg = [2.0 * k, 0, 0]; T.rLeg = [1.8 * k, 0, 0];
        }
      } else {
        const k = 1 - (v - 0.8) / 0.2;
        T.spine = [0.35 * k, 0, 0]; T.lUp = [-0.8 * k, 0, 0]; T.rUp = [-0.5 * k, 0, 0]; T.lLeg = [1.3 * k, 0, 0]; T.rLeg = [1.0 * k, 0, 0];
        T.lArm = [-0.3 * k, 0, 0.4 * k]; T.rArm = [-0.3 * k, 0, -0.4 * k];
      }
    } else if (st === 'down') {
      // à terre, on rampe sur les coudes
      bodyX = Math.PI / 2 - 0.08; bodyY = 0.16;
      const c = Math.sin(t * 2.2);
      T.head = [-0.9, 0, 0];
      T.lArm = [-2.4 + c * 0.4, 0, 0.3]; T.rArm = [-2.4 - c * 0.4, 0, -0.3]; T.lFore = [-0.8, 0, 0]; T.rFore = [-0.8, 0, 0];
      T.lUp = [0.15 + c * 0.2, 0, 0]; T.rUp = [0.15 - c * 0.2, 0, 0];
    } else if (st === 'clamped') {
      clip = 'headShake'; ts = 1.8;
      T.lArm = [-2.4 + Math.sin(t * 11) * 0.3, 0, 0.4]; T.rArm = [-2.3 + Math.cos(t * 9) * 0.3, 0, -0.4];
      T.lFore = [-0.6, 0, 0]; T.rFore = [-0.6, 0, 0]; T.spine = [-0.15, 0, Math.sin(t * 7) * 0.1];
    } else if (st === 'carried') {
      const w = p.wiggle ? 0.6 : 0.12;
      T.lUp = [-0.4 + Math.sin(t * 11) * w, 0, 0]; T.rUp = [-0.2 - Math.sin(t * 11) * w, 0, 0]; T.lLeg = [0.7, 0, 0]; T.rLeg = [0.5, 0, 0];
      T.lArm = [0.6 + Math.sin(t * 8) * w, 0, 0]; T.rArm = [0.5 - Math.sin(t * 8) * w, 0, 0]; T.head = [0.5, 0, 0];
    }
    const a = play(rig, clip);
    if (a) { a.timeScale = ts; if (ts === 0) a.time = 0.2; }
    mixerUpdate(rig, dt);
    rig.root.updateMatrixWorld(true);

    spring(S.bodyX, bodyX, 60, 10, dt); spring(S.bodyY, bodyY, 60, 10, dt);
    const moving = spd > 0.2 && (st === 'move' || st === 'idle');
    const accF = TZ.clamp(p.accF || 0, -30, 30), accR = TZ.clamp(p.accR || 0, -30, 30), turn = TZ.clamp(p.turn || 0, -8, 8);
    const amp = TZ.clamp(spd / 4, 0, 1.2);
    spring(S.lean, moving ? accF * 0.008 + amp * 0.08 : 0, 80, 9, dt);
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
      T.head = [hd[0] + (fear > 0.6 ? Math.sin(t * 30) * 0.01 : 0), S.look.x * 0.6, 0];
    }
    pose(rig, T, dt, st === 'vault' ? 30 : 14);
    if (rig.led) {
      const hp = st === 'down' ? 0 : p.injured ? 1 : 2;
      rig.led.material.color.setHex(hp === 2 ? 0x22ff55 : hp === 1 ? 0xffa020 : (Math.sin(t * 10) > 0 ? 0xff2020 : 0x220000));
    }
  }

  /* ---------------- l'Opérateur : démarche lourde, voûté, tics ---------------- */
  function animateKiller(rig, dt, p) {
    const st = p.state || 'move', spd = p.speed || 0, t = p.t || 0;
    rig.phase += dt * spd * 1.6;
    rig.drillSpin = (rig.drillSpin || 0) + dt * (p.drillRate || 2);
    rig.drill.rotation.y = rig.drillSpin;
    // arrêts sur image brusques
    rig.glitch -= dt;
    if (rig.glitch <= 0 && st !== 'attack' && st !== 'charge') { rig.glitch = 2 + Math.random() * 4; rig.freeze = 0.06 + Math.random() * 0.14; }
    if (rig.freeze > 0) { rig.freeze -= dt; rig.visor.material.emissiveIntensity = Math.random() < 0.5 ? 0.3 : 5; return; }
    rig.visor.material.emissiveIntensity = 3 + Math.sin(t * 9) * 0.6;
    let clip = 'idle', ts = 1;
    const T = { spine: [0.28, 0, 0], neck: [0.25, 0, 0], head: [-0.2, 0, 0.15], lArm: [0, 0, 0.12], rArm: [-0.25, 0, -0.1], rFore: [-0.5, 0, 0] };
    if (st === 'move' || st === 'carry') {
      if (spd > 3.2) { clip = 'run'; ts = TZ.clamp(spd / 4.6, 0.6, 1.4); }
      else if (spd > 0.2) { clip = 'walk'; ts = TZ.clamp(spd / 1.6, 0.5, 1.4); T.spine = [0.33, 0, Math.sin(rig.phase * 2) * 0.08]; }
    }
    switch (st) {
      case 'attack': {
        const a = p.attackT || 0, th = a < 0.35 ? a / 0.35 : 1 - (a - 0.35) / 0.65;
        T.rArm = [-0.5 - 1.2 * th, 0, -0.1]; T.rFore = [-0.9 * (1 - th), 0, 0]; T.spine = [0.3 + 0.35 * th, 0.25 * th, 0];
        break;
      }
      case 'charge':
        clip = 'run'; T.spine = [0.6, 0, 0]; T.rArm = [-1.6, 0, 0]; T.rFore = [0, 0, 0]; T.head = [-0.5, 0, 0];
        break;
      case 'throw':
        T.lArm = [-2.2, 0, 0.4]; T.lFore = [-0.3, 0, 0]; T.spine = [0.4, -0.4, 0];
        break;
      case 'stun':
        clip = 'headShake'; T.spine = [-0.15, 0, 0]; T.lArm = [-2.2, 0, 0.6]; T.lFore = [-2.0, 0, 0]; T.rArm = [-1.6, 0, -0.4];
        break;
      case 'kick':
        T.rUp = [-1.2 + Math.sin(t * 9) * 0.3, 0, 0]; T.rLeg = [0.3, 0, 0]; T.spine = [0.05, 0, 0];
        break;
    }
    if (st === 'carry') { T.lArm = [-2.7, 0, 0.4]; T.lFore = [-1.6, 0, 0]; }
    rig.twitch -= dt;
    if (rig.twitch <= 0) { rig.twitch = 0.8 + Math.random() * 2.5; rig.twY = (Math.random() - 0.5) * 1.1; rig.twZ = (Math.random() - 0.5) * 0.8; rig.twT = 0.16; }
    if (rig.twT > 0) { rig.twT -= dt; T.head = [T.head[0], rig.twY, T.head[2] + rig.twZ]; }
    else if (p.look != null) T.head = [T.head[0], TZ.clamp(TZ.angDiff(p.yaw || 0, p.look), -1, 1) * 0.7, T.head[2]];
    const a = play(rig, clip);
    if (a) a.timeScale = ts;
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
