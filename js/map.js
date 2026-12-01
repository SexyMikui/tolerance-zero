/* DEAD BY CASTELLS — l'atelier GMP : géométrie, collisions, grille de navigation */
(function () {
  'use strict';
  const TZ = window.TZ;
  const V3 = THREE.Vector3;

  /* grille */
  const MINX = -31, MAXX = 31, MINZ = -25, MAXZ = 25, CELL = 0.5;
  const NX = Math.round((MAXX - MINX) / CELL), NZ = Math.round((MAXZ - MINZ) / CELL);
  const F_BLOCK = 1, F_VAULT = 2, F_LOS = 4, F_DOOR = 8;

  class World {
    constructor(scene, quality) {
      this.scene = scene;
      this.quality = quality;
      this.statics = new Map();
      this.colliders = [];
      this.machines = [];
      this.clamps = [];
      this.pallets = [];
      this.vaults = [];
      this.lockers = [];
      this.doors = [];
      this.fixtures = [];
      this.anim = []; // fonctions animées
      this.mats = {};
      this.NX = NX; this.NZ = NZ; this.CELL = CELL;
      this.MINX = MINX; this.MINZ = MINZ;
      this.flags = new Uint8Array(NX * NZ);
      this.palletCell = new Int16Array(NX * NZ).fill(-1);
      this.vaultCell = new Int16Array(NX * NZ).fill(-1);
      this.now = 0;
      this.doorCell = new Int8Array(NX * NZ).fill(-1);
      this.makeMaterials();
      this.build();
      this.mergeStatics();
      this.buildGrid();
    }

    /* ================= matériaux ================= */
    makeMaterials() {
      const T = TZ.tex, M = this.mats;
      const std = (o, worldUV) => {
        const m = new THREE.MeshStandardMaterial(o);
        if (worldUV) m.userData.worldUV = worldUV;
        return m;
      };
      M.floor = std({ map: T.floor, roughnessMap: T.floorRough, roughness: 0.95, metalness: 0.05, color: 0xffffff }, 5);
      M.wall = std({ map: T.wall, roughness: 0.95, color: 0xb0b0aa }, 4);
      M.wallBand = std({ map: T.paint, roughness: 0.7, color: 0x3d5248 }, 3);
      M.concrete = std({ map: T.wall, roughness: 0.95, color: 0x8a8a86 }, 2);
      M.green = std({ map: T.paint, roughness: 0.55, metalness: 0.25, color: 0x5c7a66 }, 1.5);
      M.beige = std({ map: T.paint, roughness: 0.6, metalness: 0.2, color: 0xb8ad8e }, 1.5);
      M.grey = std({ map: T.paint, roughness: 0.5, metalness: 0.3, color: 0x8b9196 }, 1.5);
      M.white = std({ map: T.paint, roughness: 0.45, metalness: 0.2, color: 0xc9cdcc }, 1.5);
      M.blue = std({ map: T.paint, roughness: 0.5, metalness: 0.25, color: 0x2f5684 }, 1.5);
      M.dark = std({ map: T.metal, roughness: 0.55, metalness: 0.7, color: 0x3b3e42 }, 1);
      M.steel = std({ map: T.metal, roughness: 0.32, metalness: 0.9, color: 0xc2c6cc }, 1);
      M.chrome = std({ roughness: 0.15, metalness: 1, color: 0xe8e8e8 });
      M.rust = std({ map: T.rust, roughness: 0.9, metalness: 0.4, color: 0xffffff }, 1.5);
      M.yellow = std({ map: T.paint, roughness: 0.55, metalness: 0.2, color: 0xd9a514 }, 2);
      M.red = std({ map: T.paint, roughness: 0.5, metalness: 0.2, color: 0xa3191b }, 1.5);
      M.orange = std({ map: T.paint, roughness: 0.5, metalness: 0.2, color: 0xd2601a }, 1.5);
      M.wood = std({ map: T.wood, roughness: 0.8, color: 0xffffff }, 1.2);
      M.palletWood = std({ map: T.wood, roughness: 0.9, color: 0xc8a878 }, 1);
      M.rubber = std({ roughness: 0.9, color: 0x141414 });
      M.sheet = std({ map: T.sheet, roughness: 0.8, metalness: 0.4, color: 0x7a8086 }, 4);
      M.granite = std({ map: T.granite, roughness: 0.25, metalness: 0.1, color: 0xffffff }, 1.5);
      M.hazard = std({ map: T.hazard, roughness: 0.6 });
      M.cardboard = std({ map: T.paint, roughness: 0.95, color: 0xa07a4a }, 1);
      M.glass = new THREE.MeshStandardMaterial({ color: 0x3a5866, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.14, depthWrite: false });
      M.curtain = new THREE.MeshStandardMaterial({ map: T.curtain, transparent: true, opacity: 0.88, side: THREE.DoubleSide, roughness: 0.6, emissive: 0x220500 });
      M.tube = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe8f2ff, emissiveIntensity: 2.2 });
      M.tubeOff = new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.3 });
      M.skylight = new THREE.MeshBasicMaterial({ color: 0x1b2a44 });
      M.windowNight = new THREE.MeshBasicMaterial({ color: 0x14203a });
      M.blackish = std({ roughness: 0.6, metalness: 0.5, color: 0x1c1d20 });
      M.leds = {};
      ['r', 'o', 'g'].forEach((k) => {
        const col = { r: 0xff2010, o: 0xff8a00, g: 0x20ff40 }[k];
        M.leds[k] = col;
      });
      M.screens = TZ.tex.screens.map((t) => new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.1, roughness: 0.3 }));
      const decal = (t, o) => new THREE.MeshStandardMaterial(Object.assign({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.6 }, o || {}));
      M.signGlasses = decal(T.signGlasses);
      M.signDanger = decal(T.signDanger);
      M.signGloves = decal(T.signGloves);
      M.signAtelier = decal(T.signAtelier);
      M.graffiti = decal(T.graffiti, { roughness: 0.3 });
      M.graffiti2 = decal(T.graffiti2, { roughness: 0.3 });
      M.bloodDecal = decal(T.blood, { roughness: 0.2, color: 0x8a0000 });
      M.splat = decal(T.splat, { roughness: 0.15 });
      M.drips = decal(T.drips, { roughness: 0.15 });
      M.hand = decal(T.hand, { roughness: 0.2 });
      M.write1 = decal(T.write1, { roughness: 0.25 });
      M.write2 = decal(T.write2, { roughness: 0.25 });
      M.write3 = decal(T.write3, { roughness: 0.25 });
      M.plastic = new THREE.MeshStandardMaterial({ map: T.plastic, roughness: 0.5, metalness: 0.05, color: 0x8c8e80 });
      M.lineYellow = new THREE.MeshStandardMaterial({ color: 0xc9a21a, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
      M.chips = std({ roughness: 0.25, metalness: 1, color: 0x9a7a4a });
    }

    /* ================= primitives ================= */
    /* ajoute une géométrie statique fusionnée plus tard */
    add(geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) {
      const o = new THREE.Object3D();
      o.position.set(x, y, z);
      o.rotation.set(rx || 0, ry || 0, rz || 0);
      if (sx != null) o.scale.set(sx, sy, sz);
      o.updateMatrix();
      const g = geo.clone();
      g.applyMatrix4(o.matrix);
      let arr = this.statics.get(mat);
      if (!arr) this.statics.set(mat, (arr = []));
      arr.push(g);
    }
    box(w, h, d, mat, x, y, z, ry) {
      this.add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, 0, ry || 0, 0);
    }
    /* boîte posée au sol par sa base */
    boxB(w, h, d, mat, x, y, z, ry) {
      this.box(w, h, d, mat, x, y + h / 2, z, ry);
    }
    cyl(r1, r2, h, mat, x, y, z, rx, ry, rz, seg) {
      this.add(new THREE.CylinderGeometry(r1, r2, h, seg || 16), mat, x, y, z, rx, ry, rz);
    }
    /* objet dynamique */
    dyn(geo, mat, x, y, z, parent) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      (parent || this.scene).add(m);
      return m;
    }
    collider(cx, cz, w, d, h, opt) {
      const c = Object.assign({
        minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, h: h,
        los: h >= 1.3, vault: false, active: true, glass: false
      }, opt || {});
      if (c.glass) c.los = false;
      this.colliders.push(c);
      return c;
    }

    mergeStatics() {
      const group = new THREE.Group();
      for (const [mat, geos] of this.statics) {
        const fixed = geos.map((g) => {
          if (!g.index) {
            const n = g.attributes.position.count;
            const idx = [];
            for (let i = 0; i < n; i++) idx.push(i);
            g.setIndex(idx);
          }
          for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
          if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
          return g;
        });
        const merged = THREE.BufferGeometryUtils.mergeBufferGeometries(fixed, false);
        if (!merged) continue;
        const s = mat.userData.worldUV;
        if (s) {
          // projection « boîte » en coordonnées monde : textures à l'échelle partout
          const p = merged.attributes.position, n = merged.attributes.normal, uv = merged.attributes.uv;
          for (let i = 0; i < p.count; i++) {
            const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
            let u, v;
            if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); }
            else if (ax >= az) { u = p.getZ(i); v = p.getY(i); }
            else { u = p.getX(i); v = p.getY(i); }
            uv.setXY(i, u / s, v / s);
          }
          uv.needsUpdate = true;
        }
        const mesh = new THREE.Mesh(merged, mat);
        const transparent = mat.transparent;
        mesh.castShadow = !transparent && mat !== this.mats.floor;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      this.scene.add(group);
      this.staticGroup = group;
      this.statics.clear();
    }

    /* passage du repère local d'un module (rot 0/1) au monde */
    L(cx, cz, rot, lx, lz) {
      return rot ? [cx + lz, cz - lx] : [cx + lx, cz + lz];
    }
    LC(cx, cz, rot, lx, lz, w, d, h, opt) {
      const [x, z] = this.L(cx, cz, rot, lx, lz);
      return rot ? this.collider(x, z, d, w, h, opt) : this.collider(x, z, w, d, h, opt);
    }

    /* ================= construction ================= */
    build() {
      const M = this.mats;
      this.buildShell();
      this.buildLights();

      /* ---------- postes d'usinage (objectifs) ---------- */
      this.machine('Tour CN', -8, -17.2, 'cnc_lathe');
      this.machine("Centre d'usinage 5 axes", 10, -17.2, 'cnc_mill');
      this.machine('Tour conventionnel', -14, -5, 'lathe');
      this.machine('Fraiseuse conventionnelle', 4, 1, 'mill');
      this.machine('Machine à mesurer (MMT)', -25.5, 14.5, 'cmm');
      this.machine('Scie à ruban', 13, 13, 'saw');
      this.machine('Poste de soudure', 26.3, -13.8, 'weld');

      /* ---------- machines décoratives ---------- */
      this.cncBody(0.5, -17.2, 3.2, 2.0, 2.3, M.white, true);
      this.collider(0.5, -17.2, 3.3, 2.1, 2.4);
      this.lathe(-6, -5, M.beige); this.collider(-6, -5, 2.9, 1.1, 1.4);
      this.lathe(2, -5, M.green); this.collider(2, -5, 2.9, 1.1, 1.4);
      this.lathe(10, -5, M.beige); this.collider(10, -5, 2.9, 1.1, 1.4);
      this.mill(-12, 1, M.grey); this.collider(-12, 1, 1.7, 1.5, 2.2);
      this.mill(12, 1, M.green); this.collider(12, 1, 1.7, 1.5, 2.2);
      this.drillPress(-4, 1.2); this.collider(-4, 1.2, 0.9, 0.9, 2.0);
      this.drillPress(-18.5, 6.5); this.collider(-18.5, 6.5, 0.9, 0.9, 2.0);

      /* ---------- établis (bas, enjambables) ---------- */
      [[-15, 9.5], [-2.5, 9.5], [6.5, 9.5]].forEach(([x, z]) => this.bench(x, z, 0));
      this.bench(-24, -1, 1);

      /* ---------- poteaux de structure ---------- */
      [[-20, -10], [-10, -10], [0, -10], [10, -10], [20, -2], [-20, 5], [-10, 5], [0, 5], [10, 5]].forEach(([x, z]) => {
        this.boxB(0.5, 9, 0.5, M.concrete, x, 0, z);
        this.boxB(0.52, 1.2, 0.52, M.hazard, x, 0, z);
        this.collider(x, z, 0.55, 0.55, 9);
      });

      /* ---------- panneaux d'outils (palettes) ---------- */
      this.palletSpot(-21, -14.5, 0, 2.6, 2.0);
      this.palletSpot(-3, -12.5, 1, 2.2, 2.2);
      this.palletSpot(16, -9.5, 0, 2.4, 2.6);
      this.palletSpot(-20, 1.5, 1, 2.0, 2.4);
      this.palletSpot(6, 6, 0, 2.6, 2.2);
      this.palletSpot(17.5, 5, 1, 2.4, 2.0);
      this.palletSpot(-12, 15, 0, 2.2, 2.6);
      this.palletSpot(3.5, 15.5, 1, 2.4, 2.4);
      this.palletSpot(-8, -0.5, 0, 1.6, 1.8);
      this.palletSpot(25, 9.5, 1, 2.2, 1.8);

      /* ---------- murets / établis à enjamber ---------- */
      this.vaultSpot(-25, -7, 0);
      this.vaultSpot(14.5, -2, 1);
      this.vaultSpot(-7, 14, 0);
      this.vaultSpot(9, 17.5, 1);
      this.vaultSpot(-15, -13, 1);
      this.vaultSpot(18.5, 12, 0);

      /* ---------- étaux de bridage ---------- */
      this.clampStation(-25, -12.5);
      this.clampStation(-3.5, -7.6);
      this.clampStation(18, -5.5);
      this.clampStation(-17, 13.8);
      this.clampStation(13, 17.7);
      this.clampStation(5.5, -13.5);

      /* ---------- armoires (cachettes) ---------- */
      this.locker(-29.55, -3, Math.PI / 2);
      this.locker(-29.55, -2.3, Math.PI / 2);
      this.locker(29.55, 2, -Math.PI / 2);
      this.locker(-4.5, 19.55, Math.PI);
      this.locker(-3.8, 19.55, Math.PI);
      this.locker(29.55, 18.6, -Math.PI / 2);
      this.locker(-29.55, 18.5, Math.PI / 2);
      this.locker(4.5, -19.55, 0);
      this.locker(21.5, -19.55, 0);

      /* ---------- sorties ---------- */
      this.door(-18, -20, -1, -14.6);
      this.door(18, 20, 1, 14.6);

      this.decor();
    }

    /* ---------- murs, sol, toiture ---------- */
    buildShell() {
      const M = this.mats;
      // sol intérieur + extérieur
      const fl = new THREE.PlaneGeometry(62, 50, 1, 1);
      fl.rotateX(-Math.PI / 2);
      this.add(fl, M.floor, 0, 0, 0);
      // toiture : bac acier + fermes
      const H = 9;
      this.box(60, 0.2, 40, M.sheet, 0, H + 0.1, 0);
      for (let x = -27; x <= 27; x += 6) {
        this.box(0.3, 0.6, 40, M.dark, x, H - 0.4, 0);
        // treillis
        for (let z = -18; z <= 18; z += 3) this.box(0.08, 1.2, 0.08, M.dark, x, H - 1.1, z, 0);
        this.box(0.2, 0.15, 40, M.dark, x, H - 1.7, 0);
      }
      // sheds lumineux (nuit)
      for (let x = -24; x <= 24; x += 12) for (let z = -12; z <= 12; z += 12) this.box(4, 0.05, 6, M.skylight, x, H - 0.02, z);
      // pont roulant
      this.box(60, 0.4, 0.4, M.yellow, 0, 7.2, -19.4);
      this.box(60, 0.4, 0.4, M.yellow, 0, 7.2, 19.4);
      this.box(0.8, 0.7, 38.8, M.yellow, -6, 7.2, 0);
      this.box(1.0, 0.6, 1.2, M.dark, -6, 6.7, 3);
      this.box(0.2, 0.12, 38.8, M.hazard, -6, 6.82, 0);

      const wall = (x, z, w, d) => {
        this.boxB(w, H, d, M.wall, x, 0, z);
        this.collider(x, z, w, d, H);
      };
      const band = (x, z, w, d) => this.boxB(w, 1.6, d, M.wallBand, x, 0, z);
      // nord : ouverture x [-20,-16]
      wall(-25.2, -20.2, 10.4, 0.4); band(-25.2, -19.98, 10.4, 0.02);
      wall(7.2, -20.2, 46.4, 0.4); band(7.2, -19.98, 46.4, 0.02);
      // sud : ouverture x [16,20]
      wall(-7.2, 20.2, 46.4, 0.4); band(-7.2, 19.98, 46.4, 0.02);
      wall(25.2, 20.2, 10.4, 0.4); band(25.2, 19.98, 10.4, 0.02);
      // ouest / est
      wall(-30.2, 0, 0.4, 40.8); band(-29.98, 0, 0.02, 40);
      wall(30.2, 0, 0.4, 40.8); band(29.98, 0, 0.02, 40);
      // linteaux au-dessus des portes
      this.boxB(4, H - 4.5, 0.4, M.wall, -18, 4.5, -20.2);
      this.boxB(4, H - 4.5, 0.4, M.wall, 18, 4.5, 20.2);
      // fenêtres hautes
      for (let x = -26; x <= 26; x += 6.5) {
        if (Math.abs(x + 18) > 3) this.box(4, 1.6, 0.05, M.windowNight, x, 6.8, -19.97);
        if (Math.abs(x - 18) > 3) this.box(4, 1.6, 0.05, M.windowNight, x, 6.8, 19.97);
      }
      for (let z = -14; z <= 14; z += 7) {
        this.box(0.05, 1.6, 4, M.windowNight, -29.97, 6.8, z);
        this.box(0.05, 1.6, 4, M.windowNight, 29.97, 6.8, z);
      }
      // extérieur (sol + limite)
      this.box(10, 6, 0.3, M.blackish, -18, 3, -25);
      this.box(10, 6, 0.3, M.blackish, 18, 25, 25);
      this.collider(-18, -25.3, 12, 0.6, 6);
      this.collider(18, 25.3, 12, 0.6, 6);
      this.collider(-23.3, -22.5, 0.6, 5, 6);
      this.collider(-12.7, -22.5, 0.6, 5, 6);
      this.collider(12.7, 22.5, 0.6, 5, 6);
      this.collider(23.3, 22.5, 0.6, 5, 6);

      /* --- salle de métrologie (vitrée) : x[-30,-21] z[9,20] --- */
      const glassWall = (x, z, w, d) => {
        this.boxB(w, 3, d, M.glass, x, 0, z);
        this.boxB(w === 0.1 ? 0.12 : w, 0.08, d === 0.1 ? 0.12 : d, M.steel, x, 3, z);
        this.boxB(w === 0.1 ? 0.12 : w, 0.4, d === 0.1 ? 0.12 : d, M.white, x, 0, z);
        this.collider(x, z, Math.max(w, 0.2), Math.max(d, 0.2), 3, { glass: true });
      };
      glassWall(-21, 11, 0.1, 4);      // z 9..13
      glassWall(-21, 17.5, 0.1, 5);    // z 15..20
      glassWall(-28.5, 9, 3, 0.1);     // x -30..-27
      glassWall(-23, 9, 4, 0.1);       // x -25..-21
      for (const [x, z] of [[-21, 9], [-21, 13], [-21, 15], [-27, 9], [-25, 9]]) this.boxB(0.12, 3.1, 0.12, M.steel, x, 0, z);

      /* --- soudure : x[21,30] z[-20,-9] cloisons tôle --- */
      const part = (x, z, w, d, h) => {
        this.boxB(w, h, d, M.sheet, x, 0, z);
        this.boxB(w + 0.02, 0.3, d + 0.02, M.yellow, x, 0, z);
        this.collider(x, z, Math.max(w, 0.2), Math.max(d, 0.2), h);
      };
      part(21, -17.5, 0.15, 5, 3);   // z -20..-15
      part(21, -11, 0.15, 4, 3);     // z -13..-9
      part(23, -9, 4, 0.15, 3);      // x 21..25
      part(28.5, -9, 3, 0.15, 3);    // x 27..30

      /* --- magasin : x[22,30] z[5,20] --- */
      part(22, 7.5, 0.15, 5, 3.2);   // z 5..10
      part(22, 16, 0.15, 8, 3.2);    // z 12..20
      part(24, 5, 4, 0.15, 3.2);     // x 22..26
      part(29, 5, 2, 0.15, 3.2);     // x 28..30
      // rayonnages à barres
      this.rack(24.6, 15.5, 1, 4.6);
      this.rack(28.6, 13, 1, 4.6);
      this.rack(27.5, 18.9, 0, 3.6);

      /* --- lignes de sécurité au sol --- */
      const line = (x, z, w, d) => {
        const g = new THREE.PlaneGeometry(w, d);
        g.rotateX(-Math.PI / 2);
        this.add(g, M.lineYellow, x, 0.006, z);
      };
      line(-4, -8, 36, 0.1); line(-4, -2, 36, 0.1);
      line(-4, 4, 36, 0.1); line(-4, 7.3, 36, 0.1);
      line(-22.2, -3, 0.1, 32); line(15.5, -3, 0.1, 30);
      line(-4, -14.5, 36, 0.1);
    }

    /* ---------- éclairage ---------- */
    buildLights() {
      const M = this.mats, s = this.scene, q = this.quality;
      s.add(new THREE.HemisphereLight(0x2c3a52, 0x0c0806, 0.24));
      const moon = new THREE.DirectionalLight(0x6f8cff, 0.26);
      moon.position.set(-18, 30, 10);
      moon.target.position.set(0, 0, 0);
      moon.castShadow = q !== 'low';
      const S = moon.shadow;
      S.mapSize.set(q === 'high' ? 4096 : 2048, q === 'high' ? 4096 : 2048);
      S.camera.left = -36; S.camera.right = 36; S.camera.top = 30; S.camera.bottom = -30;
      S.camera.near = 1; S.camera.far = 80;
      S.bias = -0.0006; S.normalBias = 0.03;
      s.add(moon); s.add(moon.target);
      this.moon = moon;

      // luminaires suspendus (néons)
      const xs = [-24, -12, 0, 12, 24], zs = [-13, -1, 11];
      const broken = new Set(['-24,11', '12,-13', '24,-1', '0,11', '-12,-13', '24,11', '-24,-13']);
      const flicker = new Set(['-12,-1', '12,11', '0,-13', '-24,-1']);
      for (const x of xs) for (const z of zs) {
        const key = x + ',' + z;
        const isBroken = broken.has(key);
        this.box(1.8, 0.08, 0.35, M.grey, x, 5.25, z);
        this.cyl(0.006, 0.006, 3.6, M.dark, x - 0.8, 7.1, z, 0, 0, 0, 4);
        this.cyl(0.006, 0.006, 3.6, M.dark, x + 0.8, 7.1, z, 0, 0, 0, 4);
        const tubeGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.6, 8);
        tubeGeo.rotateZ(Math.PI / 2);
        const tubes = [];
        for (const dz of [-0.08, 0.08]) {
          const t = new THREE.Mesh(tubeGeo, isBroken ? M.tubeOff : M.tube.clone());
          t.position.set(x, 5.17, z + dz);
          s.add(t);
          tubes.push(t);
        }
        if (isBroken) {
          // un néon pend d'un seul côté
          if (key === '0,11') { tubes[0].rotation.z = 0.9; tubes[0].position.set(x - 0.35, 4.85, z); }
          continue;
        }
        const L = new THREE.PointLight(0xd4e2f5, 0, 17, 2);
        L.position.set(x, 4.9, z);
        s.add(L);
        // cône de lumière volumétrique léger
        const cone = new THREE.Mesh(
          new THREE.CylinderGeometry(0.4, 3.2, 5, 20, 1, true),
          new THREE.MeshBasicMaterial({ map: TZ.tex.cone, transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, color: 0xbfd6ff })
        );
        cone.position.set(x, 2.6, z);
        s.add(cone);
        this.fixtures.push({ light: L, tubes, cone, base: 3.3, mode: flicker.has(key) ? 'flicker' : 'steady', t: Math.random() * 10 });
      }

      // projecteurs de chantier à ombres
      if (q === 'high' || q === 'medium') {
        const spots = q === 'high' ? [[-2, -3, 0xffd9a0], [-24, 13, 0xcfe6ff], [20, 9, 0xffc890]] : [[-2, -3, 0xffd9a0]];
        for (const [x, z, col] of spots) {
          const sp = new THREE.SpotLight(col, 2.2, 22, 0.75, 0.6, 1.5);
          sp.position.set(x, 6.8, z);
          sp.target.position.set(x + 1.5, 0, z + 1);
          sp.castShadow = true;
          sp.shadow.mapSize.set(1024, 1024);
          sp.shadow.bias = -0.0008;
          sp.shadow.camera.near = 0.5; sp.shadow.camera.far = 24;
          s.add(sp); s.add(sp.target);
          this.box(0.4, 0.3, 0.3, M.dark, x, 6.95, z);
        }
      }
    }

    /* ---------- machines ---------- */
    lathe(x, z, paint) {
      const M = this.mats;
      this.boxB(2.8, 0.75, 0.75, paint, x, 0, z);
      this.boxB(2.7, 0.05, 0.95, M.dark, x, 0.75, z + 0.05);
      this.boxB(2.6, 0.22, 0.42, M.steel, x, 0.8, z);
      this.boxB(0.8, 0.62, 0.72, paint, x - 1.0, 0.85, z);
      this.boxB(0.34, 0.34, 0.4, paint, x + 1.05, 1.0, z);
      this.cyl(0.035, 0.035, 0.7, M.steel, x + 1.3, 1.17, z, 0, 0, Math.PI / 2, 10);
      this.boxB(0.45, 0.2, 0.6, paint, x + 0.2, 1.0, z + 0.03);
      this.boxB(0.12, 0.14, 0.12, M.dark, x + 0.2, 1.2, z + 0.05);
      this.boxB(2.6, 0.5, 0.03, paint, x, 0.95, z - 0.42);
      // manettes
      for (let i = 0; i < 3; i++) {
        this.cyl(0.012, 0.012, 0.18, M.steel, x - 1.2 + i * 0.25, 1.25, z + 0.43, Math.PI / 2.4, 0, 0, 6);
        this.add(new THREE.SphereGeometry(0.03, 8, 6), i === 1 ? M.red : M.rubber, x - 1.2 + i * 0.25, 1.3, z + 0.5);
      }
      this.add(new THREE.TorusGeometry(0.09, 0.015, 6, 16), M.steel, x + 0.2, 1.05, z + 0.4, 0, 0, 0);
      // copeaux au sol
      for (let i = 0; i < 6; i++) this.add(new THREE.TorusKnotGeometry(0.05, 0.008, 24, 4, 2, 7), M.chips, x - 0.6 + Math.random() * 1.5, 0.04, z + 0.6 + Math.random() * 0.4, Math.random() * 3, Math.random() * 3, 0);
      // mandrin (dynamique)
      const chuck = this.dyn(new THREE.CylinderGeometry(0.17, 0.17, 0.14, 20), M.steel, x - 0.53, 1.15, z);
      chuck.rotation.z = Math.PI / 2;
      for (let i = 0; i < 3; i++) {
        const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.05), M.dark);
        const a = (i / 3) * Math.PI * 2;
        jaw.position.set(Math.cos(a) * 0.1, -0.08, Math.sin(a) * 0.1);
        chuck.add(jaw);
      }
      return { spinner: chuck, axis: 'y' };
    }
    mill(x, z, paint) {
      const M = this.mats;
      this.boxB(0.9, 2.0, 0.8, paint, x, 0, z - 0.35);
      this.boxB(0.75, 0.6, 0.7, paint, x, 0.55, z + 0.15);
      this.boxB(0.5, 0.55, 0.5, M.dark, x, 0, z + 0.2);
      this.boxB(1.6, 0.1, 0.45, M.steel, x, 1.15, z + 0.25);
      for (let i = -1; i <= 1; i++) this.boxB(1.6, 0.02, 0.03, M.dark, x, 1.25, z + 0.25 + i * 0.12);
      this.boxB(0.3, 0.14, 0.18, M.dark, x + 0.2, 1.25, z + 0.25);
      this.boxB(0.5, 0.3, 1.0, paint, x, 1.95, z - 0.05);
      this.boxB(0.42, 0.45, 0.42, paint, x, 1.55, z + 0.3);
      this.add(new THREE.TorusGeometry(0.1, 0.015, 6, 16), M.steel, x - 0.85, 1.2, z + 0.25, 0, Math.PI / 2, 0);
      this.add(new THREE.TorusGeometry(0.1, 0.015, 6, 16), M.steel, x + 0.85, 1.2, z + 0.25, 0, Math.PI / 2, 0);
      this.boxB(0.18, 0.1, 0.02, M.red, x + 0.3, 1.8, z + 0.52);
      const cutter = this.dyn(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10), M.chrome, x, 1.44, z + 0.3);
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.2, 0.03), M.dark);
        f.rotation.y = (i / 4) * Math.PI * 2;
        f.position.set(Math.cos(f.rotation.y) * 0.05, 0, -Math.sin(f.rotation.y) * 0.05);
        cutter.add(f);
      }
      return { spinner: cutter, axis: 'y' };
    }
    drillPress(x, z) {
      const M = this.mats;
      this.boxB(0.6, 0.06, 0.5, M.dark, x, 0, z);
      this.cyl(0.05, 0.05, 1.9, M.steel, x, 0.95, z - 0.15, 0, 0, 0, 10);
      this.boxB(0.4, 0.04, 0.4, M.dark, x, 0.85, z + 0.05);
      this.boxB(0.3, 0.3, 0.55, M.green, x, 1.6, z);
      this.boxB(0.25, 0.25, 0.25, M.green, x, 1.9, z - 0.2);
      this.cyl(0.015, 0.003, 0.15, M.chrome, x, 1.48, z + 0.12, 0, 0, 0, 6);
    }
    cncBody(x, z, w, d, h, paint, broken) {
      const M = this.mats;
      this.boxB(w, 0.35, d, M.dark, x, 0, z);
      this.boxB(w, h - 0.35, d, paint, x, 0.35, z);
      this.boxB(w * 0.55, 1.0, 0.03, M.blackish, x - w * 0.12, 0.95, z + d / 2);
      this.boxB(w * 0.45, 0.8, 0.02, M.glass, x - w * 0.12, 1.05, z + d / 2 + 0.02);
      // poignée & bande
      this.boxB(0.05, 0.6, 0.06, M.steel, x + w * 0.15, 1.15, z + d / 2 + 0.04);
      this.boxB(w, 0.08, d + 0.02, M.blue, x, h - 0.4, z);
      // pupitre CN
      const px = x + w / 2 - 0.35, pz = z + d / 2 + 0.12;
      this.boxB(0.55, 0.75, 0.14, M.blackish, px, 1.05, pz);
      const scr = new THREE.PlaneGeometry(0.42, 0.3);
      this.add(scr, broken ? M.screens[3] : M.screens[Math.floor(Math.random() * 3)], px, 1.55, pz + 0.072);
      this.boxB(0.07, 0.04, 0.04, M.red, px - 0.15, 1.2, pz + 0.08);
      // convoyeur à copeaux
      this.boxB(0.5, 0.9, d * 0.8, M.grey, x - w / 2 - 0.25, 0, z);
      this.boxB(0.6, 0.5, 0.5, M.blue, x - w / 2 - 0.3, 0, z + d / 2 + 0.1);
    }
    bench(x, z, rot) {
      const M = this.mats;
      const w = rot ? 0.9 : 2.4, d = rot ? 2.4 : 0.9;
      this.boxB(w, 0.08, d, M.wood, x, 0.86, z);
      this.boxB(w - 0.1, 0.06, d - 0.1, M.dark, x, 0.25, z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.boxB(0.06, 0.86, 0.06, M.dark, x + sx * (w / 2 - 0.08), 0, z + sz * (d / 2 - 0.08));
      // étaux d'établi
      const n = 2;
      for (let i = 0; i < n; i++) {
        const t = (i - 0.5) * 1.2;
        const vx = rot ? x : x + t, vz = rot ? z + t : z;
        this.boxB(0.2, 0.16, 0.25, M.blue, vx, 0.94, vz);
        this.boxB(0.22, 0.08, 0.04, M.dark, vx, 1.08, vz + (rot ? 0 : 0.08));
        this.cyl(0.012, 0.012, 0.3, M.steel, vx, 1.0, vz + (rot ? 0 : 0.2), 0, 0, Math.PI / 2, 6);
      }
      this.collider(x, z, w, d, 0.95, { vault: true });
      this.vaults.push({ x, z, axis: rot ? 'x' : 'z', half: 0.45 + 0.05 });
    }
    rack(x, z, rot, len) {
      const M = this.mats;
      const w = rot ? 1.0 : len, d = rot ? len : 1.0;
      for (let k = -1; k <= 1; k += 2) {
        for (let i = 0; i <= Math.round(len / 1.5); i++) {
          const t = -len / 2 + (i * len) / Math.round(len / 1.5);
          const px = rot ? x + k * 0.45 : x + t, pz = rot ? z + t : z + k * 0.45;
          this.boxB(0.08, 3.2, 0.08, M.orange, px, 0, pz);
        }
      }
      for (const h of [0.15, 1.0, 1.9, 2.8]) {
        this.boxB(w, 0.06, d, M.orange, x, h, z);
        // barres brutes
        for (let b = 0; b < 6; b++) {
          const off = -0.35 + b * 0.14;
          const r = 0.03 + Math.random() * 0.03;
          if (rot) this.cyl(r, r, len * 0.95, Math.random() < 0.5 ? M.steel : M.rust, x + off, h + 0.08 + r, z, Math.PI / 2, 0, 0, 8);
          else this.cyl(r, r, len * 0.95, Math.random() < 0.5 ? M.steel : M.rust, x, h + 0.08 + r, z + off, 0, 0, Math.PI / 2, 8);
        }
      }
      this.collider(x, z, w, d, 3.2);
    }

    /* objectif : poste d'usinage */
    machine(name, x, z, type) {
      const M = this.mats;
      let info, w, d, h, standOff = [];
      let sparkPos = new V3(x, 1.2, z);
      if (type === 'cnc_lathe' || type === 'cnc_mill') {
        w = type === 'cnc_lathe' ? 3.2 : 3.0; d = type === 'cnc_lathe' ? 1.9 : 2.2; h = type === 'cnc_mill' ? 2.6 : 2.3;
        this.cncBody(x, z, w, d, h, type === 'cnc_mill' ? M.grey : M.white, false);
        // broche visible derrière la vitre
        const sp = this.dyn(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 12), M.chrome, x - w * 0.12, 1.4, z + d / 2 - 0.25);
        if (type === 'cnc_lathe') sp.rotation.z = Math.PI / 2;
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.4, 0.03, 0.2), new THREE.MeshBasicMaterial({ color: 0x89b8ff }));
        lamp.position.set(x - w * 0.12, 1.9, z + d / 2 - 0.3);
        this.scene.add(lamp);
        info = { spinner: sp, axis: 'y' };
        sparkPos.set(x - w * 0.12, 1.3, z + d / 2 + 0.05);
        standOff = [[x - 0.7, z + d / 2 + 0.55], [x + 0.6, z + d / 2 + 0.55]];
        this.collider(x, z, w + 0.6, d + 0.1, h);
      } else if (type === 'lathe') {
        info = this.lathe(x, z, M.green);
        w = 2.9; d = 1.1; h = 1.4;
        sparkPos.set(x - 0.4, 1.2, z + 0.1);
        standOff = [[x - 0.4, z + 0.95], [x + 0.6, z + 0.95], [x, z - 0.95]];
        this.collider(x, z, w, d, h);
      } else if (type === 'mill') {
        info = this.mill(x, z, M.blue);
        w = 1.7; d = 1.5; h = 2.2;
        sparkPos.set(x, 1.3, z + 0.3);
        standOff = [[x, z + 1.15], [x - 1.2, z + 0.2], [x + 1.2, z + 0.2]];
        this.collider(x, z, w, d, h);
      } else if (type === 'cmm') {
        w = 2.4; d = 1.8; h = 2.3;
        this.boxB(2.2, 0.7, 1.6, M.grey, x, 0, z);
        this.boxB(2.2, 0.25, 1.6, M.granite, x, 0.7, z);
        for (const sx of [-1, 1]) this.boxB(0.15, 1.3, 0.25, M.white, x + sx * 0.95, 0.95, z - 0.2);
        this.boxB(2.1, 0.22, 0.28, M.white, x, 2.2, z - 0.2);
        this.boxB(0.3, 0.2, 0.4, M.grey, x - 0.3, 0.95, z + 0.1);
        const probe = this.dyn(new THREE.BoxGeometry(0.1, 0.8, 0.1), M.white, x, 1.75, z - 0.05);
        const ruby = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), new THREE.MeshStandardMaterial({ color: 0xff2030, emissive: 0xff0010, emissiveIntensity: 1.5 }));
        ruby.position.y = -0.44;
        probe.add(ruby);
        info = { probe, baseX: x };
        sparkPos.set(x, 1.1, z);
        // poste informatique
        this.boxB(1.0, 0.75, 0.6, M.grey, x + 1.9, 0, z + 0.4);
        this.add(new THREE.PlaneGeometry(0.5, 0.32), M.screens[1], x + 1.9, 1.05, z + 0.25, -0.15, 0, 0);
        this.boxB(0.52, 0.36, 0.04, M.blackish, x + 1.9, 0.88, z + 0.22);
        this.collider(x + 1.9, z + 0.4, 1.0, 0.6, 0.9);
        standOff = [[x, z + 1.35], [x - 1.5, z], [x + 0.9, z + 1.35]];
        this.collider(x, z, w, d, h);
      } else if (type === 'saw') {
        w = 2.4; d = 1.0; h = 1.4;
        this.boxB(1.4, 0.75, 0.7, M.orange, x, 0, z);
        this.boxB(1.5, 0.28, 0.3, M.orange, x, 1.05, z - 0.05);
        this.boxB(1.35, 0.03, 0.02, M.chrome, x, 1.02, z + 0.1);
        this.boxB(1.0, 0.06, 0.4, M.dark, x + 1.2, 0.75, z);
        for (let i = 0; i < 5; i++) this.cyl(0.03, 0.03, 0.4, M.steel, x + 0.8 + i * 0.2, 0.8, z, Math.PI / 2, 0, 0, 8);
        this.cyl(0.05, 0.05, 2.0, M.rust, x + 0.8, 0.9, z, 0, 0, Math.PI / 2, 10);
        const wheel = this.dyn(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 18), M.steel, x - 0.6, 1.1, z + 0.12);
        wheel.rotation.x = Math.PI / 2;
        info = { spinner: wheel, axis: 'y' };
        sparkPos.set(x, 0.95, z + 0.15);
        standOff = [[x - 0.3, z + 0.95], [x + 0.6, z + 0.95], [x, z - 0.95]];
        this.collider(x + 0.3, z, w + 0.6, d, h);
      } else if (type === 'weld') {
        w = 1.8; d = 1.1; h = 1.0;
        this.boxB(1.6, 0.06, 1.0, M.dark, x, 0.86, z);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.boxB(0.06, 0.86, 0.06, M.dark, x + sx * 0.7, 0, z + sz * 0.42);
        this.boxB(0.5, 0.65, 0.8, M.blue, x + 1.4, 0.1, z - 0.2);
        this.cyl(0.11, 0.11, 1.4, M.green, x + 1.45, 0.7, z + 0.45, 0, 0, 0, 12);
        this.cyl(0.11, 0.11, 1.4, M.dark, x + 1.75, 0.7, z + 0.45, 0, 0, 0, 12);
        // rideaux de soudure
        const cur = new THREE.PlaneGeometry(2.6, 2.0);
        this.add(cur, M.curtain, x - 0.6, 1.25, z - 1.4);
        const cur2 = new THREE.PlaneGeometry(2.2, 2.0);
        this.add(cur2, M.curtain, x - 2.1, 1.25, z - 0.3, 0, Math.PI / 2, 0);
        this.collider(x - 0.6, z - 1.4, 2.6, 0.15, 2.2);
        this.collider(x - 2.1, z - 0.3, 0.15, 2.2, 2.2);
        const piece = this.dyn(new THREE.BoxGeometry(0.5, 0.08, 0.3), M.rust, x, 0.93, z);
        info = { spinner: null, glow: piece };
        sparkPos.set(x, 0.98, z);
        standOff = [[x, z + 0.95], [x + 0.6, z + 0.95], [x - 1.15, z + 0.2]];
        this.collider(x + 0.3, z, w + 0.8, d, h);
      }

      // colonne lumineuse
      const topY = (type === 'cnc_lathe' || type === 'cnc_mill') ? h : type === 'cmm' ? 2.35 : type === 'mill' ? 2.25 : 1.5;
      const tx = (type === 'cnc_lathe' || type === 'cnc_mill') ? x + w / 2 - 0.2 : x + 0.5;
      const tz = (type === 'cnc_lathe' || type === 'cnc_mill') ? z + d / 2 - 0.2 : z - 0.2;
      this.cyl(0.02, 0.02, 0.3, M.dark, tx, topY + 0.15, tz, 0, 0, 0, 6);
      const leds = {};
      ['g', 'o', 'r'].forEach((k, i) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 14), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: M.leds[k], emissiveIntensity: 0.05, roughness: 0.3, transparent: true, opacity: 0.95 }));
        m.position.set(tx, topY + 0.35 + i * 0.105, tz);
        this.scene.add(m);
        leds[k] = m;
      });
      const capm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 14), M.blackish);
      capm.position.set(tx, topY + 0.35 + 3 * 0.105 - 0.035, tz);
      this.scene.add(capm);

      // lampe de travail
      let lamp = null;
      if (this.quality !== 'low') {
        lamp = new THREE.PointLight(0xffc27a, 1.2, 7, 2);
        lamp.position.set(sparkPos.x, sparkPos.y + 1.0, sparkPos.z + 0.4);
        this.scene.add(lamp);
      }
      // (pas de vraie lumière : le halo vient du bloom, pour garder peu de sources)
      const ledLight = { color: new THREE.Color(), intensity: 0 };

      const mObj = {
        id: this.machines.length, name, type, x, z, w, d,
        minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
        progress: 0, done: false, regress: false, workers: new Set(),
        info, leds, lamp, ledLight, sparkPos, standOff, blink: 0, sound: null, lastWork: 0, noiseT: 0
      };
      this.machines.push(mObj);
    }

    /* panneau d'outils qui tombe : passage entre deux murs */
    palletSpot(cx, cz, rot, lenL, lenR) {
      const M = this.mats;
      const gap = 1.9, half = gap / 2;
      // murs : armoires/rayonnages
      const wallBlock = (lx, len) => {
        const [x, z] = this.L(cx, cz, rot, lx, 0);
        const w = rot ? 0.8 : len, d = rot ? len : 0.8;
        const kind = Math.random();
        if (kind < 0.5) {
          // pile de caisses
          this.boxB(w, 1.1, d, M.palletWood, x, 0, z);
          this.boxB(w * 0.96, 1.05, d * 0.96, M.cardboard, x, 1.1, z);
          this.boxB(w * 0.8, 0.12, d * 0.8, M.palletWood, x, 2.15, z);
        } else {
          // armoire d'atelier
          this.boxB(w, 2.1, d, M.blue, x, 0, z);
          this.boxB(w + 0.02, 0.06, d + 0.02, M.dark, x, 2.1, z);
          this.boxB(w + 0.02, 0.1, d + 0.02, M.dark, x, 0, z);
        }
        this.LC(cx, cz, rot, lx, 0, len, 0.8, 2.2);
      };
      wallBlock(-half - lenL / 2, lenL);
      wallBlock(half + lenR / 2, lenR);

      // le panneau, pivot en bas, côté droit
      const pivot = new THREE.Group();
      const [px, pz] = this.L(cx, cz, rot, half - 0.02, 0);
      pivot.position.set(px, 0, pz);
      pivot.rotation.y = rot ? Math.PI / 2 : 0;
      this.scene.add(pivot);
      const board = new THREE.Group();
      pivot.add(board);
      const pb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.15, 1.0), M.grey);
      pb.position.set(-0.03, 1.07, 0);
      pb.castShadow = pb.receiveShadow = true;
      board.add(pb);
      // cadre
      const fr = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 0.06), M.dark);
      fr.position.set(-0.03, 1.07, 0.5); board.add(fr);
      const fr2 = fr.clone(); fr2.position.z = -0.5; board.add(fr2);
      // outils accrochés (clés, marteaux)
      for (let i = 0; i < 7; i++) {
        const tool = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22 + Math.random() * 0.2, 0.05), Math.random() < 0.3 ? M.red : M.steel);
        tool.position.set(-0.08, 0.35 + Math.random() * 1.6, -0.35 + Math.random() * 0.7);
        tool.rotation.x = (Math.random() - 0.5) * 0.6;
        tool.castShadow = true;
        board.add(tool);
      }
      board.rotation.z = 0.06;
      const col = this.LC(cx, cz, rot, 0, 0, gap + 0.1, 0.9, 1.0, { active: false, vault: true, pallet: true });
      const p = {
        id: this.pallets.length, x: cx, z: cz, rot, state: 'up', pivot, board, col, anim: 0,
        axis: rot ? 'x' : 'z'
      };
      col.palletId = p.id;
      this.pallets.push(p);
    }

    /* passage avec établi bas à enjamber */
    vaultSpot(cx, cz, rot) {
      const M = this.mats;
      const len = 1.8;
      // murs hauts de part et d'autre : rayonnages à barres
      for (const s of [-1, 1]) {
        const lx = s * (len / 2 + 1.25);
        const [x, z] = this.L(cx, cz, rot, lx, 0);
        const w = rot ? 0.8 : 2.5, d = rot ? 2.5 : 0.8;
        this.boxB(w, 2.4, d, M.sheet, x, 0, z);
        this.boxB(w + 0.04, 0.15, d + 0.04, M.yellow, x, 2.4, z);
        this.boxB(w + 0.02, 0.4, d + 0.02, M.hazard, x, 0, z);
        this.LC(cx, cz, rot, lx, 0, 2.5, 0.8, 2.5);
      }
      // muret = établi bas renforcé
      const w = rot ? 0.8 : len, d = rot ? len : 0.8;
      this.boxB(w, 0.9, d, M.green, cx, 0, cz);
      this.boxB(w + 0.04, 0.07, d + 0.04, M.wood, cx, 0.9, cz);
      this.LC(cx, cz, rot, 0, 0, len, 0.8, 0.95, { vault: true });
      this.vaults.push({ x: cx, z: cz, axis: rot ? 'x' : 'z', half: 0.45 });
    }

    /* étau de bridage géant */
    clampStation(x, z) {
      const M = this.mats;
      this.boxB(2.4, 0.18, 1.4, M.rust, x, 0, z);
      this.boxB(2.2, 0.06, 0.3, M.hazard, x, 0.18, z + 0.6);
      // mâchoire fixe
      this.boxB(0.35, 1.7, 1.2, M.red, x - 0.75, 0.18, z);
      this.boxB(0.05, 1.5, 1.0, M.dark, x - 0.555, 0.28, z);
      // vis + volant
      this.cyl(0.08, 0.08, 2.6, M.steel, x + 0.2, 1.1, z, 0, 0, Math.PI / 2, 12);
      this.boxB(0.3, 1.4, 0.3, M.red, x + 1.3, 0.18, z);
      // chaînes pendantes
      for (let i = 0; i < 3; i++) {
        for (let k = 0; k < 10; k++) this.add(new THREE.TorusGeometry(0.035, 0.009, 5, 8), M.steel, x - 0.75 + (i - 1) * 0.35, 3.8 - k * 0.07, z - 0.65, 0, k % 2 ? Math.PI / 2 : 0, 0);
      }
      // taches
      const bd = new THREE.PlaneGeometry(2.2, 2.2);
      bd.rotateX(-Math.PI / 2);
      this.add(bd, M.bloodDecal, x, 0.012, z + 0.3, 0, Math.random() * 3, 0);
      // mâchoire mobile (dynamique)
      const jaw = new THREE.Group();
      jaw.position.set(x + 0.9, 0.18, z);
      this.scene.add(jaw);
      const jm = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.7, 1.2), M.red);
      jm.position.y = 0.85; jm.castShadow = jm.receiveShadow = true; jaw.add(jm);
      const jp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.5, 1.0), M.dark);
      jp.position.set(-0.19, 0.95, 0); jaw.add(jp);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 8, 20), M.dark);
      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(1.6 - 0.9 + 0.1, 0.92, 0);
      const wheelG = new THREE.Group();
      wheelG.position.set(x + 1.6, 1.1, z);
      const wm = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 8, 20), M.dark);
      wm.rotation.y = Math.PI / 2;
      wheelG.add(wm);
      for (let i = 0; i < 3; i++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.7, 0.03), M.dark);
        sp.rotation.x = (i / 3) * Math.PI;
        wheelG.add(sp);
      }
      this.scene.add(wheelG);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff1500, emissiveIntensity: 0.4 }));
      lamp.position.set(x - 0.75, 2.0, z);
      this.scene.add(lamp);
      this.collider(x - 0.75, z, 0.4, 1.3, 1.9);
      this.collider(x + 1.3, z, 0.4, 0.4, 1.6);
      this.clamps.push({ id: this.clamps.length, x: x + 0.05, z, jaw, wheel: wheelG, lamp, occupant: null, jawX: x + 0.9, broken: false });
    }

    locker(x, z, ry) {
      const M = this.mats;
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = ry;
      this.scene.add(g);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.0, 0.5), M.grey);
      body.position.y = 1.0;
      body.castShadow = body.receiveShadow = true;
      g.add(body);
      const doorPivot = new THREE.Group();
      doorPivot.position.set(-0.29, 0, 0.26);
      g.add(doorPivot);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.92, 0.03), M.grey);
      door.position.set(0.29, 1.0, 0);
      door.castShadow = true;
      doorPivot.add(door);
      for (let i = 0; i < 5; i++) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.01), M.blackish);
        slot.position.set(0.29, 1.65 - i * 0.05, 0.017);
        doorPivot.add(slot);
      }
      // front = direction locale +z
      const fx = x + Math.sin(ry) * 0.75, fz = z + Math.cos(ry) * 0.75;
      const c = Math.abs(Math.sin(ry)) > 0.5;
      this.collider(x, z, c ? 0.5 : 0.6, c ? 0.6 : 0.5, 2.0);
      this.lockers.push({ id: this.lockers.length, x, z, fx, fz, ry, doorPivot, occupant: null, open: 0, target: 0 });
    }

    /* porte sectionnelle : x centre, zWall, sens extérieur (-1 nord, +1 sud), xBoîtier */
    door(x, zWall, outward, boxX) {
      const M = this.mats;
      // cadre rayé
      for (const s of [-1, 1]) this.boxB(0.3, 4.6, 0.5, M.hazard, x + s * 2.15, 0, zWall);
      this.boxB(4.6, 0.3, 0.5, M.hazard, x, 4.5, zWall);
      // rideau métallique
      const panel = new THREE.Group();
      panel.position.set(x, 0, zWall);
      this.scene.add(panel);
      for (let i = 0; i < 9; i++) {
        const sl = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.48, 0.08), M.grey);
        sl.position.y = 0.25 + i * 0.5;
        sl.castShadow = sl.receiveShadow = true;
        panel.add(sl);
        const rib = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.04, 0.1), M.dark);
        rib.position.y = i * 0.5 + 0.02;
        panel.add(rib);
      }
      // boîtier de commande
      const bz = zWall - outward * 0.35;
      this.boxB(0.6, 0.9, 0.3, M.grey, boxX, 1.0, bz);
      this.boxB(0.08, 1.0, 0.08, M.dark, boxX, 0, bz);
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 14), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff1010, emissiveIntensity: 0.15 }));
      btn.rotation.x = Math.PI / 2;
      btn.position.set(boxX, 1.55, bz - outward * 0.17);
      this.scene.add(btn);
      const lights = [];
      for (let i = 0; i < 3; i++) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xff2010, emissiveIntensity: 0.1 }));
        l.position.set(boxX - 0.18 + i * 0.18, 1.78, bz - outward * 0.16);
        this.scene.add(l);
        lights.push(l);
      }
      // gyrophare au-dessus de la porte
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), new THREE.MeshStandardMaterial({ color: 0x331100, emissive: 0xff5500, emissiveIntensity: 0.1 }));
      beacon.position.set(x + 2.6, 4.9, zWall - outward * 0.3);
      this.scene.add(beacon);
      const bl = new THREE.SpotLight(0xff5a10, 0, 18, 0.5, 0.5, 1.5);
      bl.position.copy(beacon.position);
      this.scene.add(bl); this.scene.add(bl.target);
      // extérieur : lueur lunaire
      const out = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), new THREE.MeshBasicMaterial({ color: 0x2c3e66, fog: false }));
      out.position.set(x, 3, zWall + outward * 4.8);
      out.rotation.y = outward > 0 ? Math.PI : 0;
      this.scene.add(out);
      const outLight = { intensity: 0 };
      const col = this.collider(x, zWall, 4.2, 0.4, 4.5, { door: true });
      this.doors.push({ id: this.doors.length, x, z: zWall, outward, boxX, boxZ: bz, panel, btn, lights, beacon, beaconLight: bl, outLight, col, progress: 0, open: false, powered: false, openT: 0 });
    }

    /* ---------- décor ---------- */
    decor() {
      const M = this.mats;
      const sign = (mat, x, y, z, ry, w, h) => {
        const g = new THREE.PlaneGeometry(w || 0.6, h || 0.75);
        this.add(g, mat, x, y, z, 0, ry, 0);
      };
      sign(M.signAtelier, -6, 4.2, -19.97, 0, 5.2, 1.3);
      sign(M.signGlasses, -12, 2.3, -19.97, 0);
      sign(M.signDanger, 4, 2.3, -19.97, 0);
      sign(M.signGloves, -29.97, 2.3, -8, Math.PI / 2);
      sign(M.signGlasses, 29.97, 2.3, -4, -Math.PI / 2);
      sign(M.signDanger, 0, 2.3, 19.97, Math.PI);
      sign(M.graffiti, -29.96, 3.2, 3, Math.PI / 2, 6, 1.5);
      sign(M.graffiti2, 6, 3.0, 19.96, Math.PI, 3, 1.5);
      sign(M.graffiti2, 29.96, 2.8, -1, -Math.PI / 2, 2.6, 1.3);

      // fûts d'huile
      const barrel = (x, z, mat) => {
        this.cyl(0.29, 0.29, 0.88, mat, x, 0.44, z, 0, 0, 0, 16);
        this.add(new THREE.TorusGeometry(0.29, 0.015, 6, 20), M.dark, x, 0.3, z, Math.PI / 2, 0, 0);
        this.add(new THREE.TorusGeometry(0.29, 0.015, 6, 20), M.dark, x, 0.6, z, Math.PI / 2, 0, 0);
        this.collider(x, z, 0.6, 0.6, 0.9);
      };
      barrel(-28.8, -18.6, M.blue); barrel(-28.1, -18.7, M.red); barrel(-28.5, -17.9, M.blue);
      barrel(28.6, 3.6, M.red); barrel(-9.5, 18.8, M.green); barrel(14.3, -18.8, M.blue);
      // bacs à copeaux
      const chipBin = (x, z) => {
        this.boxB(1.1, 0.75, 0.8, M.dark, x, 0.08, z);
        this.boxB(1.0, 0.08, 0.7, M.chips, x, 0.78, z);
        for (const sx of [-1, 1]) this.boxB(0.08, 0.08, 0.6, M.rubber, x + sx * 0.4, 0, z);
        this.collider(x, z, 1.1, 0.8, 0.9);
      };
      chipBin(-10, -3); chipBin(6, -3); chipBin(15.5, 1); chipBin(-16.5, -8.2);
      // extincteurs
      for (const [x, z, ry] of [[-29.8, -12, Math.PI / 2], [29.8, 8, -Math.PI / 2], [-10, -19.8, 0], [10, 19.8, Math.PI]]) {
        this.cyl(0.09, 0.09, 0.55, M.red, x, 1.0, z, 0, 0, 0, 12);
        this.boxB(0.3, 0.3, 0.02, M.red, x - Math.cos(ry) * 0, 1.5, z, ry);
      }
      // armoires électriques le long du mur nord
      for (const x of [-26, 15, 18.5]) {
        this.boxB(0.8, 2.0, 0.4, M.grey, x, 0, -19.75);
        this.box(0.3, 0.2, 0.01, M.hazard, x, 1.6, -19.54);
        this.collider(x, -19.75, 0.8, 0.4, 2);
      }
      // tuyauteries
      this.cyl(0.08, 0.08, 60, M.blue, 0, 5.8, -19.8, 0, 0, Math.PI / 2, 10);
      this.cyl(0.05, 0.05, 60, M.yellow, 0, 5.5, -19.8, 0, 0, Math.PI / 2, 8);
      this.cyl(0.08, 0.08, 40, M.green, -29.8, 5.8, 0, Math.PI / 2, 0, 0, 10);
      // chemins de câbles
      this.box(60, 0.08, 0.4, M.steel, 0, 6.2, -6);
      this.box(60, 0.08, 0.4, M.steel, 0, 6.2, 8);
      // crochet de pont roulant suspendu
      for (let k = 0; k < 40; k++) this.add(new THREE.TorusGeometry(0.06, 0.016, 5, 8), M.dark, -6, 6.4 - k * 0.1, 3, 0, k % 2 ? Math.PI / 2 : 0, 0);
      this.add(new THREE.TorusGeometry(0.22, 0.06, 8, 16, Math.PI * 1.4), M.yellow, -6, 2.25, 3, 0, 0, Math.PI * 0.8);
      // palettes et cartons
      const pallet = (x, z, n) => {
        for (let i = 0; i < n; i++) this.boxB(1.2, 0.14, 0.8, M.palletWood, x, i * 0.15, z);
        this.collider(x, z, 1.2, 0.8, n * 0.15);
      };
      pallet(-27.5, 4.5, 4); pallet(27.2, -4, 6); pallet(-1.5, 18.6, 3);
      this.boxB(0.9, 0.7, 0.7, M.cardboard, -27.5, 0.6, 4.5);
      this.boxB(0.6, 0.5, 0.5, M.cardboard, 27.2, 0.9, -4);
      // fagots de barres au sol
      for (let i = 0; i < 9; i++) this.cyl(0.04, 0.04, 3, i % 3 ? M.steel : M.rust, -27.5 + (i % 3) * 0.09, 0.05 + Math.floor(i / 3) * 0.08, -9.5, Math.PI / 2, 0, 0, 8);
      this.collider(-27.4, -9.5, 0.4, 3, 0.3);
      // métrologie : marbre, armoire à instruments
      this.boxB(2.0, 0.85, 1.2, M.dark, -27.5, 0, 18.4);
      this.boxB(2.1, 0.15, 1.3, M.granite, -27.5, 0.85, 18.4);
      this.collider(-27.5, 18.4, 2.1, 1.3, 1.0);
      this.boxB(1.5, 1.9, 0.5, M.white, -29.6 + 0.3, 0, 12.2, Math.PI / 2);
      this.collider(-29.45, 12.2, 0.5, 1.5, 1.9);
      // quelques instruments (pieds à coulisse, comparateurs) sur le marbre
      for (let i = 0; i < 4; i++) this.boxB(0.25, 0.015, 0.05, M.chrome, -28.2 + i * 0.4, 1.0, 18.2 + (i % 2) * 0.2, i * 0.3);
      this.cyl(0.05, 0.05, 0.02, M.chrome, -26.9, 1.01, 18.7, Math.PI / 2, 0, 0, 16);
      // plieuse dans l'atelier soudure
      this.boxB(3.0, 1.0, 0.9, M.blue, 26.5, 0, -19.2);
      this.boxB(3.0, 1.2, 0.5, M.blue, 26.5, 1.0, -19.4);
      this.boxB(3.0, 0.12, 0.08, M.chrome, 26.5, 0.95, -18.7);
      this.collider(26.5, -19.2, 3.0, 1.0, 2.2);
      // taches de sang et traînées
      const bl = (x, z, s) => {
        const g = new THREE.PlaneGeometry(s, s);
        g.rotateX(-Math.PI / 2);
        this.add(g, M.bloodDecal, x, 0.011, z, 0, Math.random() * 6, 0);
      };
      bl(-14, -3.8, 1.5); bl(4.4, 2.6, 1.0); bl(-18, -18, 1.8); bl(12, 15, 1.2); bl(-25, 12, 1.0); bl(22, -12, 1.4);
      for (let i = 0; i < 8; i++) bl(-6 + i * 0.6, 12 + Math.sin(i) * 0.4, 0.5);
      this.horrorDecor();
    }

    /* ---------- sang, inscriptions, corps emballés ---------- */
    horrorDecor() {
      const M = this.mats;
      const wallDecal = (mat, x, y, z, ry, w, h) => this.add(new THREE.PlaneGeometry(w, h), mat, x, y, z, 0, ry, 0);
      const N = -19.96, S = 19.96, Wx = -29.96, Ex = 29.96;
      // inscriptions
      wallDecal(M.write1, -24, 2.4, S, Math.PI, 4.2, 1.05);
      wallDecal(M.write2, Ex, 2.6, 12, -Math.PI / 2, 4, 1);
      wallDecal(M.write3, 10, 2.7, N, 0, 4.4, 1.1);
      wallDecal(M.write2, -20.9, 1.7, 17.5, -Math.PI / 2, 2.4, 0.6); // sur la vitre de la métrologie
      // coulures et giclées sur les murs
      [[-12, N, 0], [3, N, 0], [16, N, 0], [-16, S, Math.PI], [8, S, Math.PI], [24, S, Math.PI]].forEach(([x, z, ry]) => wallDecal(M.drips, x, 1.6 + Math.random() * 0.8, z, ry, 1.8, 1.8));
      [[-6, Wx, Math.PI / 2], [10, Wx, Math.PI / 2], [-12, Ex, -Math.PI / 2], [4, Ex, -Math.PI / 2]].forEach(([z, x, ry]) => wallDecal(M.drips, x, 1.8 + Math.random() * 0.6, z, ry, 1.8, 1.8));
      // empreintes de mains qui glissent vers le sol
      const hands = (x, z, ry, n) => { for (let i = 0; i < n; i++) wallDecal(M.hand, x + (ry === 0 || ry === Math.PI ? i * 0.35 : 0), 1.5 - i * 0.22, z + (ry === 0 || ry === Math.PI ? 0 : i * 0.35), ry, 0.32, 0.32); };
      hands(-2, N, 0, 4); hands(20.5, S, Math.PI, 3); hands(Wx, 14, Math.PI / 2, 4); hands(Ex, -10, -Math.PI / 2, 3);
      hands(-20.94, 11, -Math.PI / 2, 3); // vitre
      // sang sur les poteaux
      for (const [x, z] of [[-10, -10], [10, 5], [0, -10], [-20, 5]]) wallDecal(M.drips, x, 1.7, z + 0.26, 0, 0.5, 1.2);
      // grandes flaques et traînées au sol
      const floor = (x, z, s, rot) => { const g = new THREE.PlaneGeometry(s, s); g.rotateX(-Math.PI / 2); this.add(g, M.splat, x, 0.013, z, 0, rot == null ? Math.random() * 6 : rot, 0); };
      floor(-14, -2.8, 2.2); floor(4, -2.6, 1.6); floor(-8, -14.2, 1.8); floor(12, -15, 2.0); floor(-26, 13, 1.6);
      floor(22, 9, 1.8); floor(-18, -16, 2.4); floor(8, 12, 1.4); floor(-3, 4, 1.5); floor(16, -2, 1.7);
      // traînée : un corps a été traîné vers la soudure
      for (let i = 0; i < 14; i++) floor(14 + i * 0.75, -8 - i * 0.3, 0.7, -0.4);
      for (let i = 0; i < 10; i++) floor(-22 + i * 0.6, 16 - i * 0.55, 0.6, 0.8);
      // blouses déchirées et lunettes abandonnées
      for (const [x, z, rot] of [[-9, 7, 0.4], [18, -12, 2], [-27, -1, 1.2]]) {
        const g = new THREE.PlaneGeometry(0.7, 1.0); g.rotateX(-Math.PI / 2);
        this.add(g, M.white, x, 0.02, z, 0, rot, 0);
        floor(x + 0.2, z + 0.1, 0.8);
      }
      // corps emballés dans du plastique, suspendus aux chaînes du pont roulant
      this.cocoons = [];
      const cocoon = (x, z, topY, len) => {
        const pivot = new THREE.Group();
        pivot.position.set(x, topY, z);
        this.scene.add(pivot);
        const nLinks = Math.round((topY - 2.75 - len) / 0.1);
        for (let k = 0; k < nLinks; k++) {
          const l = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 5, 8), M.dark);
          l.position.y = -k * 0.1; l.rotation.y = k % 2 ? Math.PI / 2 : 0;
          pivot.add(l);
        }
        const hook = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 12, Math.PI * 1.4), M.rust);
        hook.position.y = -nLinks * 0.1; hook.rotation.z = Math.PI * 0.8;
        pivot.add(hook);
        // silhouette humaine pendue par les pieds (tête en bas), emballée dans une bâche
        const k = len / 1.72;
        const prof = [[0, 0], [0.11, 0.03], [0.14, 0.13], [0.12, 0.25], [0.085, 0.31], [0.2, 0.4], [0.23, 0.55], [0.2, 0.85], [0.18, 1.05], [0.16, 1.15], [0.12, 1.45], [0.085, 1.66], [0.0, 1.72]]
          .map(([r, y]) => new THREE.Vector2(r * (0.9 + Math.random() * 0.15), y * k));
        const bodyG = new THREE.LatheGeometry(prof, 14);
        bodyG.scale(1, 1, 0.68);
        bodyG.computeVertexNormals();
        const body = new THREE.Mesh(bodyG, M.plastic);
        body.position.y = -nLinks * 0.1 - len - 0.05;
        body.castShadow = true;
        pivot.add(body);
        // bras qui pendent sous la bâche
        for (const s of [-1, 1]) {
          const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.55 * k, 6), M.plastic);
          arm.position.set(s * 0.21, body.position.y + 0.2 * k, 0);
          arm.rotation.z = s * 0.08;
          pivot.add(arm);
        }
        // flaque dessous
        const g = new THREE.PlaneGeometry(1.4, 1.4); g.rotateX(-Math.PI / 2);
        this.add(g, M.splat, x, 0.014, z, 0, Math.random() * 6, 0);
        this.cocoons.push({ pivot, x, z, bottom: topY - nLinks * 0.1 - len - 0.25, ph: Math.random() * 6 });
      };
      cocoon(-6, -12, 7.0, 1.7);
      cocoon(-6, -5.5, 7.0, 1.6);
      cocoon(-6, 10.5, 7.0, 1.75);
      cocoon(15, 8, 8.4, 1.6);
      cocoon(-21, -6, 8.4, 1.7);
      cocoon(21, 15, 8.4, 1.65);
    }

    /* ================= grille ================= */
    buildGrid() {
      const R = 0.36;
      for (let iz = 0; iz < NZ; iz++) {
        for (let ix = 0; ix < NX; ix++) {
          const x = MINX + (ix + 0.5) * CELL, z = MINZ + (iz + 0.5) * CELL;
          let f = 0;
          // hors limites extérieures
          const inHall = x > -30 && x < 30 && z > -20 && z < 20;
          const inDoorA = x > -20 && x < -16 && z <= -20 && z > -25;
          const inDoorB = x > 16 && x < 20 && z >= 20 && z < 25;
          if (!inHall && !inDoorA && !inDoorB) f |= F_BLOCK | F_LOS;
          for (const c of this.colliders) {
            // les obstacles bas à enjamber ne sont presque pas gonflés : on peut viser un étudiant collé contre
            const r = c.vault && !c.pallet ? 0.08 : R;
            if (x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r) {
              if (c.door) { this.doorCell[iz * NX + ix] = this.doors.findIndex((d) => d.col === c); f |= F_DOOR; continue; }
              if (c.pallet) { this.palletCell[iz * NX + ix] = c.palletId; continue; }
              if (c.vault) { f |= F_VAULT; this.vaultCell[iz * NX + ix] = this.colliders.indexOf(c); } else f |= F_BLOCK;
            }
            if (c.los && x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) f |= F_LOS;
          }
          if (f & F_BLOCK) f &= ~F_VAULT;
          this.flags[iz * NX + ix] = f;
        }
      }
    }
    cellOf(x, z) {
      const ix = Math.floor((x - MINX) / CELL), iz = Math.floor((z - MINZ) / CELL);
      return [TZ.clamp(ix, 0, NX - 1), TZ.clamp(iz, 0, NZ - 1)];
    }
    cellCenter(ix, iz) {
      return [MINX + (ix + 0.5) * CELL, MINZ + (iz + 0.5) * CELL];
    }
    /* coût de traversée : Infinity = bloqué */
    cost(i, who) {
      const f = this.flags[i];
      if (f & F_BLOCK) return Infinity;
      if (f & F_DOOR) {
        const d = this.doors[this.doorCell[i]];
        if (!d || !d.open) return Infinity;
      }
      const p = this.palletCell[i];
      if (p >= 0 && this.pallets[p].state === 'down') return who === 'k' ? 12 : 5;
      if (f & F_VAULT) {
        // l'Opérateur enjambe lentement ; un passage bloqué (trop utilisé) est fermé aux étudiants
        if (who === 'k') return 14;
        const c = this.colliders[this.vaultCell[i]];
        return c && c.blockedUntil > this.now ? Infinity : 4;
      }
      return 1;
    }
    walkable(x, z, who) {
      const [ix, iz] = this.cellOf(x, z);
      return this.cost(iz * NX + ix, who) === 1;
    }

    /* A* sur la grille, 8-voisins */
    findPath(sx, sz, tx, tz, who) {
      const [six, siz] = this.cellOf(sx, sz);
      let [tix, tiz] = this.cellOf(tx, tz);
      let start = siz * NX + six, goal = tiz * NX + tix;
      if (this.cost(goal, who) === Infinity) {
        // cible bloquée : cellule libre la plus proche
        let best = -1, bd = 1e9;
        for (let r = 1; r < 6 && best < 0; r++) {
          for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
            const ix = tix + dx, iz = tiz + dz;
            if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) continue;
            const i = iz * NX + ix;
            if (this.cost(i, who) === 1) {
              const d = dx * dx + dz * dz;
              if (d < bd) { bd = d; best = i; }
            }
          }
        }
        if (best < 0) return null;
        goal = best; tix = goal % NX; tiz = (goal / NX) | 0;
      }
      if (this.cost(start, who) === Infinity) {
        // départ dans un obstacle (bord) : on cherche une cellule voisine libre
        for (let k = 0; k < 8; k++) {
          const ix = six + [1, -1, 0, 0, 1, 1, -1, -1][k], iz = siz + [0, 0, 1, -1, 1, -1, 1, -1][k];
          if (ix >= 0 && iz >= 0 && ix < NX && iz < NZ && this.cost(iz * NX + ix, who) < Infinity) { start = iz * NX + ix; break; }
        }
      }
      const N = NX * NZ;
      if (!this._g) { this._g = new Float32Array(N); this._from = new Int32Array(N); this._stamp = new Int32Array(N); this._closed = new Int32Array(N); this._run = 0; }
      const g = this._g, from = this._from, stamp = this._stamp, closed = this._closed;
      const run = ++this._run;
      const heap = [];
      const h = (i) => {
        const dx = Math.abs((i % NX) - tix), dz = Math.abs(((i / NX) | 0) - tiz);
        return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
      };
      const push = (i, f) => {
        heap.push([f, i]);
        let k = heap.length - 1;
        while (k > 0) {
          const p = (k - 1) >> 1;
          if (heap[p][0] <= heap[k][0]) break;
          [heap[p], heap[k]] = [heap[k], heap[p]];
          k = p;
        }
      };
      const pop = () => {
        const top = heap[0], last = heap.pop();
        if (heap.length) {
          heap[0] = last;
          let k = 0;
          for (;;) {
            const l = 2 * k + 1, r = l + 1;
            let m = k;
            if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
            if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
            if (m === k) break;
            [heap[m], heap[k]] = [heap[k], heap[m]];
            k = m;
          }
        }
        return top;
      };
      stamp[start] = run; g[start] = 0; from[start] = -1;
      push(start, h(start));
      let found = false, iter = 0;
      const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];
      while (heap.length && iter++ < 20000) {
        const [, cur] = pop();
        if (closed[cur] === run) continue;
        closed[cur] = run;
        if (cur === goal) { found = true; break; }
        const cx = cur % NX, cz = (cur / NX) | 0;
        for (let k = 0; k < 8; k++) {
          const nx = cx + DX[k], nz = cz + DZ[k];
          if (nx < 0 || nz < 0 || nx >= NX || nz >= NZ) continue;
          const ni = nz * NX + nx;
          const c = this.cost(ni, who);
          if (c === Infinity) continue;
          if (k >= 4) {
            // pas de coupe de coin
            if (this.cost(cz * NX + nx, who) === Infinity || this.cost(nz * NX + cx, who) === Infinity) continue;
          }
          const ng = g[cur] + c * (k >= 4 ? 1.414 : 1);
          if (stamp[ni] !== run || ng < g[ni]) {
            stamp[ni] = run; g[ni] = ng; from[ni] = cur;
            push(ni, ng + h(ni));
          }
        }
      }
      if (!found) return null;
      const cells = [];
      for (let c = goal; c !== -1; c = from[c]) cells.push(c);
      cells.reverse();
      // lissage : on garde les cellules spéciales
      const pts = cells.map((c) => {
        const [x, z] = this.cellCenter(c % NX, (c / NX) | 0);
        return { x, z, special: this.cost(c, who) > 1, cell: c };
      });
      const out = [];
      let i = 0;
      while (i < pts.length - 1) {
        let j = pts.length - 1;
        if (pts[i].special) { out.push(pts[i]); i++; continue; }
        while (j > i + 1 && !this.clearLine(pts[i].x, pts[i].z, pts[j].x, pts[j].z, who)) j--;
        out.push(pts[j]);
        i = j;
      }
      return out;
    }
    clearLine(ax, az, bx, bz, who) {
      const d = Math.hypot(bx - ax, bz - az);
      const n = Math.ceil(d / 0.2);
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const [ix, iz] = this.cellOf(ax + (bx - ax) * t, az + (bz - az) * t);
        if (this.cost(iz * NX + ix, who) !== 1) return false;
      }
      return true;
    }
    /* ligne de vue (yeux) */
    los(ax, az, bx, bz) {
      const d = Math.hypot(bx - ax, bz - az);
      const n = Math.ceil(d / 0.25);
      for (let k = 1; k < n; k++) {
        const t = k / n;
        const [ix, iz] = this.cellOf(ax + (bx - ax) * t, az + (bz - az) * t);
        const i = iz * NX + ix;
        if (this.flags[i] & F_LOS) return false;
        if ((this.flags[i] & F_DOOR) && !this.doors[this.doorCell[i]].open) return false;
      }
      return true;
    }
    /* distance libre le long d'un rayon (pour la caméra) */
    rayFree(ax, az, dx, dz, maxD) {
      for (let s = 0.1; s <= maxD; s += 0.1) {
        const [ix, iz] = this.cellOf(ax + dx * s, az + dz * s);
        const i = iz * NX + ix;
        if (this.flags[i] & F_LOS) return Math.max(0.3, s - 0.35);
      }
      return maxD;
    }
    /* collision cercle / AABB : renvoie la position corrigée */
    collide(e, r, who) {
      for (let pass = 0; pass < 2; pass++) {
        for (const c of this.colliders) {
          if (!c.active) continue;
          if (c.door && this.doors.find((d) => d.col === c).open) continue;
          if (c.ignore && c.ignore === e) continue;
          const px = TZ.clamp(e.x, c.minX, c.maxX), pz = TZ.clamp(e.z, c.minZ, c.maxZ);
          const dx = e.x - px, dz = e.z - pz;
          const d2 = dx * dx + dz * dz;
          if (d2 < r * r) {
            if (d2 > 1e-8) {
              const d = Math.sqrt(d2);
              e.x = px + (dx / d) * r;
              e.z = pz + (dz / d) * r;
            } else {
              // centre dans la boîte : sortie par le côté le plus proche
              const l = e.x - c.minX, rr = c.maxX - e.x, t = e.z - c.minZ, b = c.maxZ - e.z;
              const m = Math.min(l, rr, t, b);
              if (m === l) e.x = c.minX - r; else if (m === rr) e.x = c.maxX + r;
              else if (m === t) e.z = c.minZ - r; else e.z = c.maxZ + r;
            }
          }
        }
      }
    }
    /* point aléatoire marchable */
    randomPoint(who) {
      for (let k = 0; k < 200; k++) {
        const x = TZ.rand(-28, 28), z = TZ.rand(-18, 18);
        if (this.walkable(x, z, who || 's')) return { x, z };
      }
      return { x: 0, z: 0 };
    }

    /* animation du décor */
    update(dt, t) {
      if (this.cocoons) for (const c of this.cocoons) {
        c.pivot.rotation.z = Math.sin(t * 0.6 + c.ph) * 0.05;
        c.pivot.rotation.x = Math.sin(t * 0.45 + c.ph * 2) * 0.035;
        c.pivot.rotation.y = Math.sin(t * 0.2 + c.ph) * 0.4;
      }
      for (const f of this.fixtures) {
        f.t += dt;
        let k = 1;
        if (f.mode === 'flicker') {
          const n = Math.sin(f.t * 23) * Math.sin(f.t * 7.3) + Math.sin(f.t * 1.3);
          k = n > 0.6 ? 0.05 : n > 0.2 ? 0.6 : 1;
          if (Math.random() < 0.02) k = 0;
        } else if (Math.random() < 0.0015) f.blip = 0.12;
        if (f.blip > 0) { f.blip -= dt; k = 0.2; }
        const target = f.base * k * (this.powerDim || 1);
        f.light.intensity = target;
        for (const tb of f.tubes) tb.material.emissiveIntensity = 2.2 * k * (this.powerDim || 1);
        f.cone.material.opacity = 0.045 * k;
      }
    }

    /* dessin de la grille (debug) */
    debugCanvas() {
      const c = document.createElement('canvas');
      c.width = NX * 4; c.height = NZ * 4;
      const x = c.getContext('2d');
      for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
        const i = iz * NX + ix, f = this.flags[i];
        x.fillStyle = f & F_BLOCK ? (f & F_LOS ? '#000' : '#555') : f & F_VAULT ? '#2a7' : f & F_DOOR ? '#a70' : this.palletCell[i] >= 0 ? '#c3c' : f & F_LOS ? '#228' : '#ddd';
        x.fillRect(ix * 4, iz * 4, 4, 4);
      }
      x.fillStyle = '#f00';
      for (const m of this.machines) x.fillRect((m.x - MINX) * 8 - 4, (m.z - MINZ) * 8 - 4, 8, 8);
      x.fillStyle = '#00f';
      for (const m of this.clamps) x.fillRect((m.x - MINX) * 8 - 4, (m.z - MINZ) * 8 - 4, 8, 8);
      x.fillStyle = '#0a0';
      for (const m of this.lockers) x.fillRect((m.fx - MINX) * 8 - 3, (m.fz - MINZ) * 8 - 3, 6, 6);
      return c;
    }
  }

  TZ.World = World;
})();
