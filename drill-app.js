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
let tut = null, oops = ''; // tut＝チュートリアルの手順の番号
let z, sel, out, cut, shown, done, miss, steps, say;
const el = (t, x, c) => { const e = document.createElement(t); e.textContent = x || ''; if (c) e.className = c; return e; };
function start() {
  tut = null; document.body.classList.remove('tut'); $('sub').textContent = '腕試し';
  z = D.make(1 + Math.floor(Math.random() * 1e6), save.level); steps = D.steps(z); sel = null; out = new Set(); cut = new Set(); shown = 0; done = false; miss = 0;
  say = ['マスを選んで、「候補から外す」か「ここが答え」を押してください。', '']; draw();
}
const R = 33, mid = i => { const [x, y] = D.xy(i); return [42 + x * R, 36 + y * R]; };
const hex = (i, r) => { const [x, y] = mid(i); return [0, 1, 2, 3, 4, 5].map(k => `${(x + r * Math.cos(k * Math.PI / 3)).toFixed(1)},${(y + r * Math.sin(k * Math.PI / 3)).toFixed(1)}`).join(' '); };
function drawMap() {
  const now = tut === null ? null : LESSON[tut], lit = now ? now.lit && now.lit() : shown ? steps[shown - 1].cells : null; let s = '';
  for (const i of D.ALL) {
    const [x, y] = mid(i), t = z.map.terrain[i], tw = z.map.tower[i], ms = (z.mine || []).filter(m => m.c === i).map(m => ({ p: 0, yes: m.yes })).concat(z.others.flatMap((o, p) => o.marks.filter(m => m.c === i).map(m => ({ p: p + 1, yes: m.yes }))));
    s += `<g role="button" tabindex="0" data-i="${i}" aria-pressed="${sel === i}" aria-label="${D.cell(i)} ${t}${tw ? ' 塔あり' : ''}${ms.map(m => ` ${'黄赤青'[m.p]}${m.yes ? '○' : '✕'}`).join('')}${out.has(i) ? ' 外した' : ''}"><polygon points="${hex(i, R)}" fill="${TC[t]}" stroke="#fff" stroke-width="2.5"/><g transform="translate(${x - (tw ? 10 : 0)} ${y + 1})">${SYM[t]}</g>${tw ? `<g transform="translate(${x + 11} ${y}) scale(.95)">${TOWER}</g>` : ''}`
      + (out.has(i) || lit && !lit.includes(i) ? `<polygon points="${hex(i, R)}" fill="#16352b" opacity=".62"/>` : '')
      + `<text x="${x}" y="${y - 16}" font-size="10" font-weight="700" text-anchor="middle" fill="#0a1d20" stroke="#fff" stroke-width="2.4" paint-order="stroke">${D.cell(i)} ${t}</text>`
      + ms.map((m, k) => { const a = x + (k - (ms.length - 1) / 2) * 15, b = y + 20; return m.yes ? `<circle cx="${a}" cy="${b}" r="6" fill="${PC[m.p]}" stroke="#0a1d20" stroke-width="1.8"/>` : `<rect x="${a - 6}" y="${b - 6}" width="12" height="12" fill="${PC[m.p]}" stroke="#0a1d20" stroke-width="1.8"/><path d="M${a - 3} ${b - 3}l6 6m0-6l-6 6" stroke="#0a1d20" stroke-width="2"/>`; }).join('') + '</g>';
  }
  if (now && now.aim !== undefined && sel !== now.aim) s += `<polygon points="${hex(now.aim, R - 2)}" fill="none" stroke="#e8552d" stroke-width="3.4" stroke-dasharray="6 4" pointer-events="none"/>`;
  const ring = done ? z.target : sel; if (ring !== null) s += `<polygon points="${hex(ring, R - 2)}" fill="none" stroke="#fff" stroke-width="6.5" pointer-events="none"/><polygon points="${hex(ring, R - 2)}" fill="none" stroke="${done ? '#23804f' : '#ff1fb4'}" stroke-width="3.4" pointer-events="none"/>`;
  $('map').innerHTML = s;
}
function draw() {
  const a = document.activeElement, back = a && (a.id ? '#' + a.id : a.dataset && a.dataset.i ? `[data-i="${a.dataset.i}"]` : a.dataset && a.dataset.k ? `[data-k="${a.dataset.k}"]` : null), L = D.LEVELS[save.level];
  const t0 = el('button', '基本'); t0.id = 'lvt'; t0.append(el('span', save.tut ? '覚えた' : '操作を覚える')); t0.setAttribute('aria-pressed', tut !== null); t0.onclick = lesson;
  $('levels').replaceChildren(t0, ...D.LEVELS.map((l, i) => { const b = el('button', `問題${l.name}`); b.id = 'lv' + i; b.append(el('span', `正解${save.solved[i]}`)); b.setAttribute('aria-pressed', tut === null && i === save.level); b.onclick = () => { if (!done && i !== save.level) save.row = 0; save.level = i; keep(); start(); }; return b; }));
  if (tut !== null) drawGuide();
  $('about').textContent = `${L.title}：${L.sub}。全員の条件に合う1マスを当てます。`;
  $('own').replaceChildren('あなた（黄）の条件：', el('strong', z.own.text)); drawMap();
  $('mark').disabled = $('answer').disabled = sel === null || done; $('mark').textContent = sel !== null && out.has(sel) ? '候補に戻す' : '候補から外す'; $('answer').textContent = sel === null ? 'ここが答え' : `${D.cell(sel)}が答え`;
  $('hint').disabled = shown === steps.length; $('hint').textContent = shown === steps.length ? '解き方を表示中' : shown === steps.length - 1 ? '答えを見る' : `ヒント（${shown}/${steps.length - 1}）`; $('next').textContent = done ? '次の問題' : '別の問題'; $('next').className = done ? 'main' : '';
  $('msg').textContent = say[0]; $('msg').className = say[1];
  $('who').replaceChildren(...z.others.map((o, p) => {
    const box = el('div', '', 'who'), h = el('h3'), dot = el('i'), ul = el('div', '', 'cand'); dot.style.background = PC[p + 1]; h.append(dot, `${'赤青'[p]}の条件は、この中のどれか`);
    o.list.forEach((k, n) => { const id = `${p}-${n}`, b = el('button', k.text, cut.has(id) ? 'off' : ''); b.dataset.k = id; b.setAttribute('aria-label', k.text + (cut.has(id) ? '（消した）' : '')); b.onclick = () => { if (tut !== null) { strike(k, id); return; } cut.has(id) ? cut.delete(id) : cut.add(id); draw(); }; ul.append(b); });
    box.append(h, el('p', o.marks.length ? '置いた駒：' + o.marks.map(m => D.cell(m.c) + (m.yes ? '○' : '✕')).join('、') : 'まだ駒を置いていません。', 'sm'), ul); return box;
  }), el('p', '違うと分かった条件は、押すと線で消せます。', 'sm'));
  $('steps').replaceChildren(...steps.slice(0, shown).map((s, i) => { const li = el('li'); li.append(el('h3', `${i + 1}. ${s.t}`), ...s.lines.map(t => el('p', t))); return li; }));
  $('foot').textContent = tut !== null ? '' : `ヒントなし・1回で正解：${save.clean[save.level]}問（続けて${save.row}問）。○は条件に合う、✕は合わないという意味です。「塔から1マス以内」は、塔があるマス自身も含みます。記録はこの端末にだけ残ります。`;
  if (back && document.querySelector(back)) document.querySelector(back).focus({ preventScroll: true });
}
const pick = e => { const t = e.target.closest('[data-i]'); if (!t || done) return; sel = +t.dataset.i; if (tut !== null) { oops = ''; const s = LESSON[tut]; if (s.pick) s.pick(sel); else if (!s.does) oops = s.cut ? '次は、下の条件を消します。' : '「次へ」を押してください。'; else if (s.aim !== undefined && sel !== s.aim) oops = `点線の${D.cell(s.aim)}を押してください。`; } draw(); };
$('map').onclick = pick; $('map').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e); } };
$('mark').onclick = () => { out.has(sel) ? out.delete(sel) : out.add(sel); draw(); };
$('answer').onclick = () => {
  if (sel === z.target) {
    const clean = !shown && !miss; done = true; save.solved[save.level]++; if (clean) { save.clean[save.level]++; save.row++; } else save.row = 0;
    const up = clean && save.level < 3 && save.clean[save.level] % 3 === 0; keep(); shown = steps.length;
    say = [`正解！ ${D.cell(z.target)}です。${clean ? 'ヒントなしで解けました。' : ''}${up ? `慣れてきたので、問題${save.level + 2}も試してみてください。` : '解き方と、自分の考え方を比べてみましょう。'}`, 'ok'];
  } else {
    miss++; save.row = 0; keep(); const c = D.cell(sel);
    say = [!z.own.cells.includes(sel) ? `${c}は、あなたの条件「${z.own.text}」に合いません。` : z.others.some(o => !D.remain(o).some(k => k.cells.includes(sel))) ? `${c}は違います。駒をもう一度見て、消せる条件を探してみましょう。` : `${c}は違います。条件を重ねたとき、何マス残るかを数えてみましょう。`, 'bad'];
  }
  draw();
};
// ここからチュートリアル。言葉とボタンは対戦と同じにする
const red = () => z.others[0], own = () => z.own.cells, q = k => `「${k.text}」`;
const LESSON = [
  { t: 'モンスターを見つけるゲームです', x: () => 'モンスターは、地図のどこか1マスにいます。全員が「居場所の条件」を1つずつ、秘密で持っています。全員の条件に合うマスが、答えです。', next: '次へ' },
  { t: '自分の条件を見る', x: () => `あなたの条件は${q(z.own)}。地図の明るい所が、合うマスです。明るいマスを1つ押してください。`, lit: own, pick: i => { if (own().includes(i)) go(); else oops = `${D.cell(i)}は${z.map.terrain[i]}なので、${q(z.own)}に合いません。`; } },
  { t: '最初に✕を置く', x: () => `対戦の最初に、全員が「自分の条件に合わないマス」へ✕を置きます。点線の${D.cell(z.first)}を選んで、「ここに✕を置く」を押してください。`, aim: 'first', does: [['ここに✕を置く', () => { z.mine.push({ c: z.first, yes: false }); red().marks.push({ c: z.no, yes: false }); go(); }]] },
  { t: '相手の✕から考える', x: () => `赤は${D.cell(z.no)}（${z.map.terrain[z.no]}）に✕を置きました。赤の条件に${D.cell(z.no)}は合わない、という意味です。${D.cell(z.no)}に合ってしまう条件は赤のものではありません。下の一覧から1つ押して消してください。`, cut: true },
  { t: '質問する', x: () => `赤の条件は、残り3つ。点線の${D.cell(z.ask)}（海・塔の隣）は${q(red().truth)}だけに合うので、聞くと一気に絞れます。${D.cell(z.ask)}を選んで、「赤に質問」を押してください。`, aim: 'ask', does: [['赤に質問', () => { red().marks.push({ c: z.ask, yes: true }); go(); }, 'ask']] },
  { t: '答えから消す', x: () => `赤の答えは○。${D.cell(z.ask)}は赤の条件に合います。${D.cell(z.ask)}に合わない条件を、2つ消してください。`, cut: true },
  { t: '条件を重ねて、探索する', x: () => `赤の条件は${q(red().truth)}だと分かりました。明るい所があなたの条件に合うマスです。その中で、赤の条件にも合うのは1マスだけ。選んで「探索する」を押してください。`, lit: own, does: [['探索する', () => { if (sel === z.target) { z.mine.push({ c: sel, yes: true }); red().marks.push({ c: sel, yes: true }); done = true; save.tut = 1; keep(); go(); } else { oops = own().includes(sel) ? `${D.cell(sel)}は塔から2マス以上離れているので、赤の条件に合いません。` : `${D.cell(sel)}は${z.map.terrain[sel]}なので、あなたの条件に合いません。`; draw(); } }]] },
  { t: '見つけました！', x: () => `全員が○なので、モンスターは${D.cell(z.target)}にいました。対戦では✕を2つ置いて始まり、相手は2〜4人です。質問の答えが✕だったときと、探索が外れたときは、自分も✕を1つ置きます。`, end: true }
];
function lesson() { z = D.lesson(); LESSON[2].aim = z.first; LESSON[4].aim = z.ask; tut = 0; oops = ''; sel = null; out = new Set(); cut = new Set(); shown = 0; done = false; steps = []; say = ['', '']; document.body.classList.add('tut'); $('sub').textContent = 'チュートリアル'; draw(); scrollTo({ top: 0 }); }
function go() { tut++; oops = ''; sel = null; draw(); const s = LESSON[tut]; if (innerWidth < 820) { if (s.cut) $('who').scrollIntoView({ block: 'end' }); else scrollTo({ top: 0 }); } }
function strike(k, id) {
  const m = red().marks, bad = D.clash(k, m); oops = '';
  if (!LESSON[tut].cut) oops = cut.has(id) ? '' : '今は消さなくて大丈夫です。上の案内の通りに進めてください。';
  else if (cut.has(id)) oops = 'その条件は、もう消してあります。';
  else if (!bad) { const c = m[m.length - 1]; oops = `${q(k)}は${D.cell(c.c)}に${k.cells.includes(c.c) ? '合います。答えは○なので、まだ残ります。' : '合いません。答えも✕なので、まだ残ります。'}`; }
  else { cut.add(id); if (red().list.every((x, n) => !D.clash(x, m) || cut.has(`0-${n}`))) { go(); return; } }
  draw();
}
function drawGuide() {
  const s = LESSON[tut], h = el('h2', s.t), acts = el('div', '', 'acts'), btn = (t, fn, c, id) => { const b = el('button', t, c); b.id = id; b.onclick = fn; acts.append(b); return b; }; h.append(el('span', `${tut + 1}／${LESSON.length}`));
  if (s.next) btn(s.next, go, 'main go', 'tnext');
  if (s.end) { btn('問題1に挑戦', () => { save.level = 0; keep(); start(); scrollTo({ top: 0 }); }, 'main', 'tdrill'); if (!$('back').hidden) btn('対戦を始める', $('back').onclick, '', 'tgame'); btn('もう一度', lesson, '', 'tagain'); }
  $('guide').replaceChildren(h, el('p', s.x())); if (oops) $('guide').append(el('p', oops, 'hint'));
  acts.append(...(s.does || []).map(([t, fn, c]) => { const ok = sel !== null && (s.aim === undefined || sel === s.aim), b = el('button', t, 'main' + (s.aim !== undefined ? ' go' : '')); b.id = 'tdo'; b.disabled = !ok; b.onclick = fn; if (c && ok) b.style.cssText = 'background:#ff8a7b;color:#16352b;border-color:#16352b55'; return b; }));
  if (acts.children.length) $('guide').append(acts);
}
$('hint').onclick = () => { shown++; if (shown === steps.length) { done = true; save.row = 0; keep(); say = ['解き方を最後まで出しました。次の問題で、同じ順番を試してみましょう。', '']; } draw(); };
$('next').onclick = () => { if (!done) { save.row = 0; keep(); } start(); scrollTo({ top: 0 }); };
$('back').hidden = /claude/.test(location.hostname); $('back').onclick = () => { location.href = './'; }; // Claude上では対戦版は別のページ
try { // 画面の色は、対戦版の設定に合わせる
  const t = (JSON.parse(localStorage.getItem('trace_hunt_set')) || {}).theme; document.documentElement.classList.toggle('dark', t === 'dark' || t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
} catch (e) { /* 設定がなければ明るい画面 */ }
if (save.tut) start(); else lesson();
