if (window.top !== window.self) { document.documentElement.textContent = 'このページは、直接開いてください。'; throw new Error('枠の中では動きません'); }
{
const VER = '?v=ffd16d96cf'; // 公開時に、ファイルの版の印が入る（publish.js）
const H = window.Hunt, $ = id => document.getElementById(id), KEY = 'trace_hunt_v1', NS = 'http://www.w3.org/2000/svg';
const PC = ['#ffd21f', '#ff5a4a', '#3d9bff', '#ffffff', '#ff8fd8'], PN = ['黄', '赤', '青', '白', '桃'];
const Icons = window.HuntIcons, TC = Icons.TC;
const AC = ['#ffdc5c', '#ff8a7b', '#7fbcff', '#ffffff', '#ffb0e4']; // 質問ボタンの色（駒の色を文字が読める明るさにしたもの）
const BC = { 金: '#f2b705', 緑: '#0c7a3d', 紫: '#7b2fb0', 黒: '#15181a' };
const SPOT = [...H.TERRAINS, '祠', '塔', '角獣', '翼獣']; // 凡例のボタン
// 凡例は複数選べる。光る範囲は実際の条件と同じ（祠・塔・縄張りは2マス以内、縄張りを両方選ぶと「どちらかから1マス以内」）。地形どうしは「どちらか」、ほかは「重なる所」
const spots = () => {
  const has = k => spot.includes(k), T = H.TERRAINS.filter(has), B = ['角獣', '翼獣'].filter(has), clue = t => { const q = z.pool.find(q => q.text === t); return [t, i => q.set[i]]; };
  return [...(T.length ? [[T.join('か'), i => T.includes(z.map.terrain[i])]] : []), ...['祠', '塔'].filter(has).map(k => clue(k + 'から2マス以内')), ...(B.length ? [clue(B.length > 1 ? 'どちらかの縄張りから1マス以内' : B[0] + 'の縄張りから2マス以内')] : [])];
};
const litSet = () => { if (!spot) return hl === null ? null : z.pool[hl].set; const a = spots(); return H.ALL.map(i => a.every(x => x[1](i))); };
const cx = i => 21 + 30 * H.col(i), cy = i => 18 + 34.64 * (H.row(i) + (H.col(i) & 1) / 2);
// 絵は hunt-icons.js。祠と塔は、色を指定しないと「色の条件」と間違えない灰色になる
const art = (k, c) => Icons.art(set.icon, k, c), icon = (k, c) => Icons.icon(set.icon, k, c);
const LINE = { 角獣: { band: '#fff', line: '#e0140f' }, 翼獣: { band: '#0b1424', line: '#fff', dash: 1 } };
const corner = (i, k, r) => [cx(i) + r * Math.cos(k * Math.PI / 3), cy(i) + r * Math.sin(k * Math.PI / 3)];
const hex = (i, r) => [0, 1, 2, 3, 4, 5].map(k => corner(i, k, r).map(v => v.toFixed(1)).join()).join(' ');

const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 保存なし */ } return null; };
// 設定。知らない値は既定に戻す
const SK = 'trace_hunt_set', SPEED = { slow: 2600, mid: 1300, fast: 450 };
// 1つ目が既定。[保存する値, 表示]
const OPT = { icon: Icons.names, theme: [['light', '明るい'], ['dark', '暗い'], ['auto', '端末に合わせる']], size: [['0', '標準'], ['1', '大きい'], ['2', '特大']], font: [['std', '標準'], ['fm', '丸い文字'], ['fs', '明朝']], motion: [['auto', '端末に合わせる'], ['calm', '少なめ']],
  speed: [['mid', 'ふつう'], ['slow', 'ゆっくり'], ['fast', '速い']], sure: [['no', '確かめない'], ['yes', '確かめる']], sound: [['off', 'なし'], ['on', 'あり']] };
const set = {}; { const s = store(SK) || {}; for (const k in OPT) set[k] = OPT[k].some(o => o[0] === s[k]) ? s[k] : OPT[k][0][0]; }
let sure = null; // 探索を確かめている手番とマス
let z, g, sel = null, hl = null, spot = null, review = null, tab = null, msg = '', tone = '', timer = null, big = false, tidy = false, pen = true; // tidy＝外した条件を隠す、pen＝条件を押すと消す
let net = null, net0 = null, busy = false; // オンライン対戦の状態、部屋に入る前の画面、送信中か
const save = () => { if (g.online) { keepNet(); return; } try { localStorage.setItem(KEY, JSON.stringify(g)); } catch (e) { /* 保存なしで遊ぶ */ } };
const say = (t, k = '') => { msg = t; tone = k; };
const cur = () => g.turn % g.players;
const human = p => p < g.humans && !(g.cpu && g.cpu[p]);
const name = p => g.online ? (human(p) ? `${PN[p]}・${g.names[p]}` : `${PN[p]}（CPU）`) : PN[p] + (human(p) ? (g.humans === 1 ? '（あなた）' : 'の人') : '（CPU）');
const myTurn = () => !g.done && human(cur()) && g.viewer === cur();
const log = t => g.log.unshift(t);
const ox = yes => yes ? '○' : '✕';

function begin(o) {
  g = { ...o, marks: [], rec: [], turn: 0, phase: 'setup', notes: Array.from({ length: o.humans }, () => ({})), auto: false, log: [], seen: 0, done: false, viewer: o.humans === 1 ? 0 : null, ...o.extra }; delete g.extra;
  z = H.makePuzzle(g.seed, g.players, g.adv, g.key);
  sel = hl = tab = spot = null;
  $('end').hidden = true; land(); step();
}
const guide = () => g.phase === 'setup' ? `最初の準備です（${Math.floor(g.turn / g.players) + 1}つ目）。あなたの条件に合わないマスを選んで、✕を置いてください。`
  : g.phase === 'cube' ? '✕が出たので、あなたも条件に合わないマスを1つ選んで✕を置きます。' : 'あなたの番です。マスを選んで、質問か探索をしてください。';

// 手番の進行
function step() {
  clearTimeout(timer);
  const p = cur();
  if (!g.done) {
    if (!human(p)) timer = setTimeout(cpu, g.phase === 'setup' ? 250 : SPEED[set.speed]);
    else if (g.phase !== 'act' && !H.cubeSpots(z, g.marks, p).length) { next(); return; }
  }
  save(); cast(); draw();
}
function next() {
  const was = cur();
  g.turn++;
  g.phase = g.turn < g.players * 2 ? 'setup' : 'act';
  if (g.online) { if (was === g.viewer) { g.seen = g.marks.length; sel = null; } step(); return; }
  if (human(was)) { g.seen = g.marks.length; if (g.humans > 1) { g.viewer = null; hl = tab = null; } }
  sel = null;
  if (human(cur()) && g.humans === 1) say((g.phase === 'act' && g.log[0] ? g.log.slice(0, g.players - 1).reverse().join('\n') + '\n' : '') + guide());
  step();
}
// 棋譜の記録。k=種類、p=動いた人、to=聞かれた人、c=マス、n=そこまでの駒の数、t=手番
function note(k, p, c, to) { if (g.rec) g.rec.push({ k, p, c, ...(to === undefined ? {} : { to }), n: g.marks.length, t: g.turn }); }
function cube(p, c) {
  if (c !== null) { g.marks.push({ p, c, yes: false }); note('cube', p, c); log(`${name(p)}が${H.cellName(c)}に✕を置いた`); }
}
function doAsk(p, target, c) {
  const yes = H.ask(z, g.marks, target, c); note('ask', p, c, target);
  log(`${name(p)}が${name(target)}に${H.cellName(c)}を質問 → ${ox(yes)}`);
  return yes;
}
// 図鑑に載せ、見つけた回数と初めての日も残す。key は対戦の番号で、読み込み直しても二重に数えないため
function addBook(id, key) {
  const had = book().includes(id), r = records(), x = r[id] || { n: had ? 1 : 0 };
  if (r.last === key) return;
  const d = new Date(); if (!had) x.first = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  x.n++; r[id] = x; r.last = key; if (!had) store(BOOK, [...book(), id]); store(REC, r);
}
function doSearch(p, c) {
  const r = H.search(z, g.marks, p, c); note('search', p, c);
  log(`${name(p)}が${H.cellName(c)}を探索 → ${r.replies.map(x => PN[x.p] + ox(x.yes)).join(' ')}`);
  if (r.win) {
    const m = Monsters.pick(z); g.done = true; g.winner = p; say(`${name(p)}が${H.cellName(c)}で${m.name}を見つけました！`, 'good');
    if (g.online ? p === g.viewer : human(p)) addBook(m.id, g.seed);
  }
  return r;
}
function cpu() {
  const p = cur(), rng = Math.random;
  if (g.done || human(p)) return;
  if (g.phase !== 'act') { cube(p, H.cpuCube(z, g.marks, p, g.level, rng)); next(); return; }
  const m = H.cpuTurn(z, g.marks, p, g.level, rng);
  const ok = m.type === 'ask' ? doAsk(p, m.p, m.c) : doSearch(p, m.c).win;
  if (g.done) { finish(); return; }
  if (!ok) cube(p, H.cpuCube(z, g.marks, p, g.level, rng));
  if (g.humans > 1 || !human((g.turn + 1) % g.players)) say(g.log[ok ? 0 : 1] || g.log[0]);
  next();
}
function act(kind, target) {
  if (!myTurn() || sel === null) return;
  hl = spot = null;
  if (net && net.role === 'guest') {
    if (busy) return;
    if (net.state !== 'ok') { net.note = 'つなぎ直しています。つながってから、もう一度押してください。'; drawNet(); return; }
    net.note = ''; busy = true; setTimeout(() => { if (busy) { busy = false; draw(); } }, 4000);
    net.line.send({ t: 'act', no: g.no, turn: g.turn, phase: g.phase, kind, target, c: sel }); if (kind === 'ask') tab = target; draw(); return;
  }
  play(cur(), kind, target, sel);
}
function play(p, kind, target, c) {
  const mine = !g.online || p === g.viewer;
  if (kind === 'cube') { cube(p, c); say(`${H.cellName(c)}に✕を置きました。`); next(); return; }
  const ok = kind === 'ask' ? doAsk(p, target, c) : doSearch(p, c).win;
  if (g.done) { finish(); return; }
  if (mine && kind === 'ask') tab = target;
  if (ok) { say(`${name(target)}は${H.cellName(c)}に○。条件に合うそうです。`); next(); return; }
  g.phase = 'cube'; if (mine) sel = null;
  if (!H.cubeSpots(z, g.marks, p).length) { next(); return; }
  say(`${g.log[0]}\n${guide()}`, 'bad'); step();
}
function finish() { hl = spot = null; sel = z.target; save(); keepGame(); cast(); draw(); $('end').focus({ preventScroll: true }); $('end').scrollIntoView({ block: 'start' }); }

// 地図（変わらない部分）
function land() {
  const m = z.map;
  let s = '';
  for (const i of H.ALL) s += `<polygon points="${hex(i, 20)}" fill="${TC[m.terrain[i]]}" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><g transform="translate(${cx(i)} ${cy(i) + 4}) scale(.6)">${m.build[i] ? '' : art(m.terrain[i])}</g>`;
  // 縄張りの線。どの地形の色の上でも見えるよう、縁取りの帯を先に敷く（角獣＝白帯に赤い線、翼獣＝黒帯に白い点線）
  let band = '', line = '';
  for (const i of H.ALL) if (m.beast[i]) for (let k = 0; k < 6; k++) {
    const mx = cx(i) + 34.64 * Math.cos((k + .5) * Math.PI / 3), my = cy(i) + 34.64 * Math.sin((k + .5) * Math.PI / 3);
    if (H.NEAR[i].some(n => Math.hypot(cx(n) - mx, cy(n) - my) < 5 && m.beast[n] === m.beast[i])) continue;
    const d = `<path d="M${corner(i, k, 17.4)}L${corner(i, k + 1, 17.4)}" `, L = LINE[m.beast[i]];
    band += `${d}stroke="${L.band}" stroke-width="4.6" stroke-linecap="round"/>`;
    line += `${d}stroke="${L.line}" stroke-width="2.4" ${L.dash ? 'stroke-dasharray="3.4 2.4" stroke-dashoffset="-1.2"' : 'stroke-linecap="round"'}/>`;
  }
  s += band + line;
  for (const i of H.ALL) {
    const b = m.build[i];
    if (b) s += `<g transform="translate(${cx(i)} ${cy(i) + 4.6}) scale(.64)">${art(b.type, BC[b.color])}</g>`;
    s += `<text x="${cx(i)}" y="${cy(i) - 9.4}" font-size="6.4" font-weight="700" text-anchor="middle" fill="#0a1d20" stroke="#fff" stroke-width="1.4" paint-order="stroke">${H.cellName(i)} ${m.terrain[i][0]}</text>`;
  }
  // 縄張りごとに、獣の絵を1つ
  const left = new Set(H.ALL.filter(i => m.beast[i]));
  while (left.size) {
    const grp = [left.values().next().value]; left.delete(grp[0]);
    for (let k = 0; k < grp.length; k++) H.NEAR[grp[k]].forEach(n => { if (m.beast[n] === m.beast[grp[0]] && left.delete(n)) grp.push(n); });
    const mx = grp.reduce((a, c) => a + cx(c), 0) / grp.length, my = grp.reduce((a, c) => a + cy(c), 0) / grp.length, free = grp.filter(c => !m.build[c]);
    const c = (free.length ? free : grp).sort((a, b) => Math.hypot(cx(a) - mx, cy(a) - my) - Math.hypot(cx(b) - mx, cy(b) - my))[0];
    s += `<polygon points="${[0, 1, 2, 3].map(k => corner(c, k, 15).join()).join(' ')}" fill="${TC[m.terrain[c]]}"/><g transform="translate(${cx(c)} ${cy(c) + 5}) scale(.6)">${art(m.beast[c])}</g>`;
  }
  $('land').innerHTML = s;
}
const mark = (m, fresh, all = [m]) => {
  // マスに駒が1つだけなら大きく真ん中に、増えたら輪に並べる（3Dと同じ）。建物のマスでは建物をよける
  const same = all.filter(x => x.c === m.c), n = same.length, i = same.findIndex(x => x.p === m.p), side = n === 1 && z.map.build[m.c], k = side ? 1 : n === 1 ? 1.4 : n === 2 ? 1.05 : .88, a = H.spin(n, i), d = n === 1 ? 0 : n === 2 ? 8 : 9, x = cx(m.c) + (side ? 11 : Math.cos(a) * d), y = cy(m.c) + (side ? 9 : 4 + Math.sin(a) * d);
  // 縁は外側に重ねる（駒の色を隠さない）。新しい駒は水色、ほかは白の縁
  const shape = (r, look) => { r *= k; return m.yes ? `<circle cx="${x}" cy="${y}" r="${r}" ${look}/>` : `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" rx="1.2" ${look}/>`; }, b = 2.5 * k;
  return (fresh ? shape(7.6, 'fill="#0a1d20"') + shape(6.9, 'fill="#19f0ff"') : shape(6.1, 'fill="#fff"')) + shape(5.3, 'fill="#0a1d20"') + shape(4.4, `fill="${PC[m.p]}"`)
    + (m.yes ? '' : `<path d="M${x - b} ${y - b}l${2 * b} ${2 * b}m0-${2 * b}l-${2 * b} ${2 * b}" stroke="#0a1d20" stroke-width="${1.9 * k}" stroke-linecap="round"/>`);
};

function el(tag, text, cls) { const x = document.createElement(tag); x.textContent = text || ''; x.className = cls || ''; return x; }
function button(text, fn, cls, off, id) { const b = el('button', text, cls); b.type = 'button'; b.onclick = fn; b.disabled = !!off; if (id) b.id = id; return b; }

function drawCell() {
  $('zoom').hidden = want3; $('zoom').textContent = big ? '元に戻す' : '拡大'; $('zoom').setAttribute('aria-pressed', big);
  const box = $('cell'); box.replaceChildren();
  if (sel === null) { box.append(el('p', '地図のマスを選ぶと、ここに説明と行動が出ます。', 'sm')); return; }
  const m = z.map, c = sel, b = m.build[c], here = g.marks.filter(x => x.c === c);
  box.append(el('h2', `${H.cellName(c)}：${m.terrain[c]}${m.beast[c] ? '・' + m.beast[c] + 'の縄張り' : ''}${b ? `・${b.color}色の${b.type}` : ''}`));
  const acts = row([]), top = el('div', '', 'top'); acts.className = 'acts'; top.append(box.lastChild, acts); box.append(top); // ボタンが1つだけなら、マスの名前の右に並べる
  if (here.length) box.append(el('p', '置かれた答え：' + here.map(x => PN[x.p] + ox(x.yes)).join(' '), 'sm'));
  if (myTurn() && !busy) {
    const me = cur();
    if (g.phase === 'act') {
      for (let k = 1; k < g.players; k++) { const p = (me + k) % g.players; const b = button(`${PN[p]}に質問`, () => act('ask', p), 'ask', !H.canAsk(g.marks, p, c), 'ask' + p); b.style.setProperty('--c', AC[p]); acts.append(b); }
      const no = H.blocked(g.marks, c), fit = H.fits(z, me, c);
      const at = `${g.no || g.seed}-${g.turn}-${c}`, ask2 = set.sure === 'yes' && !no && fit;
      acts.append(button(ask2 && sure === at ? 'もう一度\u200b押す' : '探索する', () => { if (ask2 && sure !== at) { sure = at; draw(); return; } sure = null; act('search'); }, 'main', no || !fit, 'search'));
      if (no) box.append(el('p', '✕があるので、ここは答えではありません。', 'sm'));
      else if (!fit) box.append(el('p', 'あなたの条件に合わないマスなので、探索はできません。', 'sm'));
    } else {
      const ok = H.cubeSpots(z, g.marks, me).includes(c);
      acts.append(button('ここに✕を置く', () => act('cube'), 'main', !ok, 'cube'));
      if (!ok) box.append(el('p', H.fits(z, me, c) ? 'あなたの条件に合うマスなので、✕は置けません。' : 'ここにはもう✕があります。', 'sm'));
    }
  }
  acts.hidden = !acts.children.length; top.classList.toggle('one', acts.children.length === 1); acts.style.setProperty('--w', acts.children.length === 1 ? '140px' : acts.children.length * 64 + 'px');
}
const row = list => { const d = el('div', '', 'row'); d.append(...list); return d; };
if (innerWidth < 900) $('logs').open = false;
$('zoom').onclick = () => { big = !big; $('map').classList.toggle('big', big); draw();
  if (big && sel !== null) $('wrap').scrollLeft = cx(sel) / 372 * $('map').clientWidth - $('wrap').clientWidth / 2; };

function drawNotes() {
  const box = $('notes'), v = g.viewer;
  const top = row([el('h2', '推理メモ')]); top.classList.add('nt'); box.replaceChildren(top);
  if (v === null) { box.append(el('p', '手番の人が画面を開くと表示されます。', 'sm')); return; }
  const others = H.ALL.slice(0, g.players).filter(p => p !== v);
  if (tab === null || tab === v) tab = others[0];
  // オンラインでは「自動で外す」は使えない。「見直す」は、部屋主が許可した人だけ使える
  const can = !g.online || !!(g.help && g.help[v]); if (g.online) g.auto = false;
  const note = g.notes[v], own = z.clues[v], real = H.candidates(z, g.marks, tab, own);
  const gone = g.auto ? z.pool.map((_, k) => k).filter(k => k !== own && !real.includes(k)) : note[tab] || [];
  top.append(...row(others.map(p => { const nm = name(p), b = button(nm.replace('（CPU）', ''), () => { tab = p; hl = null; draw(); }, '', false, 'tab' + p); if (nm.includes('（CPU）')) b.append(el('span', '（CPU）', 'long')); b.setAttribute('aria-pressed', p === tab); return b; })).childNodes);
  const ans = g.marks.filter(m => m.p === tab);
  const info = el('p', `置いた駒：${ans.map(m => `${H.cellName(m.c)}（${z.map.terrain[m.c]}）${ox(m.yes)}`).join('、') || 'まだなし'}`); info.className = 'sm'; info.style.marginTop = '6px'; box.append(info);
  const auto = button(g.auto ? '自動：オン' : '自動：オフ', () => { g.auto = !g.auto; review = null; save(); draw(); }, '', false, 'auto'); auto.setAttribute('aria-pressed', g.auto); auto.setAttribute('aria-label', '駒と合わない条件を自動で外す');
  const hide = button(tidy ? `外した${gone.length}個を出す` : '外した分を隠す', () => { tidy = !tidy; draw(); }, '', !gone.length, 'tidy'); hide.setAttribute('aria-pressed', tidy);
  // 見直しの結果は、押したときのメモと駒のままの間だけ出す（古い結果を残さない）
  const now = JSON.stringify([g.seed || g.no, v, tab, g.marks.length, gone]);
  const check = button('見直す', () => {
    const miss = z.pool.map((_, k) => k).filter(k => k !== own && !real.includes(k) && !gone.includes(k)).length, wrong = gone.filter(k => real.includes(k)).length;
    review = { now, kind: wrong ? 'bad' : miss ? '' : 'good', text: !wrong && !miss ? '✓ 今ある駒から外せる条件は、全部正しく外せています。'
      : [wrong ? `外しすぎ：${wrong}個。まだ可能性がある条件を外しています。` : '', miss ? `外し忘れ：${miss}個。駒と合わない条件がまだ残っています。` : ''].filter(Boolean).join('\n') }; draw();
  }, '', false, 'check');
  box.append(row([...(can && !g.auto ? [check] : []), ...(g.online ? [] : [auto]), hide]));
  const res = el('p', !g.auto && can && review && review.now === now ? review.text : '', !g.auto && review ? review.kind : '');
  res.id = 'review'; res.setAttribute('role', 'status'); box.append(res);
  const left = z.pool.length - 1 - gone.length;
  // 押したときの働き。自動のときは、消す操作はない
  const erase = pen && !g.auto, seg = el('span'), cnt = row([el('p', `残り${left}個`, 'sm'), el('p', '押すと', 'sm'), seg]); seg.id = 'pen'; cnt.classList.add('cnt'); cnt.children[1].style.marginLeft = 'auto'; seg.style.marginLeft = 0;
  for (const [t, v] of [['消す', true], ['光る', false]]) { const b = button(t, () => { pen = v; draw(); }, '', v && g.auto, v ? 'pen1' : 'pen0'); b.setAttribute('aria-pressed', erase === v); b.setAttribute('aria-label', v ? '条件を押すと候補から消す' : '条件を押すと地図で光る'); seg.append(b); }
  box.append(cnt);
  // 「どちらか」「1マス以内」などでまとめ、条件は地図の下と同じ絵で並べる。読み上げには元の文を使う
  const list = el('div'), groups = new Map(); list.id = 'list';
  z.pool.forEach((q, k) => {
    const off = gone.includes(k); if (k === own || off && tidy) return;
    const m = /^(.+)から(\d)マス以内/.exec(q.text), what = m ? m[1] : q.text, d = m ? +m[2] : 0, title = m ? `${d}マス以内${q.neg ? 'ではない' : ''}` : q.neg ? 'どちらでもない' : 'どちらか';
    const u = (name, ...svg) => { const x = el('span', '', 'u'), y = el('span'); y.innerHTML = svg.join(''); x.append(y, name); return x; }, color = Object.keys(BC).find(c => what.startsWith(c + '色')), names = color ? [] : what.startsWith('どちらか') ? H.BEASTS : [...H.TERRAINS, ...H.BEASTS, ...H.BUILDS].filter(t => what.includes(t));
    if (!groups.has(title)) { const box2 = el('div', '', 'gr' + (d === 1 ? ' near' : d ? '' : ' two') + (q.neg ? ' not' : '')), ul = el('ul'), h = el('span', '', 'gl'); h.id = 'gl' + groups.size; for (const t of m ? [`${d}マス`, '以内', ...(q.neg ? ['ではない'] : [])] : q.neg ? ['どちら', 'でもない'] : ['どちらか']) { const w = el('span', t); w.style.display = 'inline-block'; h.append(w); } ul.setAttribute('aria-labelledby', h.id); if (d !== 1) ul.style.setProperty('--n', d ? [0, 0, 4, g.adv ? 4 : 3][d] : 5); box2.append(h, ul); groups.set(title, ul); list.append(box2); }
    const b = button('', () => { if (erase) { note[tab] = off ? gone.filter(i => i !== k) : [...gone, k]; save(); draw(); return; } spot = null; hl = hl === k ? null : k; draw(); if (hl !== null && innerWidth < 900 && !document.body.classList.contains('theater')) $('bar').scrollIntoView({ block: 'start' }); }, off ? 'gone' : '', false, 'n' + k);
    b.append(...(color ? [u(color + '色の建物', icon('祠', BC[color]), icon('塔', BC[color]))] : what.startsWith('どちらか') ? [u(names.join('か'), ...names.map(t => icon(t)))] : names.map(t => u(t, icon(t)))));
    b.setAttribute('aria-pressed', hl === k); b.setAttribute('aria-label', q.text + (off ? '（外した）' : '')); b.title = q.text;
    const li = el('li', '', (off ? 'out' : '') + (hl === k ? ' hit' : '') + (what.startsWith('どちらか') ? ' w' : '')); li.append(b); groups.get(title).append(li);
  });
  box.append(list);
}

// 見つけたモンスターの紹介と図鑑（人間が勝ったときだけ図鑑に載る）
const BOOK = 'trace_hunt_book';
const book = () => { try { const b = JSON.parse(localStorage.getItem(BOOK)); return Array.isArray(b) ? b : []; } catch (e) { return []; } };
const REC = 'trace_hunt_found', records = () => { const r = store(REC); return r && typeof r === 'object' && !Array.isArray(r) ? r : {}; };
const portrait = (m, cls = '') => `<svg class="${cls}" viewBox="-21 -21 42 42" aria-hidden="true"><circle r="20.5" fill="${TC[m.at]}"/><circle r="20.5" fill="#fff" opacity=".2"/>${m.art}</svg>`;
function monsterCard() {
  const m = Monsters.pick(z), got = book(), box = el('div', '', 'found'), t = el('div'), row2 = el('div', '', 'book');
  box.innerHTML = portrait(m); t.append(el('b', m.name), el('p', m.text)); box.append(t);
  row2.append(el('span', `図鑑 ${Monsters.LIST.filter(x => got.includes(x.id)).length}/${Monsters.LIST.length}`));
  Monsters.LIST.forEach(x => { const s = el('span', '', got.includes(x.id) ? '' : 'no'); s.innerHTML = portrait(x); s.title = got.includes(x.id) ? x.name : `まだ見つけていない（${x.at}）`; s.setAttribute('role', 'img'); s.setAttribute('aria-label', s.title); row2.append(s); });
  const d = el('div'); d.append(box, row2, button('図鑑を見る', () => openBook('book'), '', false, 'seebook')); if (g.online ? g.winner !== g.viewer : g.winner >= g.humans) d.append(el('p', '自分で見つけると、図鑑に載ります。', 'sm')); return d;
}
// 対戦の結果。スマホとPCで合わせるときの計算は hunt-record.js
const Rec = window.HuntRecord, IDS = Monsters.LIST.map(m => m.id), HIST = 'trace_hunt_hist', TALLY = 'trace_hunt_tally', DEV = 'trace_hunt_dev';
const device = () => { let d = store(DEV); if (typeof d !== 'string' || !/^[a-z0-9]{10}$/.test(d)) { d = HuntNet.random(10); store(DEV, d); } return d; };
const allRec = () => Rec.clean({ dev: device(), book: book(), rec: records(), tally: store(TALLY), grow: growth(), hist: store(HIST) }, IDS);
const minutes = () => Math.floor(Date.now() / 60000);
function keepGame() { // 終わった対戦を1件残す。名前は残さない
  const me = g.online ? g.viewer : g.humans === 1 ? 0 : null;
  store(HIST, Rec.addGame(allRec().hist, { id: gameKey(), t: minutes(), w: me === null ? 2 : g.winner === me ? 1 : 0, o: g.online ? 1 : me === null ? 2 : 0, l: Math.min(4, Math.max(0, g.level | 0)), m: Monsters.pick(z).id, c: z.target, s: null }));
}
// 手の質。1人の画面でだけ採点し、端末に30回分まで残す（1台で交代する対戦では、誰の成績か混ざるので残さない）
const GROW = 'trace_hunt_growth', growth = () => { const a = store(GROW); return Array.isArray(a) ? a.filter(v => v && Number.isFinite(v.s) && v.s >= 0 && v.s <= 100).slice(-30) : []; };
let rated = null;
const gameKey = () => `${g.seed}/${g.players}/${g.adv ? 1 : 0}/${g.marks.length}/${g.turn}`;
function gradeCard() {
  const d = el('div', '', 'grade'), me = g.online ? g.viewer : g.humans === 1 ? 0 : null, id = gameKey(), p = el('p', '自分の手の採点、同じ場面の考え直し、1手ずつの棋譜を見られます。', 'sm');
  d.append(button('振り返る', openReplay, 'main', false, 'replay'), p); if (me === null) return d;
  if (!rated || rated.id !== id) { const mine = rated = { id }; window.HuntReview.run(z, { ...g, marks: g.marks.slice() }, me, l => {
    mine.n = window.HuntReview.points(l); mine.low = l.filter(v => v.r.pts < 60).length; if (rated !== mine || !g || !g.done) return;
    const a = growth(); if (mine.n !== null && !a.some(v => v.id === id)) store(GROW, [...a, { id, s: mine.n, t: minutes() }].slice(-30)); if (mine.n !== null) { const h = allRec().hist; if (h.some(v => v.id === id)) store(HIST, h.map(v => v.id === id ? { ...v, s: mine.n } : v)); } drawEnd(); }); }
  if (Number.isFinite(rated.n)) { const b = el('strong', `手の質 ${rated.n}点`); p.replaceChildren(b, rated.low ? `　見直したい場面が${rated.low}つあります。` : '　大きく損をした手はありません。'); }
  return d;
}
function drawEnd() {
  const box = $('end'); box.hidden = !g.done;
  if (!g.done) return;
  box.replaceChildren(el('h2', `${name(g.winner)}の勝ち`), el('p', `${H.cellName(z.target)}（${z.map.terrain[z.target]}）にいました。${Math.max(1, g.turn - g.players * 2 + 1)}手番で決着。`), monsterCard(), gradeCard());
  const h = el('h2', '条件を重ねると、本当に1マスになる'); h.style.cssText = 'font-size:18px;margin-top:12px'; box.append(h);
  const bars = [['地図全体', 108]];
  z.clues.forEach((k, p) => bars.push([`${PN[p]}：${z.pool[k].text}`, H.common(z.pool, z.clues.slice(0, p + 1)).length]));
  bars.forEach(([t, n]) => { const d = el('div', '', 'bar'), w = el('span'), b = el('b'); b.style.width = Math.max(1, n / 108 * 100) + '%'; w.append(b); d.append(el('span', t), w, el('span', n + 'マス')); box.append(d); });
  const t = el('p', '振り返り：決め手になった答えはどれでしたか？「もし○○なら△△のはず。でも違った。だから○○ではない」の形で、1つ言葉にしてみましょう。'); t.style.margin = '12px 0'; box.append(t);
  if (!g.online) box.append(button('もう一度遊ぶ', fresh, 'main', false, 'again'));
  else if (net && net.role === 'host') box.append(button('同じメンバーでもう一戦', startNet, 'main', false, 'again'));
  else box.append(el('p', '次の対戦は、部屋を作った人が始めます。このままお待ちください。'));
}

function draw() {
  if (!g) return;
  const id = document.activeElement && document.activeElement.id, v = g.viewer, p = cur();
  const own = $('own'), slim = innerWidth < 900 && !document.body.classList.contains('theater'); // スマホでは、自分の条件を3D・2Dと拡大の間に入れる
  if (slim !== (own.parentNode === $('bar'))) { if (slim) $('v2').after(own); else $('veil').after(own); }
  own.hidden = false;
  $('own').textContent = v === null ? '条件は、手番の人が画面を開くと表示されます。' : 'あなたの条件：';
  if (v !== null) {
    const t = el('span', 'あなたの条件：'); t.append(el('strong', z.pool[z.clues[v]].text));
    const b = button('', () => { spot = null; hl = hl === z.clues[v] ? null : z.clues[v]; draw(); }, '', false, 'ownmap'); b.append(el('span', '地図で', 'long'), '光らせる'); b.setAttribute('aria-pressed', hl === z.clues[v] && !spot);
    if (slim) { b.replaceChildren(el('span', '自分の条件 ▸ 光る', 'sm'), t.querySelector('strong')); own.replaceChildren(b); } else own.replaceChildren(t, b);
  }
  $('keys').replaceChildren(...SPOT.map(k => {
    const b = button('', () => { hl = null; const now = spot || [], next = now.includes(k) ? now.filter(x => x !== k) : [...now, k]; spot = next.length ? next : null; draw(); }, '', false, 'key' + SPOT.indexOf(k));
    b.innerHTML = icon(k, k === '祠' || k === '塔' ? BC.金 : undefined); b.append(k); if (LINE[k]) { const t = el('span', 'の縄張り', 'long'); b.append(t); } b.setAttribute('aria-label', LINE[k] ? k + 'の縄張りから2マス以内' : TC[k] ? k : k + 'から2マス以内'); if (LINE[k]) b.insertAdjacentHTML('beforeend', `<svg class="ln" viewBox="0 0 34 10" aria-hidden="true"><path d="M4 5H30" stroke="${LINE[k].band}" stroke-width="8" stroke-linecap="round"/><path d="M4 5H30" stroke="${LINE[k].line}" stroke-width="4" ${LINE[k].dash ? 'stroke-dasharray="6 4"' : 'stroke-linecap="round"'}/></svg>`); b.title = '押すと、ある場所が光ります。いくつでも選べます'; b.setAttribute('aria-pressed', !!spot && spot.includes(k)); return b;
  }));
  const ks = $('keysay'); ks.className = spot ? 'on' : 'sm';
  if (spot) {
    const n = litSet().filter(Boolean).length;
    ks.replaceChildren(el('span', `${spots().map(a => a[0]).join(' ＆ ')}：${n ? n + 'マス' : '重なる所はありません'}`), button('全部消す', () => { spot = null; draw(); $('key0').focus({ preventScroll: true }); }, '', false, 'keyoff'));
  } else ks.textContent = '押すと光ります。いくつも選ぶと重なる所だけ。';
  const veil = !g.online && !g.done && human(p) && v !== p;
  $('veil').hidden = !veil;
  if (veil) $('veil').replaceChildren(el('h2', `${PN[p]}の人の番です`), el('p', '端末を渡してください。条件とメモは、ほかの人に見せないようにします。'),
    button(`${PN[p]}の人が画面を開く`, () => { g.viewer = p; say(guide()); save(); draw(); }, '', false, 'open'));
  $('players').replaceChildren(...PC.slice(0, g.players).map((c, i) => { const d = el('span', '', 'pl' + (!g.done && i === p ? ' now' : '')), k = el('i'); k.style.background = c; const nm = name(i); d.append(k, nm.replace('（CPU）', ''), ...(nm.includes('（CPU）') ? [el('span', '（CPU）', 'long')] : []), (g.online && i === v ? '（あなた）' : '') + (g.online && human(i) && g.on && g.on[i] === false ? ' 切断中' : '')); if (!g.done && i === p) d.append(el('span', ' 手番', 'long')); return d; }));
  if (g.online) { const [t, k] = status(); $('msg').textContent = t; $('msg').className = k; drawNet(); document.title = (myTurn() ? '● あなたの番 ' : '') + TITLE; }
  else { $('msg').textContent = veil ? (g.log[0] || '最初の準備をします。') : msg || guide(); $('msg').className = veil ? '' : tone; }
  if (slim) $('msg').textContent = $('msg').textContent.split('\n').reduce((a, t) => a + (/[。！]$/.test(a) ? '' : '。') + t); // スマホでは行を分けずに続ける
  let s = '';
  const lit = litSet();
  if (lit) H.ALL.forEach(i => { if (!lit[i]) s += `<polygon points="${hex(i, 20)}" fill="#16352b" opacity=".66"/>`; });
  g.marks.forEach((m, i) => { s += mark(m, i >= g.seen && (g.seen > 0 || g.turn >= g.players * 2) && !g.done, g.marks); });
  if (sel !== null) s += `<polygon points="${hex(sel, 18.5)}" fill="none" stroke="#fff" stroke-width="7" class="glow"/><polygon points="${hex(sel, 18.5)}" fill="none" stroke="#fff" stroke-width="5.4"/><polygon points="${hex(sel, 18.5)}" fill="none" stroke="#ff1fb4" stroke-width="3"/>`;
  $('over').innerHTML = s;
  drawCell(); drawNotes(); drawEnd(); sync3(); listen();
  $('log').replaceChildren(...(g.log.length ? g.log.map(t => el('li', t)) : [el('li', 'まだありません')]));
  if (id && $(id)) $(id).focus({ preventScroll: true });
}

$('map').addEventListener('click', e => {
  const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform($('map').getScreenCTM().inverse());
  const c = H.ALL.reduce((a, i) => Math.hypot(cx(i) - x, cy(i) - y) < Math.hypot(cx(a) - x, cy(a) - y) ? i : a, 0);
  if (Math.hypot(cx(c) - x, cy(c) - y) < 21) { sel = c; draw(); }
});
const keys = e => {
  const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -12, ArrowDown: 12 }[e.key];
  if (!d) return;
  e.preventDefault();
  const n = sel === null ? 0 : sel + d;
  if (n >= 0 && n < H.N && (Math.abs(d) > 1 || sel === null || H.row(n) === H.row(sel))) { sel = n; draw(); }
};
$('map').addEventListener('keydown', keys);

// ---- 図鑑と設定 ----
let page = 'book', shownGames = 30, incoming = null, moved = ''; // incoming＝リンクで届いた記録
const SITE = 'https://ryujyu111583-prog.github.io/konseki-suiri/', CPU = ['やさしい', 'ふつう', 'つよい', 'とてもつよい', 'たつじん'];
function openBook(to) { page = to || page; shownGames = 30; moved = ''; drawBook(); if (!$('bookbox').open) $('bookbox').showModal(); $('bookbox').scrollTop = 0; }
function drawBook() {
  $('tabs').replaceChildren(...[['book', '図鑑'], ['hist', '対戦の結果'], ['move', '引き継ぎ']].map(([k, t]) => { const b = button(t, () => { page = k; shownGames = 30; moved = ''; drawBook(); $('tab-' + k).focus(); }, page === k ? 'on' : '', false, 'tab-' + k); b.setAttribute('aria-pressed', page === k); return b; }));
  const r = allRec(); $('bookin').replaceChildren(...(page === 'hist' ? histPage(r) : page === 'move' ? movePage(r) : bookPage(r)));
}
function bookPage(r) {
  const ul = el('ul'), all = Monsters.LIST, n = r.book.length, bar = el('div', '', 'prog'), i = el('i');
  ul.id = 'cards'; i.style.width = n / all.length * 100 + '%'; bar.append(i);
  all.forEach(m => {
    const on = r.book.includes(m.id), li = el('li', '', on ? '' : 'no'), t = el('div'), x = r.rec[m.id]; li.innerHTML = portrait(m);
    t.append(el('b', on ? m.name : '？？？'), el('p', `すみか：${m.at}`, 'sm'), el('p', on ? m.text : 'まだ見つけていません。'));
    if (on) t.append(el('p', `見つけた回数：${Math.max(1, Rec.total(r, m.id))}回${x && x.first ? `（初めて：${x.first}）` : ''}`, 'sm'));
    li.append(t); ul.append(li);
  });
  return [el('p', `${all.length}種類のうち${n}種類を見つけました`), bar, el('p', n === all.length ? '全種類を見つけました！' : '対戦で、誰より先に自分で居場所を当てると載ります。', 'sm'), ul];
}
function histPage(r) {
  const h = r.hist, mine = h.filter(v => v.w < 2), win = mine.filter(v => v.w === 1).length, pts = h.filter(v => v.s !== null), sum = el('dl', '', 'sums'), ul = el('ul', '', 'games');
  if (!h.length) return [el('p', 'まだありません。対戦が終わると、ここに結果が残ります（これより前に遊んだ分は、残っていません）。')];
  [['対戦', h.length + '回'], ['勝ち', mine.length ? `${win}回（${Math.round(win / mine.length * 100)}%）` : '—'], ['平均の手の質', pts.length ? Math.round(pts.reduce((a, v) => a + v.s, 0) / pts.length) + '点' : '—']].forEach(([a, b]) => { const d = el('div'); d.append(el('dt', a), el('dd', b)); sum.append(d); });
  h.slice(0, shownGames).forEach(v => {
    const [, players, adv, , turn] = v.id.split('/').map(Number), d = new Date(v.t * 60000), li = el('li'), t = el('div'), m = Monsters.LIST.find(x => x.id === v.m);
    t.append(el('b', `${m.name}（${H.cellName(v.c)}）`), el('p', `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}・${Math.max(1, turn - players * 2 + 1)}手番・${players}人${adv ? '・上級' : ''}・${v.o === 1 ? 'オンライン' : v.o === 2 ? '交代で対戦' : 'CPU ' + CPU[v.l]}`, 'sm'));
    li.append(el('span', v.w === 1 ? '勝ち' : v.w ? '交代' : '負け', 'wl w' + v.w), t, el('span', v.s === null ? '' : v.s + '点', 'pt')); ul.append(li);
  });
  return [sum, ul, ...(h.length > shownGames ? [button('もっと見る', () => { shownGames += 30; drawBook(); }, '', false, 'moregames')] : []), el('p', `新しい${Rec.MAX}回分まで残ります。「点」は手の質です。`, 'sm')];
}
function movePage(r) {
  const say2 = el('p', moved, 'moved'); say2.id = 'moved'; say2.setAttribute('role', 'status'); const out = [say2];
  if (incoming) {
    const a = Rec.merge(r, incoming, IDS), box = el('div', '', 'box'); box.id = 'incoming';
    box.append(el('h3', '記録が届いています'), el('p', `対戦${incoming.hist.length}回・図鑑${incoming.book.length}種類の記録です。合わせると、この端末に対戦が${a.hist.filter(v => !r.hist.some(x => x.id === v.id)).length}回、図鑑が${a.book.length - r.book.length}種類増えます。今の記録は消えません。`), el('p', '自分が作ったリンクでなければ「やめる」を押してください。他人の記録が混ざり、元に戻せません。', 'sm'),
      row([button('合わせる', () => { const was = allRec(), now = Rec.merge(was, incoming, IDS); store(BOOK, now.book); store(REC, { ...now.rec, last: records().last }); store(TALLY, now.tally); store(GROW, now.grow); store(HIST, now.hist); incoming = null;
        moved = '合わせました。もう片方の端末にも同じ記録を入れるには、この端末から送り返してください。'; drawBook(); if (g) drawEnd(); }, 'main', false, 'mergego'), button('やめる', () => { incoming = null; moved = '合わせませんでした。'; drawBook(); }, '', false, 'mergeno')])); out.push(box); return out;
  }
  const link = el('input', '', 'link'), go = button('記録を送る', () => sendRec(link.value), 'main', true, 'recsend'), paste = el('textarea'), err = el('p', '', 'bad'); err.id = 'recerr'; err.setAttribute('role', 'status');
  link.readOnly = true; link.id = 'reclink'; link.value = '準備しています…'; link.onfocus = () => link.select(); link.setAttribute('aria-label', '引き継ぎリンク');
  Rec.encode(r).then(c => { link.value = (canOnline ? location.href.split('#')[0] : SITE) + '#rec=' + c; go.disabled = false; }, () => { link.value = 'リンクを作れませんでした'; });
  paste.id = 'recpaste'; paste.rows = 2; paste.placeholder = 'リンクを貼り付け'; paste.setAttribute('aria-label', '届いたリンク');
  const take = button('読み込む', async () => { const got = await Rec.decode(paste.value, IDS); if (!got) { err.textContent = '読み込めませんでした。リンクが途中で切れていないか確かめてください。'; return; } incoming = got; moved = ''; drawBook(); $('mergego').focus(); }, '', false, 'rectake');
  out.push(el('p', 'スマホとPCで、記録を同じにできます。'), el('h3', '1. この端末から送る'), el('p', '図鑑・対戦の結果・手の質が入ったリンクを作ります。メールやメモなどで、自分のもう1台に送ってください。'), link, row([go]),
    el('h3', '2. もう1台で受け取る'), el('p', '届いたリンクを、いつも遊ぶブラウザで開きます。LINEなどのアプリの中で開くと、別の場所に保存されてしまいます。そのときは、リンクをコピーしてここに貼り付けてください。'), paste, row([take]), err,
    el('p', '自動では合わさりません。両方で遊んだあとは、もう一度送ってください。同じリンクを何度開いても、二重には増えません。', 'sm'), el('p', 'リンクには、遊んだ日時と成績が入っています。名前やメールアドレスは入りません。記録はリンクの文字の中だけにあり、ゲームのサーバーには送られませんが、リンクを持つ人は中身を見られるので、他の人には送らないでください。', 'sm'));
  return out;
}
async function sendRec(url) {
  try { if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ title: 'FÄHRTEの記録', url }); return; } await navigator.clipboard.writeText(url); moved = 'リンクをコピーしました。'; }
  catch (e) { if (e.name === 'AbortError') return; moved = '自動でコピーできませんでした。下のリンクを長押しするか選んで、コピーしてください。'; }
  drawBook(); $('moved').scrollIntoView({ block: 'nearest' });
}
// リンクで届いた記録。アドレスから先に消し、履歴や画面の共有に残りにくくする。合わせるのは本人が押してから
async function takeRec() {
  if (!location.hash.startsWith('#rec=')) return;
  const s = location.hash; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* 消せなくても読める */ }
  incoming = await Rec.decode(s, IDS); openBook('move'); if (!incoming) { moved = '記録を読み込めませんでした。リンクが途中で切れているようです。'; drawBook(); }
}
// ---- 棋譜 ----
let rep = null;
function openReplay() {
  if (!g || !g.done) return;
  const names = Array.from({ length: g.players }, (_, p) => name(p));
  rep = window.HuntReplay({ z, g: { ...g, marks: g.marks.slice() }, el, button, name: p => names[p], PN, PC, TC, mark, hex, cx, cy, land: $('land').innerHTML, box: $('repin'), me: g.viewer || 0, growth: g.online || g.humans === 1 ? growth : null });
  $('repbox').showModal(); $('repbox').scrollTop = 0; rep.start();
}
$('repbox').addEventListener('close', () => { if (rep) rep.stop(); });
const night = matchMedia('(prefers-color-scheme: dark)'); night.addEventListener('change', () => applySet());
const isCalm = () => set.motion === 'calm' || matchMedia('(prefers-reduced-motion: reduce)').matches;
function applySet() {
  document.body.classList.toggle('t1', set.size === '1'); document.body.classList.toggle('t2', set.size === '2'); document.body.classList.toggle('calm', isCalm());
  document.body.classList.toggle('fm', set.font === 'fm'); document.body.classList.toggle('fs', set.font === 'fs');
  const dark = set.theme === 'dark' || (set.theme === 'auto' && night.matches); document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name=theme-color]').content = dark ? '#0f1e19' : '#ffffff';
  if (view3) { view3.calm(isCalm()); pads(); }
}
function wipe(ask) { // 確認してから消す（確認の小窓を出せない場所でも使えるよう、画面の中で聞く）
  const n = book().length, k = growth().length + allRec().hist.length, box = $('wipe');
  if (!ask) { box.replaceChildren(button(n || k ? '記録を全部消す' : '記録はまだありません', () => { wipe(true); $('wipeno').focus(); }, '', !n && !k, 'wipego')); return; }
  box.replaceChildren(el('p', `図鑑${n}種類、対戦の結果${allRec().hist.length}回分、手の質の記録を、この端末から消します。元には戻せません。`), row([button('消さない', () => { wipe(); $('wipego').focus(); }, 'main', false, 'wipeno'), button('全部消す', () => { store(BOOK, null); store(REC, null); store(GROW, null); store(HIST, null); store(TALLY, null); store(DEV, null); wipe(); if (g) draw(); }, '', false, 'wipeyes')]));
}
document.querySelectorAll('[data-set]').forEach(box => { const k = box.dataset.set; OPT[k].forEach(([v, t]) => {
  const l = el('label'), i = el('input'); i.type = 'radio'; i.name = 'set-' + k; i.value = v; i.id = `set-${k}-${v}`; i.checked = set[k] === v;
  i.onchange = () => { set[k] = v; store(SK, set); applySet(); if (k === 'sound') beep('yes'); if (k === 'sure' && g) { sure = null; draw(); } if (k === 'icon' && g) draw(); }; const sp = el('span', t); if (k === 'icon') { const q = el('i', '', 'eg'); q.innerHTML = ['森', '海', '砂漠', '角獣', '翼獣'].map(n => Icons.icon(v, n)).join(''); sp.append(q); } l.append(i, sp); box.append(l); }); });
$('reset').onclick = () => { for (const k in OPT) { set[k] = OPT[k][0][0]; $(`set-${k}-${set[k]}`).checked = true; } store(SK, null); applySet(); sure = null; if (g) draw(); };
// 効果音。音のファイルは使わず、その場で作る
let audio = null, heard = null;
const TUNE = { yes: [[660, 0], [880, .09]], no: [[300, 0], [220, .1]], turn: [[520, 0]], win: [[523, 0], [659, .13], [784, .26], [1047, .39]], lose: [[392, 0], [330, .18], [262, .36]] };
const wake = () => { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume().catch(() => {}); };
function beep(kind) {
  if (set.sound !== 'on') return;
  try {
    wake();
    TUNE[kind].forEach(([hz, at]) => { const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime + at; o.type = 'triangle'; o.frequency.value = hz; v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(.16, t + .015); v.gain.exponentialRampToValueAtTime(.0001, t + .22); o.connect(v).connect(audio.destination); o.start(t); o.stop(t + .24); });
  } catch (e) { /* 音が出せなくても遊べる */ }
}
addEventListener('pointerdown', () => { if (set.sound === 'on') try { wake(); } catch (e) { /* 音が出せない端末 */ } });
function listen() { // 前に描いたときから変わったことを音で知らせる
  const now = { z, n: g.marks.length, done: g.done, mine: myTurn(), turn: g.turn }, was = heard; heard = now;
  if (!was || was.z !== z) return;
  if (now.done && !was.done) beep((g.online ? g.winner === g.viewer : human(g.winner)) ? 'win' : 'lose');
  else if (now.n > was.n) beep(g.marks[now.n - 1].yes ? 'yes' : 'no');
  else if (now.mine && (!was.mine || was.turn !== now.turn)) beep('turn');
}
$('openbook').onclick = () => openBook(); $('openset').onclick = () => { wipe(); $('setbox').showModal(); };
document.querySelectorAll('dialog').forEach(d => { d.onclick = e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); }; });

// ---- 見え方：3D／2D と大画面モード ----
const VK = 'trace_hunt_view';
let view3 = null, want3 = innerWidth >= 700, loading = false;
try { const v = localStorage.getItem(VK); if (v) want3 = v === '3'; } catch (e) { /* 既定のまま */ }
const script = src => new Promise((ok, ng) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ng; document.head.append(s); });
let built = null;
function sync3() {
  if (!view3 || !want3 || !g) return;
  if (built !== z) { view3.build(z); built = z; }
  view3.update({ marks: g.marks, fresh: i => i >= g.seen && (g.seen > 0 || g.turn >= g.players * 2) && !g.done, sel, lit: litSet(), target: g.done ? z.target : null, monster: g.done ? Monsters.pick(z).id : null, map: z.map });
}
async function show(is3, keep) {
  want3 = is3;
  if (keep) try { localStorage.setItem(VK, is3 ? '3' : '2'); } catch (e) { /* 保存なし */ }
  $('v3').setAttribute('aria-pressed', is3); $('v2').setAttribute('aria-pressed', !is3);
  $('stage').hidden = !is3; $('wrap').hidden = is3; $('cams').hidden = !is3; $('leg3').hidden = !is3;
  if (view3) view3.active(is3);
  if (is3 && !view3 && !loading) {
    loading = true;
    try {
      if (!window.THREE) await script('lib/three.min.js' + VER);
      if (!window.Hunt3D) await script('hunt3d.js' + VER);
      await new Promise(r => setTimeout(r, 30));
      view3 = window.Hunt3D.create($('stage'), c => { sel = c; draw(); });
      view3.canvas.addEventListener('keydown', keys); $('stage').view3 = view3;
      view3.calm(isCalm()); sync3(); $('load').hidden = true; view3.active(want3); pads();
    } catch (e) { console.warn(e); view3 = null; show(false); say('この端末では3Dの地図を表示できないので、2Dで続けます。'); }
    loading = false;
  }
  draw();
}
$('v3').onclick = () => show(true, true);
$('v2').onclick = () => show(false, true);
$('cams').onclick = e => { const v = e.target.dataset.v; if (v && view3) view3.view(v); };
function pads() { if (!view3) return; const t = document.body.classList.contains('theater'); view3.pad(t ? $('bar').offsetHeight + 18 : 0, t ? $('legend').offsetHeight + 14 : 0); }
addEventListener('resize', pads);
function theater(v) {
  document.body.classList.toggle('theater', v); document.body.classList.remove('menu');
  $('theater').textContent = v ? '大画面を終わる' : '大画面モード'; $('theater').setAttribute('aria-pressed', v); $('menu').hidden = !v; scrollTo(0, 0); pads();
}
$('theater').onclick = () => {
  const v = !document.body.classList.contains('theater'); theater(v);
  // 全画面にできない場所でも、配置だけは大画面用になる
  try { const p = v ? document.documentElement.requestFullscreen() : document.fullscreenElement && document.exitFullscreen(); if (p) p.catch(() => {}); } catch (e) { /* 対応していない */ }
};
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) theater(false); });
$('menu').onclick = () => { document.body.classList.toggle('menu'); scrollTo(0, 0); };
// 1台を交代で使うときは「ソロ」ではないので、始めるボタンの文字を変える
function newText() { $('new').textContent = +$('s-humans').value > 1 ? '交代で遊ぶ対戦を始める' : 'ソロプレイを始める'; }
$('s-humans').onchange = newText;
function humansMenu(keep) {
  const n = +$('s-players').value, want = Math.min(keep || +$('s-humans').value || 1, n);
  $('s-humans').replaceChildren(...Array.from({ length: n }, (_, i) => { const o = el('option', i ? `${i + 1}人（交代で使う）` : '1人'); o.value = i + 1; return o; }));
  $('s-humans').value = want; newText();
}
const opts = () => ({ players: +$('s-players').value, humans: +$('s-humans').value, level: +$('s-level').value, adv: $('s-adv').value === '1' });
function fresh() { document.body.classList.remove('menu'); say(''); begin({ seed: 1 + Math.floor(Math.random() * 999999), ...opts() }); }
$('s-players').onchange = () => humansMenu();
const fold = v => { $('setup').classList.toggle('open', v); $('fold').setAttribute('aria-expanded', v); };
$('fold').onclick = () => fold(!$('setup').classList.contains('open'));
$('new').onclick = () => { fold(false); fresh(); };

// ---- オンライン対戦 ----
// 進行役の端末だけが問題の全体を持つ。友達には、地図・駒・本人の条件だけを送り、答えは決着してから送る。
const NK = 'trace_hunt_net', TITLE = document.title;
const nick = v => String(v || '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e<>]/g, '').trim().slice(0, 8);
// 合言葉：全角と半角、大文字と小文字、カタカナとひらがな、空白の違いは同じとみなす
const passOf = v => String(v || '').slice(0, 60).normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[\s\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').slice(0, 20);
const PASSES = 'きつね たぬき うさぎ くじら いるか ふくろう つばめ かもめ らくだ きりん ぱんだ こあら りんご みかん ぶどう すいか さくら ひまわり もみじ たんぽぽ'.split(' '), MISS = 20;
const newPass = () => { const [a, b] = crypto.getRandomValues(new Uint32Array(2)); return PASSES[a % PASSES.length] + String(b % 10000).padStart(4, '0'); };
let passTry = '', passErr = '';
const canOnline = /^https?:$/.test(location.protocol) && !/claude/.test(location.hostname);
const roomOf = () => (/^#room=([a-z0-9]{12})$/.exec(location.hash) || [])[1] || null;
const linkOf = () => location.href.split('#')[0] + '#room=' + net.code;
function keepNet() { if (!net) return; const { role, code, token, opt, no, pass, miss, help } = net; store(NK, { role, code, token, opt, no, pass, miss, help, at: Date.now(), g, seed: g && g.seed, members: role === 'host' ? net.members.map(m => ({ token: m.token, name: m.name, host: m.host })) : undefined }); }
const member = token => net.members.find(m => m.token === token);
const packMap = m => ({ t: m.terrain.map(x => H.TERRAINS.indexOf(x)).join(''), b: m.beast.map(x => H.BEASTS.indexOf(x) + 1).join(''), h: m.build.map((x, i) => x ? [i, H.BUILDS.indexOf(x.type), H.COLORS.indexOf(x.color)] : null).filter(Boolean) });
function openMap(o) {
  const terrain = H.ALL.map(i => H.TERRAINS[+String(o.t)[i]]), beast = H.ALL.map(i => H.BEASTS[+String(o.b)[i] - 1] || null), build = Array(H.N).fill(null);
  const has = (v, a) => Number.isInteger(v) && v >= 0 && v < a.length;
  o.h.forEach(([i, t, c]) => { if (has(t, H.BUILDS) && has(c, H.COLORS) && has(i, build)) build[i] = { type: H.BUILDS[t], color: H.COLORS[c] }; });
  if (terrain.some(t => !t)) throw new Error('地図を読めません');
  return { terrain, beast, build };
}
function status() {
  if (busy) return ['送っています…', ''];
  const last = g.log[0] || '';
  if (g.done) return [last + `\n${name(g.winner)}がモンスターを見つけました！`, 'good'];
  if (myTurn()) return [(g.phase === 'cube' ? last + '\n' : g.phase === 'act' ? g.log.slice(0, g.players - 1).reverse().join('\n') + '\n' : '') + guide(), g.phase === 'cube' ? 'bad' : 'good'];
  const p = cur(), off = human(p) && g.on && g.on[p] === false;
  return [(last ? last + '\n' : '') + (off ? `${name(p)}の接続が切れています。戻るのを待っています…` : `${name(p)}の番です。待っている間も、メモを付けられます。`), ''];
}
// 進行役 → 全員
function cast() {
  if (!g.online || !net || net.role !== 'host') return;
  g.on = g.order.map(t => { const m = member(t); return !!m && (m.host || m.on); });
  net.members.forEach(m => { if (m.link) m.link.send(stateFor(m)); });
}
function stateFor(m) {
  if (!g || !g.online) return { t: 'lobby', names: net.members.map(x => x.name), help: net.members.map(x => !!net.help[x.token]), players: net.opt.players };
  const me = g.order.indexOf(m.token);
  if (me < 0) return { t: 'wait' };
  return { t: 'state', no: g.no, me, players: g.players, humans: g.humans, adv: g.adv, names: g.names, help: g.help, cpu: g.cpu, on: g.on, marks: g.marks, turn: g.turn, phase: g.phase, log: g.log.slice(0, 60), done: g.done, winner: g.winner, map: packMap(z.map), clue: z.clues[me], seed: g.done ? g.seed : 0, key: g.done ? g.key : undefined, rec: g.done ? g.rec : undefined };
}
function hostMsg(link, m) {
  if (m.t === 'hello') {
    const token = typeof m.token === 'string' && /^[a-z0-9]{24}$/.test(m.token) ? m.token : ''; let who = member(token);
    if (!token || (who && who.host) || (link.who && link.who !== who)) return; // 1つの接続で名乗れるのは1人だけ
    if (net.out && net.out.includes(token)) { link.send({ t: 'no', why: 'この部屋には参加できません。' }); link.close(); return; }
    if (!who) {
      if (net.opt.pass) { // 席や対戦の様子を答える前に、合言葉を確かめる
        if ((net.miss || 0) >= MISS) { link.send({ t: 'no', why: '合言葉の間違いが続いたため、この部屋には参加できません。' }); link.close(); return; }
        if (typeof m.pass !== 'string' || passOf(m.pass) !== net.opt.pass) { net.miss = (net.miss || 0) + 1; keepNet(); if (net.miss >= MISS) drawNet(); link.send({ t: 'pass' }); link.close(); return; }
      }
      if (g && g.online && !(g.done && g.order.includes(token)) || net.members.length >= net.opt.players) { link.send({ t: 'no', why: g && g.online ? '対戦がもう始まっています。' : '部屋がいっぱいです。' }); link.close(); return; }
      let n = nick(typeof m.name === 'string' ? m.name : '') || '友達'; const base = n; for (let i = 2; net.members.some(x => x.name === n); i++) n = base + i;
      who = { token, name: n }; net.members.push(who);
    }
    who.link = link; who.on = true; link.who = who; back(who); keepNet();
  }
  if (m.t === 'bye' && link.who) { leave(link.who); }
  if (m.t === 'act' && link.who && link.who.link === link) {
    const p = g && g.online ? g.order.indexOf(link.who.token) : -1, c = m.c, q = m.target;
    const ok = p >= 0 && !g.done && human(p) && p === cur() && m.no === g.no && m.turn === g.turn && m.phase === g.phase && Number.isInteger(c) && c >= 0 && c < H.N &&
      (m.kind === 'cube' ? g.phase !== 'act' && H.cubeSpots(z, g.marks, p).includes(c)
        : g.phase === 'act' && (m.kind === 'ask' ? Number.isInteger(q) && q >= 0 && q < g.players && q !== p && H.canAsk(g.marks, q, c) : m.kind === 'search' && !H.blocked(g.marks, c) && H.fits(z, p, c)));
    if (ok) play(p, m.kind, q, c); else link.send(stateFor(link.who));
  }
}
// 戻ってきた人は、コンピューターから席を受け取り直す
function back(who) { const p = g && g.online ? g.order.indexOf(who.token) : -1; if (p >= 0 && !g.done && g.cpu[p]) { g.cpu[p] = false; log(`${name(p)}が戻りました`); } refresh(); }
function kick(who) { // 始まる前に、知らない人を外す
  net.out = [...(net.out || []), who.token]; if (who.link) { who.link.send({ t: 'no', why: '部屋を作った人が参加を取り消しました。' }); who.link.close(); }
  net.members = net.members.filter(m => m !== who); refresh(); keepNet();
}
function leave(who) {
  who.on = false; who.link = null; const p = g && g.online ? g.order.indexOf(who.token) : -1;
  if (p >= 0 && !g.done) toCpu(p); if (p < 0 || g.done) net.members = net.members.filter(x => x !== who); refresh(); keepNet();
}
function toCpu(p) { if (g.cpu[p]) return; log(`${name(p)}の席を、コンピューターが引きつぎました`); g.cpu[p] = true; step(); }
function refresh() { if (g && g.online) { if (!g.done && human(cur())) clearTimeout(timer); cast(); draw(); } else net.members.forEach(m => { if (m.link) m.link.send(stateFor(m)); }); drawNet(); }
function startNet() {
  const { pass, ...opt } = net.opt; net.members = net.members.filter(m => m.host || m.on); net.no = (net.no || 0) + 1;
  const k = (net.no - 1) % net.members.length, turn = [...net.members.slice(k), ...net.members.slice(0, k)], humans = turn.length;
  document.body.className = document.body.className.replace(/\blobby\b/, ''); clearTimeout(timer);
  begin({ seed: 1 + Math.floor(Math.random() * 999999), ...opt, humans, extra: { online: true, key: [...crypto.getRandomValues(new Uint32Array(4))], no: net.no, order: turn.map(m => m.token), names: turn.map(m => m.name), help: turn.map(m => !!net.help[m.token]), cpu: turn.map(() => false), viewer: turn.findIndex(m => m.host) } });
  show(want3);
}
async function hosting(code, token, opt, members) {
  net = { role: 'host', code, token, opt, members, help: {}, state: 'wait' }; document.body.classList.add('online');
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); } catch (e) { /* 対応していない */ }
  const who = l => l.who && l.who.link === l ? l.who : null;
  try { await HuntNet.host(code, { msg: hostMsg, status: v => { net.state = v; drawNet(); }, up: l => { const m = who(l); if (m) { m.on = true; back(m); } },
    down: l => { const m = who(l); if (m) { m.on = false; if (!g || !g.online) net.members = net.members.filter(x => x !== m); refresh(); } } }); }
  catch (e) { net.state = 'fail'; }
  drawNet();
}
// 友達の側
async function joining(code, token, myName, pass) {
  net = { role: 'guest', code, token, pass, state: 'wait' }; document.body.classList.add('online', 'lobby'); drawNet();
  try { net.line = await HuntNet.join(code, { hello: () => ({ t: 'hello', v: 1, token, name: myName, pass }), status: v => { if (net.state !== v && !net.why) { net.state = v; if (v !== 'ok') busy = false; drawNet(); if (g) draw(); } }, msg: guestMsg }); }
  catch (e) { net.state = 'fail'; drawNet(); }
}
// 部屋主の端末から届いた内容も、そのまま信用しない
const sane = m => { const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, n = m.players, list = (v, len) => Array.isArray(v) && v.length === len;
  return int(n, 3, 5) && int(m.humans, 1, n) && int(m.me, 0, m.humans - 1) && int(m.no, 1, 1e6) && int(m.turn, 0, 1e4) && int(m.clue, 0, m.adv ? 47 : 22) && list(m.names, m.humans) && list(m.cpu, m.humans) && list(m.on, m.humans)
    && Array.isArray(m.log) && m.log.length <= 60 && Array.isArray(m.marks) && m.marks.length <= H.N * n && m.marks.every(x => x && int(x.p, 0, n - 1) && int(x.c, 0, H.N - 1))
    && m.map && typeof m.map.t === 'string' && typeof m.map.b === 'string' && Array.isArray(m.map.h) && m.map.h.length <= 8 && m.map.h.every(Array.isArray) && (!m.done || int(m.winner, 0, n - 1) && int(m.seed, 1, 1e6) && (m.key === undefined || list(m.key, 4) && m.key.every(v => int(v, 0, 4294967295))))
    && (m.rec == null || Array.isArray(m.rec) && m.rec.length <= m.marks.length + 1 && m.rec.every((x, i) => x && ['cube', 'ask', 'search'].includes(x.k) && int(x.p, 0, n - 1) && int(x.c, 0, H.N - 1) && int(x.t, 0, 1e4) && int(x.n, i ? m.rec[i - 1].n : 0, m.marks.length) && (x.k !== 'ask' || int(x.to, 0, n - 1)))); };
function guestMsg(m) {
  if (m.t === 'pass') { net.line.stop(); store(NK, null); net0 = net.code; passTry = net.pass || ''; passErr = '合言葉が違います。部屋を作った人に確かめてください。'; net = null; document.body.classList.remove('online'); drawNet(); $('pass').focus(); return; }
  if (m.t === 'no') { net.why = String(m.why).slice(0, 60); net.line.stop(); store(NK, null); drawNet(); return; }
  if (m.t === 'lobby') { net.names = (Array.isArray(m.names) ? m.names : []).slice(0, 5).map(nick); net.players = m.players | 0; net.helps = Array.isArray(m.help) ? m.help.map(v => v === true) : []; drawNet(); return; }
  if (m.t !== 'state' || !sane(m)) return;
  const num = v => v | 0, me = num(m.me), was = g, same = was && was.no === num(m.no), marks = m.marks.map(x => ({ p: num(x.p), c: num(x.c), yes: !!x.yes }));
  if (!same) {
    const s = store(NK), keep = s && s.code === net.code && s.g && s.g.no === num(m.no) ? s.g : null, map = openMap(m.map), clues = []; clues[me] = num(m.clue);
    z = { seed: num(m.no) /* 3Dの地形の細かい形にだけ使う仮の番号 */, players: num(m.players), advanced: !!m.adv, map, pool: H.makePool(map, !!m.adv), clues, target: null };
    const notes = []; notes[me] = keep && keep.notes[me] || {}; g = { notes, auto: false, seen: keep ? keep.seen : 0 };
    sel = hl = tab = spot = review = null; $('end').hidden = true; document.body.classList.remove('lobby'); land();
  } else if (was.turn % was.players === me && num(m.turn) > was.turn) { g.seen = Math.min(marks.length, marks.reduce((a, x, i) => i < was.marks.length || x.p === me ? i + 1 : a, 0)); sel = null; }
  const ended = !!m.done && !(same && was.done), turned = same && was.phase !== m.phase;
  Object.assign(g, { online: true, no: num(m.no), viewer: me, players: num(m.players), humans: num(m.humans), adv: !!m.adv, names: m.names.map(nick), help: m.names.map((n, i) => Array.isArray(m.help) && m.help[i] === true), cpu: m.cpu.map(Boolean), on: m.on.map(Boolean), marks, turn: num(m.turn), phase: ['setup', 'cube'].includes(m.phase) ? m.phase : 'act', log: m.log.map(t => String(t).slice(0, 120)), done: !!m.done, winner: num(m.winner), rec: m.done && m.rec ? m.rec.map(x => ({ k: x.k, p: num(x.p), to: num(x.to), c: num(x.c), n: num(x.n), t: num(x.t) })) : undefined });
  busy = false; net.note = ''; if (turned && g.phase === 'cube' && cur() === me) sel = null;
  if (ended) { const full = H.makePuzzle(num(m.seed), g.players, g.adv, m.key); Object.assign(z, { seed: full.seed, clues: full.clues, target: full.target }); if (g.winner === me) addBook(Monsters.pick(z).id, num(m.seed)); finish(); }
  else { keepNet(); draw(); }
  if (!same) show(want3);
}
function quitNet() {
  if (!confirm(net.role === 'host' ? '部屋を閉じますか？ 友達の対戦も終わります。' : '部屋を出ますか？')) return;
  if (net.role === 'host') net.members.forEach(m => { if (m.link) m.link.send({ t: 'no', why: '部屋が閉じられました。' }); }); else if (net.line) net.line.send({ t: 'bye' });
  store(NK, null); setTimeout(() => location.replace(location.href.split('#')[0]), 400); setTimeout(() => location.reload(), 900);
}
function drawNet() {
  const box = $('net'), had = document.activeElement && document.activeElement.id; if (!net && !net0) { box.hidden = true; return; }
  if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && !net) return;
  box.hidden = false; box.replaceChildren();
  const saved = nick(store('trace_hunt_nick'));
  if (!net) { // 名前を入れる
    const inp = el('input'), lab = el('label', 'あなたの名前（8文字まで） '); inp.maxLength = 8; inp.value = saved; inp.id = 'nick'; inp.autocomplete = 'nickname'; lab.append(inp);
    const pw = el('input'), plab = el('label', '合言葉 '), err = el('p', passErr, 'bad'); pw.maxLength = 20; pw.id = 'pass'; pw.autocomplete = 'off'; pw.value = net0 === 'new' ? newPass() : passTry; plab.append(pw); err.setAttribute('role', 'alert'); err.id = 'passerr';
    const go = () => { const pass = passOf(pw.value); if (net0 === 'new' ? pass.length < 4 : !pass) { err.textContent = net0 === 'new' ? '合言葉は4文字以上にしてください。' : '合言葉を入れてください。'; pw.focus(); return; } passErr = ''; const n = nick(inp.value) || (net0 === 'new' ? '部屋主' : '友達'); store('trace_hunt_nick', n); const token = HuntNet.random(24);
      if (net0 === 'new') { clearTimeout(timer); const { players, level, adv } = opts(); g = null; document.body.classList.add('lobby'); hosting(HuntNet.random(12), token, { players, level, adv, pass }, [{ token, name: n, host: true }]).then(keepNet); drawNet(); }
      else { store(NK, { role: 'guest', code: net0, token, pass, at: Date.now() }); joining(net0, token, n, pass); } };
    inp.onkeydown = pw.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) go(); };
    box.append(el('h2', net0 === 'new' ? 'マルチプレイ（友達とオンライン対戦）' : '対戦に招待されています'), el('p', net0 === 'new' ? `上の設定（${$('s-players').value}人・コンピューターの強さ・条件）で部屋を作ります。友達が足りない席には、コンピューターが入ります。合言葉は自由に変えられます。` : '名前と、部屋を作った人から聞いた合言葉を入れて参加してください。アカウントはいりません。端末どうしを直接つなぐので、知っている人の部屋だけに入ってください。', 'sm'), row([lab, plab]), err,
      row([button(net0 === 'new' ? '部屋を作る' : '参加する', go, 'main', false, 'netgo'), button('やめる', () => { net0 = null; if (roomOf()) location.replace(location.href.split('#')[0]), location.reload(); drawNet(); }, '', false, 'netno')]));
    return;
  }
  const bad = { wait: 'つないでいます…', nohost: '部屋が見つかりません。部屋を作った人がページを開いているか確かめてください。自動でつなぎ直します。', nopath: '部屋は見つかりましたが、端末どうしがまだつながりません。部屋を作った人に、ゲームの画面を開いたままにしてもらってください。それでも変わらないときは、2人とも同じWi-Fiにつなぐか、Wi-Fiを切ってモバイル回線にすると、つながることがあります。自動でつなぎ直します。', fail: '通信の準備ができませんでした。ページを読み込み直してください。' }[net.state];
  if (net.why) { box.append(el('h2', net.why), button('ひとりで遊ぶ', () => { location.replace(location.href.split('#')[0]); location.reload(); }, 'main', false, 'solo')); return; }
  if (g && g.online) { // 対戦中は細い表示だけ
    const acts = [button(net.role === 'host' ? '部屋を閉じる' : '部屋を出る', quitNet, '', false, 'quit')];
    if (net.role === 'host' && !g.done) g.on && g.on.forEach((on, p) => { if (!on && human(p)) acts.unshift(button(`${name(p)}をコンピューターに交代`, () => toCpu(p), 'main', false, 'cpu' + p)); });
    if (net.role === 'host') acts.push(button('招待リンク', () => share(), '', false, 'share'));
    box.append(el('p', bad || (net.role === 'host' ? '対戦中。終わるまで、このページを閉じないでください。' : 'オンライン対戦中'), bad ? 'bad' : 'sm'), row(acts));
    const helped = (g.help || []).map((v, p) => v && human(p) ? name(p) : '').filter(Boolean); if (helped.length) box.append(el('p', `メモの見直しあり：${helped.join('、')}`, 'sm'));
    if (g.done && net.role === 'host') { const ul = el('ul'); net.members.forEach((m, i) => { const li = el('li', m.name + ' '); li.append(helpButton(m, i)); ul.append(li); }); box.append(el('p', '次の対戦のハンデ', 'sm'), ul); }
  } else {
    const names = net.role === 'host' ? net.members.map(m => m.name) : net.names || [], total = net.role === 'host' ? net.opt.players : net.players || 0, ul = el('ul');
    names.forEach((n, i) => { const li = el('li', `${i + 1}. ${n}${i ? '' : '（部屋を作った人）'} `); if (net.role === 'host') li.append(helpButton(net.members[i], i)); else if (net.helps && net.helps[i]) li.append(el('span', '（見直しあり）', 'sm')); if (i && net.role === 'host') { const who = net.members[i], b = button('外す', () => kick(who), 'kick', false, 'kick' + i); b.setAttribute('aria-label', n + 'を外す'); li.append(b); } ul.append(li); });
    for (let i = names.length; i < total; i++) ul.append(el('li', `${i + 1}. 空き（始めるとコンピューターが入ります）`, 'sm'));
    box.append(el('h2', net.role === 'host' ? '友達を待っています' : '始まるのを待っています')); if (bad) box.append(el('p', bad, 'bad')); box.append(ul); if (net.role === 'host') box.append(el('p', HELP, 'sm'));
    if (net.role === 'host') {
      const inp = el('input', '', 'link'); inp.readOnly = true; inp.value = linkOf(); inp.id = 'link'; inp.onfocus = () => inp.select(); inp.setAttribute('aria-label', '招待リンク');
      box.append(...(net.opt.pass ? [passLine()] : []), el('p', 'リンクを友達に送り、合言葉は電話など別の方法で伝えてください。知らない名前があれば「外す」を押してください。', 'sm'), ...((net.miss || 0) >= MISS ? [el('p', '合言葉の間違いが続いたため、新しい参加を止めました。部屋を閉じて、作り直してください。', 'bad')] : []), inp, row([button('リンクを送る', () => share(), '', net.state !== 'ok', 'share'), button('この人数で始める', startNet, 'main', names.length < 2, 'start'), button('部屋を閉じる', quitNet, '', false, 'quit')]), el('p', 'リンクを送ったら、この画面に戻って待ってください。ほかのアプリを開いている間は、友達が入れません。対戦が終わるまで、このページを閉じないでください。', 'sm'));
    } else box.append(el('p', '部屋を作った人が始めると、地図が出ます。', 'sm'), row([button('部屋を出る', quitNet, '', false, 'quit')]));
  }
  if (net.note) box.append(el('p', net.note, 'sm'));
  if (had && $(had) && box.contains($(had))) $(had).focus({ preventScroll: true });
}
function helpButton(m, i) { // 部屋主だけに出す。ハンデとして、メモの見直しを1人ずつ許可する
  const on = !!net.help[m.token], b = button(on ? '見直し：あり' : '見直し：なし', () => { if (on) delete net.help[m.token]; else net.help[m.token] = true; refresh(); keepNet(); }, 'kick', false, 'help' + i);
  b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', `${m.name}のメモの見直し：${on ? 'あり' : 'なし'}`); return b;
}
const HELP = '「見直し：あり」の人は、対戦中に「見直す」で、外し忘れや外しすぎの数を確かめられます。慣れていない人へのハンデに使えます。';
function passLine() { const p = el('p', '合言葉：'), b = el('strong', net.opt.pass); b.id = 'passnow'; b.style.fontSize = '1.4em'; p.append(b); return p; }
async function share() {
  const url = linkOf(); net.note = '';
  try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: 'FÄHRTE（フェーアテ）', text: 'FÄHRTE（フェーアテ）で対戦しよう', url }); else { await navigator.clipboard.writeText(url); net.note = 'リンクをコピーしました。'; } }
  catch (e) { if (e.name !== 'AbortError') net.note = 'リンクはこちらです： ' + url; }
  drawNet();
}
$('drill').hidden = /claude/.test(location.hostname); $('drill').onclick = () => { location.href = 'drill.html'; }; // Claude上ではチュートリアルは別のページ
$('online').hidden = !canOnline; $('online').onclick = () => { fold(true); net0 = 'new'; passErr = ''; drawNet(); $('nick').focus(); };
addEventListener('hashchange', () => { takeRec(); if (roomOf() && (!net || net.code !== roomOf())) location.reload(); });

// オンラインの続きか、招待リンクから来たか
function resumeNet() {
  const code = roomOf(); let s = store(NK);
  if (!canOnline) return false;
  if (s && (Date.now() - s.at > 3 * 3600e3 || (s.role === 'guest' && s.code !== code) || (code && s.code !== code))) s = null;
  if (s && s.role === 'host') {
    hosting(s.code, s.token, s.opt, s.members); net.no = s.no; net.miss = s.miss; net.help = s.help || {};
    if (s.g && s.g.online) { g = s.g; z = H.makePuzzle(g.seed, g.players, g.adv, g.key); $('s-players').value = g.players; humansMenu(1); land(); step(); } else { net.members = net.members.filter(m => m.host); document.body.classList.add('lobby'); humansMenu(1); }
    drawNet(); return true;
  }
  if (!code) return false;
  humansMenu(1); document.body.classList.add('lobby');
  if (s) joining(code, s.token, nick(store('trace_hunt_nick')) || '友達', s.pass); else { net0 = code; drawNet(); }
  return true;
}

applySet();
if (!resumeNet()) {
let old = null;
try { old = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* 新しく始める */ }
try {
  if (!old || old.done) throw 0;
  z = H.makePuzzle(old.seed, old.players, old.adv); g = old;
  if (g.humans > 1) g.viewer = null;
  $('s-players').value = g.players; humansMenu(g.humans); $('s-level').value = g.level; $('s-adv').value = g.adv ? '1' : '0';
  say(human(cur()) ? '前回の続きです。\n' + guide() : '前回の続きです。'); land(); step();
} catch (e) {
  if (e) console.error('続きを開けませんでした', e, JSON.stringify(old).slice(0, 300));
  if (old && old.players) { $('s-players').value = old.players; $('s-level').value = old.level; $('s-adv').value = old.adv ? '1' : '0'; }
  humansMenu(old ? old.humans : 1); fresh();
}
}
if (g) show(want3);
takeRec();
}
