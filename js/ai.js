/* DEAD BY CASTELLS — intelligences artificielles */
(function () {
  'use strict';
  const TZ = window.TZ;

  /* suivi de chemin commun */
  function follow(ai, e, who, dt) {
    const p = ai.path;
    if (!p || ai.pi >= p.length) { e.moveX = e.moveZ = 0; return true; }
    let wp = p[ai.pi];
    let d = TZ.dist(e.x, e.z, wp.x, wp.z);
    while (d < (wp.special ? 0.25 : 0.45) && ai.pi < p.length - 1) {
      ai.pi++;
      wp = p[ai.pi];
      d = TZ.dist(e.x, e.z, wp.x, wp.z);
    }
    if (ai.pi === p.length - 1 && d < 0.35) { e.moveX = e.moveZ = 0; return true; }
    e.moveX = (wp.x - e.x) / (d || 1);
    e.moveZ = (wp.z - e.z) / (d || 1);
    // détection de blocage
    ai.stuckT = (ai.stuckT || 0) + dt;
    if (ai.stuckT > 1.2) {
      const moved = TZ.dist(e.x, e.z, ai.sx || 0, ai.sz || 0);
      if (moved < 0.25) ai.path = null;
      ai.sx = e.x; ai.sz = e.z; ai.stuckT = 0;
    }
    return false;
  }
  function nextSpecial(ai) {
    const p = ai.path;
    if (!p) return null;
    for (let i = ai.pi; i < Math.min(p.length, ai.pi + 2); i++) if (p[i].special) return p[i];
    return null;
  }

  /* ================= étudiants ================= */
  class SurvivorAI {
    constructor(game, s) {
      this.g = game; this.s = s;
      this.mode = 'work';
      this.path = null; this.pi = 0;
      this.goal = null; this.goalObj = null;
      this.repathT = 0; this.thinkT = Math.random();
      this.fleeT = 0; this.fleeing = false;
      this.hideT = 0;
      this.braveness = 0.4 + Math.random() * 0.6;
    }
    go(x, z) {
      const s = this.s;
      this.goal = { x, z };
      this.path = this.g.world.findPath(s.x, s.z, x, z, 's');
      this.pi = 0;
      this.repathT = 1.5 + Math.random();
    }
    update(dt) {
      const s = this.s, g = this.g, k = g.killer, W = g.world;
      if (s.state === 'carried' || s.state === 'clamped' || s.state === 'vault') { this.path = null; return; }
      const dK = TZ.dist(s.x, s.z, k.x, k.z);
      const seesK = dK < 30 && W.los(s.x, s.z, k.x, k.z) && s.state !== 'hidden';
      const toMe = (s.x - k.x) * Math.sin(k.yaw) + (s.z - k.z) * Math.cos(k.yaw);
      const facingMe = toMe / (dK || 1) > 0.6;
      const kChasingMe = k.ai ? (k.ai.mode === 'chase' && k.ai.target === s) : (seesK && dK < 14 && facingMe);
      const direct = (kChasingMe && dK < 20) || s.hasteT > 0 || dK < 4.5;
      const threat = s.state !== 'down' && (direct || (seesK && dK < 15 && facingMe) || (dK < 9 && facingMe));
      if (threat) { if (this.fleeT <= 0) this.fleeId = (this.fleeId || 0) + 1; this.fleeT = Math.max(this.fleeT, direct ? 4 + Math.random() * 3 : 2 + Math.random() * 2); }
      if (this.fleeT > 0) this.fleeT -= dt * (seesK && kChasingMe ? 0.3 : 1);
      this.fleeing = this.fleeT > 0 && s.state !== 'down';
      s.run = true;
      s.crouch = false;

      if (s.state === 'hidden') {
        this.hideT -= dt;
        if (this.hideT <= 0 && dK > 9) { g.exitLocker(s); this.fleeT = 0; }
        return;
      }
      if (s.state === 'down') {
        this.repathT -= dt;
        if (this.repathT <= 0 || !this.path) {
          // ramper loin du tueur, vers un camarade
          const mates = g.survivors.filter((o) => o !== s && o.state === 'normal');
          let tx, tz;
          if (mates.length && dK > 8) { const m = mates[0]; tx = m.x; tz = m.z; }
          else { const a = Math.atan2(s.x - k.x, s.z - k.z); tx = s.x + Math.sin(a) * 6; tz = s.z + Math.cos(a) * 6; }
          this.go(tx, tz);
        }
        follow(this, s, 's', dt);
        return;
      }
      if (s.state === 'act') {
        if (this.fleeing && s.act.type !== 'drop') g.stopAct(s);
        else {
          // en usinant, on réévalue les priorités (secours, portes…)
          if (s.act.type === 'repair') {
            this.thinkT -= dt;
            if (this.thinkT <= 0) {
              this.thinkT = 1.0;
              const cur = s.act.target;
              this.mode = 'work'; this.goalObj = cur;
              this.decide(dK);
              if (this.mode !== 'work' || this.goalObj !== cur) g.stopAct(s);
            }
          }
          return;
        }
      }
      // en train d'être soigné : on ne bouge pas
      if (g.time - (s.healT || 0) < 0.4 && !this.fleeing) { s.moveX = s.moveZ = 0; return; }

      if (this.fleeing) { this.flee(dt, dK, seesK); return; }
      this.thinkT -= dt;
      if (this.thinkT <= 0) { this.thinkT = 0.6; this.decide(dK); }
      this.execute(dt);
    }

    decide(dK) {
      const s = this.s, g = this.g, W = g.world, k = g.killer;
      // 1. sortie
      if (g.powered) {
        const open = W.doors.find((d) => d.open);
        if (open) { this.setMode('exit', open, open.x, open.z + open.outward * 3.5); return; }
        let best = null, bd = 1e9;
        for (const d of W.doors) { const dd = TZ.dist(s.x, s.z, d.boxX, d.boxZ) + (TZ.dist(k.x, k.z, d.boxX, d.boxZ) < 10 ? 30 : 0); if (dd < bd) { bd = dd; best = d; } }
        this.setMode('door', best, best.boxX, best.boxZ - best.outward * 0.8);
        return;
      }
      // 2. secourir un camarade bridé
      for (const c of W.clamps) {
        const o = c.occupant;
        if (!o || o.state !== 'clamped' || o === s) continue;
        if (c.rescuer && c.rescuer !== s && c.rescuer.alive && c.rescuer.ai && c.rescuer.ai.goalObj === c) continue;
        const kd = TZ.dist(k.x, k.z, c.x, c.z);
        const urgent = o.clampT < 35 || o.stage >= 2;
        const busy = (k.ai && k.ai.mode === 'chase' && k.ai.target && k.ai.target !== s) || k.carrying;
        if (kd > (urgent ? 9 : 14) * (1.3 - this.braveness * 0.5) || (busy && kd > 7)) {
          c.rescuer = s;
          this.setMode('rescue', c, c.x, c.z + 1.0);
          return;
        }
      }
      // 3. soigner / relever
      if (TZ.dist(s.x, s.z, k.x, k.z) > 14) {
        for (const o of g.survivors) {
          if (o === s || o.health >= 2 || !(o.state === 'normal' || o.state === 'down' || o.state === 'act')) continue;
          if (TZ.dist(s.x, s.z, o.x, o.z) > (o.state === 'down' ? 30 : 5)) continue;
          if (o.state !== 'down' && TZ.dist(s.x, s.z, k.x, k.z) < 24) continue;
          if (TZ.dist(o.x, o.z, k.x, k.z) < 12) continue;
          if (o.healer && o.healer !== s && o.healer.ai && o.healer.ai.goalObj === o) continue;
          o.healer = s;
          this.setMode('heal', o, o.x, o.z);
          return;
        }
      }
      // 4. usiner
      if (this.mode === 'work' && this.goalObj && !this.goalObj.done && !this.goalObj.dead && TZ.dist(k.x, k.z, this.goalObj.x, this.goalObj.z) > 8) return;
      let best = null, bs = 1e9;
      for (const m of W.machines) {
        if (m.done || m.dead) continue;
        let sc = TZ.dist(s.x, s.z, m.x, m.z) - m.progress * 25 + m.workers.size * 6;
        if (TZ.dist(k.x, k.z, m.x, m.z) < 12) sc += 40;
        if (sc < bs) { bs = sc; best = m; }
      }
      if (best) {
        // place libre autour de la machine
        const used = new Set();
        for (const o of g.survivors) if (o !== s && o.ai && o.ai.goalObj === best && o.ai.slot != null) used.add(o.ai.slot);
        let slot = 0;
        for (let i = 0; i < best.standOff.length; i++) if (!used.has(i)) { slot = i; break; }
        this.slot = slot;
        const sp = best.standOff[slot];
        this.setMode('work', best, sp[0], sp[1]);
      }
    }
    setMode(mode, obj, x, z) {
      if (this.mode === mode && this.goalObj === obj && this.path) return;
      this.mode = mode;
      this.goalObj = obj;
      this.go(x, z);
    }
    execute(dt) {
      const s = this.s, g = this.g;
      if (!this.goal) { s.moveX = s.moveZ = 0; return; }
      if (this.mode === 'heal' && this.goalObj) { this.goal.x = this.goalObj.x; this.goal.z = this.goalObj.z; }
      this.repathT -= dt;
      if (!this.path || this.repathT <= 0) this.go(this.goal.x, this.goal.z);
      s.speed = TZ.SPEED.run;
      // à portée d'action ?
      const obj = this.goalObj;
      const ctx = g.survivorContext(s);
      if (this.mode === 'work' && obj && ctx.e && ctx.e.label.indexOf(obj.name) >= 0 && TZ.dist(s.x, s.z, this.goal.x, this.goal.z) < 1.0) { g.startAct(s, 'repair', obj); return; }
      if (this.mode === 'rescue' && TZ.dist(s.x, s.z, obj.x, obj.z + 0.2) < 1.5) { g.startAct(s, 'rescue', obj); return; }
      if (this.mode === 'heal' && TZ.dist(s.x, s.z, obj.x, obj.z) < 1.1) { if (obj.health < 2) g.startAct(s, 'heal', obj); else this.mode = 'idle'; return; }
      if (this.mode === 'door' && TZ.dist(s.x, s.z, obj.boxX, obj.boxZ) < 1.3 && !obj.open) { g.startAct(s, 'open', obj); return; }
      // enjamber si le chemin passe par un obstacle bas
      const sp = nextSpecial(this);
      if (sp && TZ.dist(s.x, s.z, sp.x, sp.z) < 1.1) {
        const v = g.findVault(s, true);
        if (v) { g.startVault(s, v); this.pi++; return; }
      }
      const arrived = follow(this, s, 's', dt);
      if (arrived && this.mode === 'work' && obj && !obj.done) {
        // faire face à la machine
        g.startAct(s, 'repair', obj);
      }
    }

    vaultLocked(v) {
      const c = this.g.world.colliders.find((c) => c.vault && !c.pallet && Math.abs((c.minX + c.maxX) / 2 - v.x) < 0.1 && Math.abs((c.minZ + c.maxZ) / 2 - v.z) < 0.1);
      return c && c.blockedUntil > this.g.time;
    }

    flee(dt, dK, seesK) {
      const s = this.s, g = this.g, k = g.killer, W = g.world;
      s.speed = TZ.SPEED.run;
      // esquive latérale d'une Avance rapide G00
      if ((k.state === 'charge' || k.state === 'dash') && seesK && dK < 16) {
        const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
        const side = ((s.x - k.x) * -fz + (s.z - k.z) * fx) >= 0 ? 1 : -1;
        const ox = -fz * side, oz = fx * side;
        // une seule décision par charge : esquiver ou paniquer tout droit
        if (this.dodgeFor !== k.chargeId) { this.dodgeFor = k.chargeId; this.dodging = Math.random() < [0.4, 0.55, 0.7][g.diff]; }
        if (this.dodging && W.walkable(s.x + ox * 1.5, s.z + oz * 1.5, 's')) { s.moveX = ox; s.moveZ = oz; this.path = null; return; }
      }
      // panneau d'outils à faire tomber
      for (const p of W.pallets) {
        if (p.state !== 'up') continue;
        if (TZ.dist(s.x, s.z, p.x, p.z) < 1.15) {
          const dkp = TZ.dist(k.x, k.z, p.x, p.z);
          const toK = (k.x - s.x) * s.moveX + (k.z - s.z) * s.moveZ;
          // attendre qu'il soit tout près pour l'assommer (ou lâcher plus tôt par prudence)
          if (this.palletWait !== p.id) { this.palletWait = p.id; this.palletDist = 1.9 + Math.random() * 2.2; }
          if (dkp < this.palletDist && dkp > 0.6 && toK < 0) { g.dropPallet(s, p); this.path = null; return; }
        }
      }
      // boucle autour d'un obstacle bas : rester du côté opposé, enjamber quand il fait le tour
      if (dK < 11) {
        let loop = null, ld = 4.5;
        for (const c of W.colliders) {
          if (!c.vault || !c.active || c.blockedUntil > g.time) continue;
          const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2;
          const d = TZ.dist(s.x, s.z, cx, cz);
          if (d < ld) { ld = d; loop = c; }
        }
        if (loop) {
          const c = loop, cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2;
          const alongZ = (c.maxX - c.minX) > (c.maxZ - c.minZ);
          const sideMe = alongZ ? Math.sign(s.z - cz) || 1 : Math.sign(s.x - cx) || 1;
          const sideK = alongZ ? Math.sign(k.z - cz) || 1 : Math.sign(k.x - cx) || 1;
          const kLat = alongZ ? Math.abs(k.x - cx) : Math.abs(k.z - cz);
          const halfL = alongZ ? (c.maxX - c.minX) / 2 : (c.maxZ - c.minZ) / 2;
          const halfT = alongZ ? (c.maxZ - c.minZ) / 2 : (c.maxX - c.minX) / 2;
          if (sideMe === sideK && kLat < halfL + 4 && dK < 6) {
            const v = g.findVault(s, true);
            if (v) { g.startVault(s, v); this.path = null; return; }
            // se placer contre l'obstacle pour l'enjamber
            const tx = alongZ ? TZ.clamp(s.x, c.minX + 0.3, c.maxX - 0.3) : cx + sideMe * (halfT + 0.5);
            const tz = alongZ ? cz + sideMe * (halfT + 0.5) : TZ.clamp(s.z, c.minZ + 0.3, c.maxZ - 0.3);
            const dx = tx - s.x, dz = tz - s.z, l = Math.hypot(dx, dz) || 1;
            s.moveX = dx / l; s.moveZ = dz / l;
            this.path = null;
            return;
          }
          if (sideMe !== sideK) {
            // côté sûr : attendre en face, en miroir du tueur
            const tx = alongZ ? TZ.clamp(cx - (k.x - cx) * 0.6, c.minX + 0.2, c.maxX - 0.2) : cx + sideMe * (halfT + 0.9);
            const tz = alongZ ? cz + sideMe * (halfT + 0.9) : TZ.clamp(cz - (k.z - cz) * 0.6, c.minZ + 0.2, c.maxZ - 0.2);
            if (W.walkable(tx, tz, 's')) {
              const dx = tx - s.x, dz = tz - s.z, l = Math.hypot(dx, dz);
              if (l > 0.3) { s.moveX = dx / l; s.moveZ = dz / l; } else { s.moveX = s.moveZ = 0; }
              this.path = null;
              return;
            }
          }
        }
      }
      // se cacher si le tueur ne nous voit plus
      if (this.hideL) {
        const l = this.hideL;
        if (l.occupant || seesK) this.hideL = null;
        else if (TZ.dist(s.x, s.z, l.fx, l.fz) < 0.9) { g.enterLocker(s, l); this.hideT = 8 + Math.random() * 10; this.hideL = null; return; }
        else { const dx = l.fx - s.x, dz = l.fz - s.z, d = Math.hypot(dx, dz); if (d < 2.5) { s.moveX = dx / d; s.moveZ = dz / d; return; } }
      }
      if (!seesK && dK > 7 && !this.hideL && this.hideTried !== this.fleeId) {
        this.hideTried = this.fleeId;
        if (Math.random() < 0.35) {
          let best = null, bd = 7;
          for (const l of W.lockers) { const d = TZ.dist(s.x, s.z, l.fx, l.fz); if (!l.occupant && d < bd) { bd = d; best = l; } }
          if (best) { this.hideL = best; this.go(best.fx, best.fz); this.repathT = 3; }
        }
      }
      this.repathT -= dt;
      if (!this.path || this.repathT <= 0) {
        // choisir une destination de fuite
        const cands = [];
        for (const p of W.pallets) if (p.state === 'up' && TZ.dist(s.x, s.z, p.x, p.z) < 18) cands.push({ x: p.x, z: p.z, bonus: 6 });
        for (const p of W.pallets) if (p.state === 'down' && TZ.dist(s.x, s.z, p.x, p.z) < 12) {
          // passer de l'autre côté d'un panneau tombé
          const c = p.col;
          if (p.axis === 'z') cands.push({ x: p.x, z: k.z < p.z ? c.maxZ + 0.8 : c.minZ - 0.8, bonus: 7 });
          else cands.push({ x: k.x < p.x ? c.maxX + 0.8 : c.minX - 0.8, z: p.z, bonus: 7 });
        }
        for (const v of W.vaults) if (TZ.dist(s.x, s.z, v.x, v.z) < 16 && !this.vaultLocked(v)) {
          if (v.axis === 'z') cands.push({ x: v.x, z: k.z < v.z ? v.z + 1.3 : v.z - 1.3, bonus: 4 });
          else cands.push({ x: k.x < v.x ? v.x + 1.3 : v.x - 1.3, z: v.z, bonus: 4 });
        }
        for (let i = 0; i < 10; i++) {
          const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 10;
          const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
          if (W.walkable(x, z, 's')) cands.push({ x, z, bonus: 0 });
        }
        const ax = s.x - k.x, az = s.z - k.z, al = Math.hypot(ax, az) || 1;
        let best = null, bs = -1e9;
        for (const c of cands) {
          const dx = c.x - s.x, dz = c.z - s.z, dl = Math.hypot(dx, dz) || 1;
          const away = (dx * ax + dz * az) / (dl * al);
          let sc = TZ.dist(c.x, c.z, k.x, k.z) - dl * 0.35 + away * 8 + c.bonus;
          if (away < -0.2 && dl > 3) sc -= 25;
          if (sc > bs) { bs = sc; best = c; }
        }
        if (best) this.go(best.x, best.z);
        this.repathT = 0.9;
        this.mode = 'flee';
      }
      const sp = nextSpecial(this);
      if (sp && TZ.dist(s.x, s.z, sp.x, sp.z) < 1.1) {
        const v = g.findVault(s, true);
        if (v) { g.startVault(s, v); this.pi++; return; }
      }
      if (follow(this, s, 's', dt)) this.path = null;
    }
  }

  /* ================= l'Opérateur ================= */
  class KillerAI {
    constructor(game, k) {
      this.g = game; this.k = k;
      this.mode = 'patrol';
      this.target = null;
      this.path = null; this.pi = 0;
      this.goal = null;
      this.repathT = 0;
      this.lostT = 0;
      this.last = null;
      this.searched = new Set();
      this.react = 0;
      this.guardT = 0;
      this.idleT = 0;
    }
    go(x, z) {
      const k = this.k;
      this.goal = { x, z };
      this.path = this.g.world.findPath(k.x, k.z, x, z, 'k');
      this.pi = 0;
      this.repathT = 2 + Math.random();
    }
    hear(x, z, loud, src) {
      const k = this.k;
      if (this.mode === 'chase' || this.mode === 'carry' || k.carrying) return;
      const d = TZ.dist(k.x, k.z, x, z);
      if (d < loud * 32) {
        this.mode = 'investigate';
        this.go(x + (Math.random() - 0.5) * 2, z + (Math.random() - 0.5) * 2);
        this.invT = 12;
      }
    }
    canSee(s) {
      const k = this.k, W = this.g.world;
      if (!(s.state === 'normal' || s.state === 'act' || s.state === 'vault' || s.state === 'down')) return false;
      if (s.revealT > 0) return true;
      const dx = s.x - k.x, dz = s.z - k.z, d = Math.hypot(dx, dz);
      const range = s.crouch && s.curSpeed < 1.5 ? 11 : 34;
      if (d > range) return false;
      const dot = (dx * Math.sin(k.yaw) + dz * Math.cos(k.yaw)) / (d || 1);
      if (d > 4 && dot < 0.35) return false;
      return W.los(k.x, k.z, s.x, s.z);
    }
    update(dt) {
      const k = this.k, g = this.g, W = g.world;
      if (k.state === 'stun' || k.state === 'act' || k.state === 'attack' || k.state === 'throw' || k.state === 'vault') { k.moveX = k.moveZ = 0; return; }
      const t = this.target;
      if (k.state === 'dash') {
        if (t) { const ty = Math.atan2(t.x - k.x, t.z - k.z); k.yaw += TZ.clamp(TZ.angDiff(k.yaw, ty), -1, 1) * dt * 0.5; }
        return;
      }
      if (k.state === 'charge') {
        if (t) k.yaw += TZ.angDiff(k.yaw, Math.atan2(t.x - k.x, t.z - k.z)) * Math.min(1, dt * 10);
        k.moveX = Math.sin(k.yaw); k.moveZ = Math.cos(k.yaw);
        if (k.chargeT >= 0.85) g.endCharge(k);
        return;
      }

      /* ---- porter vers un étau ---- */
      if (k.carrying) {
        this.mode = 'carry';
        this.target = null;
        let best = null, bd = 1e9;
        for (const c of W.clamps) {
          if (c.occupant || c.broken) continue;
          const d = TZ.dist(k.x, k.z, c.x, c.z);
          if (d < bd) { bd = d; best = c; }
        }
        if (!best) { g.dropCarried(false); return; }
        if (bd < 2.0) { g.killerAct(k, 'clamp', best, 1.1); this.mode = 'guard'; this.guardPos = { x: best.x, z: best.z }; this.guardT = 4 + Math.random() * 5; this.path = null; return; }
        this.repathT -= dt;
        if (!this.path || this.repathT <= 0 || !this.goal || TZ.dist(this.goal.x, this.goal.z, best.x, best.z) > 0.5) this.go(best.x, best.z + 0.9);
        this.walk(dt);
        return;
      }

      /* ---- perception ---- */
      let seen = null, sd = 1e9;
      for (const s of g.survivors) {
        if ((s.ignoreUntil || 0) > g.time && s.state !== 'down') continue;
        if (!this.canSee(s)) continue;
        const d = TZ.dist(k.x, k.z, s.x, s.z) + (s.state === 'down' ? 6 : 0) - (s === this.target ? 4 : 0);
        if (d < sd) { sd = d; seen = s; }
      }
      if (seen) {
        if (this.mode !== 'chase' || this.target !== seen) {
          this.react += dt;
          if (this.react < [0.9, 0.6, 0.35][g.diff] && this.mode !== 'chase') { k.moveX *= 0.5; k.moveZ *= 0.5; return; }
        }
        this.react = 0;
        if (this.target !== seen) { this.bestD = null; this.noProg = 0; }
        this.mode = 'chase';
        this.target = seen;
        this.last = { x: seen.x, z: seen.z, t: g.time };
        this.lostT = 0;
        this.searched.clear();
      }

      if (this.mode === 'chase' && this.target) {
        const s = this.target;
        if (!s.alive || s.state === 'carried' || s.state === 'clamped') { this.mode = 'patrol'; this.target = null; this.path = null; return; }
        // poursuite qui ne progresse pas : on abandonne cette cible un moment
        const dd = TZ.dist(k.x, k.z, s.x, s.z);
        if (this.bestD == null || dd < this.bestD - 0.5) { this.bestD = dd; this.noProg = 0; }
        else this.noProg = (this.noProg || 0) + dt;
        if (this.noProg > 9 && dd > 2.5) {
          s.ignoreUntil = g.time + 12;
          this.mode = 'patrol'; this.target = null; this.path = null; this.bestD = null; this.noProg = 0;
          return;
        }
        if (s === seen) this.chase(dt, s);
        else this.track(dt, s);
        return;
      }

      if (this.mode === 'investigate') {
        this.invT -= dt;
        this.repathT -= dt;
        if (!this.path && this.goal) this.go(this.goal.x, this.goal.z);
        if (this.walk(dt) || this.invT <= 0) { this.mode = 'patrol'; this.path = null; this.lookAround = 1.5; }
        this.kickNearby();
        return;
      }
      if (this.mode === 'guard') {
        this.guardT -= dt;
        if (this.guardT <= 0) { this.mode = 'patrol'; this.path = null; return; }
        if (!this.path || this.walk(dt)) {
          const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 5;
          const x = this.guardPos.x + Math.cos(a) * r, z = this.guardPos.z + Math.sin(a) * r;
          if (W.walkable(x, z, 'k')) this.go(x, z);
        }
        return;
      }
      /* ---- patrouille ---- */
      if (this.lookAround > 0) { this.lookAround -= dt; k.moveX = k.moveZ = 0; k.yaw += dt * 1.5; return; }
      if (!this.path || this.walk(dt)) {
        // machine la plus avancée, ou endroit au hasard
        const ms = W.machines.filter((m) => !m.done && !m.dead);
        let target;
        if (ms.length && Math.random() < 0.75) {
          ms.sort((a, b) => b.progress + b.workers.size * 0.3 - (a.progress + a.workers.size * 0.3));
          const m = Math.random() < 0.6 ? ms[0] : TZ.pick(ms);
          target = { x: m.standOff[0][0], z: m.standOff[0][1] };
        } else target = W.randomPoint('k');
        this.go(target.x, target.z);
      }
      this.kickNearby();
    }
    /* saboter une machine avancée en passant */
    kickNearby() {
      const k = this.k, g = this.g;
      for (const m of g.world.machines) {
        if (m.done || m.dead || m.regress || m.progress < 0.12 || m.workers.size) continue;
        const px = TZ.clamp(k.x, m.minX, m.maxX), pz = TZ.clamp(k.z, m.minZ, m.maxZ);
        if (TZ.dist(k.x, k.z, px, pz) < 1.2) { g.killerAct(k, 'kick', m, 1.8); this.path = null; return; }
      }
    }
    walk(dt) {
      const k = this.k, g = this.g, W = g.world;
      // panneau tombé sur le chemin : on le détruit ; établi sur le chemin : on l'enjambe
      const sp = nextSpecial(this);
      if (sp) {
        if (TZ.dist(k.x, k.z, sp.x, sp.z) < 1.3) {
          const v = g.findVault(k, true);
          if (v) { g.startKillerVault(k, v); this.pi++; return false; }
        }
        for (const p of W.pallets) {
          if (p.state === 'down' && TZ.dist(k.x, k.z, p.x, p.z) < 1.9) {
            k.yaw = Math.atan2(p.x - k.x, p.z - k.z);
            g.killerAct(k, 'break', p, 2.0);
            this.path = null;
            return false;
          }
        }
      }
      return follow(this, k, 'k', dt);
    }
    chase(dt, s) {
      const k = this.k, g = this.g, W = g.world;
      const d = TZ.dist(k.x, k.z, s.x, s.z);
      if (s.state === 'down') {
        if (d < 1.5) { g.killerAct(k, 'pickup', s, 0.9); this.path = null; return; }
        this.moveTo(dt, s.x, s.z);
        return;
      }
      const ty = Math.atan2(s.x - k.x, s.z - k.z);
      const aim = Math.abs(TZ.angDiff(k.yaw, ty));
      const straight = W.clearLine(k.x, k.z, s.x, s.z, 'k');
      if (d < 1.9 && aim < 0.5 && (s.state === 'normal' || s.state === 'act' || s.state === 'vault')) {
        k.yaw = ty + (Math.random() - 0.5) * (s.state === 'act' ? 0.1 : [1.3, 1.1, 0.8][g.diff]);
        g.killerAttack(k);
        return;
      }
      if (k.g00CD <= 0 && d > 6 && d < 15 && straight && aim < 0.5 && Math.random() < dt * [0.3, 0.6, 0.9][g.diff]) {
        k.yaw = ty;
        k.state = 'charge';
        k.chargeT = 0;
        k.chargeId = (k.chargeId || 0) + 1;
        k.drillLoop = TZ.audio.loop('drill');
        return;
      }
      if (k.chipCD <= 0 && d > 4 && d < 8 && s.health >= 2 && aim < 0.25 && Math.random() < dt * 0.3) {
        k.yaw = ty;
        g.killerThrow(k);
        return;
      }
      // anticipation de la trajectoire
      const lead = Math.min(0.5, d / 10);
      const px = s.x + (s.vx || 0) * lead, pz = s.z + (s.vz || 0) * lead;
      if (straight && d < 12) {
        const dx = px - k.x, dz = pz - k.z, l = Math.hypot(dx, dz) || 1;
        k.moveX = dx / l; k.moveZ = dz / l;
        this.path = null;
      } else this.moveTo(dt, s.x, s.z);
    }
    moveTo(dt, x, z) {
      this.repathT -= dt * 3;
      if (!this.path || this.repathT <= 0 || !this.goal || TZ.dist(this.goal.x, this.goal.z, x, z) > 1.5) this.go(x, z);
      this.walk(dt);
    }
    /* poursuite sans contact visuel : dernière position + traces */
    track(dt, s) {
      const k = this.k, g = this.g, W = g.world;
      this.lostT += dt;
      if (this.lostT > 7) { this.mode = 'patrol'; this.target = null; this.path = null; this.lookAround = 1.2; return; }
      // traces de course récentes de la cible
      let best = null, bt = this.last ? this.last.t - 0.5 : 0;
      for (let i = g.traces.length - 1; i >= 0; i--) {
        const tr = g.traces[i];
        if (tr.s !== s || g.time - tr.t > 8) continue;
        if (tr.t > bt && TZ.dist(k.x, k.z, tr.x, tr.z) < 12) { best = tr; bt = tr.t; break; }
      }
      if (best) this.last = { x: best.x, z: best.z, t: best.t };
      if (!this.last) return;
      const d = TZ.dist(k.x, k.z, this.last.x, this.last.z);
      if (d < 1.2) {
        // fouiller une armoire proche
        for (const l of W.lockers) {
          if (this.searched.has(l)) continue;
          if (TZ.dist(k.x, k.z, l.fx, l.fz) < 6) {
            this.searched.add(l);
            this.go(l.fx, l.fz);
            this.searchL = l;
            break;
          }
        }
      }
      if (this.searchL && TZ.dist(k.x, k.z, this.searchL.fx, this.searchL.fz) < 1.0) {
        g.killerAct(k, 'search', this.searchL, 0.9);
        this.searchL = null;
        this.path = null;
        return;
      }
      if (!this.searchL) this.moveTo(dt, this.last.x, this.last.z);
      else this.walk(dt);
    }
  }

  TZ.SurvivorAI = SurvivorAI;
  TZ.KillerAI = KillerAI;
})();
