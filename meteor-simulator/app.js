{
const $ = i => document.getElementById(i), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- 数の表記 ---------- */
const sig = (x, n = 2) => { if (!x) return '0'; const d = Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(x)))); return (d > 6 ? x.toPrecision(n) : (+x.toPrecision(Math.max(n, Math.abs(x) >= 1 ? Math.min(4, Math.floor(Math.log10(Math.abs(x))) + 1) : n))).toLocaleString('ja-JP', { maximumFractionDigits: d })) };
const sup = n => String(n).replace(/./g, c => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]);
const jp = x => { if (x < 1e4) return sig(x, 2); const u = ['', '万', '億', '兆', '京', '垓'], i = Math.floor(Math.log10(x) / 4); if (i > 5) { const e = Math.floor(Math.log10(x)); return (x / 10 ** e).toFixed(1) + '×10' + sup(e) } return sig(x / 1e4 ** i, 2) + u[i] };
const len = m => m < .01 ? sig(m * 1000) + ' mm' : m < 1 ? sig(m * 100) + ' cm' : m < 1000 ? sig(m, 2) + ' m' : m < 1e8 ? sig(m / 1000, 2) + ' km' : jp(m / 1000) + ' km';
const dvT = v => v < .01 ? sig(v * 1000) + ' mm' : v < 1 ? sig(v * 100) + ' cm' : v < 1000 ? sig(v) + ' m' : sig(v / 1000) + ' km';
const mt = E => { const m = E / Phys.MT; return m < 1e-3 ? sig(m * 1e6) + 'トン' : m < 1 ? sig(m * 1000) + 'キロトン' : jp(m) + 'メガトン' };
const mtS = E => mt(E).replace('メガトン', ' Mt').replace('キロトン', ' kt').replace('トン', ' t');
const ton = kg => kg < 1000 ? sig(kg, 3) + ' kg' : jp(kg / 1000) + 'トン';
const tim = s => s < 90 ? sig(s) + '秒' : s < 5400 ? Math.round(s / 60) + '分' : s < 2 * 86400 ? sig(s / 3600) + '時間' : s < 365 * 86400 ? Math.round(s / 86400) + '日' : jp(s / Phys.YR) + '年';
const yrs = y => y > 5e9 ? '地層の記録には残っていない規模' : '平均で約' + jp(y) + '年に1度';
const SIZE = [[12, '路線バス1台分'], [20, '6階建てのビルほど'], [50, 'オリンピックプールの長さほど'], [100, '30階建てのビルほど'], [160, 'DARTが衝突した小惑星ディモルフォスほど'], [333, '東京タワーほど'], [634, '東京スカイツリーほど'], [1000, '東京駅から有楽町駅までより少し長い'], [3776, '富士山の高さほど'], [12000, '恐竜を滅ぼしたとされる天体と同じ規模'], [35000, '山手線の1周ほど'], [120000, '東京から静岡市あたりまで'], [400000, '東京から大阪までの直線距離ほど'], [940000, '準惑星ケレスほど']];
const like = D => SIZE.reduce((a, b) => Math.abs(Math.log(b[0] / D)) < Math.abs(Math.log(a[0] / D)) ? b : a);

/* ---------- 状態 ---------- */
const H4 = 4 * 3600, YR = Phys.YR;
const CITY = [['東京', 139.767, 35.681], ['大阪', 135.502, 34.694], ['名古屋', 136.906, 35.181], ['札幌', 141.354, 43.062], ['仙台', 140.872, 38.268], ['福岡', 130.402, 33.59], ['那覇', 127.681, 26.212], ['ニューヨーク', -74.006, 40.713], ['ロンドン', -.128, 51.507], ['パリ', 2.352, 48.857], ['上海', 121.474, 31.23], ['シドニー', 151.209, -33.869], ['サンパウロ', -46.633, -23.55], ['カイロ', 31.236, 30.044]];
const PRE = [
  { id: 'apo', n: 'アポフィス級 340 m', D: 340, rho: 2600, v: 12.6, ang: 45, method: 'kinetic', lead: YR, craft: 579, yieldMt: 1, s: 0 },
  { id: 'film', n: '映画『アルマゲドン』', D: 1e6, rho: 3000, v: 14.9, ang: 45, method: 'drill', lead: H4, craft: 579, yieldMt: 50, s: 0 },
  { id: 'zet', n: 'ゼットンの1兆度火球', D: 1e6, rho: 3000, v: 14.9, ang: 45, method: 'zet', lead: H4, ball: 1, s: 0 },
  { id: 'zok', n: '火球を必要最小限に', D: 1e6, rho: 3000, v: 14.9, ang: 45, method: 'zet', lead: YR, ball: .035, s: 0 },
  { id: 'che', n: 'チェリャビンスク 19 m', D: 19, rho: 3300, v: 19, ang: 18, method: 'none', at: ['チェリャビンスク南方', 60.95, 54.85] },
  { id: 'tun', n: 'ツングースカ級 55 m', D: 55, rho: 2800, v: 17, ang: 40, method: 'none', at: ['ツングースカ', 101.9, 60.886] },
  { id: 'dart', n: 'DARTで守る 160 m', D: 160, rho: 2400, v: 15, ang: 45, method: 'kinetic', lead: 15 * YR, craft: 579, yieldMt: 1, s: 0 },
  { id: 'chi', n: 'チクシュルーブ 12 km', D: 12000, rho: 2700, v: 20, ang: 60, method: 'none', at: ['ユカタン半島', -89.52, 21.4] },
  { id: 'nuk', n: '1 kmを核で押す', D: 1000, rho: 2600, v: 18, ang: 45, method: 'nuke', lead: 10 * YR, craft: 579, yieldMt: 1, s: 0 }
];
const METH = [['none', '迎撃しない'], ['kinetic', '探査機をぶつける'], ['nuke', '核を近くで起爆'], ['drill', '掘って核で割る'], ['zet', '1兆度の火球']];
const pick = o => ({ D: o.D, rho: o.rho, v: o.v, ang: o.ang, method: o.method, lead: o.lead || 10 * YR, craft: o.craft || 579, yieldMt: o.yieldMt || 1, ball: o.ball || 1, hold: o.hold || 0, pid: o.id, target: o.at ? { n: o.at[0], c: [o.at[1], o.at[2]] } : { n: CITY[0][0], c: [CITY[0][1], CITY[0][2]] } });
let p = pick(PRE[0]), r, film = null, scenes = [], total = 1, clock = 0, playing = !calm, fps = 0;
const hitSite = () => r.ic.move > 500 && !r.ic.safe ? DamageMap.dest(p.target.c, 78, r.ic.move) : p.target.c;

/* ---------- 字幕 ---------- */
const obs = () => r.e.burst ? Math.max(r.e.zb * .9, 6000) : Math.max(r.fx.rWood * 1.15, r.fx.fireball * 6, 4000);
function captions() {
  const { ic, e, fx, base } = r, c = {}, D = like(p.D), kin = p.method === 'kinetic', where = p.target.n;
  c.approach = [[.3, `直径 ${len(p.D)}。${D[1]}。`], [.53, `重さは約${ton(ic.m)}。${p.D > 4e5 ? '自分の重力で丸くなる大きさだ。' : p.rho > 5500 ? 'ほとんどが鉄でできている。' : p.rho < 1300 ? '水より少し重いだけの、もろい天体だ。' : '岩石の天体だ。'}`], [.77, p.method === 'none' ? `秒速 ${sig(p.v, 3)} km で地球に向かっている。` : `秒速 ${sig(p.v, 3)} km で接近中。衝突まで、あと${tim(p.lead)}。`]];
  const Z = ic.z, zet = !!Z, ex = E => sig(E / 10 ** Math.floor(Math.log10(E))) + '×10' + sup(Math.floor(Math.log10(E)));
  if (zet) {
    const lv = Z.earth.lv, dt = Z.dist / Phys.C;
    c.intercept = [[.03, `直径 ${len(p.ball)} の火球。温度は1兆度。`], [.2, '目に見える光では、青白く輝くはずだ。'], ...(ic.result === 'vapor' ? [[.46, `直径 ${len(p.D)} の天体が、丸ごと蒸発する。`], [.74, `蒸気は秒速 ${dvT(Z.vexp)} で飛び散り、岩のかけらも残らない。`]] : ic.result === 'frag' ? [[.46, '天体は砕けたが、蒸発しきらない。'], [.74, '破片の群れが地球へ向かう。']] : [[.46, '表面の一部が蒸発した。'], [.74, `天体の速度は、秒速 ${dvT(ic.dv)} だけ変わった。`]])];
    const dead = Z.bodies.filter(b => b.lv === 4).map(b => b.n), burnt = Z.bodies.filter(b => b.lv === 2 || b.lv === 3).map(b => b.n);
    c.solar = [[.02, '残ったエネルギーは、光の速さで太陽系に広がる。'], [.3, `火球のエネルギーは ${ex(Z.E)} J。太陽が${tim(Z.E / Phys.LSUN)}かけて出す光に等しい。`], [.62, dead.length ? `${dead.join('、')}が吹き飛ぶ。` : burnt.length ? `${burnt.slice(0, 5).join('、')}${burnt.length > 5 ? 'など' : ''}の表面が焼かれる。` : '惑星が受ける光は、もう十分に薄い。'], [.83, Z.bodies[0].ab / Phys.LSUN > YR ? '太陽も表層を吹き飛ばされる。それでも、太陽は残る。' : '太陽は、大きすぎてほとんど影響を受けない。']];
    c.fate = [[.02, `起爆点から ${Z.dist > .05 * Phys.AU ? sig(Z.dist / Phys.AU) + '天文単位' : len(Z.dist)}。光が地球に届くまで ${tim(dt)}。`], ...(lv === 4 ? [[.3, '地球が受け取るエネルギーは、地球をばらばらにする量を超える。'], [.68, '小惑星は防いだ。守るはずの地球は、もうない。']] : lv === 3 ? [[.3, `火球に向いた半球の岩が、深さ約${len(Z.earth.depth)}まで蒸発する。`], [.56, Z.earth.ab > 4e27 ? '海はすべて蒸発する。' : '海の表面が沸き立つ。'], [.78, '小惑星は防いだ。だが、守るはずの世界は残らない。']] : lv === 2 ? [[.3, '空が燃え、火球に向いた半球が焼かれる。'], [.68, '小惑星の代わりに、火球が文明を終わらせる。']] : lv === 1 ? [[.3, '大気がガンマ線を受け止め、空全体が光る。'], [.68, '地面は無事だが、オゾン層が大きく失われる。']] : [[.3, '空に、まぶしい星がひとつ現れて消える。'], [.68, '地球は無事だ。小さく、遠くで使うことが条件だった。']])];
  }
  const push = `天体の速度は、秒速 ${dvT(ic.dv)} だけ変わった。`;
  if (!zet) c.intercept = kin ? [[.03, `重さ ${ton(p.craft)}の探査機を、秒速 6.1 km で正面からぶつける。`], [.46, '岩くずが噴き出し、その反動が天体をさらに押す。'], [.74, push]]
    : p.method === 'nuke' ? [[.03, `${mt(ic.Eb)}の核を、表面から離れた位置で起爆する。`], [.46, '熱線で表面が蒸発し、その反動が天体を押す。'], [.74, push]]
    : [[.03, `地下 240 m まで掘り、${mt(ic.Eb)}の核を起爆する。映画と同じ作戦だ。`], ...(ic.result === 'split' ? [[.48, '天体は二つに割れた。'], [.74, `半球は秒速 ${dvT(ic.vSplit)} を超える速さで離れていく。`]] : ic.result === 'frag' ? [[.48, '天体は割れた。'], [.74, 'だが、破片が離れる速さが足りない。群れのまま地球へ向かう。']] : [[.48, `直径 ${len(p.D)} の天体の上では、核の閃光は一点の光でしかない。`], [.74, `真っ二つにするには、この爆弾が ${jp(1 / ic.ratio)}発いる。`]])];
  const need = ic.needDv * ic.t * ic.kGain;
  c.traj = p.method === 'none' ? [[.05, `このまま進めば、${where}に落ちる。`]] : ic.result === 'split' ? [[.08, '二つの半球は、地球の両側をすり抜ける。'], [.55, `地球の中心から ${len(ic.peri)} を通過する。`]] : ic.safe ? [[.08, `${tim(p.lead)}で、わずかな速度差が ${len(ic.shift)} のずれに育った。`], [.55, `地球の中心から ${len(ic.peri)} を通過する。`]]
    : ic.result === 'shift' ? [[.08, `ずれは ${len(ic.shift)}。地球を外すには ${len(need)} が必要だった。`], [.55, ic.move > 1000 ? `落下地点が ${len(ic.move)} 動いただけで、衝突は避けられない。` : '衝突は避けられない。']] : [[.08, ic.result === 'frag' ? '破片の群れは、元の軌道からほとんど広がらない。' : '軌道は変わらなかった。'], [.55, ic.result === 'frag' ? '同じ質量が、ほぼ同じエネルギーで落ちてくる。' : '衝突は避けられない。']];
  c.flyby = [[.06, '最接近。'], [.36, `地表からの距離、${len(ic.peri - Phys.RE)}。${ic.peri > 3.6e7 + Phys.RE ? '' : '静止衛星より内側だ。'}`], [.68, '迎撃は成功した。']];
  const pct = e.Eg / e.E0 * 100;
  c.entry = [[.05, `突入時のエネルギーは、TNT火薬 ${mt(e.E0)}分。`], [.36, '行く手の空気が押しつぶされ、数千度を超えて輝く。'], [.64, p.D > 3e4 ? '大気の厚みより大きい天体にとって、空気は壁にならない。' : e.broke ? `高度 ${len(e.zStar)}。空気の圧力に耐えきれず、砕けはじめる。` : '砕けないまま、地表へ向かう。'], [.85, e.burst ? `高度 ${len(e.zb)}。地面に届く前に爆発する。` : `エネルギーの ${pct > 99.9 ? '99.9% 以上' : sig(pct, 2) + '%'}を保って、地表へ。`]];
  const d = obs();
  if (!film || !film.useOrbit(r)) c.impact = [[.02, `爆心から約 ${len(d)}。`], [.33, e.burst ? '閃光。音はまだ届かない。' : `閃光。地面に直径 ${len(fx.crater)} のクレーターが開く。`], [.55, `光は一瞬で届くが、衝撃波が来るのは約${tim(Math.hypot(d, e.zb) / 340)}後だ。`], [.76, e.burst && !fx.rWood ? '衝撃波が窓を揺らし、割る。' : '衝撃波が街に到達する。']];
  else c.impact = fx.sterile ? [[.03, `直径 ${len(p.D)} が、海も大陸も区別なく覆いかぶさる。`], [.36, `衝撃エネルギーは TNT火薬 ${mt(e.Eg)}分。`], [.6, '岩石が蒸気になって地球を包み、地殻が溶ける。'], [.82, '海がすべて蒸発する規模だ。生き残る場所はない。']]
    : [[.03, `${where}の上空。`], [.33, `火球の半径 ${len(fx.fireball)}。直径 ${len(fx.crater)} のクレーターが開く。`], [.58, fx.global === 2 ? '吹き上げられた岩石が、世界中に降りそそぐ。' : `マグニチュード ${fx.mag.toFixed(1)} に相当する揺れが広がる。`], [.8, fx.global === 2 ? 'ちりが太陽をさえぎり、長い冬が来る。' : 'ちりは成層圏に達し、遠い国の空も暗くする。']];
  if (ic.safe) c.map = [[.06, '地上の被害はない。'], [.4, '点線は、迎撃しなかった場合の被害範囲だ。']];
  else { const g = fx.rWood || fx.rGlass || fx.rPane, w = DamageMap.within(hitSite(), g).slice().sort((a, b) => b[0][3] - a[0][3]).slice(0, 4).map(x => x[0][0]); const R = fx.rGlass || fx.rPane;
    c.map = [[.05, R >= Phys.HALF * .99 ? '被害は地球全体に及ぶ。' : `衝撃波は約${tim(R / 340)}かけて、半径 ${len(R)} まで窓ガラスを割っていく。`], ...(fx.rWood && fx.rWood < Phys.HALF * .99 ? [[.42, `木造家屋がほぼ全壊する範囲は、半径 ${len(fx.rWood)}。`]] : []), [.7, w.length && g < Phys.HALF * .5 ? `${w.join('、')}${w.length > 1 ? 'など' : ''}がその中に入る。` : yrs(fx.years) + '。']] }
  return c;
}
const NAME = { approach: '接近', intercept: '迎撃', traj: '軌道', flyby: '通過', solar: '太陽系', fate: '地球', entry: '突入', impact: '衝突', map: '被害' }, DUR = { approach: 14, intercept: 18, traj: 11, flyby: 11, solar: 19, fate: 17, entry: 15, impact: 19, map: 17 };
let caps = {};
function plan() {
  const ids = r.ic.result === 'vapor' ? ['approach', 'intercept', 'solar', 'fate'] : ['approach', ...(p.method === 'none' ? [] : ['intercept']), ...(r.ic.z ? ['solar'] : []), 'traj', ...(r.ic.safe ? ['flyby'] : ['entry', 'impact']), 'map']; const old = scenes.map(s => s.id).join(), cur = at();
  let t = 0; scenes = ids.map(id => { const s = { id, t, d: DUR[id] }; t += s.d; return s }); total = t; caps = captions();
  if (old !== ids.join()) { if (cur && old) { const n = scenes.find(s => s.id === cur.s.id) || scenes[0]; clock = n.t + cur.u * n.d } $('chs').innerHTML = scenes.map((s, i) => `<button data-i="${i}"><i><u></u></i>${NAME[s.id]}</button>`).join('') }
}
const at = () => { const s = scenes.find(s => clock < s.t + s.d) || scenes[scenes.length - 1]; return s && { s, u: clamp((clock - s.t) / s.d) } };

/* ---------- 結果欄 ---------- */
const COL = { rPane: '#f6e2be', rGlass: '#f6c482', burn3: '#ff965a', rWood: '#ff8042', rWall: '#e84822' };
function results() {
  const { ic, e, fx, base, baseFx } = r, safe = ic.safe, b = base;
  $('out').className = safe ? 'safe' : '';
  $('vd').textContent = safe ? (ic.result === 'split' ? '真っ二つに割れて、地球の両側を通過する' : `地球を外れる。最接近は地表から ${len(ic.peri - Phys.RE)}`) : e.burst ? `高度 ${len(e.zb)} で空中爆発する` : fx.sterile ? '地球の表面が溶ける' : `地表に衝突し、直径 ${len(fx.crater)} のクレーターができる`;
  $('vs').textContent = safe ? `迎撃しなければ ${mt(b.E0)}分のエネルギーを持って落ちていました。` : p.method === 'none' ? baseFx.years > 5e9 ? 'この規模の衝突は、地層の記録には残っていません。' : `この規模の衝突は${yrs(baseFx.years)}と見積もられます。` : ic.result === 'shift' ? `軌道は ${len(ic.shift)} ずれましたが、外すには ${len(ic.needDv * ic.t * ic.kGain)} 必要です。` : ic.result === 'frag' ? '天体は割れますが、破片の離れる速さが足りず、同じ質量が落ちてきます。' : ic.kind === 'drill' ? `爆弾のエネルギーは、必要量の ${ic.ratio > .01 ? sig(ic.ratio * 100) + '%' : jp(1 / ic.ratio) + '分の1'}です。` : '迎撃の力が小さく、軌道はほとんど変わりません。';
  const k = [['質量', ton(ic.m), like(p.D)[1]], ['突入時のエネルギー', mtS(b.E0), sig(b.E0 / 10 ** Math.floor(Math.log10(b.E0))) + '×10' + sup(Math.floor(Math.log10(b.E0))) + ' J'], ['地表での衝撃エネルギー', safe ? '0' : e.burst ? '0' : mtS(e.Eg), safe ? '地球に当たらない' : e.burst ? '全量を大気中で放出' : '地表速度 秒速 ' + sig(e.vHit / 1000) + ' km']];
  if (p.method === 'drill') k.push(['割るのに必要なエネルギー', mtS(ic.needE), `爆弾は ${mtS(ic.Eb)}`]); else if (p.method !== 'none') k.push(['速度の変化', '秒速 ' + dvT(ic.dv), `外すには秒速 ${dvT(ic.needDv)}`]); else k.push(e.burst ? ['砕けはじめる高度', len(e.zStar), '強度 ' + sig(e.Y / 1e6) + ' MPa'] : ['地震の規模', fx.beyond ? '式の範囲外' : 'M' + fx.mag.toFixed(1), '相当する揺れ']);
  $('kv').innerHTML = k.map(x => `<div><dt>${x[0]}</dt><dd>${x[1]}<small>${x[2]}</small></dd></div>`).join('');
  if (p.method !== 'zet') $('mnote').textContent = p.method === 'kinetic' ? `NASAのDARTは 579 kg を秒速 6.14 km でぶつけました。${ic.crumble ? 'この小ささでは、押される前に砕ける可能性があります。' : ''}` : p.method === 'nuke' ? `表面の蒸発を利用する方式です。${ic.crumble ? 'この小ささでは、押される前に砕ける可能性があります。' : ''}` : p.method === 'drill' ? '50 Mt は史上最大の核実験と同じ威力です。' : '迎撃せず、そのまま落ちた場合を計算します。';
  const Z = ic.z; $('mapb').style.display = ic.result === 'vapor' ? 'none' : ''; $('sol').style.display = Z ? '' : 'none';
  if (Z) {
    const lv = Z.earth.lv, vap = ic.result === 'vapor', ex = E => sig(E / 10 ** Math.floor(Math.log10(E))) + '×10' + sup(Math.floor(Math.log10(E))), au = d => d < .02 * Phys.AU ? len(d) : sig(d / Phys.AU) + '天文単位', far = d => d > 2e15 ? sig(d / 9.461e15) + '光年' : au(d);
    if (vap) { $('out').className = lv ? '' : 'safe'; $('vd').textContent = ['小惑星だけが消える。地球は無事', '小惑星は消えるが、地球のオゾン層も失われる', '小惑星は消えるが、地球も焼かれる', '小惑星は消える。地球の表面も消える', '小惑星も、地球も吹き飛ぶ'][lv]; $('vs').textContent = lv ? `地球を守るには、火球を ${far(Z.safeDist)} より遠くで使う必要があります。` : '必要最小限の大きさの火球を、十分に遠くで使った場合です。' }
    k.splice(1); k.push(['火球のエネルギー', ex(Z.E) + ' J', `太陽が${tim(Z.E / Phys.LSUN)}で出す光に相当`], ['蒸発に必要な火球', '直径 ' + len(Z.minD), 'この小惑星を消せる最小の大きさ'], ['地球が受ける量', ex(Z.earth.phi) + ' J/m²', '起爆点から ' + au(Z.dist)]);
    $('mnote').textContent = '劇中の火球の大きさとエネルギーは決まっていないため、直径は仮の値です。';
    const all = Z.bodies.filter(b => b.gas !== 2), worst = all.filter(b => b.lv === 4);
    $('sh').textContent = worst.length ? `${worst.map(b => b.n).join('、')}が吹き飛び、太陽は残る` : all.every(b => b.lv >= 2) ? 'すべての惑星が焼かれ、太陽は残る' : lv === 0 ? '火球が小さく遠ければ、太陽系は無事' : `被害は火球から ${far(Z.safeDist)} の範囲に及ぶ`;
    const EF = b => b.gas === 2 ? (b.lv === 4 ? '吹き飛ぶ' : b.ab < Phys.LSUN ? 'ふだん1秒に放つ光より少ない' : `ふだん${tim(b.ab / Phys.LSUN)}で放つ光を浴びるだけ`) : b.lv === 4 ? '惑星ごと吹き飛ぶ'.replace('惑星', b.n === '月' ? '天体' : '惑星') : b.lv === 3 ? (b.gas ? '上層の大気がはぎ取られる' : `表面が深さ${len(b.depth)}まで蒸発`) : b.lv === 2 ? (b.gas ? '上層の大気が加熱される' : '表面が焼かれる') : b.lv === 1 ? (b.n === '地球' ? 'オゾン層が大きく失われる' : '強いガンマ線を浴びる') : '影響は小さい';
    const lo = 2, hi = Math.max(18, ...Z.bodies.map(b => Math.log10(b.phi))), CL = ['#5d7f99', '#7fb4dc', '#f6c482', '#ff8042', '#e84822'];
    $('srow').innerHTML = Z.bodies.slice().sort((a, b) => a.d - b.d).map(b => `<div class="sr"><b>${b.n}</b><span class="num">${au(b.d)}</span><div><i style="width:${(clamp((Math.log10(b.phi) - lo) / (hi - lo), .01) * 100).toFixed(1)}%;background:${CL[b.lv]}"></i></div><span class="num">${ex(b.phi)}</span><span>${EF(b)}</span></div>`).join('');
    $('sk').innerHTML = [['オゾン層に危険が及ぶ範囲', far(Z.safeDist), '1 m²あたり10万 J を超える距離'], ['エネルギーを質量に直すと', ton(Z.E / Phys.C ** 2), 'E＝mc² による換算'], ['熱を出し切るまで', p.hold ? '1秒間保つ設定' : sig(Z.U / Z.L * 1e9) + ' ナノ秒', '補給がなければ一瞬で冷える']].map(x => `<div><dt>${x[0]}</dt><dd>${x[1]}<small>${x[2]}</small></dd></div>`).join(''); $('kv').innerHTML = k.map(x => `<div><dt>${x[0]}</dt><dd>${x[1]}<small>${x[2]}</small></dd></div>`).join('');
  }
  /* エネルギー */
  const pct = b.Eg / b.E0; $('eh').textContent = b.burst ? 'エネルギーはすべて大気の中で放出される' : pct > .995 ? '大気は、この天体をほとんど止められない' : `大気がエネルギーの ${sig((1 - pct) * 100)}% を受け止める`;
  $('bars').innerHTML = [['突入時', b.E0, 1, 'var(--ink)'], ['大気中で放出', b.Eair, 1 - pct, 'var(--air)'], ['地表に到達', b.Eg, pct, 'var(--hot)']].map(x => `<div class="hb"><span>${x[0]}</span><div class="t"><i style="width:${(x[2] * 62).toFixed(2)}%;background:${x[3]}"></i><b>${x[1] ? mtS(x[1]) : '0'}</b></div></div>`).join('');
  $('bn').textContent = (safe ? '迎撃しなかった場合の値です。' : '迎撃で角度が変わる前の値です。').replace(/^迎撃で.*$/, p.method === 'none' || !ic.move ? '' : '迎撃で角度が変わる前の値です。') + `広島型原爆（15 kt）に換算すると約${jp(b.E0 / Phys.MT / .015)}発分です。`;
  profile();
  const L = [['広島型原爆', .015], ['チェリャビンスク (2013)', .5], ['ツングースカ (1908) 推定', 10], ['ツァーリ・ボンバ（史上最大の核実験）', 50], ['チクシュルーブ 推定', 1e8], ['映画の小惑星', Phys.mass({ D: 1e6, rho: 3000 }) * .5 * 14900 ** 2 / Phys.MT], ['いまの設定', b.E0 / Phys.MT, 1], ...(ic.z ? [['1兆度の火球', ic.z.E / Phys.MT, 1]] : [])].sort((x, y) => x[1] - y[1]);
  const top = Math.max(19, Math.log10(L[L.length - 1][1]) + 4.6);
  $('lad').innerHTML = L.map(x => `<div class="ld${x[2] ? ' me' : ''}"><span>${x[0]}</span><div><i style="width:${(clamp((Math.log10(x[1]) + 4) / top, .01) * 100).toFixed(1)}%"></i></div><span>${mtS(x[1] * Phys.MT)}</span></div>`).join('');
  const me = p.method === 'drill', q = me ? ic : Phys.intercept({ ...PRE[1], rho: p.rho, v: p.v, ang: p.ang });
  $('n1').textContent = `核 ${mt(q.Eb)}・残り${tim(q.t)}${me ? '' : '（映画の条件）'}なら、この作戦で救える上限は直径 約${len(q.maxD)}。`;
  $('n2').textContent = '「掘って核で割る」を選び、核の威力と残り時間を変えると、この上限も変わります。爆発の全エネルギーが分離に使われるという最も有利な仮定なので、実際の上限はさらに小さくなります。';
  /* 地図の都市 */
  const z = hitSite(), rr = safe ? [] : DamageMap.rings(fx).filter(q => q.k !== 'crater').reverse(); let seen = 0;
  $('cts').innerHTML = safe ? '<div><h3>範囲内の都市はありません</h3><p>点線は迎撃しなかった場合の範囲です。</p></div>' : rr.map(q => { const W = DamageMap.within(z, q.r), s = W.reduce((a, c) => a + c[0][3], 0), top = W.slice().sort((a, b) => b[0][3] - a[0][3]).slice(0, 7).map(c => esc(c[0][0])); return `<div><h3><i style="background:${COL[q.k]}"></i>${q.name}</h3><p class="num" style="font-size:22px;font-weight:600">半径 ${q.r >= Phys.HALF * .99 ? '地球全体' : len(q.r)}</p><p>${W.length ? top.join('、') + (W.length > 7 ? ` ほか${(W.length - 7).toLocaleString()}都市` : '') + `<br><small>都市圏人口の合計 約${jp(s * 1000)}人</small>` : '<small>収録した都市はこの範囲にありません</small>'}</p></div>` }).join('');
  $('mh').textContent = safe ? '被害なし。落ちていれば、この範囲だった' : fx.rWood >= Phys.HALF * .99 ? '被害は地球全体に及ぶ' : fx.rWood ? `木造家屋がほぼ全壊する範囲は半径 ${len(fx.rWood)}` : `窓ガラスが割れる範囲は半径 ${len(fx.rGlass || fx.rPane)}`;
  $('mn').textContent = (ic.move > 1000 && !safe ? `迎撃で落下地点が ${esc(p.target.n)} から東へ約${len(ic.move)} 移っています。` : '') + '人口は Natural Earth の都市圏推計で、円の中に中心がある都市だけを足した目安です。日本は3万人以上、海外は15万人以上の都市を収録しています。海に落ちた場合の津波は含みません。';
}
let hov = null;
function profile() {
  const s = $('prof'), W = s.clientWidth || 500, H = 320, b = r.base, l = 64, rt = 16, tp = 12, bt = 40, v0 = b.prof[0][1], X = f => l + f * (W - l - rt), Y = z => tp + (1 - z / 1e5) * (H - tp - bt), pts = b.prof.map(q => [q[0], (q[1] / v0) ** 2]); if (b.burst) pts.push([b.zb, 0]);
  const path = pts.map((q, i) => (i ? 'L' : 'M') + X(q[1]).toFixed(1) + ' ' + Y(q[0]).toFixed(1)).join('');
  s.setAttribute('viewBox', `0 0 ${W} ${H}`);
  let o = [0, 25, 50, 75, 100].map(k => `<line x1="${l}" x2="${W - rt}" y1="${Y(k * 1e3)}" y2="${Y(k * 1e3)}" stroke="#2c2824"/><text x="${l - 8}" y="${Y(k * 1e3) + 4}" text-anchor="end">${k} km</text>`).join('') + [0, .5, 1].map(f => `<text x="${X(f)}" y="${H - 14}" text-anchor="${f === 1 ? 'end' : 'middle'}">${f * 100}%</text>`).join('');
  o += `<path d="${path}L${X(0)} ${Y(pts[pts.length - 1][0])}L${X(0)} ${Y(1e5)}Z" fill="#ff6a3d" opacity=".14"/><path d="${path}" fill="none" stroke="#ff6a3d" stroke-width="2" stroke-linejoin="round"/>`;
  const mk = (z, t) => `<line x1="${l}" x2="${W - rt}" y1="${Y(z)}" y2="${Y(z)}" stroke="#efe8dc" stroke-dasharray="3 4" opacity=".7"/><text x="${l + 8}" y="${Y(z) - 7}" style="fill:#efe8dc;font-weight:500">${t}</text>`;
  if (b.broke) o += mk(b.zStar, `砕けはじめる ${len(b.zStar)}`); if (b.burst && b.zStar - b.zb > 7e3) o += mk(b.zb, `爆発 ${len(b.zb)}`);
  if (hov != null) { const q = pts.reduce((a, c) => Math.abs(Y(c[0]) - hov) < Math.abs(Y(a[0]) - hov) ? c : a), pv = b.prof.reduce((a, c) => Math.abs(c[0] - q[0]) < Math.abs(a[0] - q[0]) ? c : a); o += `<circle cx="${X(q[1])}" cy="${Y(q[0])}" r="6" fill="#ff6a3d" stroke="#0c0b0a" stroke-width="2"/>`; $('tip').textContent = `高度 ${len(q[0])}：残り ${sig(q[1] * 100)}%、秒速 ${sig(pv[1] / 1000, 3)} km` } else $('tip').textContent = 'グラフに触れると、その高度の値が出ます。';
  s.innerHTML = '<style>text{fill:#b3a999;font:13px "Barlow Semi Condensed","Zen Kaku Gothic New",sans-serif}</style>' + o;
}
$('prof').addEventListener('pointermove', e => { hov = (e.clientY - $('prof').getBoundingClientRect().top); profile() }); $('prof').addEventListener('pointerleave', () => { hov = null; profile() });

/* ---------- 操作 ---------- */
const outs = () => { $('oD').textContent = len(p.D); $('oR').textContent = sig(p.rho / 1000, 2) + ' t/m³'; $('oV').textContent = '秒速 ' + (+p.v).toFixed(1) + ' km'; $('oA').textContent = p.ang + '°'; $('oL').textContent = tim(p.lead); $('oC').textContent = ton(p.craft); $('oY').textContent = mtS(p.yieldMt * Phys.MT); $('oZ').textContent = p.ball < .01 ? sig(p.ball * 1000) + ' mm' : len(p.ball) };
function sync() { $('sD').value = Math.log10(p.D); $('sR').value = p.rho; $('sV').value = p.v; $('sA').value = p.ang; $('sL').value = Math.log10(p.lead); $('sC').value = Math.log10(p.craft); $('sY').value = Math.log10(p.yieldMt); $('sZ').value = Math.log10(p.ball); paint() }
function paint() {
  outs(); $('mopt').style.display = p.method === 'none' ? 'none' : ''; $('rC').style.display = p.method === 'kinetic' ? '' : 'none'; $('rY').style.display = p.method === 'nuke' || p.method === 'drill' ? '' : 'none';
  $('rZ').style.display = $('rH').style.display = p.method === 'zet' ? '' : 'none'; document.querySelectorAll('#rH button').forEach(b => b.setAttribute('aria-checked', +b.dataset.h === p.hold));
  $('pre').innerHTML = PRE.map(q => `<button data-p="${q.id}" class="${q.id === 'film' ? 'film' : q.id === 'zet' || q.id === 'zok' ? 'zet' : ''}" aria-pressed="${p.pid === q.id}">${q.n}</button>`).join('');
  $('meth').innerHTML = METH.map(m => `<button role="radio" data-m="${m[0]}" aria-checked="${p.method === m[0]}">${m[1]}</button>`).join('');
  const i = CITY.findIndex(c => c[0] === p.target.n); $('site').innerHTML = CITY.map((c, j) => `<option value="${j}"${i === j ? ' selected' : ''}>${c[0]}</option>`).join('') + (i < 0 ? `<option value="-1" selected>${esc(p.target.n)}</option>` : '');
}
function calc(refit = true) { r = Phys.run(p); r.site = hitSite(); if (film) film.set(r); plan(); results(); if (refit) { view = null; tmF = 1; $('tm').value = 1 } drawBig(); dirty = true; save() }
let raf1 = 0; const later = () => { cancelAnimationFrame(raf1); raf1 = requestAnimationFrame(() => calc()) };
const bind = (i, f) => $(i).addEventListener('input', e => { f(+e.target.value); p.pid = ''; document.querySelectorAll('#pre button').forEach(b => b.setAttribute('aria-pressed', false)); outs(); later() });
const rd = (x, n = 2) => +x.toPrecision(n);
bind('sD', v => p.D = rd(10 ** v, 2)); bind('sR', v => p.rho = v); bind('sV', v => p.v = v); bind('sA', v => p.ang = v); bind('sL', v => p.lead = 10 ** v < 3e7 ? 10 ** v : rd(10 ** v / YR) * YR); bind('sC', v => p.craft = rd(10 ** v)); bind('sY', v => p.yieldMt = rd(10 ** v)); bind('sZ', v => p.ball = rd(10 ** v));
$('rH').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { p.hold = +b.dataset.h; p.pid = ''; paint(); calc() } });
$('pre').addEventListener('click', e => { const b = e.target.closest('button'); if (b) apply(b.dataset.p) });
function apply(id, top) { p = pick(PRE.find(q => q.id === id)); sync(); calc(); clock = 0; play(true); if (top) $('stage').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }) }
$('meth').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; p.method = b.dataset.m; p.pid = ''; paint(); calc(); $('meth').querySelector(`[data-m=${p.method}]`).focus() });
$('site').addEventListener('change', e => { const c = CITY[e.target.value]; if (c) { p.target = { n: c[0], c: [c[1], c[2]] }; calc() } });
$('go').onclick = () => { clock = 0; play(true); $('stage').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }) }; $('mv').onclick = () => apply('film', true);
const play = v => { playing = v; if (v && clock >= total - .05) clock = 0; $('play').textContent = v ? '一時停止' : '再生'; dirty = true };
$('play').onclick = () => play(!playing); $('again').onclick = () => { clock = 0; play(true) };
$('chs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { clock = scenes[b.dataset.i].t + .01; dirty = true } });
$('full').onclick = () => { const f = document.fullscreenElement ? document.exitFullscreen() : $('stage').requestFullscreen && $('stage').requestFullscreen(); f && f.catch(() => { }) }; if (!document.fullscreenEnabled) $('full').style.display = 'none';

/* ---------- 音 (その場で合成) ---------- */
let ac, bus, low, wind, windF, boomed = '';
$('snd').onclick = () => {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); bus = ac.createGain(); bus.gain.value = 0; bus.connect(ac.destination); const g = ac.createGain(); g.gain.value = .1; g.connect(bus); [41.2, 61.7, 82.6, 123.8].forEach((f, i) => { const o = ac.createOscillator(), a = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); o.type = i > 1 ? 'sine' : 'triangle'; o.frequency.value = f; a.gain.value = [1, .6, .35, .12][i]; l.frequency.value = .05 + i * .031; lg.gain.value = a.gain.value * .4; l.connect(lg); lg.connect(a.gain); o.connect(a); a.connect(g); o.start(); l.start() });
      const n = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = (b + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.5 } low = n; const s = ac.createBufferSource(); s.buffer = n; s.loop = true; windF = ac.createBiquadFilter(); windF.type = 'bandpass'; windF.Q.value = .5; wind = ac.createGain(); wind.gain.value = 0; s.connect(windF); windF.connect(wind); wind.connect(bus); s.start() } catch (e) { ac = null; return } }
  const on = $('snd').getAttribute('aria-pressed') !== 'true'; $('snd').setAttribute('aria-pressed', on); $('snd').textContent = on ? '音を消す' : '音を出す'; ac.resume && ac.resume().catch(() => { }); bus.gain.setTargetAtTime(on ? .8 : 0, ac.currentTime, .2);
};
function boom(v) { if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), o = ac.createOscillator(), og = ac.createGain(); s.buffer = low; f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(60, t + 4); g.gain.setValueAtTime(1.6 * v, t); g.gain.exponentialRampToValueAtTime(.001, t + 5.5); s.loop = true; s.connect(f); f.connect(g); g.connect(bus); s.start(); s.stop(t + 6); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(24, t + 2.5); og.gain.setValueAtTime(.8 * v, t); og.gain.exponentialRampToValueAtTime(.001, t + 3); o.connect(og); og.connect(bus); o.start(); o.stop(t + 3.2) }

/* ---------- 地図 ---------- */
let view = null, tmF = 1, tplay = false, ghost = false;
const mc = $('bmap'), sc = $('smap'), dpr = () => Math.min(2, devicePixelRatio || 1);
const size = c => { const d = dpr(), w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h } return d };
const endT = () => { const f = r.ic.safe ? r.baseFx : r.fx; return Math.max(f.rPane && !f.rGlass ? f.rPane : f.rGlass, 1000) * 1.02 / 340 };
function drawBig() {
  if (!r || !mc.clientWidth) return; const d = size(mc), fx = r.ic.safe ? r.baseFx : r.fx;
  if (!view) view = { c: r.site.slice(), mpp: DamageMap.fit(fx, mc.clientWidth, mc.clientHeight), auto: true };
  DamageMap.draw(mc, { center: view.c, mpp: view.mpp, site: r.site, fx, safe: r.ic.safe, time: tmF >= 1 ? null : tmF * endT(), ghost: r.ic.safe || ghost ? { site: p.target.c, fx: r.baseFx } : null, dpr: d, narrow: mc.clientWidth < 560 });
  $('tt').textContent = r.ic.safe ? '' : tmF >= 1 ? '最終的な範囲' : '衝突から ' + tim(tmF * endT());
}
const zoom = k => { view.mpp = clamp(view.mpp * k, 5, Phys.HALF * 2.4 / Math.min(mc.clientWidth, mc.clientHeight)); drawBig() };
$('zi').onclick = () => zoom(.6); $('zo').onclick = () => zoom(1.67); $('zf').onclick = () => { view = null; drawBig() };
mc.addEventListener('click', e => { const b = mc.getBoundingClientRect(), c = DamageMap.inverse(view.c, view.mpp, e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2), near = DamageMap.data.places.reduce((a, q) => { const d = DamageMap.dist(c, [q[1], q[2]]); return d < a[1] ? [q[0], d] : a }, ['指定した地点', 6e4]); const m = view.mpp; p.target = { n: near[1] < 6e4 && near[0] !== '指定した地点' ? near[0] + '付近' : '指定した地点', c }; paint(); calc(false); view = { c: r.site.slice(), mpp: m }; drawBig() });
$('tm').addEventListener('input', e => { tmF = +e.target.value; tplay = false; drawBig() }); $('tp').onclick = () => { tmF = 0; tplay = true }; $('gh').onclick = () => { ghost = !ghost; $('gh').setAttribute('aria-pressed', ghost); drawBig() };

/* ---------- 比較 ---------- */
{
  const f = Phys.run({ D: 1e6, rho: 3000, v: 14.9, ang: 45, method: 'drill', lead: H4, yieldMt: 50, craft: 1 }), ic = f.ic;
  const C = [['大きさ', 'テキサス州ほど（約1,000 km）', '劇中のセリフどおりの値', '準惑星ケレス（直径約940 km）より大きい', '地球に近づく小惑星は、知られている最大のものでも30 km台です。'],
    ['発見', '衝突の18日前', 'アマチュア天文家が見つける', '1801年に見つかる明るさ', 'ほぼ同じ大きさのケレスは、200年以上前の小さな望遠鏡で発見されました。'],
    ['速さ', '時速22,000マイル（秒速9.8 km）', '', '落下時は最低でも秒速11.2 km', '地球の重力で加速されるためです。遠方で9.8 kmなら、突入時は14.9 kmになります。この値を計算に使いました。'],
    ['掘る深さ', '約240 m（800フィート）', '中心まで割れる', '直径の0.024%', '直径8 cmのリンゴなら0.02 mm。皮も貫けない深さです。'],
    ['爆弾', '核1発で真っ二つ', '威力の説明はないため、史上最大の50 Mtと仮定', `50 Mtの爆弾が約${jp(1 / ic.ratio)}発必要`, `必要なエネルギーは約${sig(ic.needE / 1e26)}×10²⁶ J。英レスター大学の学生による試算（8×10²⁶ J）と同じ桁です。`],
    ['起爆の時期', '衝突の約4時間前', '半球は地球の両側を通過する', `半球を秒速${sig(ic.vSplit)} mで引き離す`, '4時間で地球の半径以上も横に動かす必要があります。早いほど、必要な力は小さくなります。'],
    ['守り方', '割る', '', '早く見つけて、少しだけ押す', '2022年、NASAのDARTは直径約160 mのディモルフォスに衝突し、公転の速度を秒速2.7 mm変えました。']];
  $('rows').innerHTML = '<div class="cr hd"><span></span><span>映画</span><span>現実</span></div>' + C.map(c => `<div class="cr"><h3>${c[0]}</h3><p class="m"><b>${c[1]}</b>${c[2]}</p><p class="r"><b>${c[3]}</b>${c[4]}</p></div>`).join('');
  $('sz').innerHTML = `<style>text{fill:#efe8dc;font:500 17px "Zen Kaku Gothic New",sans-serif}</style><defs><radialGradient id="gA" cx=".34" cy=".3" r=".8"><stop offset="0" stop-color="#c9a48f"/><stop offset=".55" stop-color="#8a5a45"/><stop offset="1" stop-color="#2d1711"/></radialGradient><radialGradient id="gB" cx=".34" cy=".3" r=".8"><stop offset="0" stop-color="#b9cbd8"/><stop offset=".55" stop-color="#6c8496"/><stop offset="1" stop-color="#1c2b37"/></radialGradient></defs><circle cx="112" cy="112" r="105" fill="url(#gA)"/><circle cx="352" cy="118" r="98.7" fill="url(#gB)"/><circle cx="560" cy="150" r="3.7" fill="#a5d0f2"/><circle cx="720" cy="150" r="1.26" fill="#a5d0f2"/><circle cx="880" cy="150" r=".6" fill="#a5d0f2"/><g text-anchor="middle"><text x="112" y="243">映画 1,000 km</text><text x="352" y="243">ケレス 940 km</text><text x="560" y="185">最大の地球接近</text><text x="560" y="208">小惑星 30 km台</text><text x="720" y="185">恐竜絶滅の天体</text><text x="720" y="208">約12 km</text><text x="880" y="185">アポフィス 340 m</text><text x="880" y="208">実際はこの点の1/35</text></g>`;
  const S = [['Collins, Melosh & Marcus (2005) Earth Impact Effects Program', 'https://impact.ese.ic.ac.uk/ImpactEarth/ImpactEffects/effects.pdf'], ['Collins et al. (2017) 空中爆発の爆風モデル', 'https://doi.org/10.1111/maps.12873'], ['Cheng et al. (2023) DARTの運動量伝達', 'https://doi.org/10.1038/s41586-023-05878-z'], ['Brown et al. (2013) チェリャビンスクの空中爆発', 'https://doi.org/10.1038/nature12741'], ['Ahrens & Harris (1992) 小惑星の軌道変更と破砕', 'https://ntrs.nasa.gov/citations/19920011112'], ['Back et al. (2011) Could Bruce Willis Save the World?', 'https://core.ac.uk/download/267013242.pdf'], ['Thomas et al. (2005) ガンマ線バーストとオゾン層', 'https://arxiv.org/abs/astro-ph/0411284'], ['ピクシブ百科事典: ゼットン', 'https://dic.pixiv.net/a/ゼットン'], ['Guinness World Records: 最高の人工温度', 'https://www.guinnessworldrecords.com/world-records/3000/highest-man-made-temperature'], ['World Science Festival: Cinema Peer Review', 'https://www.worldsciencefestival.com/?p=10108']];
  $('src').innerHTML = S.map(s => `<a href="${s[1]}" style="color:var(--air)">${s[0]}</a>`).join('<br>') + '<br>地球の画像: NASA Blue Marble / Black Marble。地図と人口: Natural Earth。';
}

/* ---------- 上映 ---------- */
let dirty = true, last = 0, q = 1, slow = 0, lastCap = null, vis = true, shown = '';
const io = new IntersectionObserver(e => { vis = e[0].isIntersecting; dirty = true }); io.observe($('stage'));
function fit() { const s = $('stage'); if (film) film.resize(s.clientWidth, s.clientHeight, Math.min(devicePixelRatio || 1, 1.5) * q); dirty = true }
const ro = new ResizeObserver(() => { fit(); profile(); drawBig() }); ro.observe($('stage')); ro.observe(mc);
function frame() {
  const a = at(), { s, u } = a, id = s.id, tl = clock - s.t, fade = clamp(tl / .7) * clamp((s.d - tl) / .6 + (s === scenes[scenes.length - 1] ? 1 : 0));
  let o = {}; if (film) o = film.render(id, clock, u, fade);
  const mapOn = id === 'map'; sc.classList.toggle('on', mapOn);
  if (mapOn) { const d = size(sc), fx = r.ic.safe ? r.baseFx : r.fx, k = clamp((u - .05) / .5), W = sc.clientWidth, Hh = sc.clientHeight, m = DamageMap.fit(fx, W, Hh); DamageMap.draw(sc, { center: r.site, mpp: m, site: r.site, fx, safe: r.ic.safe, time: k >= 1 ? null : k * endT(), ghost: r.ic.safe ? { site: p.target.c, fx: r.baseFx } : null, dpr: d, narrow: W < 560 }) }
  $('ttl').style.opacity = id === 'approach' && u < .27 ? 1 : 0; $('chap').textContent = id === 'approach' && u < .3 ? '' : NAME[id];
  let c = ''; for (const x of caps[id] || []) if (u >= x[0]) c = x[1]; if (c !== lastCap) { lastCap = c; $('cap').style.opacity = 0; clearTimeout(frame.t); frame.t = setTimeout(() => { $('cap').textContent = lastCap; $('cap').style.opacity = 1 }, window.__still ? 0 : 260) }
  $('tags').innerHTML = (o.labels || []).map(l => `<span class="tag k${l[3]}" style="left:${clamp(l[0], .12, .88) * 100}%;top:${clamp(l[1], .05, .8) * 100}%">${l[2]}</span>`).join('');
  $('read').innerHTML = o.entry ? `<div>高度 <b>${(o.entry.z / 1000).toFixed(1)}</b> km</div><div>秒速 <b>${(o.entry.v / 1000).toFixed(1)}</b> km</div><div>残りのエネルギー <b>${(o.entry.frac * 100).toFixed(o.entry.frac > .995 ? 1 : 0)}</b>%</div>` : o.light ? `<div>起爆から <b>${tim(o.light)}</b></div><div>光が届いた距離 <b>${o.light * Phys.C < .05 * Phys.AU ? len(o.light * Phys.C) : sig(o.light * Phys.C / Phys.AU) + '天文単位'}</b></div>` : id === 'intercept' && u > .74 && p.method !== 'drill' && p.method !== 'zet' ? `<div>速度の変化 <b>${dvT(r.ic.dv)}</b>/秒</div>` : id === 'traj' && p.method !== 'none' ? `<div>衝突まで <b>${tim(p.lead * (1 - clamp((u - .05) / .85)) + 60)}</b></div>` : mapOn && !r.ic.safe && u < .55 ? `<div>衝突から <b>${tim(clamp((u - .05) / .5) * endT())}</b></div>` : '';
  document.querySelectorAll('#chs button').forEach((b, i) => { const S = scenes[i]; b.classList.toggle('now', S === s); b.querySelector('u').style.width = clamp((clock - S.t) / S.d) * 100 + '%' });
  if (ac) { const t = ac.currentTime; wind.gain.setTargetAtTime(id === 'entry' ? .15 + u * 1.1 : id === 'impact' && o.boom ? .35 : id === 'impact' ? .2 : 0, t, .3); windF.frequency.setTargetAtTime(id === 'entry' ? 200 + u * 900 : 160, t, .3); const kk = id + (o.arrive ? 'A' : ''); if (playing && (o.boom && (boomed !== kk))) { if (o.arrive || id !== 'impact' || (film && film.useOrbit(r))) boom(id === 'intercept' ? (p.method === 'kinetic' ? .35 : p.method === 'zet' ? 1 : .7) : 1); boomed = kk } if (!o.boom) boomed = '' }
}
function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min(.1, (t - last) / 1000); last = t;
  if (tplay) { tmF += dt / 6; if (tmF >= 1) { tmF = 1; tplay = false } $('tm').value = tmF; drawBig() }
  if (!vis || document.hidden) return; if (playing) { clock += dt; if (clock >= total) { clock = total - .001; play(false) } } else if (!dirty) return;
  dirty = false; frame();
  if (playing) { slow = slow * .95 + dt * .05; if (slow > .034 && q > .5 && ++fps > 40) { q *= .82; fps = 0; slow = .02; fit() } }
}
const save = () => { try { localStorage.setItem('impact-v1', JSON.stringify(p)) } catch (e) { } };
function start(d) {
  let s = d && d.p; if (!s) try { s = JSON.parse(localStorage.getItem('impact-v1')) } catch (e) { } if (s && s.D && s.target && s.method) p = { ...p, ...s }; if (d && d.clock) clock = d.clock;
  r = Phys.run(p); r.site = hitSite();
  try { film = Film($('film')); film.onload = () => dirty = true; fit(); film.load() } catch (e) { console.warn(e); film = null; $('msg').style.display = 'grid' }
  sync(); calc(); play(playing); DamageMap.load(() => { for (const c of [mc, sc]) c._k = ''; calc(false) }); if (!window.__still) requestAnimationFrame(loop);
  window.__seek = (id, u) => { const s = scenes.find(s => s.id === id); if (!s) return false; clock = s.t + u * s.d; frame(); return true }; window.__apply = i => { p = pick(PRE.find(q => q.id === i)); sync(); calc() };
}
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ p, clock })); hot && hot.ready ? hot.ready(start) : start((hot && hot.data) || {});
}
