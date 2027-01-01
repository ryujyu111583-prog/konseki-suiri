const D = window.Drill, $ = id => document.getElementById(id), KEY = 'faehrte_drill', PC = ['#ffd21f', '#ff5a4a', '#3d9bff'];
const TC = { 森: '#8fc98a', 山: '#d3d6d3', 海: '#8ccbe8', 砂漠: '#f7dd92' };
const SYM = {
  森: '<path d="M-4-7-10 4h12zM5-3 0 6h10z" fill="#2f7a45"/>',
  山: '<path d="M-11 6-3-7 2 1 5-3 11 6z" fill="#6f7975"/>',
  海: '<path d="M-10-2q3.3-4 6.7 0t6.6 0 6.7 0M-10 4q3.3-4 6.7 0t6.6 0 6.7 0" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>',
  砂漠: '<path d="M-11 5Q-5-4 1 3T11 1" fill="none" stroke="#c0862a" stroke-width="2.6" stroke-linecap="round"/>'
};
const TOWER = '<path d="M-7.5-10.5H-4.2V-8H-1.6V-10.5H1.6V-8H4.2V-10.5H7.5V-4.4H5.2L6.6 10H-6.6L-5.2-4.4H-7.5z" fill="#7b2fb0" stroke="#fff" stroke-width="3.2" stroke-linejoin="round" paint-order="stroke"/><path d="M-1.8 10V5.6a1.8 1.8 0 0 1 3.6 0V10z" fill="#14201f"/>';
let save = { level: 0, solved: [0, 0, 0, 0], clean: [0, 0, 0, 0], row: 0 };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && [0, 1, 2, 3].includes(s.level) && Array.isArray(s.solved) && Array.isArray(s.clean)) save = { ...save, ...s }; } catch (e) { /* 保存がなければ最初から */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 保存できなくても遊べる */ } };
let z, sel, out, cut, shown, done, miss, steps, say;
const el = (t, x, c) => { const e = document.createElement(t); e.textContent = x || ''; if (c) e.className = c; return e; };
function start() {
  z = D.make(1 + Math.floor(Math.random() * 1e6), save.level); steps = D.steps(z); sel = null; out = new Set(); cut = new Set(); shown = 0; done = false; miss = 0;
  say = ['マスを選んで、「候補から外す」か「ここが答え」を押してください。', '']; draw();
}
const R = 33, mid = i => { const [x, y] = D.xy(i); return [42 + x * R, 36 + y * R]; };
const hex = (i, r) => { const [x, y] = mid(i); return [0, 1, 2, 3, 4, 5].map(k => `${(x + r * Math.cos(k * Math.PI / 3)).toFixed(1)},${(y + r * Math.sin(k * Math.PI / 3)).toFixed(1)}`).join(' '); };
function drawMap() {
  const lit = shown ? steps[shown - 1].cells : null; let s = '';
  for (const i of D.ALL) {
    const [x, y] = mid(i), t = z.map.terrain[i], tw = z.map.tower[i], ms = z.others.flatMap((o, p) => o.marks.filter(m => m.c === i).map(m => ({ p: p + 1, yes: m.yes })));
    s += `<g role="button" tabindex="0" data-i="${i}" aria-pressed="${sel === i}" aria-label="${D.cell(i)} ${t}${tw ? ' 塔あり' : ''}${ms.map(m => ` ${'黄赤青'[m.p]}${m.yes ? '○' : '✕'}`).join('')}${out.has(i) ? ' 外した' : ''}"><polygon points="${hex(i, R)}" fill="${TC[t]}" stroke="#fff" stroke-width="2.5"/><g transform="translate(${x - (tw ? 10 : 0)} ${y + 1})">${SYM[t]}</g>${tw ? `<g transform="translate(${x + 11} ${y}) scale(.95)">${TOWER}</g>` : ''}`
      + (out.has(i) || lit && !lit.includes(i) ? `<polygon points="${hex(i, R)}" fill="#16352b" opacity=".62"/>` : '')
      + `<text x="${x}" y="${y - 16}" font-size="10" font-weight="700" text-anchor="middle" fill="#0a1d20" stroke="#fff" stroke-width="2.4" paint-order="stroke">${D.cell(i)} ${t}</text>`
      + ms.map((m, k) => { const a = x + (k - (ms.length - 1) / 2) * 15, b = y + 20; return m.yes ? `<circle cx="${a}" cy="${b}" r="6" fill="${PC[m.p]}" stroke="#0a1d20" stroke-width="1.8"/>` : `<rect x="${a - 6}" y="${b - 6}" width="12" height="12" fill="${PC[m.p]}" stroke="#0a1d20" stroke-width="1.8"/><path d="M${a - 3} ${b - 3}l6 6m0-6l-6 6" stroke="#0a1d20" stroke-width="2"/>`; }).join('') + '</g>';
  }
  const ring = done ? z.target : sel; if (ring !== null) s += `<polygon points="${hex(ring, R - 2)}" fill="none" stroke="#fff" stroke-width="6.5" pointer-events="none"/><polygon points="${hex(ring, R - 2)}" fill="none" stroke="${done ? '#23804f' : '#ff1fb4'}" stroke-width="3.4" pointer-events="none"/>`;
  $('map').innerHTML = s;
}
function draw() {
  const a = document.activeElement, back = a && (a.id ? '#' + a.id : a.dataset && a.dataset.i ? `[data-i="${a.dataset.i}"]` : a.dataset && a.dataset.k ? `[data-k="${a.dataset.k}"]` : null), L = D.LEVELS[save.level];
  $('levels').replaceChildren(...D.LEVELS.map((l, i) => { const b = el('button', `レベル${l.name}`); b.id = 'lv' + i; b.append(el('span', `${save.solved[i]}問正解`)); b.setAttribute('aria-pressed', i === save.level); b.onclick = () => { if (!done && i !== save.level) save.row = 0; save.level = i; keep(); start(); }; return b; }));
  $('about').textContent = `${L.title}：${L.sub}。全員の条件に合う1マスを当てます。`;
  $('own').replaceChildren('あなた（黄）の条件：', el('strong', z.own.text)); drawMap();
  $('mark').disabled = $('answer').disabled = sel === null || done; $('mark').textContent = sel !== null && out.has(sel) ? '候補に戻す' : '候補から外す'; $('answer').textContent = sel === null ? 'ここが答え' : `${D.cell(sel)}が答え`;
  $('hint').disabled = shown === steps.length; $('hint').textContent = shown === steps.length ? '解き方を表示中' : shown === steps.length - 1 ? '答えと解き方を見る' : `ヒントを見る（${shown}/${steps.length - 1}）`; $('next').textContent = done ? '次の問題' : '別の問題'; $('next').className = done ? 'main' : '';
  $('msg').textContent = say[0]; $('msg').className = say[1];
  $('who').replaceChildren(...z.others.map((o, p) => {
    const box = el('div', '', 'who'), h = el('h3'), dot = el('i'), ul = el('div', '', 'cand'); dot.style.background = PC[p + 1]; h.append(dot, `${'赤青'[p]}の条件は、この中のどれか`);
    o.list.forEach((k, n) => { const id = `${p}-${n}`, b = el('button', k.text, cut.has(id) ? 'off' : ''); b.dataset.k = id; b.setAttribute('aria-label', k.text + (cut.has(id) ? '（消した）' : '')); b.onclick = () => { cut.has(id) ? cut.delete(id) : cut.add(id); draw(); }; ul.append(b); });
    box.append(h, el('p', o.marks.length ? '置いた駒：' + o.marks.map(m => D.cell(m.c) + (m.yes ? '○' : '✕')).join('、') : 'まだ駒を置いていません。', 'sm'), ul); return box;
  }), el('p', '違うと分かった条件は、押すと線で消せます。', 'sm'));
  $('steps').replaceChildren(...steps.slice(0, shown).map((s, i) => { const li = el('li'); li.append(el('h3', `${i + 1}. ${s.t}`), ...s.lines.map(t => el('p', t))); return li; }));
  $('foot').textContent = `ヒントなし・1回で正解：${save.clean[save.level]}問（続けて${save.row}問）。○は条件に合う、✕は合わないという意味です。「塔から1マス以内」は、塔があるマス自身も含みます。記録はこの端末にだけ残ります。`;
  if (back && document.querySelector(back)) document.querySelector(back).focus({ preventScroll: true });
}
const pick = e => { const t = e.target.closest('[data-i]'); if (!t || done) return; sel = +t.dataset.i; draw(); };
$('map').onclick = pick; $('map').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e); } };
$('mark').onclick = () => { out.has(sel) ? out.delete(sel) : out.add(sel); draw(); };
$('answer').onclick = () => {
  if (sel === z.target) {
    const clean = !shown && !miss; done = true; save.solved[save.level]++; if (clean) { save.clean[save.level]++; save.row++; } else save.row = 0;
    const up = clean && save.level < 3 && save.clean[save.level] % 3 === 0; keep(); shown = steps.length;
    say = [`正解！ ${D.cell(z.target)}です。${clean ? 'ヒントなしで解けました。' : ''}${up ? `慣れてきたので、レベル${save.level + 2}も試してみてください。` : '解き方と、自分の考え方を比べてみましょう。'}`, 'ok'];
  } else {
    miss++; save.row = 0; keep(); const c = D.cell(sel);
    say = [!z.own.cells.includes(sel) ? `${c}は、あなたの条件「${z.own.text}」に合いません。` : z.others.some(o => !D.remain(o).some(k => k.cells.includes(sel))) ? `${c}は違います。駒をもう一度見て、消せる条件を探してみましょう。` : `${c}は違います。条件を重ねたとき、何マス残るかを数えてみましょう。`, 'bad'];
  }
  draw();
};
$('hint').onclick = () => { shown++; if (shown === steps.length) { done = true; save.row = 0; keep(); say = ['解き方を最後まで出しました。次の問題で、同じ順番を試してみましょう。', '']; } draw(); };
$('next').onclick = () => { if (!done) { save.row = 0; keep(); } start(); scrollTo({ top: 0 }); };
$('back').hidden = /claude/.test(location.hostname); $('back').onclick = () => { location.href = './'; }; // Claude上では対戦版は別のページ
try { // 画面の色は、対戦版の設定に合わせる
  const t = (JSON.parse(localStorage.getItem('trace_hunt_set')) || {}).theme; document.documentElement.classList.toggle('dark', t === 'dark' || t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
} catch (e) { /* 設定がなければ明るい画面 */ }
start();
