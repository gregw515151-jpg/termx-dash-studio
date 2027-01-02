/**
 * Holley Terminator X Max Real-Time Telemetry Simulator
 * Supports Street Wagon cruising (fuel level, range, MPG, trip, turn signals,
 * high beam, A/C, flex fuel, GPS driving coordinates) AND No-Prep Drag Pulls!
 */
class HolleyTerminatorSim {
  constructor() {
    this.mode = "street"; // 'street' | 'drag' | 'idle' | 'manual'
    this.t = 0;
    this.lastTs = performance.now();
    this.values = {
      rpm: 2250,
      boost_psi: -4.2,
      map_kpa: 72,
      tps: 22,
      timing: 29.5,
      knock_ret: 0.0,
      afr1: 14.3,
      afr_target: 14.3,
      afr2: 14.35,
      afr_error: 0.0,
      inj_duty: 14.5,
      inj_pw: 3.4,
      fuel_flow: 22.0,
      ve1: 66.0,
      oil_psi: 48,
      fuel_psi: 58.0,
      clt: 188,
      iat: 92,
      batt: 14.2,
      baro: 101.3,
      vss: 48,
      gear: 3,
      trans_temp: 174,
      trans_line_psi: 112,
      boost_target: 17.5,
      traction_pct: 0,
      transbrake: 0,
      launch_ctrl: 0,
      rpm_limiter: 0,
      fan1: 1,
      fan2: 0,
      fuel_pump2: 0,
      sensor_warn: 0,
      staging1: 0,
      race_launch: 0,
      // Street Wagon channels
      fuel_level: 74,
      fuel_range: 215,
      mpg: 16.4,
      trip_miles: 42.6,
      ethanol_pct: 68,
      turn_left: 0,
      turn_right: 0,
      high_beam: 0,
      ac_on: 1,
    };
    this.peaks = { ...this.values };
    this.history = {};
    this.manual = {
      rpm: 2800,
      boost_psi: -4.0,
      afr1: 14.1,
      oil_psi: 54,
      fuel_psi: 62,
      clt: 188,
      trans_temp: 175,
      fuel_level: 72,
      transbrake: 0,
    };
    this.faultOverride = null;
    this.manualSignals = { turn_left: false, turn_right: false, high_beam: false };
    this.drag = {
      status: "ARMED",
      elapsed: 0,
      distFt: 0,
      t60: 0,
      t0_60: 0,
      t60_130: 0,
      _tAt60: 0,
      t330: 0,
      tEighth: 0,
      mphEighth: 0,
      tQuarter: 0,
      mphQuarter: 0,
    };
    // Black Box Peak Recall & CAN Health tracker (#9)
    this.blackbox = {
      maxRpm: 4600,
      maxBoost: 14.2,
      leanestBoostAfr: 11.72,
      minHotOil: 38.0,
      maxClt: 192,
      maxIat: 118,
      maxTrans: 179,
      canFps: 50,
    };
    // Interactive NHRA / No-Prep Drag-Strip Christmas Tree (#10)
    this.tree = {
      mode: "pro", // "pro" (.400) | "full" (.500)
      stage: "STAGED", // IDLE | PRE | STAGED | A1 | A2 | A3 | GREEN | FOUL
      startedAt: 0,
      rt: 0.042,
    };
    // Live GPS simulation for Map Navigation widget
    this.gps = {
      latOffset: 0,
      lonOffset: 0,
      headingDeg: 18,
      nextTurnDistMi: 0.6,
      nextTurnText: "Turn Right onto Woodward Ave",
      speedLimit: 45,
      satellites: 11,
    };
    this.gforce = { latG: 0, lonG: 0, peakG: 0, trail: [] };
    this._prevVss = 0;
    this._prevTb = false;
    this._lastHist = 0;
  }

  resetPeaks() {
    this.peaks = { ...this.values };
    this.gforce.peakG = 0;
    this.gforce.trail = [];
    this.blackbox = {
      maxRpm: this.values.rpm || 0,
      maxBoost: this.values.boost_psi || 0,
      leanestBoostAfr: 0,
      minHotOil: this.values.oil_psi || 60,
      maxClt: this.values.clt || 180,
      maxIat: this.values.iat || 80,
      maxTrans: this.values.trans_temp || 170,
      canFps: 50,
    };
    this.armDrag();
  }

  triggerTree(mode = null) {
    if (mode) this.tree.mode = mode;
    this.tree.startedAt = performance.now();
    this.tree.stage = "PRE";
    this.tree.rt = +(0.018 + Math.random() * 0.065).toFixed(3);
    this.mode = "drag";
    this.t = 1.6;
    this.armDrag();
  }

  armDrag() {
    this.drag = {
      status: "ARMED",
      elapsed: 0,
      distFt: 0,
      t60: 0,
      t0_60: 0,
      t60_130: 0,
      _tAt60: 0,
      t330: 0,
      tEighth: 0,
      mphEighth: 0,
      tQuarter: 0,
      mphQuarter: 0,
    };
  }

  triggerFault(type, durationMs = 4500) {
    this.faultOverride = { type, until: performance.now() + durationMs };
  }

  step() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastTs) / 1000);
    this.lastTs = now;
    this.t += dt;

    const v = this.values;

    if (this.mode === "drag") {
      const cyc = this.t % 16.5;
      if (cyc < 2.2) {
        v.rpm = 940 + Math.sin(cyc * 10) * 35;
        v.boost_psi = -8.5;
        v.tps = 3;
        v.vss = 0;
        v.gear = 1;
        v.transbrake = 0;
        v.launch_ctrl = 0;
        v.staging1 = 1;
        v.race_launch = 0;
        v.rpm_limiter = 0;
      } else if (cyc < 4.5) {
        const p = (cyc - 2.2) / 2.3;
        v.rpm = 3850 + Math.sin(cyc * 58) * 145;
        v.boost_psi = -1.5 + p * 13.5;
        v.tps = 100;
        v.vss = 0;
        v.gear = 1;
        v.transbrake = 1;
        v.launch_ctrl = 1;
        v.staging1 = 1;
        v.race_launch = 1;
        v.rpm_limiter = 0;
      } else if (cyc < 12.2) {
        const run = cyc - 4.5;
        v.transbrake = 0;
        v.launch_ctrl = 0;
        v.staging1 = 0;
        v.race_launch = 1;
        v.tps = 100;
        if (run < 2.1) {
          v.gear = 1;
          const u = run / 2.1;
          v.rpm = 4300 + u * 2550;
          v.vss = u * 58;
        } else if (run < 4.6) {
          v.gear = 2;
          const u = (run - 2.1) / 2.5;
          v.rpm = 4950 + u * 1950;
          v.vss = 58 + u * 52;
        } else {
          v.gear = 3;
          const u = (run - 4.6) / 3.1;
          v.rpm = 5150 + u * 1820;
          v.vss = 110 + u * 41;
        }
        v.boost_psi = 17.4 + Math.sin(run * 7) * 0.55;
        v.rpm_limiter = v.rpm > 6850 ? 1 : 0;
      } else {
        const d = (cyc - 12.2) / 4.3;
        v.gear = 3;
        v.rpm = 5200 * (1 - d * 0.81);
        v.vss = 151 * (1 - d * 0.94);
        v.boost_psi = -10.8;
        v.tps = 0;
        v.transbrake = 0;
        v.launch_ctrl = 0;
        v.race_launch = 0;
        v.rpm_limiter = 0;
      }
      v.turn_left = 0;
      v.turn_right = 0;
      v.ac_on = 0;
      this._deriveEnginePhysics(dt);
    } else if (this.mode === "street") {
      const cyc = this.t % 18;
      const pull = Math.max(0, Math.sin((cyc / 18) * Math.PI * 2));
      v.tps = 14 + pull * 58;
      v.vss = 34 + pull * 48;
      v.gear = v.vss < 25 ? 1 : v.vss < 44 ? 2 : v.vss < 66 ? 3 : 4;
      v.rpm = 1950 + pull * 3400 + Math.sin(this.t * 4) * 45;
      v.boost_psi = -6.8 + pull * 13.5;
      v.transbrake = 0;
      v.launch_ctrl = 0;
      v.rpm_limiter = 0;
      v.ac_on = 1;
      // Blink turn signals occasionally during street cruise
      const blink = Math.floor(this.t * 2.2) % 2 === 0 ? 1 : 0;
      v.turn_right = cyc > 12.5 && cyc < 16.5 ? blink : 0;
      v.turn_left = cyc > 1.0 && cyc < 3.8 ? blink : 0;
      v.high_beam = cyc > 7 && cyc < 10 ? 1 : 0;
      this._deriveEnginePhysics(dt);
    } else if (this.mode === "idle") {
      v.rpm = 890 + Math.sin(this.t * 8.5) * 42 + Math.cos(this.t * 17) * 18;
      v.boost_psi = -9.1 + Math.sin(this.t * 6) * 0.4;
      v.tps = 2.5;
      v.vss = 0;
      v.gear = 0;
      v.transbrake = 0;
      v.launch_ctrl = 0;
      v.rpm_limiter = 0;
      v.turn_left = 0;
      v.turn_right = 0;
      v.high_beam = 0;
      v.ac_on = 1;
      this._deriveEnginePhysics(dt);
    } else {
      v.turn_left = 0;
      v.turn_right = 0;
      v.high_beam = 0;
      v.rpm = this.manual.rpm;
      v.boost_psi = this.manual.boost_psi;
      v.afr1 = this.manual.afr1;
      v.afr_target = v.boost_psi > 2 ? 11.5 : 14.3;
      v.oil_psi = this.manual.oil_psi;
      v.fuel_psi = this.manual.fuel_psi;
      v.clt = this.manual.clt;
      v.trans_temp = this.manual.trans_temp;
      v.fuel_level = this.manual.fuel_level;
      v.transbrake = this.manual.transbrake ? 1 : 0;
      v.launch_ctrl = v.transbrake;
      v.tps = v.boost_psi > 0 ? 95 : 14;
      v.vss = v.transbrake ? 0 : Math.max(0, (v.rpm - 1100) * 0.02);
      v.gear = v.rpm > 4200 ? 4 : v.rpm > 3000 ? 3 : v.rpm > 2000 ? 2 : 1;
      v.map_kpa = v.baro + v.boost_psi / 0.1450377;
      v.afr_error = v.afr1 - v.afr_target;
      v.timing = v.boost_psi > 2 ? 15.5 : 27.0;
      v.inj_duty = Math.min(98, (v.rpm / 7200) * (v.boost_psi > 0 ? 82 : 18));
      v.inj_pw = 2.0 + (v.inj_duty / 100) * 14.5;
      v.fuel_flow = Math.max(10, v.inj_duty * 3.8);
      v.mpg = v.vss > 2 ? Math.min(28, v.vss / Math.max(0.8, v.fuel_flow / 6.2)) : 0;
      v.fuel_range = Math.round((v.fuel_level / 100) * 18 * 15.5);
      v.fan1 = v.clt > 185 ? 1 : 0;
      v.fuel_pump2 = v.boost_psi > 4 ? 1 : 0;
    }

    // Advance simulated wagon GPS coordinates gently along road
    const mphFps = v.vss / 3600; // miles per second
    const distMi = mphFps * dt;
    v.trip_miles += distMi;
    const rad = (this.gps.headingDeg * Math.PI) / 180;
    this.gps.latOffset += Math.cos(rad) * distMi * 0.0145;
    this.gps.lonOffset += Math.sin(rad) * distMi * 0.0185;
    // Loop gently within ~1.2 miles of home so tiles stay right in town
    if (Math.hypot(this.gps.latOffset, this.gps.lonOffset) > 0.015) {
      this.gps.latOffset = 0;
      this.gps.lonOffset = 0;
    }
    this.gps.nextTurnDistMi = Math.max(0.1, 0.8 - ((this.t * 0.04) % 0.7));

    // Apply temporary alarm test override if active
    if (this.faultOverride && now < this.faultOverride.until) {
      if (this.faultOverride.type === "low_oil") {
        v.rpm = Math.max(v.rpm, 2400);
        v.oil_psi = 11.5;
      } else if (this.faultOverride.type === "lean") {
        v.boost_psi = 15.2;
        v.afr1 = 13.85;
        v.afr_target = 11.4;
        v.afr_error = v.afr1 - v.afr_target;
      } else if (this.faultOverride.type === "low_fuel") {
        v.fuel_level = 9;
        v.fuel_range = 24;
      }
    } else {
      this.faultOverride = null;
    }

    // Manual Turn Signal & High Beam test overrides (blink cleanly at ~2 Hz!)
    const blinkOn = Math.floor(this.t * 2.2) % 2 === 0 ? 1 : 0;
    if (this.manualSignals.turn_left) v.turn_left = blinkOn;
    if (this.manualSignals.turn_right) v.turn_right = blinkOn;
    if (this.manualSignals.high_beam) v.high_beam = 1;

    // Update peaks & Black Box (#9)
    for (const k of Object.keys(v)) {
      if (v[k] > (this.peaks[k] ?? -99999)) this.peaks[k] = v[k];
    }
    const bb = this.blackbox;
    if (v.rpm > bb.maxRpm) bb.maxRpm = v.rpm;
    if (v.boost_psi > bb.maxBoost) bb.maxBoost = v.boost_psi;
    if (v.boost_psi > 3.0 && v.afr1 > bb.leanestBoostAfr) bb.leanestBoostAfr = v.afr1;
    if (v.rpm > 700 && v.clt > 150 && v.oil_psi > 1 && v.oil_psi < bb.minHotOil) bb.minHotOil = v.oil_psi;
    if (v.clt > bb.maxClt) bb.maxClt = v.clt;
    if (v.iat > bb.maxIat) bb.maxIat = v.iat;
    if (v.trans_temp > bb.maxTrans) bb.maxTrans = v.trans_temp;
    bb.canFps = 49 + Math.round(Math.sin(this.t * 3) * 1);

    // Step Drag-Strip Christmas Tree animation (#10)
    if (this.mode === "drag") {
      const cyc = this.t % 16.5;
      if (cyc < 1.2) this.tree.stage = "PRE";
      else if (cyc < 2.6) this.tree.stage = "STAGED";
      else if (this.tree.mode === "pro") {
        if (cyc < 4.1) this.tree.stage = "STAGED";
        else if (cyc < 4.5) this.tree.stage = "A3";
        else if (cyc < 12.2) this.tree.stage = "GREEN";
        else this.tree.stage = "IDLE";
      } else {
        if (cyc < 3.0) this.tree.stage = "STAGED";
        else if (cyc < 3.5) this.tree.stage = "A1";
        else if (cyc < 4.0) this.tree.stage = "A2";
        else if (cyc < 4.5) this.tree.stage = "A3";
        else if (cyc < 12.2) this.tree.stage = "GREEN";
        else this.tree.stage = "IDLE";
      }
    } else if (v.transbrake > 0.5) {
      this.tree.stage = "STAGED";
    } else {
      this.tree.stage = "PRE";
    }

    this._stepDragSlip(dt);

    // Compute live longitudinal (accel/braking) & lateral (cornering) G-Force!
    const dvMph = (v.vss - this._prevVss) / Math.max(0.01, dt);
    this._prevVss = v.vss;
    const targetLon = Math.max(-1.25, Math.min(1.45, dvMph / 21.937));
    const targetLat = this.mode === "street" && v.vss > 15 ? Math.sin(this.t * 0.7) * 0.55 : Math.sin(this.t * 1.1) * 0.08;
    this.gforce.lonG += (targetLon - this.gforce.lonG) * 0.16;
    this.gforce.latG += (targetLat - this.gforce.latG) * 0.14;
    const totalG = Math.hypot(this.gforce.latG, this.gforce.lonG);
    if (totalG > this.gforce.peakG) this.gforce.peakG = totalG;
    if (now - this._lastHist > 65) {
      this.gforce.trail.push({ x: this.gforce.latG, y: this.gforce.lonG });
      if (this.gforce.trail.length > 18) this.gforce.trail.shift();
    }

    if (now - this._lastHist > 65) {
      this._lastHist = now;
      for (const k of Object.keys(v)) {
        if (!this.history[k]) this.history[k] = [];
        this.history[k].push(v[k]);
        if (this.history[k].length > 64) this.history[k].shift();
      }
    }
  }

  _deriveEnginePhysics(dt) {
    const v = this.values;
    v.baro = 101.3;
    v.map_kpa = v.baro + v.boost_psi / 0.1450377;
    v.afr_target = v.boost_psi > 2.5 ? 11.45 : v.tps < 1 ? 15.8 : 14.3;
    v.afr1 = v.afr_target + Math.sin(this.t * 6.5) * 0.14;
    v.afr2 = v.afr1 + 0.05;
    v.afr_error = v.afr1 - v.afr_target;
    v.oil_psi = 28 + (v.rpm / 7000) * 44;
    v.fuel_psi = 58 + Math.max(0, v.boost_psi);
    v.clt = 187 + Math.sin(this.t * 0.4) * 3;
    v.iat = 84 + Math.max(0, v.boost_psi) * 1.6;
    v.trans_temp = 172 + (v.transbrake ? 9 : 0) + Math.sin(this.t * 0.3) * 2;
    v.trans_line_psi = 94 + v.tps * 1.2;
    v.batt = 14.2 + Math.sin(this.t * 2) * 0.08;
    v.timing = v.boost_psi > 2 ? 15.5 - Math.max(0, v.boost_psi - 14) * 0.25 : 29.0;
    v.knock_ret = v.boost_psi > 16.5 && Math.sin(this.t * 11) > 0.85 ? 0.6 : 0.0;
    v.inj_duty = Math.min(96, (v.rpm / 7200) * (v.boost_psi > 0 ? 78 : 15));
    v.inj_pw = 2.0 + (v.inj_duty / 100) * 14.5;
    v.fuel_flow = Math.max(10, v.inj_duty * 3.8);
    v.ve1 = 58 + v.tps * 0.44;
    v.mpg = v.vss > 3 ? Math.min(26.5, v.vss / Math.max(1.2, v.fuel_flow / 6.2)) : 0.0;
    v.fuel_level = Math.max(12, 74 - (this.t * 0.008) % 20);
    v.fuel_range = Math.round((v.fuel_level / 100) * 18.0 * 16.2);
    v.ethanol_pct = 68;
    v.fan1 = v.clt > 185 ? 1 : 0;
    v.fan2 = v.clt > 198 ? 1 : 0;
    v.fuel_pump2 = v.boost_psi > 4 ? 1 : 0;
  }

  _stepDragSlip(dt) {
    const v = this.values;
    const tb = v.transbrake > 0.5;
    if (tb && v.vss < 2) this.armDrag();
    const launched = (this._prevTb && !tb) || (this.drag.status === "ARMED" && v.vss > 3 && v.tps > 40);
    if (launched) {
      this.armDrag();
      this.drag.status = "RUNNING";
    }
    this._prevTb = tb;

    if (this.drag.status === "RUNNING") {
      this.drag.elapsed += dt;
      this.drag.distFt += v.vss * 1.466667 * dt;
      if (!this.drag.t60 && this.drag.distFt >= 60) this.drag.t60 = this.drag.elapsed;
      if (!this.drag.t0_60 && v.vss >= 60) {
        this.drag.t0_60 = this.drag.elapsed;
        this.drag._tAt60 = this.drag.elapsed;
      }
      if (this.drag._tAt60 && !this.drag.t60_130 && v.vss >= 130) {
        this.drag.t60_130 = this.drag.elapsed - this.drag._tAt60;
      }
      if (!this.drag.t330 && this.drag.distFt >= 330) this.drag.t330 = this.drag.elapsed;
      if (!this.drag.tEighth && this.drag.distFt >= 660) {
        this.drag.tEighth = this.drag.elapsed;
        this.drag.mphEighth = v.vss;
      }
      if (!this.drag.tQuarter && this.drag.distFt >= 1320) {
        this.drag.tQuarter = this.drag.elapsed;
        this.drag.mphQuarter = v.vss;
        this.drag.status = "DONE";
      }
      if (this.drag.elapsed > 14 || (v.vss < 6 && this.drag.elapsed > 2.5)) {
        this.drag.status = "DONE";
      }
    }
  }

  evaluateAlerts(rules) {
    const check = (val, op, thr) => {
      if (op === "<") return val < thr;
      if (op === ">") return val > thr;
      if (op === "<=") return val <= thr;
      if (op === ">=") return val >= thr;
      return false;
    };
    let best = null;
    for (const r of rules || []) {
      if (!r.enabled) continue;
      let gateOk = true;
      if (r.gate_channel) {
        gateOk = check(this.values[r.gate_channel] ?? 0, r.gate_op || ">", Number(r.gate_value || 0));
      }
      const val = this.values[r.channel] ?? 0;
      if (gateOk && check(val, r.op, Number(r.threshold))) {
        if (!best || (r.severity === "critical" && best.severity !== "critical")) {
          best = { ...r, value: val };
        }
      }
    }
    return best;
  }

  static floatToBigEndianHex(val) {
    const buf = new ArrayBuffer(4);
    new DataView(buf).setFloat32(0, val, false);
    const bytes = Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).toUpperCase().padStart(2, "0"))
      .join(" ");
    return `${bytes} 00 00 00 00`;
  }
}

window.HolleyTerminatorSim = HolleyTerminatorSim;
