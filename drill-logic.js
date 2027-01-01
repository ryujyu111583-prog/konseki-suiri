// 例題ミニアプリの問題作りと解き方。12マスの小さな地図で、答えが必ず1つに決まる問題だけを出す。
(function () {
  const COLS = 4, ROWS = 3, N = COLS * ROWS, ALL = Array.from({ length: N }, (_, i) => i);
  const TERRAINS = ['森', '海', '山', '砂漠'], PAIRS = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
  const LEVELS = [
    { name: '1', title: '相手は1人', sub: '駒だけで決まる', who: 1, left: [1] },
    { name: '2', title: '相手は2人', sub: '駒だけで決まる', who: 2, left: [1, 1] },
    { name: '3', title: '「答えは1つ」を使う', sub: '青は駒を置いていない', who: 2, left: [1, 3] },
    { name: '4', title: '組み合わせて考える', sub: '赤も青も2つずつ残る', who: 2, left: [2, 2] }
  ];
  const cell = i => 'ABCD'[i % COLS] + (Math.floor(i / COLS) + 1);
  const xy = i => [1.5 * (i % COLS), Math.sqrt(3) * (Math.floor(i / COLS) + (i % COLS % 2) / 2)];
  const near = (a, b) => { const [p, q] = xy(a), [r, s] = xy(b); return Math.hypot(p - r, q - s) < 1.8; };
  const makeRng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const mix = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const both = (a, b) => a.filter(c => b.includes(c));
  function pool(map) {
    const f = (text, t) => ({ text, cells: ALL.filter(t) });
    return [...PAIRS.map(([a, b]) => f(`${TERRAINS[a]}か${TERRAINS[b]}`, i => [TERRAINS[a], TERRAINS[b]].includes(map.terrain[i]))),
      f('塔があるマス', i => map.tower[i]), f('塔がないマス', i => !map.tower[i]), f('塔から1マス以内', i => ALL.some(j => map.tower[j] && near(i, j)))];
  }
  // 駒に合わない候補と、その理由になった駒
  const clash = (cand, marks) => marks.find(m => cand.cells.includes(m.c) !== m.yes);
  const remain = o => o.list.filter(k => !clash(k, o.marks));
  function combos(z) { // 駒で残った候補の、すべての組み合わせと、残るマス
    return z.others.reduce((rows, o) => rows.flatMap(r => remain(o).map(k => ({ pick: [...r.pick, k], cells: both(r.cells, k.cells) }))), [{ pick: [], cells: z.own.cells }]);
  }
  function attempt(level, r) {
    const L = LEVELS[level], terrain = mix([...TERRAINS, ...TERRAINS, ...TERRAINS], r), towers = mix(ALL, r).slice(0, 2 + Math.floor(r() * 3)), map = { terrain, tower: ALL.map(i => towers.includes(i)) };
    const all = pool(map), ks = mix(all.slice(0, level < 1 ? 8 : 9), r), own = ks.pop(); let at = 0; const others = [];
    if (own.cells.length < 4) return null;
    for (let i = 0; i < L.who; i++) {
      const size = L.left[i] === 3 ? 3 : L.who === 1 ? 4 : 3 + (L.left[i] === 2 ? 1 : 0), list = ks.slice(at, at + size); at += size;
      if (list.length < size) return null;
      others.push({ list, truth: list[0], marks: [] });
    }
    const target = others.reduce((a, o) => both(a, o.truth.cells), own.cells); if (target.length !== 1) return null;
    for (const [i, o] of others.entries()) {
      for (const c of mix(ALL.filter(c => c !== target[0]), r)) { // 候補を減らす駒だけ置く
        const now = remain(o).length; if (now === L.left[i]) break;
        const m = { c, yes: o.truth.cells.includes(c) }; o.marks.push(m); const n = remain(o).length; if (n === now || n < L.left[i]) o.marks.pop();
      }
      if (remain(o).length !== L.left[i]) return null;
      o.list = mix(o.list, r);
    }
    const z = { level, map, own, others, target: target[0] }, ok = combos(z).filter(x => x.cells.length === 1);
    // 正しい組み合わせは1つだけ。2マス以上残る外れも最低1つ入れる（レベル3・4）
    if (ok.length !== 1 || ok[0].cells[0] !== z.target || (level > 1 && !combos(z).some(x => x.cells.length > 1))) return null;
    return z;
  }
  function make(seed, level) { const r = makeRng(seed * 8 + level); for (let t = 0; t < 20000; t++) { const z = attempt(level, r); if (z) { z.seed = seed; return z; } } throw new Error('問題を作れませんでした'); }
  // 解き方を順番に。last だけが答えを含む
  function steps(z) {
    const names = ['赤', '青'], list = a => a.length ? a.map(cell).join('、') : 'なし', q = k => `「${k.text}」`, out = [];
    out.push({ t: '自分の条件に合うマスを出す', lines: [`あなたの条件は${q(z.own)}。合うのは ${list(z.own.cells)} の${z.own.cells.length}マスです。`], cells: z.own.cells });
    z.others.forEach((o, i) => {
      if (!o.marks.length) return;
      const lines = o.list.filter(k => clash(k, o.marks)).map(k => { const m = clash(k, o.marks); return `${cell(m.c)}が${m.yes ? '○' : '✕'}。${cell(m.c)}は${q(k)}に${m.yes ? '合わない' : '合う'}ので、${q(k)}は消えます。`; });
      out.push({ t: `${names[i]}の駒に合わない候補を消す`, lines: [...lines, `残るのは ${remain(o).map(q).join('、')} です。`], cells: z.own.cells });
    });
    const rows = combos(z), by = k => k.pick.map((x, i) => `${names[i]}${q(x)}`).join('＋');
    if (rows.length === 1) out.push({ t: '全員の条件を重ねる', lines: [`黄${q(z.own)}＋${by(rows[0])} に全部合うのは、${cell(z.target)}だけです。`], cells: [z.target], last: true });
    else out.push({ t: '組み合わせごとに、残るマスを数える', lines: [...rows.map(x => `${by(x)} → ${list(x.cells)}（${x.cells.length}マス）${x.cells.length === 1 ? ' ← 成り立つ' : ''}`), `答えは必ず1マスなので、0マスや2マス以上になる組み合わせは外れます。答えは${cell(z.target)}です。`], cells: [z.target], last: true });
    return out;
  }
  // チュートリアルの盤面（固定）。赤のB2の✕で1つ、C2の○で2つ消え、残った条件と黄の条件に合うのはC1だけになる
  function lesson() {
    const map = { terrain: ['森', '山', '森', '砂漠', '山', '海', '海', '砂漠', '山', '森', '海', '砂漠'], tower: ALL.map(i => i === 3 || i === 11) }, P = pool(map), k = t => P.find(x => x.text === t), id = n => ALL.find(i => cell(i) === n);
    return { level: -1, map, own: k('森か山'), target: id('C1'), mine: [], first: id('D1'), no: id('B2'), ask: id('C2'),
      others: [{ list: ['森か海', '塔から1マス以内', '山か砂漠', '塔があるマス'].map(k), truth: k('塔から1マス以内'), marks: [] }] };
  }
  const api = { lesson, COLS, ROWS, N, ALL, TERRAINS, LEVELS, cell, xy, near, make, steps, remain, combos, clash };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.Drill = api;
})();
