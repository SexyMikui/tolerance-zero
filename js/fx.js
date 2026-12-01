/* DEAD BY CASTELLS — particules, traces au sol, post-traitement */
(function () {
  'use strict';
  const TZ = window.TZ;

  /* ---------- système de particules ---------- */
  class Particles {
    constructor(scene, max, additive) {
      this.max = max;
      this.n = 0;
      this.pos = new Float32Array(max * 3);
      this.vel = new Float32Array(max * 3);
      this.col = new Float32Array(max * 3);
      this.size = new Float32Array(max);
      this.alpha = new Float32Array(max);
      this.life = new Float32Array(max);
      this.maxLife = new Float32Array(max);
      this.grav = new Float32Array(max);
      this.grow = new Float32Array(max);
      this.drag = new Float32Array(max);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
      this.geo = g;
      this.mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: TZ.tex.glow }, scale: { value: window.innerHeight / 2 } },
        vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying float vA; varying vec3 vC; uniform float scale;
          void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = size*scale/max(0.1,-mv.z); gl_Position = projectionMatrix*mv; vA=alpha; vC=color; }`,
        fragmentShader: `uniform sampler2D map; varying float vA; varying vec3 vC;
          void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC, t.a*vA); if(gl_FragColor.a<0.01) discard; }`,
        transparent: true,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
      });
      this.points = new THREE.Points(g, this.mat);
      this.points.frustumCulled = false;
      scene.add(this.points);
    }
    emit(x, y, z, vx, vy, vz, r, g, b, size, life, grav, grow, drag) {
      if (this.n >= this.max) return;
      const i = this.n++;
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
      this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
      this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
      this.size[i] = size; this.alpha[i] = 1;
      this.life[i] = life; this.maxLife[i] = life;
      this.grav[i] = grav || 0; this.grow[i] = grow || 0; this.drag[i] = drag || 0;
    }
    update(dt) {
      let i = 0;
      while (i < this.n) {
        this.life[i] -= dt;
        if (this.life[i] <= 0) {
          // échange avec le dernier
          const j = --this.n;
          if (i !== j) {
            for (let k = 0; k < 3; k++) {
              this.pos[i * 3 + k] = this.pos[j * 3 + k];
              this.vel[i * 3 + k] = this.vel[j * 3 + k];
              this.col[i * 3 + k] = this.col[j * 3 + k];
            }
            this.size[i] = this.size[j]; this.alpha[i] = this.alpha[j]; this.life[i] = this.life[j];
            this.maxLife[i] = this.maxLife[j]; this.grav[i] = this.grav[j]; this.grow[i] = this.grow[j]; this.drag[i] = this.drag[j];
          }
          continue;
        }
        const d = 1 - this.drag[i] * dt;
        this.vel[i * 3] *= d; this.vel[i * 3 + 1] *= d; this.vel[i * 3 + 2] *= d;
        this.vel[i * 3 + 1] -= this.grav[i] * dt;
        this.pos[i * 3] += this.vel[i * 3] * dt;
        this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
        this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
        if (this.pos[i * 3 + 1] < 0.02 && this.grav[i] > 0) {
          this.pos[i * 3 + 1] = 0.02;
          this.vel[i * 3 + 1] *= -0.3;
          this.vel[i * 3] *= 0.6; this.vel[i * 3 + 2] *= 0.6;
        }
        this.size[i] += this.grow[i] * dt;
        const t = this.life[i] / this.maxLife[i];
        this.alpha[i] = Math.min(1, t * 2.5) * (this.grow[i] > 0 ? Math.min(1, (1 - t) * 6) : 1);
        i++;
      }
      this.geo.setDrawRange(0, this.n);
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.color.needsUpdate = true;
      this.geo.attributes.size.needsUpdate = true;
      this.geo.attributes.alpha.needsUpdate = true;
    }
  }
  TZ.Particles = Particles;

  class FX {
    constructor(scene) {
      this.scene = scene;
      this.add = new Particles(scene, 2500, true);
      this.norm = new Particles(scene, 1500, false);
      this.decals = [];
      this.decalGeo = new THREE.PlaneGeometry(1, 1);
      this.decalGeo.rotateX(-Math.PI / 2);
      this.footMat = new THREE.MeshBasicMaterial({ map: TZ.tex.footprint, color: 0xff7a1a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6 });
      this.splatMat = new THREE.MeshStandardMaterial({ map: TZ.tex.splat, transparent: true, depthWrite: false, roughness: 0.12, polygonOffset: true, polygonOffsetFactor: -5 });
      this.bloodMat = new THREE.MeshStandardMaterial({ map: TZ.tex.blood, color: 0x9a0000, transparent: true, depthWrite: false, roughness: 0.2, polygonOffset: true, polygonOffsetFactor: -5 });
      this.dustT = 0;
    }
    sparks(x, y, z, n, hot) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * (hot ? 5 : 3);
        this.add.emit(x, y, z, Math.cos(a) * s, Math.random() * 3 + 0.5, Math.sin(a) * s, 1, 0.55 + Math.random() * 0.3, 0.15, 0.05 + Math.random() * 0.04, 0.3 + Math.random() * 0.6, 9.8, 0, 0.5);
      }
    }
    flash(x, y, z, r, g, b, size) {
      this.add.emit(x, y, z, 0, 0, 0, r, g, b, size || 1.5, 0.15, 0, 0, 0);
    }
    chips(x, y, z, dirX, dirZ, n) {
      for (let i = 0; i < n; i++) {
        const spread = (Math.random() - 0.5) * 1.1;
        const ca = Math.cos(spread), sa = Math.sin(spread);
        const dx = dirX * ca - dirZ * sa, dz = dirX * sa + dirZ * ca;
        const s = 9 + Math.random() * 7;
        const hot = Math.random();
        this.add.emit(x, y, z, dx * s, (Math.random() - 0.2) * 3, dz * s, 1, 0.35 + hot * 0.4, 0.05 + hot * 0.1, 0.06 + Math.random() * 0.06, 0.6 + Math.random() * 0.5, 6, 0, 1.2);
      }
    }
    blood(x, y, z, n, dirX, dirZ) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = Math.random() * 3.5;
        let vx = Math.cos(a) * s, vz = Math.sin(a) * s;
        if (dirX != null) { vx = vx * 0.5 + dirX * (2 + Math.random() * 4); vz = vz * 0.5 + dirZ * (2 + Math.random() * 4); }
        const dark = 0.22 + Math.random() * 0.2;
        this.norm.emit(x, y + (Math.random() - 0.5) * 0.3, z, vx, Math.random() * 3.5, vz, dark, 0, 0, 0.05 + Math.random() * 0.1, 0.7 + Math.random() * 0.6, 9.8, 0, 0.3);
      }
    }
    /* nuage de poussière au ras du sol */
    dust(x, z, n, spread) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = (0.4 + Math.random()) * (spread || 1);
        this.norm.emit(x + (Math.random() - 0.5) * 0.3, 0.08 + Math.random() * 0.15, z + (Math.random() - 0.5) * 0.3,
          Math.cos(a) * s, 0.25 + Math.random() * 0.35, Math.sin(a) * s, 0.42, 0.39, 0.34, 0.16 + Math.random() * 0.12, 1.2 + Math.random() * 0.8, -0.05, 0.55, 2.2);
      }
    }
    /* goutte unique qui tombe */
    drip(x, y, z) {
      this.norm.emit(x + (Math.random() - 0.5) * 0.05, y, z + (Math.random() - 0.5) * 0.05, 0, -0.3, 0, 0.3, 0, 0, 0.035, 1.6, 9.8, 0, 0);
    }
    /* débris de chair (mise au rebut) */
    gore(x, y, z, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 4;
        this.norm.emit(x, y, z, Math.cos(a) * s, 1 + Math.random() * 4, Math.sin(a) * s, 0.18, 0.01, 0.01, 0.12 + Math.random() * 0.12, 1.5 + Math.random(), 9.8, 0, 0.2);
      }
    }
    steam(x, y, z) {
      this.norm.emit(x, y, z, (Math.random() - 0.5) * 0.3, 0.6 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3, 0.55, 0.55, 0.55, 0.12, 1.6, -0.2, 0.5, 0.8);
    }
    smoke(x, y, z, n) {
      for (let i = 0; i < n; i++) this.norm.emit(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.6, 0.4 + Math.random() * 0.6, (Math.random() - 0.5) * 0.6, 0.25, 0.24, 0.23, 0.3, 2.5, -0.1, 0.7, 0.6);
    }
    decal(kind, x, z, rot, size, life) {
      const m = new THREE.Mesh(this.decalGeo, kind === 'foot' ? this.footMat.clone() : kind === 'splat' ? this.splatMat.clone() : this.bloodMat.clone());
      m.position.set(x, 0.015 + Math.random() * 0.004, z);
      m.rotation.y = rot;
      m.scale.set(size, 1, kind === 'foot' ? size * 2 : size);
      this.scene.add(m);
      this.decals.push({ m, life, max: life, kind });
      if (this.decals.length > 220) {
        const d = this.decals.shift();
        this.scene.remove(d.m);
        d.m.material.dispose();
      }
    }
    update(dt, cam) {
      // poussière dans la lumière
      this.dustT -= dt;
      if (this.dustT <= 0 && cam) {
        this.dustT = 0.03;
        const x = cam.position.x + (Math.random() - 0.5) * 18, z = cam.position.z + (Math.random() - 0.5) * 18;
        this.norm.emit(x, Math.random() * 5, z, (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.1, 0.8, 0.8, 0.75, 0.025, 6, 0, 0, 0);
      }
      this.add.update(dt);
      this.norm.update(dt);
      for (let i = this.decals.length - 1; i >= 0; i--) {
        const d = this.decals[i];
        d.life -= dt;
        d.m.material.opacity = TZ.clamp(d.life / d.max, 0, 1) * (d.kind === 'foot' ? 0.9 : 0.85);
        if (d.life <= 0) {
          this.scene.remove(d.m);
          d.m.material.dispose();
          this.decals.splice(i, 1);
        }
      }
    }
    resize() {
      this.add.mat.uniforms.scale.value = window.innerHeight / 2;
      this.norm.mat.uniforms.scale.value = window.innerHeight / 2;
    }
  }
  TZ.FX = FX;

  /* ---------- passe finale : vignette, grain, aberration, pulsation rouge ---------- */
  TZ.FinalShader = {
    uniforms: {
      tDiffuse: { value: null },
      time: { value: 0 },
      vignette: { value: 1.1 },
      grain: { value: 0.035 },
      aberr: { value: 0.0015 },
      red: { value: 0 },
      desat: { value: 0 },
      flash: { value: 0 },
      flashCol: { value: new THREE.Color(1, 0.1, 0.05) },
      dark: { value: 0 }
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float time, vignette, grain, aberr, red, desat, flash, dark; uniform vec3 flashCol;
      varying vec2 vUv;
      float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time*7.0) * 43758.5453); }
      void main(){
        vec2 c = vUv - 0.5;
        float d = length(c);
        float ab = aberr * (1.0 + red*3.0) * d * 2.0;
        vec3 col;
        col.r = texture2D(tDiffuse, vUv + c*ab).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - c*ab).b;
        // étalonnage : ombres froides, hautes lumières chaudes
        float l = dot(col, vec3(0.299,0.587,0.114));
        // désaturation sélective : tout s'éteint sauf le rouge (sang, visière, voyants)
        float redness = clamp((col.r - max(col.g, col.b)) * 4.0, 0.0, 1.0);
        col = mix(col, vec3(l), (0.38 + desat * 0.6) * (1.0 - redness));
        col.r *= 1.0 + redness * 0.15;
        // ombres bleu-vert froides, noirs écrasés
        col = mix(col, col*vec3(0.78,0.95,1.12), smoothstep(0.4,0.0,l)*0.7);
        col = max(col - 0.012, 0.0) * 1.06;
        col = pow(col, vec3(1.06));
        // vignette
        float v = smoothstep(0.8, 0.15, d*vignette);
        col *= mix(0.12, 1.0, v);
        // pulsation rouge (rayon de terreur / blessure)
        col = mix(col, col*vec3(1.4,0.35,0.3) + vec3(0.08,0.0,0.0)*(1.0-v), red*(1.0-v*0.7));
        col += flashCol * flash * (0.4 + d);
        col *= 1.0 - dark;
        // grain
        col += (rnd(vUv*vec2(1920.0,1080.0)) - 0.5) * grain;
        // passage en sRGB
        col = pow(max(col, 0.0), vec3(1.0/2.2));
        gl_FragColor = vec4(col, 1.0);
      }`
  };
})();
