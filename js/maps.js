/* DEAD BY CASTELLS — les cartes
   Même bâtiment (hall de 60 × 40 m, deux portes sectionnelles), aménagements et ambiances différents.
   Chaque carte : salles présentes (rooms), lumière, brouillard, apparition des personnages, et layout()
   qui place postes d'usinage, obstacles, panneaux d'outils, établis à enjamber, étaux et armoires. */
(function () {
  'use strict';
  const TZ = window.TZ;
  const P = TZ.World.prototype;

  /* ================= éléments de décor communs aux cartes ================= */
  P.column = function (x, z) {
    const M = this.mats;
    this.boxB(0.5, 9, 0.5, M.concrete, x, 0, z);
    this.boxB(0.52, 1.2, 0.52, M.hazard, x, 0, z);
    this.collider(x, z, 0.55, 0.55, 9);
  };
  P.barrel = function (x, z, mat) {
    const M = this.mats;
    this.cyl(0.29, 0.29, 0.88, mat || M.blue, x, 0.44, z, 0, 0, 0, 16);
    this.add(new THREE.TorusGeometry(0.29, 0.015, 6, 20), M.dark, x, 0.3, z, Math.PI / 2, 0, 0);
    this.add(new THREE.TorusGeometry(0.29, 0.015, 6, 20), M.dark, x, 0.6, z, Math.PI / 2, 0, 0);
    this.collider(x, z, 0.6, 0.6, 0.9);
  };
  P.chipBin = function (x, z) {
    const M = this.mats;
    this.boxB(1.1, 0.75, 0.8, M.dark, x, 0.08, z);
    this.boxB(1.0, 0.08, 0.7, M.chips, x, 0.78, z);
    for (const sx of [-1, 1]) this.boxB(0.08, 0.08, 0.6, M.rubber, x + sx * 0.4, 0, z);
    this.collider(x, z, 1.1, 0.8, 0.9);
  };
  P.palletStack = function (x, z, n) {
    const M = this.mats;
    for (let i = 0; i < n; i++) this.boxB(1.2, 0.14, 0.8, M.palletWood, x, i * 0.15, z);
    this.boxB(0.9, 0.6, 0.6, M.cardboard, x, n * 0.15, z);
    this.collider(x, z, 1.2, 0.8, n * 0.15 + 0.6);
  };
  P.barBundle = function (x, z) {
    const M = this.mats;
    for (let i = 0; i < 9; i++) this.cyl(0.04, 0.04, 3, i % 3 ? M.steel : M.rust, x - 0.09 + (i % 3) * 0.09, 0.05 + Math.floor(i / 3) * 0.08, z, Math.PI / 2, 0, 0, 8);
    this.collider(x, z, 0.4, 3, 0.3);
  };
  /* panneau de zone suspendu (lisible dans le noir, double face) */
  const signTex = {};
  P.zoneSign = function (text, x, z, ry, color) {
    const key = text + color;
    if (!signTex[key]) {
      const c = TZ.canvas(512, 128), g = c.getContext('2d');
      g.fillStyle = color || '#1d3e6b'; g.fillRect(0, 0, 512, 128);
      g.fillStyle = '#f2f2ee'; g.font = 'bold 58px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, 256, 68);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      for (let i = 0; i < 40; i++) g.fillRect(Math.random() * 512, Math.random() * 128, 2 + Math.random() * 30, 2);
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
      signTex[key] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12, side: THREE.DoubleSide });
    }
    const M = this.mats;
    this.add(new THREE.PlaneGeometry(4, 1), signTex[key], x, 4.3, z, 0, ry || 0, 0);
    this.cyl(0.006, 0.006, 2.4, M.dark, x - 1.6 * Math.cos(ry || 0), 6.0, z + 1.6 * Math.sin(ry || 0), 0, 0, 0, 4);
    this.cyl(0.006, 0.006, 2.4, M.dark, x + 1.6 * Math.cos(ry || 0), 6.0, z - 1.6 * Math.sin(ry || 0), 0, 0, 0, 4);
  };
  /* marquage de zone au sol (bande jaune et noire) */
  P.floorZone = function (x, z, w, d) {
    const M = this.mats;
    for (const [px, pz, sw, sd] of [[x, z - d / 2, w, 0.12], [x, z + d / 2, w, 0.12], [x - w / 2, z, 0.12, d], [x + w / 2, z, 0.12, d]]) {
      const g = new THREE.PlaneGeometry(sw, sd); g.rotateX(-Math.PI / 2);
      this.add(g, M.lineYellow, px, 0.007, pz);
    }
  };

  /* ---------- fonderie ---------- */
  /* four de fusion : cuve réfractaire, gueule rougeoyante, cheminée. Lumière vacillante (animée par update) */
  P.furnace = function (x, z, rot, light) {
    const M = this.mats;
    const glowM = new THREE.MeshStandardMaterial({ color: 0x401000, emissive: 0xff5a10, emissiveIntensity: 2.6 });
    this.boxB(2.6, 2.6, 2.6, M.rust, x, 0, z);
    this.boxB(2.8, 0.3, 2.8, M.dark, x, 2.6, z);
    this.cyl(0.45, 0.55, 5.5, M.dark, x, 2.9 + 2.75, z, 0, 0, 0, 12);
    // gueule
    const fx = rot ? x + 1.31 : x, fz = rot ? z : z + 1.31;
    const mouth = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), glowM);
    mouth.position.set(fx, 1.0, fz); mouth.rotation.y = rot ? Math.PI / 2 : 0;
    this.scene.add(mouth);
    // bandes de renfort et coulures de métal figé
    for (const y of [0.5, 1.8]) this.boxB(2.64, 0.1, 2.64, M.dark, x, y, z);
    const drip = new THREE.MeshStandardMaterial({ color: 0x2a1408, emissive: 0xff3000, emissiveIntensity: 0.6, roughness: 0.3 });
    for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3 + Math.random() * 0.4, 0.04), drip); d.position.set(fx + (rot ? 0.02 : (Math.random() - 0.5)), 0.5, fz + (rot ? (Math.random() - 0.5) : 0.02)); this.scene.add(d); }
    this.collider(x, z, 2.7, 2.7, 3);
    let L = null;
    if (light && this.quality !== 'low') {
      L = new THREE.PointLight(0xff5a1a, 2.2, 11, 2);
      L.position.set(fx + (rot ? 1.2 : 0), 1.2, fz + (rot ? 0 : 1.2));
      this.scene.add(L);
    }
    (this.furnaces || (this.furnaces = [])).push({ mouth, L, t: Math.random() * 10 });
  };
  /* creuset suspendu au pont roulant, plein de métal en fusion */
  P.crucible = function (x, z) {
    const M = this.mats;
    this.cyl(0.5, 0.38, 0.8, M.rust, x, 3.2, z, 0, 0, 0, 16);
    const hot = new THREE.Mesh(new THREE.CircleGeometry(0.45, 18), new THREE.MeshStandardMaterial({ color: 0x401000, emissive: 0xff6a10, emissiveIntensity: 3 }));
    hot.rotation.x = -Math.PI / 2; hot.position.set(x, 3.59, z); this.scene.add(hot);
    for (let k = 0; k < 34; k++) this.add(new THREE.TorusGeometry(0.05, 0.014, 5, 8), M.dark, x, 7.1 - k * 0.1, z, 0, k % 2 ? Math.PI / 2 : 0, 0);
  };
  /* tas de lingots (bas, enjambable comme un muret) */
  P.ingots = function (x, z, rot) {
    const M = this.mats;
    const w = rot ? 0.9 : 1.8, d = rot ? 1.8 : 0.9;
    for (let l = 0; l < 3; l++) for (let i = 0; i < 4; i++) {
      const px = rot ? x + (l % 2 ? 0.15 : -0.15) : x - 0.66 + i * 0.44, pz = rot ? z - 0.66 + i * 0.44 : z + (l % 2 ? 0.15 : -0.15);
      this.boxB(rot ? 0.7 : 0.38, 0.16, rot ? 0.38 : 0.7, l === 2 && i === 1 ? M.rust : M.steel, px, l * 0.17, pz);
    }
    this.collider(x, z, w, d, 0.55);
  };
  /* châssis de moulage remplis de sable noir */
  P.moldBox = function (x, z) {
    const M = this.mats;
    this.boxB(1.6, 0.7, 1.2, M.rust, x, 0, z);
    this.boxB(1.5, 0.05, 1.1, M.blackish, x, 0.7, z);
    this.collider(x, z, 1.6, 1.2, 0.8);
  };

  /* ================= les cartes ================= */
  const MAPS = {};

  /* ---------- 1. L'atelier GMP : zones par métier ---------- */
  MAPS.atelier = {
    id: 'atelier', name: "L'Atelier GMP", desc: 'Le hall d’usinage : tournage, fraisage, commande numérique, métrologie, soudure, magasin',
    rooms: { metro: true, soudure: true, magasin: true },
    fog: { color: 0x05070a, density: 0.052 },
    spawnS: [[-3, 17.5], [-1, 17.2], [1, 17.6], [-2, 16.2]], spawnK: [4, -12],
    layout(w) {
      const M = w.mats;
      // commande numérique, le long du mur nord
      w.machine('Tour CN', -8, -17.2, 'cnc_lathe');
      w.machine("Centre d'usinage 5 axes", 10, -17.2, 'cnc_mill');
      w.cncBody(0.5, -17.2, 3.2, 2.0, 2.3, M.white, true); w.collider(0.5, -17.2, 3.3, 2.1, 2.4);
      // tournage : une rangée de tours
      w.machine('Tour conventionnel', -14, -5, 'lathe');
      w.lathe(-6, -5, M.beige); w.collider(-6, -5, 2.9, 1.1, 1.4);
      w.lathe(2, -5, M.green); w.collider(2, -5, 2.9, 1.1, 1.4);
      w.lathe(10, -5, M.beige); w.collider(10, -5, 2.9, 1.1, 1.4);
      // fraisage et perçage
      w.machine('Fraiseuse conventionnelle', 4, 1, 'mill');
      w.mill(-12, 1, M.grey); w.collider(-12, 1, 1.7, 1.5, 2.2);
      w.mill(12, 1, M.green); w.collider(12, 1, 1.7, 1.5, 2.2);
      w.drillPress(-4, 1.2); w.collider(-4, 1.2, 0.9, 0.9, 2.0);
      w.drillPress(-18.5, 6.5); w.collider(-18.5, 6.5, 0.9, 0.9, 2.0);
      // salles
      w.machine('Machine à mesurer (MMT)', -25.5, 14.5, 'cmm');
      w.machine('Scie à ruban', 13, 13, 'saw');
      w.machine('Poste de soudure', 26.3, -13.8, 'weld');
      // ajustage : établis
      [[-15, 9.5], [-2.5, 9.5], [6.5, 9.5]].forEach(([x, z]) => w.bench(x, z, 0));
      w.bench(-24, -1, 1);
      [[-20, -10], [-10, -10], [0, -10], [10, -10], [20, -2], [-20, 5], [-10, 5], [0, 5], [10, 5]].forEach(([x, z]) => w.column(x, z));
      // panneaux d'outils, établis à enjamber, étaux, armoires
      [[-21, -14.5, 0, 2.6, 2.0], [-3, -12.5, 1, 2.2, 2.2], [16, -9.5, 0, 2.4, 2.6], [-20, 1.5, 1, 2.0, 2.4], [6, 6, 0, 2.6, 2.2],
        [17.5, 5, 1, 2.4, 2.0], [-12, 15, 0, 2.2, 2.6], [3.5, 15.5, 1, 2.4, 2.4], [-8, -0.5, 0, 1.6, 1.8], [25, 9.5, 1, 2.2, 1.8]].forEach((a) => w.palletSpot(...a));
      [[-25, -7, 0], [14.5, -2, 1], [-7, 14, 0], [9, 17.5, 1], [-15, -13, 1], [18.5, 12, 0]].forEach((a) => w.vaultSpot(...a));
      [[-25, -12.5], [-3.5, -7.6], [18, -5.5], [-17, 13.8], [13, 17.7], [5.5, -13.5]].forEach((a) => w.clampStation(...a));
      [[-29.55, -3, 1], [-29.55, -2.3, 1], [29.55, 2, -1], [-4.5, 19.55, 2], [-3.8, 19.55, 2], [29.55, 18.6, -1], [-29.55, 16.4, 1], [4.5, -19.55, 0], [21.5, -19.55, 0]]
        .forEach(([x, z, r]) => w.locker(x, z, r * Math.PI / 2));
      w.door(-18, -20, -1, -14.6); w.door(18, 20, 1, 14.6);
      // matériel
      w.barrel(-28.8, -18.6, M.blue); w.barrel(-28.1, -18.7, M.red); w.barrel(-28.5, -17.9, M.blue);
      w.barrel(28.6, 3.6, M.red); w.barrel(-9.5, 18.8, M.green); w.barrel(14.3, -18.8, M.blue);
      w.chipBin(-10, -3); w.chipBin(6, -3); w.chipBin(15.5, 1); w.chipBin(-16.5, -8.2);
      w.palletStack(-27.5, 4.5, 4); w.palletStack(27.2, -4, 5); w.palletStack(-1.5, 18.6, 3);
      w.barBundle(-27.4, -9.5);
      // zones lisibles : panneaux suspendus et marquages au sol
      w.zoneSign('COMMANDE NUMÉRIQUE', 1, -15, 0, '#1d3e6b');
      w.zoneSign('TOURNAGE', -2, -6.6, 0, '#5a2a12');
      w.zoneSign('FRAISAGE · PERÇAGE', 0, 2.8, 0, '#24502e');
      w.zoneSign('AJUSTAGE', -6, 11, 0, '#4a3a12');
      w.zoneSign('MÉTROLOGIE', -25.5, 9.3, 0, '#3a2a5a');
      w.zoneSign('SOUDURE', 25.5, -9.3, 0, '#6b1d1d');
      w.zoneSign('MAGASIN', 26, 4.6, 0, '#3a3a3a');
      w.floorZone(-2, -5, 28, 3.4); w.floorZone(0, 1.1, 28, 3.2); w.floorZone(-4.5, 9.5, 26, 2.2);
    }
  };

  /* ---------- 2. La fonderie : fours, creusets, chaleur rouge ---------- */
  MAPS.fonderie = {
    id: 'fonderie', name: 'La Fonderie', desc: 'Sous la halle, les fours ne s’éteignent jamais. Chaleur, fumée et métal en fusion',
    rooms: { metro: false, soudure: true, magasin: false },
    floorLines: false,
    fog: { color: 0x0d0504, density: 0.058 },
    light: { sky: 0x3a1c10, ground: 0x0a0302, hemi: 0.22, tube: 0xffc89a, base: 2.6,
      broken: ['-24,11', '12,-13', '24,-1', '0,11', '-12,-13', '24,11', '-24,-13', '0,-1', '12,11'], flicker: ['-12,-1', '-24,-1', '-12,11'] },
    spawnS: [[-3, 17.5], [-1, 17.2], [1, 17.6], [-2, 16.2]], spawnK: [4, -12],
    layout(w) {
      const M = w.mats;
      // postes de travail de la fonderie
      w.machine('Tour de reprise des pièces coulées', -14, -5, 'lathe');
      w.machine('Fraiseuse d’ébavurage', 4, 1, 'mill');
      w.machine('Scie à lingots', 13, 13, 'saw');
      w.machine('Tour CN', -8, -17.2, 'cnc_lathe');
      w.machine('Poste de soudure', 26.3, -13.8, 'weld');
      w.machine('Contrôle des pièces coulées', -25.5, 14.5, 'cmm');
      w.machine('Poste de meulage', -24.5, 2.5, 'weld');
      // fours (à la place des machines décoratives) : obstacles massifs et sources de lumière
      w.furnace(1.5, -16.8, 0, true);
      w.furnace(9.5, -16.8, 0, false);
      w.furnace(-5.5, -4.8, 1, true);
      w.furnace(11, -4.8, 1, false);
      w.furnace(11.5, 1.6, 1, true);
      // châssis de moulage, lingots, creusets suspendus
      w.moldBox(-12, 1); w.moldBox(-10.2, 1); w.moldBox(1.5, -5); w.moldBox(-4, 1.2);
      w.moldBox(-18.5, 6.5);
      [[-15, 9.5, 0], [-2.5, 9.5, 0], [6.5, 9.5, 0]].forEach(([x, z, r]) => w.ingots(x, z, r));
      w.crucible(-6, 3); w.crucible(-6, -12); w.crucible(-6, 10.5);
      [[-20, -10], [-10, -10], [0, -10], [10, -10], [20, -2], [-20, 5], [-10, 5], [0, 5], [10, 5]].forEach(([x, z]) => w.column(x, z));
      [[-21, -14.5, 0, 2.6, 2.0], [-3, -12.5, 1, 2.2, 2.2], [16, -9.5, 0, 2.4, 2.6], [-20, 1.5, 1, 2.0, 2.4], [6, 6, 0, 2.6, 2.2],
        [17.5, 5, 1, 2.4, 2.0], [-12, 15, 0, 2.2, 2.6], [3.5, 15.5, 1, 2.4, 2.4], [-8, -0.5, 0, 1.6, 1.8], [25, 9.5, 1, 2.2, 1.8]].forEach((a) => w.palletSpot(...a));
      [[-25, -7, 0], [14.5, -2, 1], [-7, 14, 0], [9, 17.5, 1], [-15, -13, 1], [18.5, 12, 0], [24, 16, 1]].forEach((a) => w.vaultSpot(...a));
      [[-25, -12.5], [-3.5, -7.6], [18, -5.5], [-17, 13.8], [13, 17.7], [5.5, -13.5]].forEach((a) => w.clampStation(...a));
      [[-29.55, -3, 1], [-29.55, -2.3, 1], [29.55, 2, -1], [-4.5, 19.55, 2], [-3.8, 19.55, 2], [29.55, 18.6, -1], [-29.55, 16.4, 1], [4.5, -19.55, 0], [21.5, -19.55, 0]]
        .forEach(([x, z, r]) => w.locker(x, z, r * Math.PI / 2));
      w.door(-18, -20, -1, -14.6); w.door(18, 20, 1, 14.6);
      w.barrel(-28.8, -18.6, M.red); w.barrel(-28.1, -18.7, M.red); w.barrel(28.6, 3.6, M.red); w.barrel(27.9, 4.2, M.dark);
      w.barBundle(-27.4, -9.5); w.barBundle(27.4, 11);
      w.palletStack(-27.5, 8, 3);
      w.zoneSign('FONDERIE', -2, -7.5, 0, '#6b2a12');
      w.zoneSign('COULÉE', -6, 7, 0, '#5a1d0e');
    },
    extraDecor(w) {
      // sol taché de métal figé et de cendre
      const M = w.mats;
      for (let i = 0; i < 26; i++) {
        const g = new THREE.CircleGeometry(0.3 + Math.random() * 0.9, 12); g.rotateX(-Math.PI / 2);
        w.add(g, Math.random() < 0.6 ? M.blackish : M.rust, -26 + Math.random() * 52, 0.009, -17 + Math.random() * 34);
      }
    }
  };

  /* ---------- 3. La réserve : labyrinthe de rayonnages ---------- */
  MAPS.reserve = {
    id: 'reserve', name: 'La Réserve', desc: 'Le stockage des barres et des brutes. Des couloirs étroits, presque plus aucune lumière',
    rooms: { metro: true, soudure: false, magasin: false },
    floorLines: false,
    fog: { color: 0x030406, density: 0.062 },
    light: { hemi: 0.2, base: 3.2,
      broken: ['-24,11', '12,-13', '24,-1', '0,11', '-12,-13', '24,11', '-24,-13', '12,-1', '-24,-1', '0,-13'], flicker: ['-12,-1', '12,11', '-12,11', '24,-13'] },
    spawnS: [[-3, 17.5], [-1, 17.2], [1, 17.6], [-2, 16.2]], spawnK: [4, -12.5],
    layout(w) {
      const M = w.mats;
      // postes répartis dans les allées
      w.machine('Tour CN', -8, -17.2, 'cnc_lathe');
      w.machine("Centre d'usinage 5 axes", 10, -17.2, 'cnc_mill');
      w.machine('Tour conventionnel', -14, -5, 'lathe');
      w.machine('Fraiseuse conventionnelle', 4, 1, 'mill');
      w.machine('Machine à mesurer (MMT)', -25.5, 14.5, 'cmm');
      w.machine('Scie à ruban', 13, 13, 'saw');
      w.machine('Scie de débit', 24, -14, 'saw');
      // rayonnages à barres : longues allées parallèles (axe x), coupées par des passages
      const rows = [
        [-21.5, -8.2, 5], [-6, -8.2, 5], [14.5, -8.2, 5], [24, -8.2, 4],
        [-23, -1.8, 5], [-7.5, -1.8, 3.6], [11.5, -1.8, 5], [22.5, -1.8, 4.5],
        [-12.5, 4.6, 4.2], [16, 4.6, 5], [24.5, 4.6, 4],
        [-21.5, 11.6, 0], [-2, 12.5, 4.4], [19, 12.6, 3.6], [26.5, 12.6, 3]
      ];
      for (const [x, z, len] of rows) if (len) w.rack(x, z, 0, len);
      // rayonnages perpendiculaires qui ferment des couloirs (axe z)
      [[1.5, -13.2, 3.2], [-16.8, -14.6, 3.2], [19.5, -14.5, 3.6], [27.5, 0.5, 4]].forEach(([x, z, len]) => w.rack(x, z, 1, len));
      [[-20, -10], [0, -10], [20, 5], [-20, 5], [0, 5]].forEach(([x, z]) => w.column(x, z));
      w.palletStack(-27.5, 4.5, 6); w.palletStack(-27.5, 6, 5); w.palletStack(28.2, -18.2, 6); w.palletStack(28.2, 8, 4);
      w.barBundle(-27.4, -9.5); w.barBundle(6.5, 9.5); w.barBundle(-16, 17.5);
      // panneaux d'outils, établis, étaux, armoires adaptés aux allées
      [[-21, -14.5, 0, 2.6, 2.0], [-3, -12.5, 1, 2.2, 2.2], [16, -11.8, 0, 2.4, 2.2], [-20, 1.5, 1, 2.0, 2.4], [6, 6, 0, 2.6, 2.2],
        [-12, 15, 0, 2.2, 2.6], [3.5, 15.5, 1, 2.4, 2.4], [-8, -5, 0, 1.6, 1.8], [25, 9, 1, 2.2, 1.8], [7, -5, 1, 1.8, 1.8]].forEach((a) => w.palletSpot(...a));
      [[-25, -5, 0], [14.5, 0.8, 1], [-7, 9.5, 0], [9, 17.5, 1], [18.5, 9, 0], [-14.5, -11.5, 1]].forEach((a) => w.vaultSpot(...a));
      [[-25, -12.5], [-11, -12.6], [18, -4.8], [-17, 13.8], [13, 17.7], [5.5, -13.2]].forEach((a) => w.clampStation(...a));
      [[-29.55, -3, 1], [-29.55, -2.3, 1], [29.55, 2.5, -1], [-4.5, 19.55, 2], [-3.8, 19.55, 2], [29.55, 18.6, -1], [-29.55, 16.4, 1], [4.5, -19.55, 0], [21.5, -19.55, 0], [-29.55, -15, 1]]
        .forEach(([x, z, r]) => w.locker(x, z, r * Math.PI / 2));
      w.door(-18, -20, -1, -14.6); w.door(18, 20, 1, 14.6);
      w.zoneSign('RÉSERVE — BRUTS', -2, -10.5, 0, '#3a3a3a');
      w.zoneSign('ALLÉE C', 10, 3, 0, '#2a2a2a');
    }
  };

  TZ.MAPS = MAPS;
  TZ.MAP_LIST = ['atelier', 'fonderie', 'reserve'];

  /* animation propre aux cartes (fours qui vacillent) */
  const prevUpdate = P.update;
  P.update = function (dt, t) {
    prevUpdate.call(this, dt, t);
    if (this.furnaces) for (const f of this.furnaces) {
      f.t += dt;
      const k = 0.75 + Math.sin(f.t * 7) * 0.12 + Math.sin(f.t * 17.3) * 0.08 + (Math.random() - 0.5) * 0.1;
      f.mouth.material.emissiveIntensity = 2.6 * k;
      if (f.L) f.L.intensity = 2.2 * k;
    }
  };
})();
