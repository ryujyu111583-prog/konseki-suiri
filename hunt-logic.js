// FÄHRTE 対戦版：地図・条件・ルール・コンピューターの思考（画面には依存しない）
(function (root) {
  'use strict';
  const COLS = 12, ROWS = 9, N = COLS * ROWS;
  const TERRAINS = ['森', '山', '海', '砂漠', '沼地'];
  const BEASTS = ['角獣', '翼獣'];
  const BUILDS = ['祠', '塔'];
  const COLORS = ['金', '緑', '紫', '黒'];
  const col = i => i % COLS, row = i => Math.floor(i / COLS);
  const cellName = i => 'ABCDEFGHIJKL'[col(i)] + (row(i) + 1);

  // 奇数列が半マス下がる六角マス
  function dist(a, b) {
    const ax = col(a), bx = col(b);
    const az = row(a) - (ax - (ax & 1)) / 2, bz = row(b) - (bx - (bx & 1)) / 2;
    const dx = ax - bx, dz = az - bz;
    return Math.max(Math.abs(dx), Math.abs(dz), Math.abs(dx + dz));
  }
  const ALL = Array.from({ length: N }, (_, i) => i);
  const NEAR = ALL.map(a => ALL.filter(b => dist(a, b) === 1));

  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pickOne = (a, rng) => a[Math.floor(rng() * a.length)];
  function shuffle(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // from から隣へ広げて size マスの塊を作る
  function blob(from, size, free, rng) {
    const got = [from];
    while (got.length < size) {
      const edge = [...new Set(got.flatMap(c => NEAR[c]))].filter(c => free(c) && !got.includes(c));
      if (!edge.length) return null;
      got.push(pickOne(edge, rng));
    }
    return got;
  }

  function makeMap(rng, advanced) {
    // 地形：種を20個まき、同時に広げる
    const terrain = Array(N).fill(null);
    shuffle(ALL, rng).slice(0, 20).forEach((c, k) => { terrain[c] = TERRAINS[k % 5]; });
    while (terrain.includes(null)) {
      const open = ALL.filter(c => terrain[c] === null && NEAR[c].some(n => terrain[n] !== null));
      const c = pickOne(open, rng);
      terrain[c] = terrain[pickOne(NEAR[c].filter(n => terrain[n] !== null), rng)];
    }
    // 縄張り：2種類を2か所ずつ。隣り合わせない
    const beast = Array(N).fill(null);
    for (const b of [0, 1, 0, 1]) {
      const free = c => beast[c] === null && NEAR[c].every(n => beast[n] === null);
      const cells = ALL.filter(free);
      const got = cells.length && blob(pickOne(cells, rng), 4 + Math.floor(rng() * 4), free, rng);
      if (!got) return null;
      got.forEach(c => { beast[c] = BEASTS[b]; });
    }
    const build = Array(N).fill(null), spots = shuffle(ALL, rng);
    for (const type of BUILDS) for (const color of COLORS.slice(0, advanced ? 4 : 3)) build[spots.pop()] = { type, color };
    return { terrain, beast, build };
  }

  function makePool(map, advanced) {
    const out = [];
    const add = (text, not, test) => {
      const set = ALL.map(test);
      out.push({ text, set });
      if (advanced) out.push({ text: not, set: set.map(v => !v), neg: true });
    };
    const within = (d, hit) => { const src = ALL.filter(hit); return c => src.some(s => dist(c, s) <= d); };
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
      const a = TERRAINS[i], b = TERRAINS[j];
      add(`${a}か${b}`, `${a}でも${b}でもない`, c => map.terrain[c] === a || map.terrain[c] === b);
    }
    const near = (what, d, hit) => add(`${what}から${d}マス以内`, `${what}から${d}マス以内ではない`, within(d, hit));
    TERRAINS.forEach(t => near(t, 1, c => map.terrain[c] === t));
    near('どちらかの縄張り', 1, c => !!map.beast[c]);
    BEASTS.forEach(b => near(b + 'の縄張り', 2, c => map.beast[c] === b));
    BUILDS.forEach(b => near(b, 2, c => !!map.build[c] && map.build[c].type === b));
    COLORS.slice(0, advanced ? 4 : 3).forEach(k => near(k + '色の建物', 3, c => !!map.build[c] && map.build[c].color === k));
    return advanced ? [...out.filter(c => !c.neg), ...out.filter(c => c.neg)] : out;
  }
  const common = (pool, ids) => ALL.filter(c => ids.every(k => pool[k].set[c]));

  function secretRng(key) { // sfc32
    let [a, b, c, d] = key.map(v => v | 0);
    const next = () => { const t = (((a + b) | 0) + d) | 0; d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0; return (t >>> 0) / 4294967296; };
    for (let i = 0; i < 20; i++) next();
    return next;
  }
  // 条件を無作為に選び、全マスを数えて「ちょうど1マス」かつ「誰の条件が欠けても1マスに決まらない」組だけ採用
  // key（32ビットの数4つ）があれば、条件は地図と無関係なその値から選ぶ。オンライン対戦で、地図から条件と答えを逆算されないため
  function makePuzzle(seed, players, advanced, key) {
    const rng = makeRng(seed * 7919 + players * 10 + (advanced ? 1 : 0)), pick = key ? secretRng(key) : rng;
    for (let m = 0; m < 500; m++) {
      const map = makeMap(rng, advanced);
      if (!map) continue;
      const pool = makePool(map, advanced), ids = pool.map((_, k) => k);
      for (let t = 0; t < 300; t++) {
        const clues = shuffle(ids, pick).slice(0, players);
        const hit = common(pool, clues);
        if (hit.length !== 1) continue;
        if (!clues.every(k => common(pool, clues.filter(x => x !== k)).length > 1)) continue;
        return { seed, players, advanced, map, pool, clues, target: hit[0] };
      }
    }
    throw new Error('問題を作れませんでした');
  }

  // ---- ルール ---- marks = [{ p, c, yes }]。○は丸、✕は四角の駒
  const fits = (z, p, c) => z.pool[z.clues[p]].set[c];
  const blocked = (marks, c) => marks.some(m => m.c === c && !m.yes);
  const has = (marks, p, c) => marks.some(m => m.p === p && m.c === c);
  const canAsk = (marks, target, c) => !blocked(marks, c) && !has(marks, target, c);
  const cubeSpots = (z, marks, p) => ALL.filter(c => !fits(z, p, c) && !blocked(marks, c) && !has(marks, p, c));
  // 質問：答えの駒を置く。戻り値 false なら質問した人も✕を1つ置く
  function ask(z, marks, target, c) {
    const yes = fits(z, target, c);
    marks.push({ p: target, c, yes });
    return yes;
  }
  // 探索：自分の○を置き、順番に答えてもらう。✕が出たら終わり
  function search(z, marks, by, c) {
    const replies = [];
    if (!has(marks, by, c)) marks.push({ p: by, c, yes: true });
    for (let i = 1; i < z.players; i++) {
      const p = (by + i) % z.players, yes = fits(z, p, c);
      if (!has(marks, p, c)) marks.push({ p, c, yes });
      replies.push({ p, yes });
      if (!yes) return { win: false, replies };
    }
    return { win: true, replies };
  }

  // ---- 推理 ---- 駒と矛盾しない条件の番号
  function candidates(z, marks, p, except) {
    const mine = marks.filter(m => m.p === p);
    return z.pool.map((_, k) => k).filter(k => k !== except && mine.every(m => z.pool[k].set[m.c] === m.yes));
  }
  // me が知り得る情報だけから、各マスが答えである見込みを出す
  function chances(z, marks, me) {
    const cands = [];
    for (let p = 0; p < z.players; p++) cands.push(p === me ? [z.clues[me]] : candidates(z, marks, p, z.clues[me]));
    const share = cands.map(list => ALL.map(c => list.filter(k => z.pool[k].set[c]).length / list.length));
    const w = ALL.map(c => blocked(marks, c) ? 0 : share.reduce((s, x) => s * x[c], 1));
    const sum = w.reduce((a, b) => a + b, 0) || 1;
    return { cands, share, prob: w.map(x => x / sum) };
  }
  const LEVELS = [{ name: 'やさしい', sure: 0.8 }, { name: 'ふつう', sure: 0.5 }, { name: 'つよい', sure: 0.3 }];

  function cpuCube(z, marks, p, level, rng) {
    const spots = cubeSpots(z, marks, p);
    if (!spots.length) return null;
    if (level === 0) return pickOne(spots, rng);
    // 自分の条件がなるべく絞られない場所
    const list = candidates(z, marks, p);
    let best = -1, out = [];
    for (const c of spots) {
      const left = list.filter(k => !z.pool[k].set[c]).length;
      if (left > best) { best = left; out = []; }
      if (left === best) out.push(c);
    }
    return pickOne(out, rng);
  }
  function cpuTurn(z, marks, me, level, rng) {
    const { share, prob } = chances(z, marks, me);
    let top = null;
    for (const c of ALL) if (prob[c] > 0 && (top === null || prob[c] > prob[top])) top = c;
    if (top !== null && prob[top] >= LEVELS[level].sure) return { type: 'search', c: top };
    let best = null;
    for (let p = 0; p < z.players; p++) {
      if (p === me) continue;
      for (const c of ALL) {
        const s = share[p][c];
        if (!canAsk(marks, p, c) || s === 0 || s === 1) continue;
        // 半々に割れる質問ほど情報が多い。つよいほど、見込みのあるマスを優先
        const info = -s * Math.log2(s) - (1 - s) * Math.log2(1 - s);
        const v = level === 0 ? rng() : info + (level === 2 ? 1.5 : 0.5) * prob[c] / prob[top] * 0.4 + rng() * 0.05;
        if (!best || v > best.v) best = { type: 'ask', p, c, v };
      }
    }
    return best || { type: 'search', c: top };
  }

  const api = { COLS, ROWS, N, ALL, NEAR, TERRAINS, BEASTS, BUILDS, COLORS, LEVELS, col, row, cellName, dist, makeRng,
    makePuzzle, makePool, common, fits, blocked, has, canAsk, cubeSpots, ask, search, candidates, chances, cpuCube, cpuTurn };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Hunt = api;
})(typeof window !== 'undefined' ? window : globalThis);
