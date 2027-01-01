// オンライン対戦の通信。部屋を作った人の端末が進行役（host）になり、友達の端末（guest）と直接つなぐ。
// 最初に相手を見つけるときだけ、PeerJS の無料の中継サーバーを使う。切れたら自動でつなぎ直す。
(function () {
  const PRE = 'tracehunt-', PING = 4000, LOST = 15000, MAX = 12, RATE = 40; // MAX=同時接続、RATE=10秒に受け取る合図の上限
  // PeerJS に最初から入っている中継（turn.peerjs.com）は、もう存在しないので使わない。
  // 直接つなげない回線どうしのための中継を使うときは、ICE に { urls, username, credential } を足す
  const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
  const make = id => window.HUNT_BROKER ? new window.Peer(id, window.HUNT_BROKER) : new window.Peer(id, { config: { iceServers: ICE } });
  const random = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), v => 'abcdefghjkmnpqrstuvwxyz23456789'[v % 31]).join('');
  const load = () => window.Peer ? Promise.resolve() : new Promise((ok, ng) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = ok; s.onerror = ng; document.head.append(s); });
  const send = (c, m) => { try { if (c && c.open) c.send(m); } catch (e) { /* 次の合図でつなぎ直す */ } };

  // cb: { msg(link, m), down(link), up(link), status('ok'|'wait') }
  async function host(code, cb) {
    await load();
    let peer = null; const links = new Set();
    function open() {
      peer = make(PRE + code);
      peer.on('open', () => cb.status('ok'));
      peer.on('disconnected', () => cb.status('wait'));
      peer.on('error', () => { if (peer.destroyed || peer.disconnected) cb.status('wait'); });
      peer.on('connection', c => {
        if (links.size >= MAX) { c.on('open', () => c.close()); return; }
        let from = Date.now(), n = 0;
        const link = { last: Date.now(), on: true, send: m => send(c, m), close: () => { links.delete(link); setTimeout(() => c.close(), 300); } };
        links.add(link);
        c.on('data', m => {
          if (Date.now() - from > 10000) { from = Date.now(); n = 0; }
          if (!links.has(link)) return; if (++n > RATE) { gone(); c.close(); return; } // 送りすぎは切る
          link.last = Date.now(); if (!link.on) { link.on = true; cb.up(link); } if (m && typeof m === 'object' && m.t !== 'ping') cb.msg(link, m); });
        function gone() { if (links.delete(link)) { link.on = false; cb.down(link); } }
        c.on('close', gone); c.on('error', gone);
      });
    }
    const care = () => { try { if (peer.destroyed) open(); else if (peer.disconnected) peer.reconnect(); } catch (e) { /* 次の回で試す */ } };
    open();
    setInterval(care, 5000);
    setInterval(() => links.forEach(l => { l.send({ t: 'ping' }); if (l.on && Date.now() - l.last > LOST) { l.on = false; cb.down(l); } }), PING);
    // 別のアプリから戻ったときは、受付の接続が見かけだけ残っていることがあるので、つなぎ直す（友達との接続は切れない）
    let away = 0;
    document.addEventListener('visibilitychange', () => { if (document.hidden) { away = Date.now(); return; } if (away && Date.now() - away > 3000 && peer.open) peer.disconnect(); away = 0; care(); });
  }

  // cb: { hello() → 最初に送る内容, msg(m), status('ok'|'wait'|'nohost'|'nopath') }
  async function join(code, cb) {
    await load();
    let peer = null, conn = null, last = 0, tried = 0, over = false, fails = 0; // fails=部屋はあるのに、直接つなげなかった回数
    function dial() {
      if (over) return;
      tried = Date.now();
      if (conn) { const c = conn; conn = null; c.close(); }
      if (!peer || peer.destroyed) {
        peer = make(PRE + 'g-' + random(16));
        peer.on('open', dial);
        peer.on('error', e => { if (e.type === 'peer-unavailable') { fails = -1; cb.status('nohost'); tried = Date.now() - 7000; } });
        return;
      }
      if (peer.disconnected) { try { peer.reconnect(); } catch (e) { peer.destroy(); } return; }
      const c = conn = peer.connect(PRE + code, { reliable: true });
      c.on('open', () => { if (c !== conn) return; fails = 0; last = Date.now(); send(c, cb.hello()); });
      c.on('data', m => { if (c !== conn) return; last = Date.now(); if (m && typeof m === 'object' && m.t !== 'ping') { cb.status('ok'); cb.msg(m); } });
      c.on('close', () => { if (c === conn) { conn = null; last = 0; fails = 0; tried = Date.now() - 7000; cb.status('wait'); } });
    }
    const alive = () => conn && conn.open && Date.now() - last < LOST;
    const care = () => { if (over) return; if (alive()) send(conn, { t: 'ping' }); else if (Date.now() - tried > 10000) { if (conn && !conn.open && peer && peer.open) fails++; cb.status(fails > 0 ? 'nopath' : fails < 0 ? 'nohost' : 'wait'); dial(); } };
    dial();
    setInterval(care, PING);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !alive()) { tried = 0; care(); } });
    return { send: m => { send(conn, m); return !!alive(); }, stop: () => { over = true; if (peer) peer.destroy(); } };
  }
  window.HuntNet = { host, join, random };
})();
