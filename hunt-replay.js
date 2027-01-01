// 決着後の振り返り。「講評」＝自分の手の採点と直し方、「考え直す」＝同じ場面をもう一度考える、「1手ずつ」＝棋譜。
// 棋譜は、1手ずつ進めながら、選んだ人から見て答えの候補がどう減ったかを見せる。
// 使うのは、その人の条件と、その時点までに置かれた駒だけ。
(function () {
  const H = window.Hunt;
  // steps：記録がない対戦（古い続きなど）では、駒1つを1手とみなす
  const stepsOf = g => {
    const ok = Array.isArray(g.rec) && g.rec.length && g.rec[g.rec.length - 1].n === g.marks.length;
    return ok ? g.rec : g.marks.map((m, i) => ({ k: 'mark', p: m.p, c: m.c, n: i + 1, t: -1 }));
  };
  const before = (g, steps, s) => g.marks.slice(0, s > 1 ? steps[s - 2].n : 0);
  const isMove = x => x.k === 'ask' || x.k === 'search', moveOf = x => x.k === 'ask' ? { type: 'ask', p: x.to, c: x.c } : { type: 'search', c: x.c };
  // p の全部の手を採点する。画面を止めないよう1手ずつ計算し、終わったら done([{ s, x, j, r }])
  const judgeOf = (z, g, steps, p, s) => { const j = H.judge(z, before(g, steps, s), p); return j && { s, x: steps[s - 1], j, r: j.rate(moveOf(steps[s - 1])) }; };
  const points = list => list.length ? Math.round(list.reduce((n, v) => n + v.r.pts, 0) / list.length) : null;
  window.HuntReview = { points, run(z, g, p, done) {
    const steps = stepsOf(g), todo = steps.map((x, i) => i + 1).filter(s => steps[s - 1].p === p && isMove(steps[s - 1])), out = []; let off = false;
    (function next() { if (off) return; if (!todo.length) { done(out); return; } const v = judgeOf(z, g, steps, p, todo.shift()); if (v) out.push(v); setTimeout(next, 0); })();
    return () => { off = true; };
  } };
  const GRADE = [[85, '◎', 'とても良い', 'g3'], [60, '○', '良い', 'g2'], [30, '△', 'もったいない', 'g1'], [-1, '✕', '直したい', 'g0']], grade = n => GRADE.find(x => n >= x[0]);

  window.HuntReplay = function (ctx) {
    const { z, g, el, button, name, PN, PC, TC, mark, hex, land, box } = ctx, steps = stepsOf(g), V = Array.from({ length: g.players }, (_, p) => p);
    let at = 0, me = ctx.me || 0, strict = false, timer = null, job = null, tab = 'talk', work = null;
    const talks = new Map(); // 人ごとの採点結果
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
      map.onclick = null; map.removeAttribute('tabindex'); map.style.cursor = '';
      let s = '';
      const gone = strict && !now.rough ? 'と、「答えは1マスだけ」の決まり' : '';
      for (const c of H.ALL) if (!now.cells[c]) s += was && was.cells[c] ? `<polygon points="${hex(c, 20)}" fill="#ff7a1a" opacity=".72"/><path d="M${ctx.cx(c) - 7} ${ctx.cy(c) + 9}l14-14" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>` : `<polygon points="${hex(c, 20)}" fill="#16352b" opacity=".74"/>`;
      const from = at > 1 ? steps[at - 2].n : 0;
      g.marks.slice(0, at ? steps[at - 1].n : 0).forEach((m, i, all) => { s += mark(m, i >= from, all); });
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
          const v = judged(at);
          if (v) { const k = grade(v.r.pts), b = v.j.best, same = b.type === x.k && b.c === x.c && (b.type === 'search' || b.p === x.to); row(`${k[1]} ${v.r.pts}点。${reason(v)}`, 'tip'); if (!same) row(`おすすめ：${say(b)}`, 'tip'); }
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
    // ---- 講評 ----
    const say = m => m.type === 'ask' ? `${PN[m.p]}に${cell(m.c)}を質問` : `${cell(m.c)}を探索`, pct = v => v > 0.995 && v < 1 ? '99%' : v && v < 0.005 ? '1%未満' : Math.round(v * 100) + '%';
    const judged = s => { const id = `j${s}`; if (!cache.has(id)) { const x = steps[s - 1]; cache.set(id, judgeOf(z, g, steps, x.p, s)); } return cache.get(id); };
    const effect = (v, r) => r.kind === 'win' || v.j.sure ? '' : r.p !== undefined ? `当たる見込みは${pct(r.p)}` : r.yesN ? `○なら約${r.yesN}マス、✕なら約${r.noN}マスに減る` : '';
    const reason = (v, r = v.r) => {
      const who = m => r.p !== undefined ? '' : PN[m.p];
      if (r.kind === 'win') return '1マスに決まった場面で、きちんと探索できました。';
      if (r.kind === 'miss') { const a = H.insight(z, before(g, steps, v.s), v.x.p, false); return `この時点で、答えはもう${cell(v.j.top)}の1マスに決まっていました${a.n === 1 ? '（駒だけで分かります）' : '（「答えは1つ」の決まりも使うと分かります）'}。`; }
      if (r.kind === 'dead') return 'このマスは、もう答えではないと分かっていました。';
      if (r.kind === 'known') return `聞く前から、答えは${r.yes ? '○' : '✕'}と決まっていました。新しい手がかりは増えません。`;
      if (r.kind === 'skew') return `聞く前から、ほぼ${r.yes > 0.5 ? '○' : '✕'}と読めるマスでした（${r.yes > 0.5 ? '○' : '✕'}の見込み${pct(Math.max(r.yes, 1 - r.yes))}）。答えが偏っているほど、手がかりは少なくなります。`;
      if (r.kind === 'weak') return `○も✕もあり得る質問ですが、答えのマスはあまり減りません（${effect(v, r)}）。`;
      if (r.kind === 'good') return `○の見込みは${pct(r.yes)}。どちらの答えでも、候補がよく減る質問です（${effect(v, r)}）。`;
      return r.kind === 'shot' ? `良い探索です。当たる見込みは${pct(r.p)}で、外れても手がかりが増えます。` : `探索には早い場面でした。当たる見込みは${pct(r.p)}です。`;
    };
    const AIM = {
      miss: ['決まっているのに、質問した', '質問する前に「全員の残り条件に合うマスは、もう1つだけではないか」を確かめる。'],
      known: ['答えの分かっている質問', '質問する前に、相手の残り条件を見る。全部が○、または全部が✕になるマスは聞かない。'],
      skew: ['答えが偏った質問', '相手の残り条件のうち、半分くらいが当てはまるマスを探して聞く。'],
      weak: ['答えのマスが減りにくい質問', '自分の条件に合うマスの中から選ぶ。自分の候補を大きく2つに分けるマスが良い。'],
      long: ['早すぎた探索', '見込みが3割くらいになるまでは、探索より質問で候補を減らす。'],
      dead: ['答えではないマスの探索', '探索する前に、相手ごとに「このマスが○になる条件が残っているか」を確かめる。'] };
    const talk = el('div', '', 'talk'), quiz = el('div', '', 'quiz'), walk = el('div'), tabs = el('div', '', 'rtabs'); tabs.setAttribute('role', 'group');
    const sec = (t, ...xs) => { const d = el('section'); d.append(el('h3', t), ...xs); return d; };
    const jump = s => button('この場面を見る', () => { at = s; tab = 'walk'; stop(); draw(); tabs.scrollIntoView({ block: 'start' }); }, '', false, 'see' + s);
    const again = s => button('考え直す', () => { tab = 'quiz'; open(s); draw(); tabs.scrollIntoView({ block: 'start' }); }, 'main', false, 'try' + s);
    function drawTalk() {
      const list = talks.get(me); talk.replaceChildren();
      if (!list) { talk.append(el('p', '手を採点しています…')); return; }
      if (!list.length) { talk.append(el('p', `${name(me)}は、質問や探索をする前に決着しました。採点する手はありません。`)); return; }
      const n = points(list), k = grade(n), big = el('div', '', 'score'), t = el('div');
      const num = el('strong', String(n)); num.append(el('small', '点')); num.className = k[3];
      t.append(el('b', `${name(me)}の手の質`), el('p', 'その場面で分かることだけを使い、一番良い手を100点として比べました。当たり外れの運は入れていません。', 'sm')); big.append(num, t); talk.append(big);
      const chips = el('div', '', 'chips'); list.forEach((v, i) => { const q = grade(v.r.pts), b = button('', () => { at = v.s; tab = 'walk'; stop(); draw(); }, 'chip ' + q[3], false, 'chip' + v.s); b.append(el('span', `${i + 1}手目`), el('b', q[1]), el('span', `${v.r.pts}点`)); b.setAttribute('aria-label', `自分の${i + 1}手目 ${say(moveOf(v.x))} ${q[2]} ${v.r.pts}点`); chips.append(b); }); talk.append(chips);
      const card = (v, good) => { const q = grade(v.r.pts), c = el('div', '', 'card ' + q[3]), b = v.j.best, br = v.j.rate(b), i = list.indexOf(v) + 1; c.append(el('b', `${q[1]} ${i}手目：${say(moveOf(v.x))}`), el('p', reason(v)));
        if (!good) { const e = effect(v, br); const d = el('details'); d.append(el('summary', 'おすすめの手を見る'), el('p', `${say(b)}${v.j.sure ? '（ここに決まっている）' : e ? `（${e}）` : ''}`)); c.append(d); }
        const w = el('div', '', 'row'); if (!good) w.append(again(v.s)); w.append(jump(v.s)); c.append(w); return c; };
      const bad = list.filter(v => v.r.pts < 60).sort((a, b) => a.r.pts - b.r.pts).slice(0, 3), good = list.filter(v => v.r.pts >= 60).sort((a, b) => b.r.pts - a.r.pts || (b.r.kind === 'good') - (a.r.kind === 'good'))[0];
      talk.append(sec('見直したい場面', ...(bad.length ? bad.map(v => card(v)) : [el('p', '大きく損をした手はありません。')]))); if (good) talk.append(sec('一番良かった手', card(good, true)));
      // くせと次の目標
      const kinds = Object.keys(AIM).map(key => [key, list.filter(v => v.r.pts < 60 && v.r.kind === key)]).filter(x => x[1].length).sort((a, b) => b[1].reduce((s, v) => s + 100 - v.r.pts, 0) - a[1].reduce((s, v) => s + 100 - v.r.pts, 0));
      const ul = el('ul'); kinds.forEach(([key, l]) => ul.append(el('li', `${AIM[key][0]}：${l.length}回`)));
      const aim = el('p', kinds.length ? AIM[kinds[0][0]][1] : 'この考え方を続ける。余裕があれば、強いコンピューターや上級の条件に挑戦する。', 'aim'); talk.append(sec('次の対戦で意識すること', aim, ...(kinds.length ? [ul] : [])));
      const memo = ctx.g.notes && ctx.g.notes[me], own = [];
      if (memo && V.some(p => p !== me && (memo[p] || []).length)) { // 最後の手の前までの駒と、手で付けたメモを比べる
        const m0 = before(g, steps, steps.length), l2 = el('ul');
        V.filter(p => p !== me).forEach(p => { const real = H.candidates(z, m0, p, z.clues[me]), gone = memo[p] || [], miss = z.pool.map((_, i) => i).filter(i => i !== z.clues[me] && !real.includes(i) && !gone.includes(i)), over = gone.filter(i => real.includes(i));
          l2.append(el('li', !miss.length && !over.length ? `${PN[p]}：全部正しく外せていました。` : `${PN[p]}：${[over.length ? `まだ可能性があるのに外した ${list5(over)}` : '', miss.length ? `外し忘れ ${miss.length}個${miss.length <= 4 ? '（' + list5(miss) + '）' : ''}` : ''].filter(Boolean).join('／')}`)); });
        own.push(sec('推理メモの答え合わせ', el('p', '決着する手の直前の駒と比べました。', 'sm'), l2));
      }
      talk.append(...own);
      // 自分の条件の隠し方
      const cubes = steps.map((x, i) => [x, i + 1]).filter(([x]) => x.k === 'cube' && x.p === me).map(([x, s]) => { const m = before(g, steps, s), c0 = H.candidates(z, m, me), keep = c => c0.filter(q => !z.pool[q].set[c]).length; return [s, keep(x.c), Math.max(...H.cubeSpots(z, m, me).map(keep))]; }), loose = cubes.filter(([, a, b]) => a < b * 0.8), end = H.candidates(z, before(g, steps, steps.length), me).length;
      talk.append(sec('自分の条件の隠し方', el('p', `決着する手の直前に、${PN[me]}の条件は駒だけで${end}個まで絞られていました（全部で${z.pool.length}個）。`), el('p', !cubes.length ? '✕を置く場面はありませんでした。' : loose.length ? `✕を置いた${cubes.length}回のうち${loose.length}回は、もっと隠せるマスがありました。ほかの条件でも✕になるマスに置くと、ばれにくくなります。` : `✕を置いた${cubes.length}回は、どれもうまく隠せていました。`)));
      const all = el('ul', '', 'rank'); V.forEach(p => { const l = talks.get(p), v = l && points(l), li = el('li'), i = el('i'), bar = el('span', '', 'rb'), f = el('b'); i.style.background = PC[p]; f.style.width = (v || 0) + '%'; bar.append(f); li.append(i, el('span', name(p)), bar, el('span', !l ? '計算中' : v === null ? 'なし' : v + '点')); all.append(li); }); talk.append(sec('みんなの手の質', all));
      const old = ctx.growth ? ctx.growth() : []; if (old.length > 1 && me === ctx.me) talk.append(sec('これまでの手の質', growth(old), el('p', `最近${Math.min(5, old.length)}回の平均 ${avg(old.slice(-5))}点${old.length > 5 ? `、その前まで ${avg(old.slice(0, -5))}点` : ''}。この端末だけに、30回分まで残ります。`, 'sm')));
    }
    const list5 = ks => ks.slice(0, 4).map(k => `「${z.pool[k].text}」`).join('、') + (ks.length > 4 ? `ほか${ks.length - 4}個` : ''), avg = a => Math.round(a.reduce((n, v) => n + v.s, 0) / a.length);
    function growth(a) {
      const W = 320, T = 110, x = i => 30 + (W - 44) * (a.length > 1 ? i / (a.length - 1) : 0), y = v => 8 + (T - 20) * (1 - v / 100), d = el('div', '', 'chart2');
      d.innerHTML = `<svg viewBox="0 0 ${W} ${T}" role="img" aria-label="これまでの手の質。最新は${Number(a[a.length - 1].s)}点">${[0, 50, 100].map(v => `<path d="M30 ${y(v)}H${W - 14}" stroke="var(--line)"/><text x="25" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--sub)">${v}</text>`).join('')}<polyline points="${a.map((v, i) => `${x(i).toFixed(1)},${y(Number(v.s)).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/>${a.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(Number(v.s)).toFixed(1)}" r="${i === a.length - 1 ? 5 : 3}" fill="var(--ink)"/>`).join('')}</svg>`; return d;
    }

    // ---- 考え直す ---- 実際の手とおすすめは、答えるまで出さない
    let q = null; const open = s => { q = { s, sel: null, tries: [], hint: false, show: false }; };
    function drawQuiz() {
      const list = talks.get(me); quiz.replaceChildren(); map.onclick = null;
      if (!list || !list.length) { quiz.append(el('p', list ? '考え直す場面がありません。' : '準備しています…')); return; }
      if (!q || !list.some(v => v.s === q.s)) open(list.slice().sort((a, b) => a.r.pts - b.r.pts)[0].s);
      const v = list.find(x => x.s === q.s), i = list.indexOf(v), m0 = before(g, steps, q.s), seen = H.insight(z, m0, me, false), pick = el('div', '', 'pick2');
      list.forEach((x, n) => { const b = button(`${n + 1}手目${x.r.pts < 60 ? ' ＊' : ''}`, () => { open(x.s); draw(); }, '', false, 'q' + x.s); b.setAttribute('aria-pressed', x === v); if (x.r.pts < 60) b.setAttribute('aria-label', `${n + 1}手目 見直したい場面`); pick.append(b); });
      const ask = el('div', '', 'qa'), lead = el('p', `${name(me)}の${i + 1}手目の直前です。条件は「${z.pool[z.clues[me]].text}」。地図のマスを選んで、あなたならどうするか決めてください。`);
      const acts = el('div', '', 'row'), go2 = m => { const r0 = v.j.rate(m); q.tries.push([m, r0]); q.show = q.show || r0.pts >= 85; draw(); $id('qres').scrollIntoView({ block: 'nearest' }); };
      if (q.sel !== null) { ask.append(el('p', `選んだマス：${cell(q.sel)}（${z.map.terrain[q.sel]}）`, 'sel')); V.filter(p => p !== me).forEach(p => acts.append(button(`${PN[p]}に質問`, () => go2({ type: 'ask', p, c: q.sel }), '', !H.canAsk(m0, p, q.sel), 'qask' + p))); acts.append(button('探索', () => go2({ type: 'search', c: q.sel }), 'main', H.blocked(m0, q.sel) || !H.fits(z, me, q.sel), 'qsearch')); } else ask.append(el('p', 'まだマスを選んでいません。', 'sm'));
      const hint = button(q.hint ? 'ヒントを隠す' : 'ヒント：残りの条件', () => { q.hint = !q.hint; draw(); }, '', false, 'qhint'); hint.setAttribute('aria-pressed', q.hint);
      const res = el('div', '', 'qres'); res.id = 'qres'; res.setAttribute('role', 'status');
      q.tries.slice().reverse().slice(0, 3).forEach(([m, x], n) => { const k = grade(x.pts), c = el('div', '', 'card ' + k[3]); c.append(el('b', `${k[1]} ${x.pts}点：${say(m)}`)); if (!n) c.append(el('p', reason({ ...v, s: q.s }, x))); res.append(c); });
      if (q.tries.length && !q.show) res.append(el('p', '別の手も試せます。', 'sm'), button('答えを見る', () => { q.show = true; draw(); }, '', false, 'qshow'));
      if (q.show) { const br = v.j.rate(v.j.best), e = effect(v, br), c = el('div', '', 'card'), o = q.tries.length ? Math.max(...q.tries.map(t => t[1].pts)) - v.r.pts : 0; c.append(el('p', `おすすめ：${say(v.j.best)}${e ? `（${e}）` : ''}`), el('p', `対戦での手：${say(moveOf(v.x))}（${v.r.pts}点）`)); if (o > 0) c.append(el('b', `対戦のときより${o}点良い手を見つけました。`)); res.append(c);
        const nx = list[i + 1]; const w = el('div', '', 'row'); if (nx) w.append(button('次の場面へ', () => { open(nx.s); draw(); }, 'main', false, 'qnext')); w.append(jump(q.s)); res.append(w); }
      ask.append(acts, hint); if (q.hint) { const l = el('ul'); V.filter(p => p !== me).forEach(p => l.append(el('li', `${PN[p]}：残り${seen.left[p].length}個${seen.left[p].length <= 8 ? ' ' + seen.left[p].map(k => z.pool[k].text).join('、') : '（まだ多い）'}`))); ask.append(el('p', `駒だけで考えた候補（明るいマス）は${seen.n}マスです。`, 'sm'), l); }
      ask.append(res); let s = ''; for (const c of H.ALL) if (q.hint && !seen.cells[c]) s += `<polygon points="${hex(c, 20)}" fill="#16352b" opacity=".74"/>`;
      m0.forEach(m => { s += mark(m, false, m0); }); if (q.sel !== null) s += `<polygon points="${hex(q.sel, 18.5)}" fill="none" stroke="#fff" stroke-width="6"/><polygon points="${hex(q.sel, 18.5)}" fill="none" stroke="#ff1fb4" stroke-width="3"/>`;
      over.innerHTML = s; map.style.cursor = 'pointer'; map.setAttribute('tabindex', '0'); map.setAttribute('aria-label', `地図。矢印キーでマスを選べます。${q.sel === null ? '' : `今は${cell(q.sel)}`}`);
      map.onclick = e => { const b = map.getBoundingClientRect(), X = (e.clientX - b.left) / b.width * 372, Y = (e.clientY - b.top) / b.height * 330; let best = 0; for (const c of H.ALL) if (Math.hypot(ctx.cx(c) - X, ctx.cy(c) - Y) < Math.hypot(ctx.cx(best) - X, ctx.cy(best) - Y)) best = c; q.sel = best; draw(); };
      const grid2 = el('div', '', 'rgrid'), l = el('div'); l.append(map); grid2.append(l, ask); quiz.append(el('p', 'どの場面を考え直す？（＊は見直したい場面）', 'sm'), pick, lead, grid2);
    }

    function draw() {
      const a = document.activeElement, back = a && box.contains(a) ? a.id : ''; if (tab !== 'walk') { stop(); clearTimeout(job); }
      views.replaceChildren(...V.map(p => { const b = button('', () => { me = p; draw(); }, '', false, 'rv' + p), i = el('i'); i.style.background = PC[p]; b.append(i, `${name(p)}から`); b.setAttribute('aria-pressed', p === me); return b; }));
      tabs.replaceChildren(...[['talk', '講評'], ['quiz', '考え直す'], ['walk', '1手ずつ']].map(([t, n]) => { const b = button(n, () => { tab = t; draw(); }, '', false, 'rt-' + t); b.setAttribute('aria-pressed', t === tab); return b; }));
      talk.hidden = tab !== 'talk'; quiz.hidden = tab !== 'quiz'; walk.hidden = tab !== 'walk';
      if (tab === 'talk') drawTalk(); else if (tab === 'quiz') drawQuiz(); else { left.prepend(map); drawWalk(); }
      if (back && document.activeElement !== a && $id(back)) $id(back).focus({ preventScroll: true });
    }
    function drawWalk() {
      const now = see(me, at, strict), was = at ? see(me, at - 1, strict) : null, other = see(me, at, !strict);
      mode.replaceChildren(...[[false, '駒だけで考える'], [true, '「答えは1つ」も使う']].map(([v, t]) => { const b = button(t, () => { strict = v; draw(); }, '', false, 'rm' + (v ? 1 : 0)); b.setAttribute('aria-pressed', v === strict); return b; }));
      head.textContent = title(at); bar.value = at; bar.setAttribute('aria-valuetext', title(at)); play.textContent = timer ? '止める' : '自動で進める';
      for (const [id, off] of [['rfirst', !at], ['rprev', !at], ['rnext', at === steps.length], ['rlast', at === steps.length]]) nav.querySelector('#' + id).disabled = off;
      sum.replaceChildren(`${PN[me]}から見た答えの候補：`, el('strong', was && was.n !== now.n ? `${was.n} → ${now.n}マス` : `${now.n}マス`), el('span', strict && now.rough ? '（組み合わせが多すぎるので、まだ駒だけで計算）' : strict ? `（駒だけなら${other.n}マス）` : `（「答えは1つ」も使うと${other.n}マス）`, 'sm'));
      drawMap(now, was); drawWhy(now, was); drawChart();
    }
    const left = el('div'), right = el('div'), grid = el('div', '', 'rgrid'), lg = el('p', '明るいマス＝まだ候補、オレンジ＝この手で消えたマス、暗いマス＝前に消えたマス。', 'sm');
    left.append(map, lg); right.append(nav, bar, why); grid.append(left, right);
    walk.append(mode, head, sum, grid, el('h3', '全員の絞り方のまとめ'), el('p', '線が下がるほど、答えの候補が減っています。押すとその手へ移ります。', 'sm'), chart, key);
    box.replaceChildren(tabs, el('p', '誰の目線で見る？', 'sm'), views, talk, quiz, walk);
    box.onkeydown = e => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d || e.target === bar) return;
      if (tab === 'walk' && d[0]) { e.preventDefault(); stop(); go(at + d[0]); }
      if (tab === 'quiz' && e.target === map) { e.preventDefault(); const c = q.sel === null ? 0 : q.sel, x = Math.max(0, Math.min(H.COLS - 1, H.col(c) + d[0])), y = Math.max(0, Math.min(H.ROWS - 1, H.row(c) + d[1])); q.sel = q.sel === null ? 0 : y * H.COLS + x; draw(); map.focus({ preventScroll: true }); }
    };
    function begin() { // 自分から順に、全員の手を採点する
      draw(); const order = [me, ...V.filter(p => p !== me)];
      (function next() { const p = order.shift(); if (p === undefined) return; work = window.HuntReview.run(z, g, p, l => { talks.set(p, l); if (tab === 'talk' || tab === 'quiz' && p === me) draw(); next(); }); })();
    }
    return { start: begin, stop: () => { stop(); if (work) work(); } };
  };
})();
