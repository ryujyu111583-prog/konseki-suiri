// 決着後の棋譜：1手ずつ進めながら、選んだ人から見て答えの候補がどう減ったかを見せる。
// 使うのは、その人の条件と、その時点までに置かれた駒だけ。
(function () {
  const H = window.Hunt;
  // steps：記録がない対戦（古い続きなど）では、駒1つを1手とみなす
  const stepsOf = g => {
    const ok = Array.isArray(g.rec) && g.rec.length && g.rec[g.rec.length - 1].n === g.marks.length;
    return ok ? g.rec : g.marks.map((m, i) => ({ k: 'mark', p: m.p, c: m.c, n: i + 1, t: -1 }));
  };
  window.HuntReplay = function (ctx) {
    const { z, g, el, button, name, PN, PC, TC, mark, hex, land, box } = ctx, steps = stepsOf(g), V = Array.from({ length: g.players }, (_, p) => p);
    let at = 0, me = ctx.me || 0, strict = false, timer = null, job = null;
    const cache = new Map(), $id = id => document.getElementById(id);
    const see = (p, s, deep) => { // s手目までの駒で、pから見た残り
      const id = `${p}/${s}/${deep}`; if (!cache.has(id)) cache.set(id, H.insight(z, g.marks.slice(0, s ? steps[s - 1].n : 0), p, deep)); return cache.get(id);
    };
    const ox = m => `${PN[m.p]}${m.yes ? '○' : '✕'}`, cell = H.cellName;
    const marksOf = s => g.marks.slice(s > 1 ? steps[s - 2].n : 0, steps[s - 1].n);
    const title = s => {
      if (!s) return 'はじまり：駒はまだありません';
      const x = steps[s - 1], ms = marksOf(s), n = x.t < 0 ? '' : x.t < g.players * 2 ? '準備：' : `${x.t - g.players * 2 + 1}手番目：`;
      if (x.k === 'ask') return `${n}${PN[x.p]}が${PN[x.to]}に${cell(x.c)}を質問 → ${ms.map(ox).join(' ')}`;
      if (x.k === 'search') return `${n}${PN[x.p]}が${cell(x.c)}を探索 → ${s === steps.length && g.done ? '全員○（決着）' : ms.filter(m => m.p !== x.p).map(ox).join(' ')}`;
      return `${n}${PN[x.p]}が${cell(x.c)}に${ms.every(m => m.yes) ? '○' : '✕'}を置いた`;
    };
    const list = ks => ks.map(k => `「${z.pool[k].text}」`).join('、');
    const go = s => { at = Math.max(0, Math.min(steps.length, s)); draw(); };
    const stop = () => { clearInterval(timer); timer = null; };

    const views = el('div', '', 'pick2'), mode = el('div', '', 'pick2'), head = el('h3', '', 'rt'), sum = el('p', '', 'rn'), why = el('div', '', 'why'), chart = el('div', '', 'chart'), key = el('div'), map = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), bar = el('input'), nav = el('div', '', 'rnav');
    map.setAttribute('viewBox', '0 0 372 330'); map.setAttribute('role', 'img'); map.id = 'rmap'; head.setAttribute('aria-live', 'polite');
    map.innerHTML = `<g>${land}</g><g></g>`; const over = map.lastChild;
    bar.type = 'range'; bar.min = 0; bar.max = steps.length; bar.id = 'rbar'; bar.setAttribute('aria-label', '手を選ぶ'); bar.oninput = () => { stop(); go(+bar.value); };
    const mv = (t, label, f, id) => { const b = button(t, f, '', false, id); b.setAttribute('aria-label', label); return b; };
    const play = mv('自動で進める', '自動で進める', () => { if (timer) stop(); else { if (at >= steps.length) at = 0; timer = setInterval(() => { if (!box.isConnected || !box.closest('dialog').open || at >= steps.length) { stop(); draw(); } else go(at + 1); }, 1800); } draw(); }, 'rplay');
    nav.append(mv('⏮', '最初へ', () => { stop(); go(0); }, 'rfirst'), mv('◀', '1手戻る', () => { stop(); go(at - 1); }, 'rprev'), mv('▶', '1手進む', () => { stop(); go(at + 1); }, 'rnext'), mv('⏭', '最後へ', () => { stop(); go(steps.length); }, 'rlast'), play);

    function drawMap(now, was) {
      let s = '';
      const gone = strict && !now.rough ? 'と、「答えは1マスだけ」の決まり' : '';
      for (const c of H.ALL) if (!now.cells[c]) s += was && was.cells[c] ? `<polygon points="${hex(c, 20)}" fill="#ff7a1a" opacity=".72"/><path d="M${ctx.cx(c) - 7} ${ctx.cy(c) + 9}l14-14" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>` : `<polygon points="${hex(c, 20)}" fill="#16352b" opacity=".74"/>`;
      const from = at > 1 ? steps[at - 2].n : 0;
      g.marks.slice(0, at ? steps[at - 1].n : 0).forEach((m, i) => { s += mark(m, i >= from); });
      if (at) s += `<polygon points="${hex(steps[at - 1].c, 18.5)}" fill="none" stroke="#fff" stroke-width="6"/><polygon points="${hex(steps[at - 1].c, 18.5)}" fill="none" stroke="#ff1fb4" stroke-width="3"/>`;
      over.innerHTML = s; map.setAttribute('aria-label', `${PN[me]}から見た候補は${now.n}マス。${PN[me]}の条件と駒${gone}で絞ったもの`);
    }
    function drawWhy(now, was) {
      why.replaceChildren();
      const row = (t, cls) => why.append(el('p', t, cls));
      if (at) {
        const x = steps[at - 1], ms = marksOf(at);
        for (const p of V) if (p !== me) {
          const cut = was.left[p].filter(k => !now.left[p].includes(k)), mine = ms.filter(m => m.p === p);
          if (!cut.length) { if (mine.length) row(`${PN[p]}の駒が増えましたが、${PN[me]}から見て消える条件はありません。`); continue; }
          const direct = cut.filter(k => mine.some(m => z.pool[k].set[m.c] !== m.yes)), rule = cut.filter(k => !direct.includes(k));
          if (direct.length) row(`${PN[p]}は${mine.map(m => `${cell(m.c)}が${m.yes ? '○' : '✕'}`).join('、')}。だから${PN[p]}の条件は ${list(direct)} ではない。`);
          if (rule.length) row(was.rough ? `ここから決まりも使えるようになり、${PN[p]}の条件は${rule.length}個減って残り${now.left[p].length}個。` : `1マスに決まる組み合わせがなくなったので、${PN[p]}の条件は ${list(rule)} でもない。`);
        }
        if (!ms.length) row('全員の○がもうそろっていたマスなので、新しい駒はありません。');
        else if (ms.every(m => m.p === me)) row(`${PN[me]}自身の駒なので、${PN[me]}から見た候補は変わりません。ほかの人には手がかりになります。`);
        if (x.p === me && (x.k === 'ask' || x.k === 'search')) {
          const id = 'best' + at; if (!cache.has(id)) cache.set(id, H.cpuTurn(z, g.marks.slice(0, at > 1 ? steps[at - 2].n : 0), me, H.LEVELS.length - 1, H.makeRng(1)));
          const b = cache.get(id), same = b && b.type === x.k && b.c === x.c && (b.type === 'search' || b.p === x.to);
          if (b) row(same ? 'この手は、たつじんの選ぶ手と同じです。' : `たつじんなら：${b.type === 'ask' ? `${PN[b.p]}に${cell(b.c)}を質問` : `${cell(b.c)}を探索`}`, 'tip');
        }
      } else row(`${PN[me]}の条件「${z.pool[z.clues[me]].text}」に合うマスだけが、最初の候補です。`);
      const ul = el('ul'); V.filter(p => p !== me).forEach(p => { const l = now.left[p], ok = l.length === 1 ? 'に決定' : ''; ul.append(el('li', `${PN[p]}の条件：残り${l.length}個${l.length <= 5 ? ' ' + list(l) + ok : ''}`)); }); why.append(ul);
    }
    function drawChart() { // 全員の候補マスの減り方。下へ行くほど絞れている（目盛りは対数）
      clearTimeout(job); const W = Math.max(280, chart.clientWidth || 320), T = 150, L = 30, x = s => L + (W - L - 10) * s / steps.length, y = n => 10 + (T - 32) * (1 - Math.log(Math.max(1, n)) / Math.log(108));
      let s = ''; [108, 30, 10, 3, 1].forEach(n => { s += `<path d="M${L} ${y(n)}H${W - 10}" stroke="var(--line)" stroke-width="1" opacity=".6"/><text x="${L - 5}" y="${y(n) + 4}" text-anchor="end" font-size="12" fill="var(--sub)">${n}</text>`; });
      s += `<path d="M${x(at)} 6V${T - 18}" stroke="var(--acc)" stroke-width="2"/><text x="${L}" y="${T - 2}" font-size="12" fill="var(--sub)">はじまり</text><text x="${W - 10}" y="${T - 2}" text-anchor="end" font-size="12" fill="var(--sub)">決着</text>`;
      let all = true; const order = V.filter(p => p !== me).concat(me);
      for (const p of order) {
        let d = '', full = true; for (let i = 0; i <= steps.length; i++) { const v = cache.get(`${p}/${i}/${strict}`); if (!v) { full = all = false; break; } d += i ? `H${x(i)}V${y(v.n)}` : `M${x(0)} ${y(v.n)}`; }
        if (d) s += `<path d="${d}" fill="none" stroke="#16352b" stroke-width="${p === me ? 7 : 4.5}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${PC[p]}" stroke-width="${p === me ? 4.5 : 2.5}" stroke-linejoin="round"/>`;
      }
      chart.innerHTML = `<svg viewBox="0 0 ${W} ${T}" width="${W}" height="${T}" role="img" aria-label="手ごとの候補マスの数">${s}</svg>`;
      chart.onclick = e => { const r = chart.firstChild.getBoundingClientRect(); stop(); go(Math.round(((e.clientX - r.left) / r.width * W - L) / (W - L - 10) * steps.length)); };
      key.replaceChildren();
      if (!all) { key.append(el('p', '全員分を計算しています…', 'sm')); job = setTimeout(fill, 0); return; }
      // 各視点のまとめ
      const ul = el('ul', '', 'sumup'); V.forEach(p => {
        const ns = Array.from({ length: steps.length + 1 }, (_, i) => see(p, i, strict).n); let best = 1; for (let i = 2; i < ns.length; i++) if (!see(p, i - 1, strict).rough && ns[i - 1] / ns[i] > ns[best - 1] / ns[best]) best = i;
        const one = ns.indexOf(1), li = el('li'), dot = el('i'), t = el('div'); dot.style.background = PC[p];
        t.append(el('b', `${name(p)}`), el('p', `条件「${z.pool[z.clues[p]].text}」／候補 ${ns[0]} → ${ns[ns.length - 1]}マス`, 'sm'));
        if (ns[best] < ns[best - 1] && !see(p, best - 1, strict).rough) t.append(button(`一番絞れた手：${ns[best - 1]} → ${ns[best]}マス`, () => { me = p; stop(); go(best); top(); }, '', false, 'rb' + p));
        t.append(one >= 0 ? button(one === steps.length ? '最後の手で1マスに決まった' : `決着の${steps.length - one}手前に、1マスに決まっていた`, () => { me = p; stop(); go(one); top(); }, '', false, 'ro' + p) : el('p', '最後まで1マスには決まっていませんでした。', 'sm'));
        li.append(dot, t); ul.append(li);
      }); key.append(ul);
    }
    const top = () => head.scrollIntoView({ block: 'start' });
    function fill() { // 画面を止めないよう、少しずつ計算する
      if (!box.isConnected || !box.closest('dialog').open) return;
      const end = performance.now() + 24;
      for (const p of V) for (let i = 0; i <= steps.length; i++) if (!cache.has(`${p}/${i}/${strict}`)) { see(p, i, strict); if (performance.now() > end) { job = setTimeout(fill, 0); return; } }
      drawChart();
    }
    function draw() {
      const a = document.activeElement, back = a && box.contains(a) ? a.id : '';
      const now = see(me, at, strict), was = at ? see(me, at - 1, strict) : null, other = see(me, at, !strict);
      views.replaceChildren(...V.map(p => { const b = button('', () => { me = p; draw(); }, '', false, 'rv' + p), i = el('i'); i.style.background = PC[p]; b.append(i, `${name(p)}から`); b.setAttribute('aria-pressed', p === me); return b; }));
      mode.replaceChildren(...[[false, '駒だけで考える'], [true, '「答えは1つ」も使う']].map(([v, t]) => { const b = button(t, () => { strict = v; draw(); }, '', false, 'rm' + (v ? 1 : 0)); b.setAttribute('aria-pressed', v === strict); return b; }));
      head.textContent = title(at); bar.value = at; bar.setAttribute('aria-valuetext', title(at)); play.textContent = timer ? '止める' : '自動で進める';
      for (const [id, off] of [['rfirst', !at], ['rprev', !at], ['rnext', at === steps.length], ['rlast', at === steps.length]]) nav.querySelector('#' + id).disabled = off;
      sum.replaceChildren(`${PN[me]}から見た答えの候補：`, el('strong', was && was.n !== now.n ? `${was.n} → ${now.n}マス` : `${now.n}マス`), el('span', strict && now.rough ? '（組み合わせが多すぎるので、まだ駒だけで計算）' : strict ? `（駒だけなら${other.n}マス）` : `（「答えは1つ」も使うと${other.n}マス）`, 'sm'));
      drawMap(now, was); drawWhy(now, was); drawChart();
      if (back && document.activeElement !== a && $id(back)) $id(back).focus({ preventScroll: true });
    }
    const left = el('div'), right = el('div'), grid = el('div', '', 'rgrid'), lg = el('p', '明るいマス＝まだ候補、オレンジ＝この手で消えたマス、暗いマス＝前に消えたマス。', 'sm');
    left.append(map, lg); right.append(nav, bar, why); grid.append(left, right);
    box.replaceChildren(el('p', '誰の目線で見る？', 'sm'), views, mode, head, sum, grid, el('h3', '全員の絞り方のまとめ'), el('p', '線が下がるほど、答えの候補が減っています。押すとその手へ移ります。', 'sm'), chart, key);
    box.onkeydown = e => { if (e.target === bar) return; const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); stop(); go(at + d); } };
    return { start: draw, stop };
  };
})();
