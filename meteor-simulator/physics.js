/* 物理モデル
   大気突入・クレーター・熱放射・爆風・地震: Collins, Melosh & Marcus (2005) Earth Impact Effects Program
   キネティックインパクト: DART の実測値 β=3.6 (Cheng et al. 2023)
   空中爆発の爆風: Collins et al. (2017)
   核スタンドオフ: 直径1kmに約1Mtで秒速約1cm (Ahrens & Harris 1992 の桁) を質量比で拡張
   単位は特記がない限り SI */
const Phys = (() => {
  const RE = 6.371e6, GM = 3.986e14, VESC = Math.sqrt(2 * GM / RE), G = 6.674e-11;
  const H = 8000, RHO0 = 1, CD = 2, FP = 7, MT = 4.184e15, G0 = 9.81;
  const mass = p => Math.PI / 6 * p.rho * p.D ** 3;
  const rhoAir = z => RHO0 * Math.exp(-z / H);

  /* ---- 大気圏突入 ---- */
  function entry(p, angDeg) {
    const s = Math.sin(angDeg * Math.PI / 180), v0 = p.v * 1000, L0 = p.D, m = mass(p);
    const E0 = .5 * m * v0 * v0;
    const Y = 10 ** (2.107 + .0624 * Math.sqrt(p.rho));
    const vIntact = z => v0 * Math.exp(-3 * rhoAir(z) * CD * H / (4 * p.rho * L0 * s));
    const If = 4.07 * CD * H * Y / (p.rho * L0 * v0 * v0 * s);
    let zStar = 0, broke = false, zb = 0, burst = false, l = 1;
    if (If < 1) {
      zStar = -H * (Math.log(Y / (RHO0 * v0 * v0)) + 1.308 - .314 * If - 1.303 * Math.sqrt(1 - If));
      broke = zStar > 0;
      if (!broke) zStar = 0;
    }
    if (broke) {
      l = L0 * s * Math.sqrt(p.rho / (CD * rhoAir(zStar)));
      zb = zStar - 2 * H * Math.log(1 + l / (2 * H) * Math.sqrt(FP * FP - 1));
      burst = zb > 0;
      if (!burst) zb = 0;
    }
    /* 高度プロファイル: 分裂後はパンケーキ状に広がる断面積で減速を数値積分 */
    const prof = [], zEnd = burst ? zb : 0;
    let v = v0;
    const zTop = 100e3, N = 400;
    let zPrev = zTop;
    for (let i = 0; i <= N; i++) {
      const z = zTop * (1 - i / N);
      if (z < zEnd) break;
      if (!broke || z > zStar) v = vIntact(z);
      else {
        const n = 6, dz = (Math.min(zPrev, zStar) - z) / n;
        for (let k = 0; k < n; k++) {
          const zz = Math.min(zPrev, zStar) - (k + .5) * dz;
          const L2 = L0 * L0 * (1 + (2 * H / l) ** 2 * (Math.exp((zStar - zz) / (2 * H)) - 1) ** 2);
          v *= Math.exp(-.75 * CD * rhoAir(zz) * L2 / (p.rho * L0 ** 3 * s) * dz);
        }
      }
      prof.push([z, v]);
      zPrev = z;
    }
    const vEnd = prof[prof.length - 1][1];
    const vTerm = Math.sqrt(4 * p.rho * L0 * G0 / (3 * CD * RHO0));
    const vHit = burst ? 0 : Math.max(vEnd, Math.min(vTerm, v0));
    const Eg = burst ? 0 : .5 * m * vHit * vHit;
    return { E0, Eg, Eair: E0 - Eg, Y, zStar, zb, broke, burst, vHit, vEnd, prof, s, ang: angDeg, m };
  }

  /* ---- 爆風 (1kt 換算) ---- */
  function overpressure(r, Ekt, zb) {
    const c = Math.cbrt(Ekt), r1 = Math.max(r / c, 1), z1 = zb / c, px = 75000;
    const surf = rx => px * rx / (4 * r1) * (1 + 3 * (rx / r1) ** 1.3);
    if (zb <= 0) return surf(290);
    /* 空中爆発は Collins et al. (2017) 式7。2005年版は高高度の爆発を過小評価する */
    const q = r1 * r1 + z1 * z1;
    return 3.14e11 * q ** -1.3 + 1.8e7 * q ** -.565;
  }
  const HALF = Math.PI * RE;
  function radiusFor(f, target) {
    if (f(1) < target) return 0;
    let a = 1, b = HALF * 4;
    if (f(b) > target) return b;
    for (let i = 0; i < 70; i++) { const m = Math.sqrt(a * b); f(m) > target ? a = m : b = m }
    return a;
  }

  /* ---- 地表への影響 ---- */
  function effects(p, e) {
    const E = e.burst ? e.E0 : Math.max(e.Eg, 1), Emt = E / MT, Ekt = Emt * 1000, o = { E, Emt };
    if (!e.burst) {
      const s = e.s, rt = 2500;
      o.Dtc = 1.161 * Math.cbrt(p.rho / rt) * p.D ** .78 * e.vHit ** .44 * G0 ** -.22 * Math.cbrt(s);
      o.crater = o.Dtc < 2560 ? 1.25 * o.Dtc : 1.17 * (o.Dtc / 1000) ** 1.13 / 3.2 ** .13 * 1000;
      o.depth = o.crater < 3200 ? o.Dtc / (2 * Math.SQRT2) : 400 * (o.crater / 1000) ** .3;
      o.mag = .67 * Math.log10(e.Eg) - 5.87;
    } else { o.crater = 0; o.Dtc = 0; o.depth = 0; o.mag = 0 }
    o.fireball = .002 * Math.cbrt(E);
    const P = r => overpressure(r, Ekt, e.zb);
    o.rWall = radiusFor(P, 42600); o.rWood = radiusFor(P, 26800); o.rGlass = radiusFor(P, 6900); o.rPane = radiusFor(P, 1000);
    /* 熱放射: 発光効率 3e-3。火球が地平線に沈む分は火球半径と曲率で打ち切り */
    const K = 3e-3, th = q => {
      const phi = q * 1e6 * Math.max(Emt, 1e-3) ** (1 / 6);
      const slant = Math.sqrt(K * E / (2 * Math.PI * phi));
      let r = e.burst ? Math.sqrt(Math.max(0, slant * slant - e.zb * e.zb)) : slant;
      const top = e.burst ? e.zb + o.fireball : o.fireball;
      const hor = RE * Math.acos(Math.min(1, RE / (RE + top)));
      return Math.min(r, hor, HALF);
    };
    const hot = e.vHit > 12000 || (e.burst && p.v > 12);
    o.burn3 = hot ? th(.42) : 0; o.fire = hot ? th(1.0) : 0; o.hot = hot;
    for (const k of ['rWall', 'rWood', 'rGlass', 'rPane']) o[k] = Math.min(o[k], HALF);
    o.ejecta = e.burst ? 0 : Math.cbrt(o.Dtc ** 4 / (112 * 1)); // 厚さ1mの噴出物が積もる距離
    o.ejecta = Math.min(o.ejecta, HALF);
    o.years = 109 * Emt ** .78;               // 平均発生間隔 (年)
    o.global = E > 1e23 * 4 ? 2 : E > 4e20 ? 1 : 0; // 1e8Mt級=大量絶滅, 1e5Mt級=気候影響
    o.sterile = p.D >= 4.4e5;
    o.beyond = p.D > 5e4;                      // 式の検証範囲外
    return o;
  }

  /* ---- 迎撃 ---- */
  const DAY = 86400, YR = 365.25 * DAY;
  function geometry(p) {
    const v = p.v * 1000, vinf = Math.sqrt(Math.max(v * v - VESC * VESC, 1e4));
    return { vinf, bc: RE * v / vinf };       // bc: これより近い漸近線は地球に当たる
  }
  /* 近日点距離, 着弾時の掃引角 */
  function peri(b, vinf) { const k = GM / vinf ** 2; return -k + Math.sqrt(k * k + b * b) }
  function swept(b, vinf) {
    const pp = (b * vinf) ** 2 / GM, e = Math.sqrt(1 + (b * vinf * vinf / GM) ** 2);
    return Math.acos(-1 / e) - Math.acos(Math.max(-1, Math.min(1, (pp / RE - 1) / e)));
  }
  /* ---- 1兆度の火球 ----
     光子と電子・陽電子の熱放射 (自由度 11/4 倍)。kT=86MeV。ニュートリノとハドロンは含めない */
  const AU = 1.496e11, C = 2.998e8, TZ = 1e12, UZ = 2.75 * 7.5657e-16 * TZ ** 4, FZ = 2.75 * 5.6704e-8 * TZ ** 4, QV = 1.2e7, LSUN = 3.828e26;
  const uni = (n, d, R, M, L0, w, gas) => ({ n, a: d, R, U: .6 * G * M * M / R, L0, w, gas });
  const BODIES = [uni('太陽', 0, 6.957e8, 1.989e30, 0, 0, 2), uni('水星', .387, 2.44e6, 3.301e23, 252.25, 4.092334), uni('金星', .723, 6.052e6, 4.867e24, 181.98, 1.60213), uni('地球', 1, 6.371e6, 5.972e24, 100.47, .985609), uni('月', 1, 1.737e6, 7.342e22, 0, 0),
    uni('火星', 1.524, 3.39e6, 6.417e23, 355.43, .524033), uni('木星', 5.203, 6.991e7, 1.898e27, 34.35, .083086, 1), uni('土星', 9.537, 5.823e7, 5.683e26, 50.08, .03346, 1), uni('天王星', 19.19, 2.536e7, 8.681e25, 314.2, .011731, 1), uni('海王星', 30.07, 2.462e7, 1.024e26, 304.35, .005981, 1)];
  function zetton(p, m, bind, vinf, bc) {
    const rb = p.ball / 2, z = { r: rb, U: UZ * 4 / 3 * Math.PI * rb ** 3, L: FZ * 4 * Math.PI * rb * rb };
    z.E = z.U + z.L * p.hold; z.dist = Math.min(vinf * p.lead, 1.5 * AU); z.need = m * QV + bind;
    const clear = E => { const h = E / 2 - z.need; return h <= 0 ? 0 : Math.min(.9 * C, Math.sqrt(2 * h / m)) };
    z.vexp = clear(z.E); z.half = z.E / 2; z.result = z.vexp * p.lead > 3 * bc ? 'vapor' : z.half > 200 * m + bind ? 'frag' : 'push';
    z.minD = (() => { let a = 1e-8, b = 1e4; for (let i = 0; i < 80; i++) { const r = Math.sqrt(a * b), E = UZ * 4 / 3 * Math.PI * r ** 3 + FZ * 4 * Math.PI * r * r * p.hold; clear(E) * p.lead > 3 * bc ? b = r : a = r } return 2 * b })();
    z.safeDist = Math.sqrt(z.E / (4 * Math.PI * 1e5));
    const days = (Date.now() - Date.UTC(2000, 0, 1, 12)) / 864e5, pos = b => { const t = (b.L0 + b.w * days) * Math.PI / 180; return [b.a * Math.cos(t), b.a * Math.sin(t)] };
    const e = pos(BODIES[3]), k = 1 + z.dist / AU; z.at = [e[0] * k, e[1] * k];
    z.bodies = BODIES.map(b => {
      const q = b.n === '月' ? null : pos(b), d = b.n === '地球' ? z.dist : q ? Math.hypot(q[0] - z.at[0], q[1] - z.at[1]) * AU : Math.hypot(z.dist, 3.84e8), phi = z.E / (4 * Math.PI * d * d), ab = phi * Math.PI * b.R ** 2;
      const lv = ab >= b.U ? 4 : phi >= 3.6e10 ? 3 : phi >= 1e7 ? 2 : phi >= 1e5 ? 1 : 0;
      return { ...b, q: q || e, d, phi, ab, lv: b.gas === 2 && lv < 4 ? Math.min(lv, 1) : lv, depth: phi / (3000 * QV) };
    });
    z.earth = z.bodies[3];
    return z;
  }
  function intercept(p) {
    const { vinf, bc } = geometry(p), m = mass(p), t = p.lead, b0 = bc * Math.cos(p.ang * Math.PI / 180);
    const kGain = 1 + 2 * Math.min(1, t / YR); // 直線的なずれ1倍 → 1公転以上で軌道周期のずれが効き約3倍
    const o = { m, vinf, bc, b0, t, dv: 0, shift: 0, dist: vinf * t, kGain, kind: p.method };
    o.needDv = (bc - b0) / (t * kGain);
    const U = .6 * G * m * m / (p.D / 2);      // 重力束縛エネルギー
    o.bind = U;
    /* 掘削核爆破: 2つの半球が互いに離れ、どちらも地球を外れるために必要なエネルギー */
    const sep = bc + p.D / 2;                  // 各半球の重心が横にずれるべき距離
    o.vSplit = sep / t;
    const Uhalf = U * (1 - 2 * .5 ** (5 / 3)); // 二等分に必要な重力仕事
    o.needE = .5 * m * o.vSplit ** 2 + Uhalf;
    o.Eb = p.yieldMt * MT;
    o.maxD = (() => { let a = 1, b = 1e6; for (let i = 0; i < 60; i++) { const D = Math.sqrt(a * b), mm = Math.PI / 6 * p.rho * D ** 3; const e = .5 * mm * ((bc + D / 2) / t) ** 2 + .6 * G * mm * mm / (D / 2) * (1 - 2 * .5 ** (5 / 3)); e < o.Eb ? a = D : b = D } return a })();
    if (p.method === 'kinetic') {
      o.beta = 3.6; o.U = 6140;
      o.dv = o.beta * p.craft * o.U / m; o.Ein = .5 * p.craft * o.U ** 2;
    } else if (p.method === 'nuke') {
      o.dv = 1.36e10 * p.yieldMt / m; o.Ein = o.Eb;
    } else if (p.method === 'drill') {
      o.Ein = o.Eb; o.ratio = o.Eb / o.needE;
      o.result = o.Eb >= o.needE ? 'split' : (o.Eb > (200 * m + U) ? 'frag' : 'nothing');
    }
    let z = null;
    if (p.method === 'zet') { z = o.z = zetton(p, m, U, vinf, bc); o.Ein = z.E; o.Eb = z.E; if (z.result === 'push') o.dv = 1.36e10 * z.E / MT / m }
    o.shift = o.dv * t * kGain;
    if (o.kind !== 'drill') o.result = o.kind === 'none' ? 'none' : (b0 + o.shift >= bc ? 'miss' : (o.shift > 1000 ? 'shift' : 'nothing'));
    if (z && z.result !== 'push') o.result = z.result;
    o.crumble = (p.method === 'kinetic' || p.method === 'nuke') && o.Ein * (p.method === 'nuke' ? .01 : 1) / m > 1000;
    o.b = Math.min(b0 + o.shift, 1e13);
    o.safe = o.result === 'miss' || o.result === 'split' || o.result === 'vapor';
    o.peri = o.result === 'split' ? peri(bc + (Math.sqrt(Math.max(0, 2 * (o.Eb - Uhalf) / m)) * t - sep), vinf) : peri(o.b, vinf);
    if (!o.safe && o.shift > 0) {
      o.ang = Math.acos(Math.min(1, o.b / bc)) * 180 / Math.PI;
      o.move = RE * (swept(o.b, vinf) - swept(b0, vinf));
    } else { o.ang = p.ang; o.move = 0 }
    return o;
  }
  function run(p) {
    const ic = intercept(p), base = entry(p, p.ang), baseFx = effects(p, base);
    const e = ic.safe ? base : entry(p, Math.max(5, ic.ang)), fx = ic.safe ? baseFx : effects(p, e);
    return { p, ic, base, baseFx, e, fx, hit: !ic.safe };
  }
  return { run, entry, effects, intercept, mass, overpressure, swept, geometry, RE, GM, MT, HALF, DAY, YR, AU, C, LSUN };
})();
if (typeof module !== 'undefined') module.exports = Phys;
