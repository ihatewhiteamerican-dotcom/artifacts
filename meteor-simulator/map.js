/* 被害マップ: 爆心を中心とする正距方位図法 (中心からの距離が正確なので円がそのまま被害半径になる) */
const DamageMap = (() => {
  const RE = Phys.RE, rad = Math.PI / 180, data = { land: null, pref: null, urban: null, borders: null, places: [], tex: null };
  const INK = '#f2ece1', FONT = '"Zen Kaku Gothic New",sans-serif';
  const RINGS = [
    { k: 'rPane', name: '窓ガラスの一部が割れる', q: '1 kPa', c: [246, 226, 190], a: .05 },
    { k: 'rGlass', name: '窓ガラスが広い範囲で割れる', q: '6.9 kPa', c: [246, 196, 130], a: .12 },
    { k: 'burn3', name: '重いやけど（熱線）', q: '3度熱傷', c: [255, 150, 90], a: .10, dash: 1 },
    { k: 'rWood', name: '木造家屋がほぼ全壊', q: '26.8 kPa', c: [255, 128, 66], a: .20 },
    { k: 'rWall', name: 'れんが造りの中層ビルが崩壊', q: '42.6 kPa', c: [232, 72, 34], a: .26 },
    { k: 'crater', name: 'クレーター', q: '直径', c: [255, 240, 215], a: .85, half: 1 }
  ];
  function decode(rows) {
    return rows.map(r => {
      const n = r.length / 2, p = new Float32Array(n * 2); let x = 0, y = 0, a = 999, b = 999, c = -999, d = -999;
      for (let i = 0; i < n; i++) { x += r[i * 2]; y += r[i * 2 + 1]; const X = x / 1000, Y = y / 1000; p[i * 2] = X; p[i * 2 + 1] = Y; a = Math.min(a, X); c = Math.max(c, X); b = Math.min(b, Y); d = Math.max(d, Y) }
      return { p, a, b, c, d };
    });
  }
  async function load(onStep) {
    const j = async (k, dec) => { try { const r = await fetch('data/' + k + '.json'); const v = await r.json(); data[k] = dec ? decode(v) : v; onStep && onStep() } catch (e) { console.warn('map', k, e) } };
    const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 2048, 1024); try { data.tex = x.getImageData(0, 0, 2048, 1024).data } catch (e) { } onStep && onStep() }; im.src = 'data/earth_day.jpg';
    await Promise.all([j('places'), j('land', 1), j('pref', 1), j('urban', 1), j('borders', 1)]);
  }
  const dist = (a, b) => { const p1 = a[1] * rad, p2 = b[1] * rad, h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((b[0] - a[0]) * rad / 2) ** 2; return 2 * RE * Math.asin(Math.min(1, Math.sqrt(h))) };
  const dest = (a, brg, d) => { const s = d / RE, p = a[1] * rad, t = brg * rad, q = Math.asin(Math.sin(p) * Math.cos(s) + Math.cos(p) * Math.sin(s) * Math.cos(t)); let l = a[0] + Math.atan2(Math.sin(t) * Math.sin(s) * Math.cos(p), Math.cos(s) - Math.sin(p) * Math.sin(q)) / rad; l = ((l + 540) % 360) - 180; return [l, q / rad] };
  const cap = 172 * rad;
  function projector(c, mpp, cx, cy) {
    const s0 = Math.sin(c[1] * rad), c0 = Math.cos(c[1] * rad), k = RE / mpp;
    return (lon, lat, o) => { const p = lat * rad, dl = (lon - c[0]) * rad, sp = Math.sin(p), cp = Math.cos(p), cd = Math.cos(dl), cc = s0 * sp + c0 * cp * cd, x = cp * Math.sin(dl), y = c0 * sp - s0 * cp * cd, sn = Math.hypot(x, y), a = Math.atan2(sn, cc), f = sn < 1e-9 ? 0 : a / sn * k; o[0] = cx + x * f; o[1] = cy - y * f; return a };
  }
  function inverse(c, mpp, dx, dy) { const d = Math.hypot(dx, dy) * mpp; return dest(c, Math.atan2(dx, -dy) / rad, Math.min(d, Phys.HALF * .999)) }

  /* 下地 (重いのでキャッシュして使い回す) */
  function base(w, h, c, mpp) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.fillStyle = '#0a141c'; g.fillRect(0, 0, w, h);
    const wide = Math.min(w, h) * mpp, texA = Math.min(1, Math.max(0, (wide - 6e5) / 2.4e6));
    if (data.tex && texA > 0) {
      const st = 2, W = Math.ceil(w / st), H = Math.ceil(h / st), im = g.createImageData(W, H), d = im.data, s0 = Math.sin(c[1] * rad), c0 = Math.cos(c[1] * rad), T = data.tex;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const x = (i * st - w / 2) * mpp / RE, y = (h / 2 - j * st) * mpp / RE, r = Math.hypot(x, y), q = (j * W + i) * 4; d[q + 3] = 255;
        if (r > Math.PI) { d[q] = 12; d[q + 1] = 11; d[q + 2] = 10; continue }
        const sr = Math.sin(r), cr = Math.cos(r), la = r < 1e-9 ? c[1] * rad : Math.asin(cr * s0 + y * sr * c0 / r), lo = c[0] * rad + Math.atan2(x * sr, r * c0 * cr - y * s0 * sr);
        const u = ((Math.floor((lo / (2 * Math.PI) + .5) * 2048) % 2048) + 2048) % 2048, v = Math.min(1023, Math.max(0, Math.floor((.5 - la / Math.PI) * 1024))), t = (v * 2048 + u) * 4;
        const R = T[t], G = T[t + 1], B = T[t + 2], m = (R + G + B) / 3; d[q] = (R * .6 + m * .4) * .62 + 6; d[q + 1] = (G * .6 + m * .4) * .62 + 7; d[q + 2] = (B * .6 + m * .4) * .62 + 10;
      }
      const t = document.createElement('canvas'); t.width = W; t.height = H; t.getContext('2d').putImageData(im, 0, 0); g.globalAlpha = texA; g.imageSmoothingEnabled = true; g.drawImage(t, 0, 0, W * st, H * st); g.globalAlpha = 1;
    }
    const P = projector(c, mpp, w / 2, h / 2), o = [0, 0], R = Math.hypot(w, h) / 2 * mpp;
    const seen = q => { if (q.c - q.a > 60) return true; const m = [(q.a + q.c) / 2, (q.b + q.d) / 2], e = Math.hypot((q.c - q.a), (q.d - q.b)) / 2 * 111320 * 1.05; return dist(c, m) - e < R };
    const path = (rows, close) => { g.beginPath(); for (const q of rows) { if (!seen(q)) continue; const p = q.p; let lx = 1e9, ly = 1e9, n = 0; for (let i = 0; i < p.length; i += 2) { const a = P(p[i], p[i + 1], o); if (a > cap && !close) { n = 0; continue } if (n && Math.abs(o[0] - lx) < .6 && Math.abs(o[1] - ly) < .6) continue; n++ ? g.lineTo(o[0], o[1]) : g.moveTo(o[0], o[1]); lx = o[0]; ly = o[1] } close && g.closePath() } };
    if (data.land && wide < 1.5e7) {
      path(data.land, true);
      if (texA < 1) { g.globalAlpha = 1 - texA; g.fillStyle = '#26261f'; g.fill('evenodd'); g.globalAlpha = 1 }
      g.strokeStyle = 'rgba(205,220,228,.55)'; g.lineWidth = 1; g.stroke();
    }
    if (data.urban && wide < 2.5e6) { path(data.urban, true); g.fillStyle = 'rgba(226,196,140,.17)'; g.fill() }
    if (data.pref && wide < 2.2e6) { path(data.pref, false); g.strokeStyle = 'rgba(230,225,210,.28)'; g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]) }
    if (data.borders && wide < 1.5e7) { path(data.borders, false); g.strokeStyle = 'rgba(230,225,210,.25)'; g.stroke() }
    if (wide > 2.2e7) { g.beginPath(); g.arc(w / 2, h / 2, Phys.HALF / mpp, 0, 7); g.strokeStyle = 'rgba(240,235,220,.35)'; g.stroke() }
    return cv;
  }
  const lenT = m => m < 1000 ? Math.round(m) + ' m' : m < 1e4 ? (m / 1000).toFixed(1) + ' km' : Math.round(m / 1000).toLocaleString('ja-JP') + ' km';
  function rings(fx) { return RINGS.map(r => ({ ...r, r: fx[r.k] * (r.half ? .5 : 1) })).filter(r => r.r > 0) }
  function fit(fx, w, h) { const R = rings(fx), big = Math.max(...R.filter(r => r.k !== 'rPane').map(r => r.r), 0), m = big || Math.max(...R.map(r => r.r), 3e4); return Math.min(Phys.HALF, m * (big ? 1.22 : 1.6)) * 2 / Math.min(w, h) }

  /* o: {center, site(爆心), fx, mpp, time(秒, null=最終), ghost:{site,fx}, safe, dpr, narrow} */
  function draw(cv, o) {
    const g = cv.getContext('2d'), w = cv.width, h = cv.height, d = o.dpr || 1, key = [w, h, o.center.map(v => v.toFixed(3)), o.mpp.toFixed(1), !!data.tex, !!data.land, !!data.urban].join();
    const m = o.mpp / d; if (cv._k !== key) { cv._b = base(w, h, o.center, m); cv._k = key }
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(cv._b, 0, 0); g.setTransform(d, 0, 0, d, 0, 0);
    const W = w / d, H = h / d, P = projector(o.center, o.mpp, W / 2, H / 2), q = [0, 0], boxes = [];
    const disc = (r) => { g.beginPath(); g.arc(q[0], q[1], Math.max(r / o.mpp, .5), 0, 7) };
    const hits = (a, b, c, e) => boxes.some(k => a < k[2] && c > k[0] && b < k[3] && e > k[1]);
    if (o.ghost) { P(...o.ghost.site, q); for (const r of rings(o.ghost.fx)) { if (r.k === 'rPane') continue; disc(r.r); g.strokeStyle = 'rgba(242,236,225,.5)'; g.setLineDash([4, 5]); g.lineWidth = 1.2; g.stroke(); g.setLineDash([]) } }
    P(...o.site, q); const sx = q[0], sy = q[1], front = o.time == null ? Infinity : o.time * 340, labels = [];
    if (o.fx && !o.safe) {
      const all = rings(o.fx), full = all.filter(r => r.r >= Phys.HALF * .99).pop();
      for (const r of all) {
        if (full && r.r >= Phys.HALF * .99 && r !== full) continue;
        const rr = r.k === 'burn3' || r.k === 'crater' ? r.r : Math.min(r.r, front); q[0] = sx; q[1] = sy; disc(rr); g.fillStyle = `rgba(${r.c},${r.a})`; g.fill();
        if (r.k === 'crater') continue; g.strokeStyle = `rgba(${r.c},.95)`; g.lineWidth = r.k === 'rPane' ? 1 : 1.8; g.setLineDash(r.dash ? [7, 5] : []); if (rr >= r.r * .999) { g.stroke(); labels.push(r) } g.setLineDash([]);
      }
      if (front < Infinity) { disc(front); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2.5; g.stroke() }
    }
    g.beginPath(); g.moveTo(sx - 9, sy); g.lineTo(sx + 9, sy); g.moveTo(sx, sy - 9); g.lineTo(sx, sy + 9); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
    /* 被害半径の名札 */
    g.font = `500 13px ${FONT}`; g.textBaseline = 'middle';
    labels.reverse().forEach((r, i) => {
      const px = r.r / o.mpp; if (px < 14) return; const t = r.r >= Phys.HALF * .99 ? r.name + ' 地球全体' : (o.narrow ? '' : r.name + ' ') + lenT(r.r), tw = g.measureText(t).width + 14; let ok = false;
      for (const an of [-62, -40, -20, 0, 20, 40, 62, 118, 140, 160, 180, 200, 222, 242, 90, 270]) { const x = sx + Math.cos(an * rad) * px, y = sy + Math.sin(an * rad) * px, a = Math.min(W - tw - 6, Math.max(6, x - tw / 2)), b = y - 12; if (Math.abs(a - (x - tw / 2)) > tw * .5 || b < 6 || b > H - 34 || hits(a - 4, b - 3, a + tw + 4, b + 27)) continue; boxes.push([a, b, a + tw, b + 24]); g.fillStyle = 'rgba(12,11,10,.82)'; g.fillRect(a, b, tw, 24); g.fillStyle = `rgb(${r.c})`; g.fillRect(a, b, 3, 24); g.fillStyle = INK; g.fillText(t, a + 9, b + 12.5); ok = true; break }
    });
    /* 都市名: 人口の多い順に、重ならないものだけ */
    g.font = `500 12px ${FONT}`; let n = 0; const lim = o.narrow ? 14 : 26; boxes.push([sx - 12, sy - 12, sx + 12, sy + 12]);
    for (const c of data.places) {
      if (n >= lim) break; if (P(c[1], c[2], q) > cap || q[0] < 4 || q[1] < 10 || q[0] > W - 10 || q[1] > H - 26) continue;
      const nm = c[0], tw = g.measureText(nm).width; let x = q[0] + 7, y = q[1]; if (x + tw > W - 4) x = q[0] - 7 - tw; if (hits(x - 3, y - 9, x + tw + 3, y + 9)) { x = q[0] - 7 - tw; if (x < 4 || hits(x - 3, y - 9, x + tw + 3, y + 9)) continue }
      boxes.push([x - 3, y - 9, x + tw + 3, y + 9]); n++; g.beginPath(); g.arc(q[0], q[1], 2.4, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(8,10,12,.85)'; g.strokeText(nm, x, y); g.fillStyle = '#e9e3d6'; g.fillText(nm, x, y);
    }
    /* 縮尺 */
    const tgt = W * .22 * o.mpp, p10 = 10 ** Math.floor(Math.log10(tgt)), sc = [5, 2, 1].map(k => k * p10).find(v => v <= tgt) || p10, L = sc / o.mpp; g.fillStyle = 'rgba(12,11,10,.75)'; g.fillRect(10, H - 32, L + 20, 24); g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.moveTo(20, H - 19); g.lineTo(20, H - 14); g.lineTo(20 + L, H - 14); g.lineTo(20 + L, H - 19); g.stroke(); g.fillStyle = INK; g.font = `500 12px ${FONT}`; g.fillText(lenT(sc), 25, H - 23);
  }
  const within = (site, r) => data.places.map(c => [c, dist(site, [c[1], c[2]])]).filter(x => x[1] <= r).sort((a, b) => a[1] - b[1]);
  return { load, draw, fit, rings, dist, dest, inverse, within, data, lenT, RINGS };
})();
