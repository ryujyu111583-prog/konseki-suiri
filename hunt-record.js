// 記録（図鑑・見つけた回数・手の質・対戦の結果）を、別の端末と合わせるための計算。画面と保存は hunt.html 側。
// 記録のまとまり R = { dev, book:[id], rec:{id:{n,first}}, tally:{端末:{id:n}}, grow:[{id,s,t}], hist:[対戦] }
// 同じリンクを何度開いても増えすぎないよう、対戦は番号で、見つけた回数は端末ごとの数で合わせる。
(function () {
  const MAX = 300, GROW = 30, DEVS = 20, SIZE = 400000;
  const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  const isDev = v => typeof v === 'string' && /^[a-z0-9]{10}$/.test(v);
  const isGame = v => typeof v === 'string' && /^\d{1,7}\/[3-5]\/[01]\/\d{1,3}\/\d{1,4}$/.test(v);
  const day = v => { const m = typeof v === 'string' && /^(\d{4})年(\d{1,2})月(\d{1,2})日$/.exec(v); return m ? m[1] * 10000 + m[2] * 100 + +m[3] : 0; };
  const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  // 対戦1回：id=対戦の番号（seed/人数/上級/駒の数/手番）、t=終わった時刻（分）、w=1勝ち 0負け 2交代で対戦、o=0ひとり 1オンライン 2交代、l=強さ、m=モンスター、c=マス、s=手の質
  const game = v => v && isGame(v.id) && int(v.t, 1, 1e8) && int(v.w, 0, 2) && int(v.o, 0, 2) && int(v.l, 0, 4) && int(v.c, 0, 107) && typeof v.m === 'string' ? { id: v.id, t: v.t, w: v.w, o: v.o, l: v.l, m: v.m, c: v.c, s: int(v.s, 0, 100) ? v.s : null } : null;
  const grade = v => v && isGame(v.id) && int(v.s, 0, 100) ? { id: v.id, s: v.s, t: int(v.t, 1, 1e8) ? v.t : 0 } : null;
  const counts = (v, ids) => { const o = {}; for (const k of ids) if (int(obj(v)[k], 1, 1e5)) o[k] = v[k]; return o; };
  // 受け取ったものも保存してあったものも、知っている形だけを通す
  function clean(r, ids) {
    r = obj(r); const known = m => ids.includes(m), rec = {}, tally = {};
    for (const k of ids) { const x = obj(obj(r.rec)[k]); if (int(x.n, 0, 1e5)) rec[k] = { n: x.n, ...(day(x.first) ? { first: x.first } : {}) }; }
    for (const d of Object.keys(obj(r.tally)).filter(isDev).slice(0, DEVS)) tally[d] = counts(r.tally[d], ids);
    return { dev: isDev(r.dev) ? r.dev : '', book: ids.filter(k => Array.isArray(r.book) && r.book.includes(k)), rec, tally,
      grow: (Array.isArray(r.grow) ? r.grow : []).slice(-GROW).map(grade).filter(Boolean), hist: (Array.isArray(r.hist) ? r.hist : []).slice(0, MAX).map(game).filter(v => v && known(v.m)) };
  }
  const byTime = (a, b) => b.t - a.t || (a.id < b.id ? -1 : 1);
  function addGame(hist, v) { const was = hist.find(x => x.id === v.id); return was ? hist.map(x => x === was && x.s === null ? { ...x, s: v.s } : x) : [...hist, v].sort(byTime).slice(0, MAX); }
  // mine＝この端末の記録、got＝届いた記録。どちらも clean 済み
  function merge(mine, got, ids) {
    const rec = {}, tally = {}, all = { ...got.tally }, own = {};
    for (const k of ids) { if (got.rec[k]) own[k] = got.rec[k].n; else if (got.book.includes(k)) own[k] = 1; }
    if (got.dev) { const old = all[got.dev] || {}; all[got.dev] = {}; for (const k of ids) { const n = Math.max(own[k] || 0, old[k] || 0); if (n) all[got.dev][k] = n; } }
    for (const d of [...new Set([...Object.keys(mine.tally), ...Object.keys(all)])].slice(0, DEVS)) {
      if (d === mine.dev) continue; // 自分の分は、この端末の数が正しい
      tally[d] = {}; for (const k of ids) { const n = Math.max((mine.tally[d] || {})[k] || 0, (all[d] || {})[k] || 0); if (n) tally[d][k] = n; }
    }
    for (const k of ids) {
      const a = mine.rec[k] || (mine.book.includes(k) ? { n: 1 } : null), f = [a && a.first, got.rec[k] && got.rec[k].first, got.first && got.first[k]].filter(day).sort((x, y) => day(x) - day(y))[0];
      if (a || f || got.book.includes(k)) rec[k] = { n: a ? a.n : 0, ...(f ? { first: f } : {}) };
    }
    const grow = [...mine.grow]; for (const v of got.grow) if (!grow.some(x => x.id === v.id)) grow.push(v);
    const hist = got.hist.reduce(addGame, mine.hist);
    return { dev: mine.dev, book: ids.filter(k => mine.book.includes(k) || got.book.includes(k)), rec, tally, grow: grow.sort((a, b) => a.t - b.t).slice(-GROW), hist };
  }
  const total = (r, k) => (r.rec[k] ? r.rec[k].n : r.book.includes(k) ? 1 : 0) + Object.values(r.tally).reduce((a, t) => a + (t[k] || 0), 0);

  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 4096) s += String.fromCharCode(...u.subarray(i, i + 4096)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function pipe(u, stream) { // 大きくふくらむ偽物に備え、上限を超えたら止める
    const w = stream.writable.getWriter(), rd = stream.readable.getReader(), out = []; let n = 0; w.write(u).catch(() => {}); w.close().catch(() => {});
    for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > SIZE) { rd.cancel().catch(() => {}); throw new Error('大きすぎます'); } out.push(value); }
    const all = new Uint8Array(n); let at = 0; for (const c of out) { all.set(c, at); at += c.length; } return all;
  }
  // リンクに入れる文字にする。先頭の1文字は、z＝縮めてある、p＝そのまま（縮める機能がないブラウザ）
  async function encode(r) {
    const first = {}; for (const k in r.rec) if (r.rec[k].first) first[k] = r.rec[k].first;
    const own = {}; for (const k in r.rec) own[k] = r.rec[k].n; // 0 は「別の端末で見つけた」
    const u = new TextEncoder().encode(JSON.stringify([1, r.dev, r.book, own, first, r.tally, r.grow.map(v => [v.id, v.s, v.t]), r.hist.map(v => [v.id, v.t, v.w, v.o, v.l, v.m, v.c, v.s])]));
    return typeof CompressionStream === 'function' ? 'z' + b64(await pipe(u, new CompressionStream('gzip'))) : 'p' + b64(u);
  }
  // リンク全体でも、#rec= の後ろだけでも読む。読めなければ null
  async function decode(text, ids) {
    try {
      const s = String(text).trim().replace(/^[\s\S]*#rec=/, '').split(/\s/)[0]; if (!/^[zp][\w-]{20,60000}$/.test(s)) return null;
      let u = un64(s.slice(1)); if (s[0] === 'z') u = await pipe(u, new DecompressionStream('gzip'));
      const a = JSON.parse(new TextDecoder().decode(u)); if (!Array.isArray(a) || a[0] !== 1 || !isDev(a[1])) return null;
      const rec = {}; for (const k of ids) if (Number.isInteger(obj(a[3])[k])) rec[k] = { n: a[3][k], first: obj(a[4])[k] };
      const r = clean({ dev: a[1], book: a[2], rec, tally: a[5], grow: (Array.isArray(a[6]) ? a[6] : []).map(v => Array.isArray(v) ? { id: v[0], s: v[1], t: v[2] } : null), hist: (Array.isArray(a[7]) ? a[7] : []).map(v => Array.isArray(v) ? { id: v[0], t: v[1], w: v[2], o: v[3], l: v[4], m: v[5], c: v[6], s: v[7] } : null) }, ids);
      r.first = {}; for (const k of ids) if (day(obj(a[4])[k])) r.first[k] = a[4][k]; return r;
    } catch (e) { return null; }
  }
  const api = { clean, merge, total, addGame, encode, decode, MAX };
  if (typeof module !== 'undefined') module.exports = api; else window.HuntRecord = api;
})();
