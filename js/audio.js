/* DEAD BY CASTELLS — moteur audio 100 % procédural (Web Audio) */
(function () {
  'use strict';
  const TZ = window.TZ;

  class AudioEngine {
    constructor() {
      this.ok = false;
      this.listener = { x: 0, z: 0, yaw: 0 };
      this.volume = 0.8;
    }

    init() {
      if (this.ok) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 4;
      this.master.connect(comp).connect(ctx.destination);

      // réverbération de grand hall métallique
      this.reverb = ctx.createConvolver();
      const len = ctx.sampleRate * 3.2;
      const ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
      }
      this.reverb.buffer = ir;
      this.wet = ctx.createGain();
      this.wet.gain.value = 0.32;
      this.reverb.connect(this.wet).connect(this.master);

      // bruit blanc partagé
      const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const nd = nb.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      this.noiseBuf = nb;
      this.ok = true;
      this.startAmbience();
    }

    setVolume(v) {
      this.volume = v;
      if (this.ok) this.master.gain.value = v;
    }

    /* sortie avec panoramique + envoi réverb */
    out(x, z, maxD, baseGain) {
      const ctx = this.ctx;
      const g = ctx.createGain();
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      let gain = baseGain == null ? 1 : baseGain;
      if (x != null) {
        const dx = x - this.listener.x, dz = z - this.listener.z;
        const d = Math.hypot(dx, dz);
        const att = TZ.clamp(1 - d / (maxD || 30), 0, 1);
        gain *= att * att;
        if (pan) {
          // droite de l'écouteur (yaw = 0 : regard vers +z, droite vers -x)
          const rx = -Math.cos(this.listener.yaw), rz = Math.sin(this.listener.yaw);
          pan.pan.value = d > 0.01 ? TZ.clamp((dx * rx + dz * rz) / d, -1, 1) * 0.8 : 0;
        }
      }
      g.gain.value = gain;
      if (pan) { g.connect(pan); pan.connect(this.master); pan.connect(this.reverb); }
      else { g.connect(this.master); g.connect(this.reverb); }
      return g;
    }

    noise(dest, t0, dur, filterType, freq, q, gain, attack) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = filterType; f.frequency.value = freq; f.Q.value = q || 1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + (attack || 0.005));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f).connect(g).connect(dest);
      src.start(t0, Math.random());
      src.stop(t0 + dur + 0.05);
      return f;
    }

    tone(dest, t0, dur, type, f0, f1, gain, attack) {
      const ctx = this.ctx;
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + (attack || 0.005));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(dest);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
      return o;
    }

    /* son ponctuel */
    play(name, x, z, opt) {
      if (!this.ok) return;
      opt = opt || {};
      const ctx = this.ctx, t = ctx.currentTime;
      const P = (maxD, g) => this.out(x, z, maxD, g);
      switch (name) {
        case 'step': {
          const o = P(14, opt.gain || 0.18);
          this.noise(o, t, 0.08, 'bandpass', 900 + Math.random() * 500, 1.2, 0.6);
          break;
        }
        case 'stepKiller': {
          const o = P(28, 0.55);
          this.tone(o, t, 0.25, 'sine', 70, 40, 0.9);
          this.noise(o, t, 0.12, 'lowpass', 500, 1, 0.5);
          // chaînes
          for (let i = 0; i < 3; i++) this.noise(o, t + 0.04 + i * 0.05 + Math.random() * 0.03, 0.06, 'bandpass', 4000 + Math.random() * 3000, 8, 0.25);
          break;
        }
        case 'hit': {
          const o = P(40, 1);
          this.tone(o, t, 0.3, 'sine', 120, 50, 1);
          this.noise(o, t, 0.25, 'bandpass', 1800, 2, 0.8);
          this.tone(o, t, 0.9, 'triangle', 620, 600, 0.12);
          this.tone(o, t, 0.9, 'triangle', 931, 925, 0.08);
          break;
        }
        case 'miss': {
          const o = P(25, 0.5);
          this.noise(o, t, 0.3, 'bandpass', 700, 0.8, 0.6, 0.08);
          break;
        }
        case 'scream': {
          const o = P(45, 0.55);
          const base = opt.pitch || 1;
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(380 * base, t);
          osc.frequency.linearRampToValueAtTime(620 * base, t + 0.15);
          osc.frequency.linearRampToValueAtTime(300 * base, t + 0.9);
          const vib = ctx.createOscillator();
          vib.frequency.value = 7;
          const vg = ctx.createGain();
          vg.gain.value = 18 * base;
          vib.connect(vg).connect(osc.frequency);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.7, t + 0.05);
          g.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
          [800, 1150, 2900].forEach((f, i) => {
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass'; bp.frequency.value = f * (0.9 + base * 0.1); bp.Q.value = 6;
            const bg = ctx.createGain();
            bg.gain.value = [1, 0.7, 0.35][i];
            osc.connect(bp).connect(bg).connect(g);
          });
          g.connect(o);
          osc.start(t); vib.start(t);
          osc.stop(t + 1.1); vib.stop(t + 1.1);
          break;
        }
        case 'skillWarn': {
          const o = P(null, 0.35);
          this.tone(o, t, 0.25, 'sine', 1320, 1320, 0.8);
          this.tone(o, t, 0.25, 'sine', 1980, 1980, 0.3);
          break;
        }
        case 'skillGreat': {
          const o = P(null, 0.35);
          [1046, 1318, 1568].forEach((f, i) => this.tone(o, t + i * 0.06, 0.35, 'sine', f, f, 0.6));
          break;
        }
        case 'skillGood': {
          const o = P(null, 0.25);
          this.tone(o, t, 0.2, 'sine', 880, 880, 0.6);
          break;
        }
        case 'skillFail':
        case 'bang': {
          const o = P(60, 1);
          this.noise(o, t, 0.6, 'lowpass', 2500, 0.7, 1);
          this.tone(o, t, 0.5, 'square', 90, 40, 0.5);
          this.tone(o, t, 1.4, 'triangle', 1430, 1400, 0.15);
          this.noise(o, t + 0.05, 1.2, 'bandpass', 6000, 3, 0.25);
          break;
        }
        case 'palletDrop': {
          const o = P(45, 0.9);
          this.noise(o, t, 0.5, 'lowpass', 1500, 0.7, 1);
          this.tone(o, t, 0.4, 'sine', 80, 45, 0.9);
          for (let i = 0; i < 6; i++) this.noise(o, t + 0.05 + i * 0.07, 0.15, 'bandpass', 2000 + Math.random() * 4000, 5, 0.4);
          break;
        }
        case 'breakPallet': {
          const o = P(45, 0.9);
          for (let i = 0; i < 5; i++) this.noise(o, t + i * 0.09, 0.3, 'bandpass', 800 + Math.random() * 3000, 2, 0.8);
          this.tone(o, t, 0.6, 'sawtooth', 60, 30, 0.4);
          break;
        }
        case 'vault': {
          const o = P(opt.loud ? 40 : 10, opt.loud ? 0.8 : 0.3);
          this.noise(o, t, 0.25, 'bandpass', 600, 1, 0.6, 0.05);
          this.tone(o, t + 0.2, 0.2, 'sine', 90, 50, 0.6);
          break;
        }
        case 'locker': {
          const o = P(25, 0.7);
          this.noise(o, t, 0.25, 'bandpass', 1500, 3, 0.8);
          this.tone(o, t, 0.5, 'triangle', 310, 300, 0.25);
          break;
        }
        case 'clamp': {
          const o = P(50, 0.9);
          for (let i = 0; i < 8; i++) this.noise(o, t + i * 0.07, 0.07, 'bandpass', 2500, 6, 0.5);
          this.tone(o, t + 0.55, 0.9, 'sawtooth', 70, 35, 0.6);
          this.noise(o, t + 0.55, 0.5, 'lowpass', 900, 1, 0.9);
          break;
        }
        case 'pieceDone': {
          const o = P(80, 0.9);
          this.noise(o, t, 1.0, 'highpass', 3000, 0.7, 0.4, 0.02); // soufflette
          [523, 659, 784, 1046].forEach((f, i) => this.tone(o, t + 0.1 + i * 0.12, 1.2, 'triangle', f, f, 0.35));
          break;
        }
        case 'kick': {
          const o = P(40, 1);
          this.tone(o, t, 0.25, 'sine', 140, 60, 1);
          this.noise(o, t, 0.4, 'bandpass', 1200, 1.5, 0.9);
          this.tone(o, t, 1.0, 'triangle', 480, 470, 0.15);
          break;
        }
        case 'copeaux': {
          const o = P(40, 1);
          this.noise(o, t, 0.5, 'highpass', 2500, 0.7, 0.9, 0.02);
          this.noise(o, t + 0.1, 1.4, 'bandpass', 5000, 1, 0.4, 0.1);
          this.tone(o, t, 0.3, 'sawtooth', 300, 90, 0.4);
          break;
        }
        case 'drill': {
          const o = P(40, 0.7);
          this.tone(o, t, 0.9, 'sawtooth', 200, 1400, 0.4, 0.1);
          this.noise(o, t, 0.9, 'bandpass', 3000, 3, 0.3, 0.1);
          break;
        }
        case 'stun': {
          const o = P(40, 0.8);
          this.tone(o, t, 1.2, 'sawtooth', 110, 55, 0.5, 0.05);
          this.noise(o, t, 0.5, 'lowpass', 600, 1, 0.6);
          break;
        }
        case 'death': {
          const o = P(80, 1);
          this.tone(o, t, 2.5, 'sawtooth', 55, 30, 0.8, 0.1);
          this.noise(o, t, 1.5, 'bandpass', 900, 2, 0.9, 0.05);
          for (let i = 0; i < 10; i++) this.noise(o, t + 0.2 + i * 0.12, 0.1, 'bandpass', 3000 + Math.random() * 3000, 8, 0.5);
          break;
        }
        case 'powerOn': {
          const o = P(null, 0.8);
          this.tone(o, t, 3, 'sawtooth', 40, 120, 0.4, 1.5);
          this.noise(o, t, 0.6, 'lowpass', 300, 1, 0.8);
          break;
        }
        case 'ui': {
          const o = P(null, 0.2);
          this.tone(o, t, 0.08, 'square', 600, 600, 0.3);
          break;
        }
        case 'whisper': {
          const o = P(null, 0.25);
          this.noise(o, t, 1.6, 'bandpass', 1800 + Math.random() * 1200, 4, 0.6, 0.4);
          break;
        }
      }
    }

    /* boucle continue spatialisée : renvoie un contrôleur */
    loop(kind) {
      if (!this.ok) return { update() {}, stop() {} };
      const ctx = this.ctx, t = ctx.currentTime;
      const g = ctx.createGain();
      g.gain.value = 0;
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { g.connect(pan); pan.connect(this.master); pan.connect(this.reverb); }
      else { g.connect(this.master); }
      const nodes = [];
      let rateParam = null;
      if (kind === 'machine') {
        const o = ctx.createOscillator();
        o.type = 'sawtooth'; o.frequency.value = 95;
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 600;
        const og = ctx.createGain(); og.gain.value = 0.25;
        o.connect(f).connect(og).connect(g);
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuf; n.loop = true;
        const nf = ctx.createBiquadFilter();
        nf.type = 'bandpass'; nf.frequency.value = 4200; nf.Q.value = 4;
        const ng = ctx.createGain(); ng.gain.value = 0.35;
        n.connect(nf).connect(ng).connect(g);
        // modulation de coupe
        const lfo = ctx.createOscillator(); lfo.frequency.value = 3.3;
        const lg = ctx.createGain(); lg.gain.value = 0.2;
        lfo.connect(lg).connect(ng.gain);
        o.start(t); n.start(t); lfo.start(t);
        nodes.push(o, n, lfo);
        rateParam = o.frequency;
      } else if (kind === 'drill') {
        const o = ctx.createOscillator();
        o.type = 'sawtooth'; o.frequency.value = 300;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 2;
        o.connect(f).connect(g);
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuf; n.loop = true;
        const nf = ctx.createBiquadFilter();
        nf.type = 'highpass'; nf.frequency.value = 3000;
        const ng = ctx.createGain(); ng.gain.value = 0.3;
        n.connect(nf).connect(ng).connect(g);
        o.start(t); n.start(t);
        nodes.push(o, n);
        rateParam = o.frequency;
      } else if (kind === 'siren') {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = 500;
        const lfo = ctx.createOscillator(); lfo.frequency.value = 0.5;
        const lg = ctx.createGain(); lg.gain.value = 180;
        lfo.connect(lg).connect(o.frequency);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500;
        o.connect(f).connect(g);
        o.start(t); lfo.start(t);
        nodes.push(o, lfo);
      } else if (kind === 'chase') {
        // nappe dissonante + pulsation
        [55, 58.3, 110.5, 164.8, 233.1].forEach((fq, i) => {
          const o = ctx.createOscillator();
          o.type = i < 2 ? 'sawtooth' : 'triangle';
          o.frequency.value = fq;
          const og = ctx.createGain(); og.gain.value = i < 2 ? 0.18 : 0.08;
          const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
          o.connect(f).connect(og).connect(g);
          o.start(t);
          nodes.push(o);
        });
        const trem = ctx.createOscillator(); trem.frequency.value = 6;
        const tg = ctx.createGain(); tg.gain.value = 0.3;
        trem.connect(tg).connect(g.gain);
        trem.start(t);
        nodes.push(trem);
      }
      const self = this;
      return {
        update(x, z, maxD, gain, rate) {
          let gg = gain;
          if (x != null) {
            const dx = x - self.listener.x, dz = z - self.listener.z;
            const d = Math.hypot(dx, dz);
            const att = TZ.clamp(1 - d / maxD, 0, 1);
            gg *= att * att;
            if (pan) {
              const rx = -Math.cos(self.listener.yaw), rz = Math.sin(self.listener.yaw);
              pan.pan.setTargetAtTime(d > 0.01 ? TZ.clamp((dx * rx + dz * rz) / d, -1, 1) * 0.8 : 0, ctx.currentTime, 0.05);
            }
          }
          g.gain.setTargetAtTime(gg, ctx.currentTime, 0.08);
          if (rate && rateParam) rateParam.setTargetAtTime(rate, ctx.currentTime, 0.1);
        },
        stop() {
          g.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
          setTimeout(() => { nodes.forEach((n) => { try { n.stop(); } catch (e) {} }); g.disconnect(); }, 600);
        }
      };
    }

    startAmbience() {
      const ctx = this.ctx, t = ctx.currentTime;
      const amb = ctx.createGain();
      amb.gain.value = 0.5;
      amb.connect(this.master);
      amb.connect(this.reverb);
      // drone grave
      [36.7, 37.1, 55.2].forEach((f) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth'; o.frequency.value = f;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 140;
        const g = ctx.createGain(); g.gain.value = 0.12;
        o.connect(lp).connect(g).connect(amb);
        o.start(t);
      });
      // bourdonnement des néons (100 Hz)
      const hum = ctx.createOscillator();
      hum.type = 'square'; hum.frequency.value = 100;
      const hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 200; hf.Q.value = 5;
      const hg = ctx.createGain(); hg.gain.value = 0.025;
      hum.connect(hf).connect(hg).connect(amb);
      hum.start(t);
      // vent dans la toiture
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuf; n.loop = true;
      const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 400; nf.Q.value = 0.6;
      const ng = ctx.createGain(); ng.gain.value = 0.05;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
      const lg = ctx.createGain(); lg.gain.value = 0.04;
      lfo.connect(lg).connect(ng.gain);
      n.connect(nf).connect(ng).connect(amb);
      n.start(t); lfo.start(t);
      this.amb = amb;

      // battement de cœur
      this.heart = ctx.createGain();
      this.heart.gain.value = 0;
      this.heart.connect(this.master);
      this.nextBeat = 0;

      // bruits métalliques aléatoires au loin
      const clank = () => {
        if (!this.ok) return;
        const a = Math.random() * Math.PI * 2, d = 12 + Math.random() * 20;
        const x = this.listener.x + Math.cos(a) * d, z = this.listener.z + Math.sin(a) * d;
        const r = Math.random();
        if (r < 0.35) this.play('kick', x, z);
        else if (r < 0.55) this.play('whisper');
        else {
          const o = this.out(x, z, 45, 0.5);
          const tt = ctx.currentTime;
          this.tone(o, tt, 2.5, 'triangle', 200 + Math.random() * 600, 190 + Math.random() * 500, 0.25);
          this.noise(o, tt, 0.2, 'bandpass', 2000, 3, 0.4);
        }
        setTimeout(clank, 7000 + Math.random() * 14000);
      };
      setTimeout(clank, 5000);
    }

    /* rythme cardiaque en fonction de la proximité du tueur (0..1) */
    heartbeat(intensity, dt) {
      if (!this.ok) return;
      const ctx = this.ctx;
      this.heart.gain.setTargetAtTime(intensity * 0.9, ctx.currentTime, 0.2);
      if (intensity <= 0.01) return;
      this.nextBeat -= dt;
      if (this.nextBeat <= 0) {
        const bpm = 60 + intensity * 90;
        this.nextBeat = 60 / bpm;
        const t = ctx.currentTime;
        this.tone(this.heart, t, 0.18, 'sine', 62, 38, 1);
        this.tone(this.heart, t + 0.2, 0.16, 'sine', 55, 35, 0.7);
      }
    }
  }

  /* =====================================================================
     Couche « horreur » : sons plus viscéraux et ambiance oppressante.
     Remplace ou complète les sons de base ci-dessus.
     ===================================================================== */
  const P = AudioEngine.prototype;

  /* saturation (WaveShaper) : rend les sons crasseux, métalliques */
  P.dist = function (dest, amount) {
    const ctx = this.ctx;
    const ws = ctx.createWaveShaper();
    const n = 1024, c = new Float32Array(n), k = amount || 20;
    for (let i = 0; i < n; i++) { const x = (i / n) * 2 - 1; c[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); }
    ws.curve = c;
    ws.oversample = '2x';
    ws.connect(dest);
    return ws;
  };
  /* voix hurlante : deux voix désaccordées, formants, gigue */
  P.voice = function (dest, t, dur, f0, peak, end, gain, rough) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(gain, t + 0.04);
    out.gain.setValueAtTime(gain, t + dur * 0.55);
    out.gain.exponentialRampToValueAtTime(0.001, t + dur);
    const sat = this.dist(dest, rough || 6);
    out.connect(sat);
    const nodes = [];
    for (const det of [1, 1.013]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0 * det, t);
      o.frequency.exponentialRampToValueAtTime(peak * det, t + 0.12);
      o.frequency.exponentialRampToValueAtTime(end * det, t + dur);
      // gigue de la voix qui se brise
      const j = ctx.createOscillator(); j.type = 'square'; j.frequency.value = 11 + Math.random() * 9;
      const jg = ctx.createGain(); jg.gain.value = peak * 0.05;
      j.connect(jg).connect(o.frequency);
      [[850, 1], [1250, 0.7], [2850, 0.4], [3600, 0.2]].forEach(([f, g]) => {
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * (peak / 700); bp.Q.value = 5;
        const bg = ctx.createGain(); bg.gain.value = g * 0.6;
        o.connect(bp).connect(bg).connect(out);
      });
      o.start(t); j.start(t); o.stop(t + dur + 0.05); j.stop(t + dur + 0.05);
      nodes.push(o);
    }
    // souffle rauque
    this.noise(out, t, dur, 'bandpass', 2400, 1.2, 0.35, 0.03);
    return out;
  };

  P.horror = function (name, x, z, opt) {
    const ctx = this.ctx, t = ctx.currentTime;
    const O = (maxD, g) => this.out(x, z, maxD, g);
    switch (name) {
      case 'hit': {
        // impact dans la chair + foret qui hurle
        const o = O(45, 1);
        const d = this.dist(o, 30);
        this.tone(d, t, 0.35, 'sine', 110, 32, 1.0);
        const f = this.noise(o, t, 0.4, 'bandpass', 900, 3, 1.0, 0.004);
        f.frequency.exponentialRampToValueAtTime(180, t + 0.35); // « splotch » humide
        this.noise(o, t + 0.02, 0.18, 'lowpass', 600, 4, 0.8);
        this.tone(d, t, 0.45, 'sawtooth', 2100, 700, 0.18, 0.01);
        for (let i = 0; i < 4; i++) this.noise(o, t + 0.05 + Math.random() * 0.2, 0.05, 'bandpass', 300 + Math.random() * 500, 6, 0.6); // éclaboussures
        return true;
      }
      case 'scream': {
        const p = opt.pitch || 1;
        const o = O(60, 0.75);
        this.voice(o, t, 1.5 + Math.random() * 0.4, 330 * p, 780 * p, 260 * p, 0.8, 8);
        return true;
      }
      case 'groan': {
        const p = opt.pitch || 1;
        const o = O(16, 0.35);
        this.voice(o, t, 1.1, 170 * p, 220 * p, 120 * p, 0.5, 3);
        return true;
      }
      case 'death': {
        const o = O(90, 1);
        const d = this.dist(o, 40);
        // foret qui broie
        const dr = this.tone(d, t, 2.6, 'sawtooth', 900, 260, 0.35, 0.05);
        // os qui craquent
        for (let i = 0; i < 18; i++) this.noise(o, t + 0.15 + i * 0.09 + Math.random() * 0.05, 0.06, 'bandpass', 1200 + Math.random() * 2500, 9, 0.9);
        // chair écrasée
        this.noise(o, t + 0.2, 1.4, 'lowpass', 400, 6, 1.0, 0.1);
        this.tone(d, t, 4.0, 'sine', 70, 22, 1.0, 0.2);
        this.voice(o, t, 1.2, 380, 900, 200, 0.9, 12);
        this.play('stinger', null, null, { soft: true });
        return true;
      }
      case 'clamp': {
        const o = O(55, 1);
        const d = this.dist(o, 25);
        for (let i = 0; i < 12; i++) this.noise(o, t + i * 0.06, 0.06, 'bandpass', 2200 + i * 60, 8, 0.55); // filetage de la vis
        this.tone(d, t + 0.7, 1.2, 'sawtooth', 65, 28, 0.8);
        this.noise(o, t + 0.7, 0.4, 'lowpass', 500, 5, 1.0);
        for (let i = 0; i < 5; i++) this.noise(o, t + 0.75 + i * 0.05, 0.05, 'bandpass', 1600 + Math.random() * 1500, 10, 0.7); // craquements
        return true;
      }
      case 'stinger': {
        // accord dissonant brutal (l'Opérateur t'a vu)
        const o = this.out(null, null, 0, opt.soft ? 0.45 : 0.9);
        const d = this.dist(o, 10);
        [98, 103.8, 138.6, 146.8, 277.2, 293.7, 587].forEach((f, i) => {
          this.tone(d, t, 2.6, 'sawtooth', f, f * (i % 2 ? 0.97 : 1.02), 0.16, 0.01);
        });
        this.noise(o, t, 1.2, 'highpass', 3500, 0.7, 0.7, 0.005);
        this.tone(o, t, 2.5, 'sine', 48, 28, 1.0, 0.005);
        // crissement de violon
        this.tone(d, t + 0.05, 1.6, 'sawtooth', 2400, 1900, 0.12, 0.02);
        return true;
      }
      case 'breath': {
        // respiration rauque à travers le masque de soudeur
        const o = O(18, 0.55);
        const inh = this.noise(o, t, 1.1, 'bandpass', 700, 2.5, 0.5, 0.5);
        inh.frequency.linearRampToValueAtTime(1100, t + 1.0);
        const exh = this.noise(o, t + 1.25, 1.4, 'bandpass', 500, 2, 0.7, 0.15);
        exh.frequency.linearRampToValueAtTime(260, t + 2.5);
        const d = this.dist(o, 15);
        this.tone(d, t + 1.25, 1.2, 'sawtooth', 58, 50, 0.12, 0.2); // râle
        return true;
      }
      case 'growl': {
        const o = O(30, 0.8);
        const d = this.dist(o, 50);
        const g = this.tone(d, t, 1.6, 'sawtooth', 62, 44, 0.45, 0.15);
        const lfo = ctx.createOscillator(); lfo.frequency.value = 23;
        const lg = ctx.createGain(); lg.gain.value = 9;
        lfo.connect(lg).connect(g.frequency); lfo.start(t); lfo.stop(t + 1.7);
        this.noise(o, t, 1.5, 'bandpass', 380, 3, 0.5, 0.2);
        return true;
      }
      case 'whisper': {
        // chuchotements qui tournent autour de la tête
        for (let v = 0; v < 3; v++) {
          const a = Math.random() * Math.PI * 2;
          const o = this.out(this.listener.x + Math.cos(a) * 3, this.listener.z + Math.sin(a) * 3, 40, 0.3);
          const tt = t + v * 0.35;
          for (let s = 0; s < 5; s++) {
            this.noise(o, tt + s * 0.16, 0.14, 'bandpass', 2200 + Math.random() * 2500, 7, 0.55, 0.03);
          }
        }
        return true;
      }
      case 'scrape': {
        // raclement métallique dans le noir
        const o = O(60, 0.6);
        const f = this.noise(o, t, 3.2, 'bandpass', 900, 18, 0.9, 0.4);
        f.frequency.linearRampToValueAtTime(2600 + Math.random() * 1500, t + 3);
        this.tone(o, t, 3.5, 'triangle', 420 + Math.random() * 200, 380, 0.08, 0.5);
        return true;
      }
      case 'distantScream': {
        const o = O(200, 0.35);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300;
        lp.connect(o);
        this.voice(lp, t, 2.0, 300, 700, 230, 0.7, 4);
        return true;
      }
      case 'chains': {
        const o = O(40, 0.5);
        for (let i = 0; i < 14; i++) this.noise(o, t + i * 0.07 + Math.random() * 0.05, 0.08, 'bandpass', 3500 + Math.random() * 3000, 12, 0.4);
        return true;
      }
      case 'drip': {
        const o = O(25, 0.25);
        this.tone(o, t, 0.12, 'sine', 1800, 700, 0.6);
        return true;
      }
    }
    return false;
  };

  /* le jeu appelle play() : on passe d'abord par la couche horreur */
  const basePlay = P.play;
  P.play = function (name, x, z, opt) {
    if (!this.ok) return;
    if (this.horror(name, x, z, opt || {})) return;
    return basePlay.call(this, name, x, z, opt);
  };

  /* boucles supplémentaires */
  const baseLoop = P.loop;
  P.loop = function (kind) {
    if (!this.ok || (kind !== 'chase' && kind !== 'terror' && kind !== 'killer')) return baseLoop.call(this, kind);
    const ctx = this.ctx, t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.value = 0;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { g.connect(pan); pan.connect(this.master); pan.connect(this.reverb); } else g.connect(this.master);
    const nodes = [];
    const start = (n) => { n.start(t); nodes.push(n); return n; };
    if (kind === 'chase') {
      // musique de poursuite : percussions industrielles + cordes qui hurlent
      const sat = this.dist(g, 8);
      const kick = start(ctx.createOscillator()); kick.type = 'sine'; kick.frequency.value = 46;
      const kg = ctx.createGain(); kg.gain.value = 0;
      const gate = start(ctx.createOscillator()); gate.type = 'square'; gate.frequency.value = 2.25;
      const gg = ctx.createGain(); gg.gain.value = 0.55;
      gate.connect(gg).connect(kg.gain);
      kick.connect(kg).connect(sat);
      // tôle frappée à contretemps
      const n = start(ctx.createBufferSource()); n.buffer = this.noiseBuf; n.loop = true;
      const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2600; nf.Q.value = 6;
      const ng = ctx.createGain(); ng.gain.value = 0;
      const gate2 = start(ctx.createOscillator()); gate2.type = 'square'; gate2.frequency.value = 4.5;
      const g2 = ctx.createGain(); g2.gain.value = 0.18;
      gate2.connect(g2).connect(ng.gain);
      n.connect(nf).connect(ng).connect(g);
      // cluster de cordes stridentes, trémolo
      const strings = ctx.createGain(); strings.gain.value = 0.12;
      const trem = start(ctx.createOscillator()); trem.frequency.value = 9;
      const tg = ctx.createGain(); tg.gain.value = 0.08;
      trem.connect(tg).connect(strings.gain);
      strings.connect(sat);
      [415.3, 440, 466.2, 622.3, 880.4].forEach((f) => {
        const o = start(ctx.createOscillator()); o.type = 'sawtooth'; o.frequency.value = f;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 1.5;
        o.connect(bp).connect(strings);
      });
      // nappe grave
      [41.2, 43.65].forEach((f) => {
        const o = start(ctx.createOscillator()); o.type = 'sawtooth'; o.frequency.value = f;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160;
        const og = ctx.createGain(); og.gain.value = 0.25;
        o.connect(lp).connect(og).connect(g);
      });
    } else if (kind === 'terror') {
      // nappe qui monte quand l'Opérateur approche
      [233.1, 246.9, 349.2, 370].forEach((f, i) => {
        const o = start(ctx.createOscillator()); o.type = i < 2 ? 'sawtooth' : 'triangle'; o.frequency.value = f;
        const lf = start(ctx.createOscillator()); lf.frequency.value = 0.13 + i * 0.07;
        const lfg = ctx.createGain(); lfg.gain.value = f * 0.01;
        lf.connect(lfg).connect(o.frequency);
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 3; bp.Q.value = 2;
        const og = ctx.createGain(); og.gain.value = 0.07;
        o.connect(bp).connect(og).connect(g);
      });
      const sub = start(ctx.createOscillator()); sub.type = 'sine'; sub.frequency.value = 31;
      const sg = ctx.createGain(); sg.gain.value = 0.5;
      sub.connect(sg).connect(g);
    } else if (kind === 'killer') {
      // présence de l'Opérateur : moteur du foret au ralenti + gargouillis
      const sat = this.dist(g, 20);
      const o = start(ctx.createOscillator()); o.type = 'sawtooth'; o.frequency.value = 38;
      const lfo = start(ctx.createOscillator()); lfo.frequency.value = 5.5;
      const lg = ctx.createGain(); lg.gain.value = 6;
      lfo.connect(lg).connect(o.frequency);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
      const og = ctx.createGain(); og.gain.value = 0.35;
      o.connect(lp).connect(og).connect(sat);
      const n = start(ctx.createBufferSource()); n.buffer = this.noiseBuf; n.loop = true;
      const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 5200; nf.Q.value = 8;
      const ng = ctx.createGain(); ng.gain.value = 0.06;
      n.connect(nf).connect(ng).connect(g);
    }
    const self = this;
    return {
      update(x, z, maxD, gain) {
        let gg = gain;
        if (x != null) {
          const dx = x - self.listener.x, dz = z - self.listener.z, d = Math.hypot(dx, dz);
          const att = TZ.clamp(1 - d / maxD, 0, 1);
          gg *= att * att;
          if (pan) {
            const rx = -Math.cos(self.listener.yaw), rz = Math.sin(self.listener.yaw);
            pan.pan.setTargetAtTime(d > 0.01 ? TZ.clamp((dx * rx + dz * rz) / d, -1, 1) * 0.8 : 0, ctx.currentTime, 0.05);
          }
        }
        g.gain.setTargetAtTime(gg, ctx.currentTime, 0.15);
      },
      stop() {
        g.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
        setTimeout(() => { nodes.forEach((n) => { try { n.stop(); } catch (e) {} }); g.disconnect(); }, 1200);
      }
    };
  };

  /* ambiance : drone dissonant, grondement, acouphène, événements sinistres */
  P.startAmbience = function () {
    const ctx = this.ctx, t = ctx.currentTime;
    const amb = ctx.createGain();
    amb.gain.value = 0.55;
    amb.connect(this.master);
    amb.connect(this.reverb);
    // drone : seconde mineure + triton, battements lents
    [32.7, 34.6, 46.25, 49.0].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 120;
      const g = ctx.createGain(); g.gain.value = 0.11;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.03 + i * 0.017;
      const lg = ctx.createGain(); lg.gain.value = 0.07;
      lfo.connect(lg).connect(g.gain);
      o.connect(lp).connect(g).connect(amb);
      o.start(t); lfo.start(t);
    });
    // grondement sourd du bâtiment
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 70;
    const ng = ctx.createGain(); ng.gain.value = 0.35;
    n.connect(nf).connect(ng).connect(amb); n.start(t);
    // vent qui siffle dans la toiture
    const w = ctx.createBufferSource(); w.buffer = this.noiseBuf; w.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 520; wf.Q.value = 8;
    const wg = ctx.createGain(); wg.gain.value = 0.03;
    const wl = ctx.createOscillator(); wl.frequency.value = 0.05;
    const wlg = ctx.createGain(); wlg.gain.value = 300;
    wl.connect(wlg).connect(wf.frequency);
    w.connect(wf).connect(wg).connect(amb); w.start(t); wl.start(t);
    // acouphène aigu très faible
    const tin = ctx.createOscillator(); tin.type = 'sine'; tin.frequency.value = 7300;
    const tg = ctx.createGain(); tg.gain.value = 0.006;
    tin.connect(tg).connect(amb); tin.start(t);
    // bourdonnement des néons
    const hum = ctx.createOscillator(); hum.type = 'square'; hum.frequency.value = 100;
    const hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 200; hf.Q.value = 5;
    const hg = ctx.createGain(); hg.gain.value = 0.02;
    hum.connect(hf).connect(hg).connect(amb); hum.start(t);
    this.amb = amb;

    this.heart = ctx.createGain();
    this.heart.gain.value = 0;
    this.heart.connect(this.master);
    this.heartSat = this.dist(this.heart, 4);
    this.nextBeat = 0;

    // événements aléatoires
    const evt = () => {
      if (!this.ok) return;
      const a = Math.random() * Math.PI * 2, d = 10 + Math.random() * 22;
      const x = this.listener.x + Math.cos(a) * d, z = this.listener.z + Math.sin(a) * d;
      const r = Math.random();
      if (r < 0.2) this.play('scrape', x, z);
      else if (r < 0.35) this.play('whisper');
      else if (r < 0.47) this.play('distantScream', x, z);
      else if (r < 0.62) this.play('chains', x, z);
      else if (r < 0.75) this.play('kick', x, z);
      else if (r < 0.88) { for (let i = 0; i < 4; i++) setTimeout(() => this.play('drip', x, z), i * 900); }
      else {
        const o = this.out(x, z, 50, 0.5);
        const tt = ctx.currentTime;
        this.tone(o, tt, 4, 'sawtooth', 52, 40, 0.3, 1.0); // tôle qui gémit
        this.tone(o, tt, 4, 'triangle', 310, 290, 0.06, 1.5);
      }
      setTimeout(evt, 5000 + Math.random() * 11000);
    };
    setTimeout(evt, 4000);
  };

  /* cœur : plus grave, plus lourd, saturé */
  P.heartbeat = function (intensity, dt) {
    if (!this.ok) return;
    const ctx = this.ctx;
    this.heart.gain.setTargetAtTime(intensity * 1.1, ctx.currentTime, 0.2);
    if (intensity <= 0.01) return;
    this.nextBeat -= dt;
    if (this.nextBeat <= 0) {
      const bpm = 55 + intensity * 100;
      this.nextBeat = 60 / bpm;
      const t = ctx.currentTime;
      this.tone(this.heartSat, t, 0.22, 'sine', 58, 30, 1);
      this.tone(this.heartSat, t + 0.21, 0.2, 'sine', 50, 28, 0.75);
      this.noise(this.heart, t, 0.08, 'lowpass', 200, 1, 0.5);
    }
  };

  TZ.audio = new AudioEngine();
})();
