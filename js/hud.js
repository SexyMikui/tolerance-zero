/* DEAD BY CASTELLS — interface en jeu */
(function () {
  'use strict';
  const TZ = window.TZ;
  const $ = (s) => document.querySelector(s);

  class HUD {
    constructor() {
      this.root = $('#hud');
      this.obj = $('#hud-obj');
      this.team = $('#hud-team');
      this.promptEl = $('#hud-prompt');
      this.prog = $('#hud-prog');
      this.progBar = $('#hud-prog .bar i');
      this.progLabel = $('#hud-prog .lbl');
      this.feed = $('#hud-feed');
      this.skill = $('#hud-skill');
      this.sctx = this.skill.getContext('2d');
      this.abil = $('#hud-abil');
      this.cross = $('#hud-cross');
      this.slats = $('#hud-slats');
      this.big = $('#hud-big');
      this.bloodEl = $('#hud-blood');
      this.splashEl = $('#hud-splash');
      this.splashA = 0;
      this.lastTeam = '';
    }
    show(on, mode) {
      const lab = (id, a) => { const el = document.querySelector(id); if (el) el.textContent = TZ.keyLabel(TZ.binds[a]); };
      lab('#ab-chip b', 'chips'); lab('#ab-g00 span', 'g00');
      this.root.style.display = on ? 'block' : 'none';
      this.root.className = mode || '';
      this.cross.style.display = mode === 'killer' ? 'block' : 'none';
      this.abil.style.display = mode === 'killer' ? 'flex' : 'none';
      this.feed.innerHTML = '';
      this.lastTeam = '';
      if (this.splashEl) { this.splashA = 0; this.splashEl.style.opacity = 0; this.bloodEl.style.opacity = 0; this._bl = 0; }
    }
    objectives(left, powered, collapse, doorsOpen) {
      let h;
      if (!powered) h = `<b>${left}</b> pièce${left > 1 ? 's' : ''} conforme${left > 1 ? 's' : ''} à usiner pour alimenter les portes`;
      else if (!doorsOpen) h = '<b class="pw">⚡ Portes alimentées</b> — ouvre une porte sectionnelle';
      else h = '<b class="pw">🚪 Une porte est ouverte</b> — fuis l\'atelier !';
      if (collapse != null) h += `<div class="collapse">Fermeture de l'atelier : <b>${Math.ceil(collapse)} s</b></div>`;
      if (this.obj._h !== h) { this.obj.innerHTML = h; this.obj._h = h; }
    }
    teamPanel(list) {
      const ICON = { normal: '🙂', act: '🔧', vault: '🙂', down: '🩸', carried: '⛓', clamped: '🗜', hidden: '🚪', dead: '💀', escaped: '🏃' };
      let html = '';
      for (const s of list) {
        let st = s.state;
        let icon = ICON[st] || '🙂';
        if (st === 'normal' || st === 'act' || st === 'vault') icon = s.health >= 2 ? '🟢' : '🟠';
        if (st === 'hidden') icon = s.health >= 2 ? '🟢' : '🟠';
        const pips = [0, 1].map((i) => `<i class="${s.stage > i ? 'on' : ''}"></i>`).join('');
        const bar = st === 'clamped' ? `<div class="cbar"><i style="width:${(s.clampT / 60) * 100}%"></i></div>` : '';
        html += `<div class="mate ${st}${s.isPlayer ? ' me' : ''}"><span class="ic">${icon}</span><span class="nm">${s.def.name}</span><span class="pips">${pips}</span>${bar}</div>`;
      }
      if (html !== this.lastTeam) { this.team.innerHTML = html; this.lastTeam = html; }
    }
    prompt(t) {
      if (this.promptEl._t === t) return;
      this.promptEl._t = t;
      this.promptEl.style.display = t ? 'block' : 'none';
      if (t) this.promptEl.innerHTML = t;
    }
    progress(label, v, col) {
      if (v == null) { this.prog.style.display = 'none'; return; }
      this.prog.style.display = 'block';
      this.progBar.style.width = TZ.clamp(v, 0, 1) * 100 + '%';
      this.progBar.style.background = col || '';
      if (this.progLabel._t !== label) { this.progLabel.textContent = label; this.progLabel._t = label; }
    }
    msg(t, cls) {
      const d = document.createElement('div');
      d.className = 'm ' + (cls || '');
      d.innerHTML = t;
      this.feed.appendChild(d);
      setTimeout(() => d.classList.add('out'), 4200);
      setTimeout(() => d.remove(), 5000);
      while (this.feed.children.length > 5) this.feed.firstChild.remove();
    }
    bigText(t, ms) {
      this.big.innerHTML = t;
      this.big.classList.add('on');
      clearTimeout(this._bt);
      this._bt = setTimeout(() => this.big.classList.remove('on'), ms || 2500);
    }
    abilities(k) {
      const set = (id, ratio, label, active) => {
        const el = document.getElementById(id);
        el.querySelector('i').style.height = (1 - ratio) * 100 + '%';
        el.classList.toggle('ready', ratio >= 1);
        el.classList.toggle('active', !!active);
      };
      set('ab-g00', k.g00, 'G00', k.g00Active);
      set('ab-chip', k.chip, 'Copeaux');
    }
    /* bords de l'écran ensanglantés (blessure) */
    blood(level, t) {
      const v = level > 0 ? level * (0.75 + 0.25 * Math.sin(t * 3)) : 0;
      if (Math.abs((this._bl || 0) - v) > 0.02) { this.bloodEl.style.opacity = v.toFixed(2); this._bl = v; }
      if (this.splashA > 0) {
        this.splashA = Math.max(0, this.splashA - 0.01);
        this.splashEl.style.opacity = this.splashA.toFixed(3);
      }
    }
    /* giclée de sang sur l'écran */
    bloodSplash(strength) {
      if (!strength) return;
      if (!this.splatURL) this.splatURL = TZ.tex.splat.image.toDataURL();
      const n = 2 + Math.floor(Math.random() * 3);
      const imgs = [], pos = [], size = [];
      for (let i = 0; i < n; i++) {
        imgs.push(`url(${this.splatURL})`);
        pos.push(`${Math.random() * 100}% ${Math.random() * 100}%`);
        const s = 12 + Math.random() * 20;
        size.push(`${s}vmax ${s}vmax`);
      }
      this.splashEl.style.backgroundImage = imgs.join(',');
      this.splashEl.style.backgroundPosition = pos.join(',');
      this.splashEl.style.backgroundSize = size.join(',');
      this.splashA = Math.min(1, strength);
      this.splashEl.style.opacity = this.splashA;
    }
    crosshair(on) { this.cross.style.display = on ? 'block' : 'none'; }
    lockerView(on) { this.slats.style.display = on ? 'block' : 'none'; }
    /* le test de cote : comparateur à aiguille */
    drawSkill(sc) {
      if (!sc) { this.skill.style.display = 'none'; return; }
      this.skill.style.display = 'block';
      const c = this.sctx, W = 180, R = 70;
      c.clearRect(0, 0, W, W);
      c.save();
      c.translate(W / 2, W / 2);
      // cadran
      c.fillStyle = 'rgba(10,12,14,0.75)';
      c.beginPath(); c.arc(0, 0, R + 10, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(230,230,230,0.9)';
      c.lineWidth = 3;
      c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.stroke();
      // graduations
      for (let i = 0; i < 50; i++) {
        const a = (i / 50) * Math.PI * 2 - Math.PI / 2;
        const l = i % 5 ? 6 : 12;
        c.lineWidth = i % 5 ? 1 : 2;
        c.beginPath();
        c.moveTo(Math.cos(a) * (R - l), Math.sin(a) * (R - l));
        c.lineTo(Math.cos(a) * R, Math.sin(a) * R);
        c.stroke();
      }
      const A = (f) => f * Math.PI * 2 - Math.PI / 2;
      // zone de tolérance
      c.lineWidth = 10;
      c.strokeStyle = 'rgba(255,255,255,0.85)';
      c.beginPath(); c.arc(0, 0, R - 5, A(sc.zone), A(sc.zone + sc.len)); c.stroke();
      c.strokeStyle = '#ffcf33';
      c.beginPath(); c.arc(0, 0, R - 5, A(sc.zone), A(sc.zone + sc.great)); c.stroke();
      // aiguille
      if (sc.started) {
        const a = A(sc.pos);
        c.strokeStyle = '#ff3020';
        c.lineWidth = 3;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * (R + 4), Math.sin(a) * (R + 4)); c.stroke();
      }
      c.fillStyle = '#ddd';
      c.beginPath(); c.arc(0, 0, 6, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff';
      c.font = 'bold 13px sans-serif';
      c.textAlign = 'center';
      c.fillText(TZ.keyLabel(TZ.binds.action).toUpperCase(), 0, 32);
      c.font = '10px monospace';
      c.fillText('IT ± 0,02', 0, -24);
      c.restore();
    }
  }
  TZ.HUD = HUD;
})();
