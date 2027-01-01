// FÄHRTE 対戦版：地図の3D表示（Three.js r128）
// 狩人の机に置いた、削り出しのジオラマ盤。1マスずつ独立した立体タイルを、面のはっきりした少ないポリゴンで作る
(function () {
  'use strict';
  const H = window.Hunt, T = window.THREE, SQ = Math.sqrt(3), LEVEL = -0.06;
  const col = h => new T.Color(h).convertSRGBToLinear();
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const X = i => (H.col(i) - 5.5) * 1.5, Z = i => (H.row(i) - 4.25 + (H.col(i) & 1) / 2) * SQ;
  const PCOL = ['#ffd21f', '#ff5a4a', '#3d9bff', '#ffffff', '#ff8fd8'];
  const BCOL = { 金: '#f2b705', 緑: '#12994e', 紫: '#8f3fd0', 黒: '#23272b' };

  // ---- ノイズ（蒼海の竜狩りの勾配ノイズ） ----
  const nr = H.makeRng(20261), P = new Uint8Array(512), GX = [], GY = [];
  for (let i = 0; i < 256; i++) { P[i] = i; const a = nr() * 6.2832; GX.push(Math.cos(a)); GY.push(Math.sin(a)); }
  for (let i = 255; i > 0; i--) { const j = nr() * (i + 1) | 0, t = P[i]; P[i] = P[j]; P[j] = t; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, x0 = xi & 255, y0 = yi & 255, x1 = x0 + 1 & 255, y1 = y0 + 1 & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const g = (a, dx, dy) => GX[a] * dx + GY[a] * dy;
    const a = g(P[P[x0] + y0], fx, fy), b = g(P[P[x1] + y0], fx - 1, fy), c = g(P[P[x0] + y1], fx, fy - 1), d = g(P[P[x1] + y1], fx - 1, fy - 1);
    return (a + (b - a) * u + (c - a + (a - b - c + d) * u) * v) * 1.5;
  }
  const fbm = (x, y, o) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= .5; } return s; };

  // ---- 全素材に共通：六角マスごとの明暗と、地面の区切り線 ----
  const mask = new Uint8Array(12 * 9 * 4).fill(255);
  const maskTex = new T.DataTexture(mask, 12, 9, T.RGBAFormat); maskTex.magFilter = maskTex.minFilter = T.NearestFilter; maskTex.needsUpdate = true;
  const U = { uTime: { value: 0 }, uMask: { value: maskTex }, uOn: { value: 0 } };
  const HEX = `uniform sampler2D uMask;uniform float uOn;varying vec3 vWp;
vec2 hexC(float c,vec2 p){float o=mod(c,2.)*.5;return vec2(c,clamp(floor(p.y/1.7320508+4.25-o+.5),0.,8.));}
vec2 hexAt(vec2 c){return vec2((c.x-5.5)*1.5,(c.y-4.25+mod(c.x,2.)*.5)*1.7320508);}
vec2 hexCell(vec2 p){float f=floor(p.x/1.5+5.5);vec2 a=hexC(clamp(f,0.,11.),p),b=hexC(clamp(f+1.,0.,11.),p);return distance(hexAt(a),p)<distance(hexAt(b),p)?a:b;}
float hexLit(vec2 c){return texture2D(uMask,(c+.5)/vec2(12.,9.)).r;}
float hexEdge(vec2 c,vec2 p){vec2 q=abs(p-hexAt(c));return max(q.y,q.x*.8660254+q.y*.5)/.8660254;}
float cloud(vec2 p,float t){return smoothstep(.15,.95,sin(p.x*.31+t*.11+sin(p.y*.23))*.5+sin(p.y*.37-t*.07+sin(p.x*.19+1.7))*.5);}
// 選ばれていないマスは沈ませ、選ばれたマスは縁を金色に光らせる
vec3 show(vec3 c,vec2 p,float t,float rim){vec2 hc=hexCell(p);float l=hexLit(hc);c=mix(vec3(dot(c,vec3(.3,.6,.1)))*vec3(.11,.16,.17)+vec3(.006,.012,.013),c,l);float e=hexEdge(hc,p);return c+vec3(1.,.72,.22)*rim*uOn*l*(smoothstep(.70,.95,e)*.55+.05)*(.85+.15*sin(t*2.6));}
`;
  const TOON_SRC = 'float dotNL = saturate( dot( geometry.normal, directLight.direction ) );';
  const TOON_DST = 'float toonD=dot(geometry.normal,directLight.direction);float dotNL=smoothstep(-.18,1.,toonD)*1.08;';
  function patch(m, o) {
    o = o || {};
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uMask = U.uMask; sh.uniforms.uOn = U.uOn;
      sh.vertexShader = 'uniform float uTime;varying vec3 vWp;\n' + sh.vertexShader.replace('#include <project_vertex>', `
vec4 wq=vec4(transformed,1.);
#ifdef USE_INSTANCING
wq=instanceMatrix*wq;
#endif
wq=modelMatrix*wq;vWp=wq.xyz;` + (o.wind ? `float wk=max(position.y,0.)*${o.wind.toFixed(3)};transformed.x+=(sin(uTime*1.7+wq.x*1.9+wq.z*1.3)+.5*sin(uTime*3.3+wq.x*4.))*wk;` : '') + '\n#include <project_vertex>');
      sh.fragmentShader = 'uniform float uTime;\n' + HEX + sh.fragmentShader
        .replace('#include <lights_physical_pars_fragment>', T.ShaderChunk.lights_physical_pars_fragment.replace(TOON_SRC, TOON_DST))
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{float rf=1.-saturate(dot(geometry.normal,geometry.viewDir));totalEmissiveRadiance+=vec3(1.,.82,.55)*pow(rf,3.)*' + (o.ground ? '.05' : '.14') + ';}')
        .replace('#include <tonemapping_fragment>', '#include <tonemapping_fragment>\ngl_FragColor.rgb*=1.-.22*cloud(vWp.xz,uTime);' + (o.plain ? '' : 'gl_FragColor.rgb=show(gl_FragColor.rgb,vWp.xz,uTime,' + (o.ground ? '1.' : '0.') + ');'));
    };
    m.customProgramCacheKey = () => 'hunt|' + (o.wind || 0) + '|' + (o.ground ? 1 : 0) + (o.plain ? 1 : 0);
    return m;
  }
  const mat = (c, o, p) => patch(new T.MeshStandardMaterial(Object.assign({ color: c ? col(c) : 0xffffff, roughness: .92, metalness: 0 }, o)), p);

  // 輪郭線：法線方向に膨らませた裏向きの殻
  const olMat = new T.MeshBasicMaterial({ color: col('#10201f'), side: T.BackSide });
  olMat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `vec3 on=normal;vec4 mvPosition=vec4(transformed,1.);
#ifdef USE_INSTANCING
mvPosition=instanceMatrix*mvPosition;on=mat3(instanceMatrix)*on;
#endif
mvPosition=modelViewMatrix*mvPosition;vec3 ov=normalize(normalMatrix*on);ov.z*=.35;mvPosition.xyz+=normalize(ov)*.0011*clamp(-mvPosition.z,3.,40.);gl_Position=projectionMatrix*mvPosition;`);
  };
  function outline(root) {
    const list = []; root.traverse(m => { if (m.isMesh && !m.userData.no && !m.userData.ol) list.push(m); });
    list.forEach(m => {
      let o;
      if (m.isInstancedMesh) { o = new T.InstancedMesh(m.geometry, olMat, m.count); o.instanceMatrix = m.instanceMatrix; o.frustumCulled = false; }
      else o = new T.Mesh(m.geometry, olMat);
      o.userData.ol = true; m.add(o);
    });
    return root;
  }
  // 動かない部品を素材ごとに1つにまとめ、描画の回数を減らす
  function weld(g) {
    const by = new Map(); g.children.slice().forEach(m => { if (!m.isMesh || m.userData.no) return; m.updateMatrix(); const q = facet(m.geometry).clone().applyMatrix4(m.matrix); g.remove(m); if (!by.has(m.material)) by.set(m.material, { position: [], normal: [] }); const o = by.get(m.material); for (const k in o) { const a = q.attributes[k].array; for (let i = 0; i < a.length; i++) o[k].push(a[i]); } });
    by.forEach((o, m) => { const q = new T.BufferGeometry(); for (const k in o) q.setAttribute(k, new T.Float32BufferAttribute(o[k], 3)); g.add(new T.Mesh(q, m)); }); return g;
  }
  const shadow = g => { g.traverse(m => { if (m.isMesh && !m.userData.ol) { m.castShadow = true; m.receiveShadow = true; } }); return g; };

  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }
  const wood = canvasTex(256, 256, (g, s) => { // 木目
    g.fillStyle = '#8a5a36'; g.fillRect(0, 0, s, s); const r = H.makeRng(77);
    for (let i = 0; i < 150; i++) { const y = r() * s, d = r() * 5, v = r(); g.strokeStyle = v < .5 ? `rgba(52,28,14,${.12 + r() * .25})` : `rgba(196,142,92,${.08 + r() * .2})`; g.lineWidth = .6 + r() * 2.4; g.beginPath(); for (let x = -8; x <= s + 8; x += 16) g.lineTo(x, y + Math.sin(x / s * 6.283 + i) * d); g.stroke(); }
  });
  wood.wrapS = wood.wrapT = T.RepeatWrapping;
  const facet = g => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; }; // 面ごとに平らに光らせる

  function box(w, h, d, x, y, z) { const g = new T.BoxGeometry(w, h, d); g.translate(x || 0, y || 0, z || 0); return g; }
  function cyl(a, b, h, n, x, y, z) { const g = new T.CylinderGeometry(a, b, h, n); g.translate(x || 0, y || 0, z || 0); return g; }
  function lumpy(r, k, sy) { const g = new T.SphereGeometry(r, 8, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r, f = 1 - k / 2 + k * (fbm(x * 1.6 + 5, y * 1.6 + z * 1.4, 2) + .5); p.setXYZ(i, x * r * f, y * r * f * sy, z * r * f); } return facet(g); }

  // ---- 生き物 ----
  function hornBeast() {
    const g = new T.Group(), a = mat('#8d3b2a'), b = mat('#f3e2bd'), d = mat('#4a2019'), add = (ge, m) => { const q = new T.Mesh(ge, m); g.add(q); return q; };
    add(lumpy(.2, .15, .85), a).scale.set(1.45, 1, 1); g.children[0].position.y = .26;
    const head = add(lumpy(.12, .1, .95), a); head.position.set(.33, .34, 0); add(box(.1, .07, .1, .44, .3, 0), d);
    for (const s of [-1, 1]) { const h = add(new T.ConeGeometry(.035, .26, 6), b); h.position.set(.35, .5, s * .1); h.rotation.set(s * .7, 0, -.35); for (const x of [-.17, .17]) add(cyl(.045, .05, .2, 6, x, .1, s * .1), d); }
    for (let i = 0; i < 4; i++) { const h = add(new T.ConeGeometry(.04, .12, 5), b); h.position.set(-.2 + i * .12, .46, 0); }
    return shadow(outline(weld(g)));
  }
  function wingBeast() {
    const g = new T.Group(), a = mat('#e9eef2'), b = mat('#3b5b8c', { side: T.DoubleSide }), c = mat('#f0a52b');
    const bd = new T.Mesh(lumpy(.11, .1, .9), a); bd.scale.set(1.9, 1, 1); g.add(bd);
    const hd = new T.Mesh(lumpy(.075, .1, 1), a); hd.position.set(.25, .06, 0); g.add(hd);
    const bk = new T.Mesh(new T.ConeGeometry(.035, .12, 5), c); bk.rotation.z = -1.57; bk.position.set(.36, .05, 0); g.add(bk);
    g.wings = [-1, 1].map(s => { const w = new T.BufferGeometry(); w.setAttribute('position', new T.Float32BufferAttribute([.13, 0, 0, -.14, 0, 0, .02, 0, s * .34, -.14, 0, 0, -.2, 0, s * .36, .02, 0, s * .34, .02, 0, s * .34, -.2, 0, s * .36, -.12, 0, s * .66], 3)); w.computeVertexNormals(); const m = new T.Mesh(w, b); m.userData.no = true; g.add(m); return m; });
    const tl = new T.Mesh(new T.ConeGeometry(.07, .26, 4), b); tl.rotation.z = 1.57; tl.scale.z = .5; tl.position.x = -.3; tl.userData.no = true; g.add(tl);
    return outline(g);
  }
  // 隠れていたモンスター（hunt-monsters.js の id ごとの形。正面は +z）
  function quarry(id) {
    const g = new T.Group(), M = c => mat(c), ivory = M('#fff6e0'), dark = M('#2a1a16');
    const add = (ge, m, x = 0, y = 0, z = 0) => { const q = new T.Mesh(ge, m); q.position.set(x, y, z); g.add(q); return q; };
    const flat = q => { q.userData.no = true; return q; }, ball = (r, k, sy, m, x, y, z) => add(lumpy(r, k, sy), m, x, y, z), cone = (r, h, m, x, y, z, n = 7) => add(new T.ConeGeometry(r, h, n), m, x, y, z);
    const eyes = (x, y, z, r, white = '#ffffff') => { const w = new T.MeshBasicMaterial({ color: col(white) }), k = new T.MeshBasicMaterial({ color: col('#1a1420') }); for (const s of [-1, 1]) { flat(add(new T.SphereGeometry(r, 10, 8), w, s * x, y, z)); flat(add(new T.SphereGeometry(r * .5, 8, 6), k, s * x, y, z + r * .8)).scale.y = 1.5; } };
    const rod = (m, r, ...pts) => { for (let i = 1; i < pts.length; i++) { const a = new T.Vector3(...pts[i - 1]), b = new T.Vector3(...pts[i]), q = add(new T.CylinderGeometry(r, r, a.distanceTo(b) * 1.12, 6), m); q.position.copy(a).add(b).multiplyScalar(.5); q.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize()); } };
    const each = f => { f(-1); f(1); };
    const K = {
      kokezuno() { const a = M('#8a6542'), b = M('#7a5330'), m = M('#5fae4a');
        ball(.42, .12, 1, a, 0, .42, 0); ball(.44, .22, .62, m, 0, .62, -.06); eyes(.15, .5, .36, .075); ball(.13, .1, .7, M('#b98f63'), 0, .34, .38); add(box(.09, .05, .05), dark, 0, .39, .5);
        each(s => { rod(b, .035, [s * .16, .8, 0], [s * .3, 1.08, 0], [s * .24, 1.3, 0]); rod(b, .028, [s * .28, 1.05, 0], [s * .46, 1.16, 0]); ball(.08, .3, 1, m, s * .47, 1.18, 0); ball(.13, .1, .8, b, s * .24, .08, .16); }); },
      kasagame() { const a = M('#86b45c'), r = M('#d8443a'), w = M('#fff8ec');
        ball(.36, .06, .62, a, 0, .28, 0); ball(.2, .08, .9, a, 0, .34, .4); eyes(.09, .42, .55, .055); add(cyl(.17, .22, .3, 9), w, 0, .52, -.04);
        const cap = add(new T.SphereGeometry(.5, 14, 7, 0, 6.3, 0, 1.6), r, 0, .62, -.04); cap.scale.y = .85; add(cyl(.5, .3, .06, 14), w, 0, .61, -.04);
        for (const [x, y, z, q] of [[.18, .98, .16, .09], [-.24, .9, .2, .1], [.02, 1.02, -.16, .08], [.36, .8, .08, .07], [-.02, .82, .38, .07]]) flat(add(new T.SphereGeometry(q, 8, 6), w, x, y, z)).scale.y = .6;
        each(s => { for (const z of [-.2, .24]) add(cyl(.09, .11, .2, 7), a, s * .28, .1, z); }); },
      iwatoge() { const a = mat('#7d8290', { flatShading: true }), b = mat('#666b79', { flatShading: true }), c = new T.MeshBasicMaterial({ color: col('#62d6ee') }), y = new T.MeshBasicMaterial({ color: col('#ffd65c') });
        add(new T.DodecahedronGeometry(.44), a, 0, .5, 0); each(s => { add(new T.DodecahedronGeometry(.19), b, s * .48, .34, .12); add(new T.DodecahedronGeometry(.16), b, s * .22, .1, .1); flat(add(box(.13, .07, .05), y, s * .15, .58, .4)).rotation.z = s * .25; });
        add(box(.24, .04, .06), dark, 0, .4, .4); for (const [x, z, h, t] of [[0, -.1, .55, 0], [-.22, -.12, .42, .4], [.23, -.1, .46, -.4], [-.06, -.34, .36, .1]]) { const q = cone(.09, h, c, x, .92, z, 5); q.rotation.z = t; } },
      yukihige() { const a = M('#f4f8fc'), b = M('#7fb4dc'), h = M('#8a7a68');
        ball(.42, .24, 1.15, a, 0, .5, 0); ball(.24, .05, .8, b, 0, .62, .24); eyes(.1, .68, .42, .06); for (let i = 0; i < 9; i++) { const t = (i - 4) * .33, q = cone(.07, .3, a, Math.sin(t) * .36, .34 - (i % 2) * .05, Math.cos(t) * .36, 5); q.rotation.x = Math.PI; }
        each(s => { rod(h, .055, [s * .26, .88, 0], [s * .46, .96, 0], [s * .5, 1.2, .02]); const q = ball(.13, .2, 1.9, a, s * .46, .42, .1); q.rotation.z = s * .35; ball(.09, .1, .8, b, s * .54, .2, .14); add(cyl(.12, .15, .14, 7), b, s * .2, .07, .1); }); },
      ohasami() { const a = M('#f0623a'), b = M('#c93b22');
        ball(.4, .08, .55, a, 0, .34, 0).scale.x = 1.2; each(s => { rod(b, .03, [s * .14, .5, .2], [s * .15, .72, .24]); for (let i = 0; i < 3; i++) rod(b, .035, [s * .36, .3, .1 - i * .15], [s * .6, .32, .12 - i * .2], [s * .68, .03, .14 - i * .22]); }); eyes(.15, .76, .25, .075);
        const claw = (s, k) => { rod(b, .06, [s * .4, .36, .2], [s * .58, .5, .34]); const x = s * .6, y = .56 + k * .2; ball(.2 * k, .06, 1, a, x, y, .36); each(t => { const q = cone(.085 * k, .36 * k, a, x + t * .1 * k, y + .27 * k, .36); q.rotation.z = t * .18; }); }; claw(-1, 1.25); claw(1, .65); add(box(.16, .025, .03), dark, 0, .3, .4); },
      shimadako() { const a = M('#2cc0b4'), b = M('#1fa39a'), w = M('#e9fffb');
        ball(.38, .05, 1.2, a, 0, .68, 0); for (const [y, r] of [[.86, .345], [1, .245]]) { const q = add(new T.TorusGeometry(r, .03, 6, 22), w, 0, y, 0); q.rotation.x = Math.PI / 2; } eyes(.15, .62, .33, .085); add(new T.TorusGeometry(.05, .025, 6, 10), b, 0, .45, .36);
        for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4 + .39, c = Math.cos(t), s = Math.sin(t); rod(b, .07, [c * .22, .34, s * .22], [c * .42, .12, s * .42]); rod(b, .05, [c * .42, .12, s * .42], [c * .62, .1, s * .62], [c * .7, .26, s * .7]); } },
      sunabire() { const a = M('#c98f45'), s0 = M('#f2cf7a'), r = M('#5b1f1a');
        const bd = ball(.36, .05, 1, a, 0, .48, .02); bd.scale.set(.95, 1.25, .95); bd.rotation.x = .25; const f = cone(.2, .46, M('#a9702f'), 0, .98, -.2, 4); f.scale.x = .3; f.rotation.x = -.5; const m = ball(.23, .03, .85, r, 0, .46, .24); m.scale.x = 1.1; eyes(.27, .72, .24, .055);
        for (let i = 0; i < 6; i++) { const x = (i - 2.5) * .075; const u = cone(.035, .12, ivory, x, .6, .42 - Math.abs(x) * .5, 5); u.rotation.x = Math.PI; if (i < 5) cone(.035, .11, ivory, x + .037, .34, .42 - Math.abs(x) * .5, 5); }
        each(s => { const q = cone(.13, .42, a, s * .44, .3, .02, 4); q.scale.z = .3; q.rotation.z = s * -2; }); ball(.6, .16, .22, s0, 0, .06, 0); for (let i = 0; i < 5; i++) ball(.13, .3, .6, s0, Math.cos(i * 1.26) * .55, .1, Math.sin(i * 1.26) * .55); },
      hanasasori() { const a = M('#9a62bd'), b = M('#7d4a9e'), p = M('#ff7fb2');
        for (let i = 0; i < 4; i++) ball(.27 - i * .035, .06, .7, i % 2 ? b : a, 0, .26, .2 - i * .2); eyes(.1, .4, .4, .055); rod(b, .075, [0, .3, -.45], [0, .56, -.62], [0, .86, -.58], [0, 1.06, -.36]);
        for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3; ball(.11, .05, .8, p, Math.cos(t) * .16, 1.12 + Math.sin(t) * .16, -.28); } ball(.1, .03, 1, M('#ffd65c'), 0, 1.12, -.2);
        each(s => { for (let i = 0; i < 3; i++) rod(b, .03, [s * .18, .24, .12 - i * .18], [s * .42, .32, .14 - i * .22], [s * .54, .03, .16 - i * .26]); rod(b, .05, [s * .2, .26, .3], [s * .42, .3, .46]); ball(.12, .05, .8, a, s * .46, .32, .54); each(t => { const q = cone(.045, .2, a, s * .46 + t * .06, .32, .7, 6); q.rotation.x = Math.PI / 2; }); }); },
      numaoni() { const a = M('#6a3590'), b = M('#2b1240');
        ball(.42, .12, 1.05, a, 0, .42, 0); ball(.27, .1, .7, M('#a872cc'), 0, .32, .22); eyes(.16, .58, .34, .09, '#ffd65c');
        each(s => { cone(.09, .4, ivory, s * .24, .92, 0).rotation.z = -s * .4; ball(.12, .1, 1.5, a, s * .43, .36, .1).rotation.z = s * .5; ball(.14, .1, .6, b, s * .2, .06, .12); for (let i = 0; i < 2; i++) cone(.03, .09, ivory, s * (.05 + i * .08), .36, .42, 5).rotation.x = Math.PI; });
        for (let i = 0; i < 3; i++) cone(.08, .2, b, 0, .82 - i * .18, -.2 - i * .1, 5).rotation.x = -.7 - i * .3; },
      oguchi() { const a = M('#7fb93c'), l = M('#d9e8a0');
        ball(.46, .08, .82, a, 0, .4, -.02); const m = ball(.34, .03, .5, M('#7a2338'), 0, .42, .24); m.scale.x = 1.12; const lip = add(new T.TorusGeometry(.33, .045, 7, 22), l, 0, .42, .33); lip.scale.y = .56; ball(.17, .04, .4, M('#ff8fa3'), 0, .33, .42);
        each(s => { ball(.14, .03, 1, a, s * .24, .78, .1); ball(.18, .1, .7, a, s * .44, .14, -.06); for (let i = 0; i < 3; i++) ball(.05, .05, .6, l, s * (.4 + i * .09), .04, .22 - i * .04); }); eyes(.24, .82, .2, .085); for (const [x, y, z] of [[.1, .78, -.14], [-.16, .74, -.22], [.3, .6, -.2]]) ball(.07, .1, .6, M('#5d8f28'), x, y, z); }
    };
    K[id](); return shadow(outline(weld(g)));
  }

  window.Hunt3D = {
    create(host, onPick) {
      const ren = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      ren.outputEncoding = T.sRGBEncoding; ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false;
      let ratio = Math.min(window.devicePixelRatio || 1, 2); ren.setPixelRatio(ratio);
      const cv = ren.domElement; cv.id = 'map3d'; cv.tabIndex = 0; cv.setAttribute('role', 'application'); cv.setAttribute('aria-label', '3D地図。矢印キーでマスを選べます'); host.append(cv);
      const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .5, 120);
      scene.add(new T.HemisphereLight(col('#bfe0ee'), col('#4a3a2c'), .55)); const back = new T.DirectionalLight(col('#7fc4e8'), .32); back.position.set(8, 6, -12); scene.add(back);
      const sun = new T.DirectionalLight(col('#ffe2b0'), 1.25); sun.position.set(-10, 13, 6); sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 40 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; scene.add(sun);
      const uHide = { value: -1 }, uPx = { value: 600 };
      let calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      let world = null, hgt = null, beasts = [], tokens = new T.Group(), ring = null, boss = null, known = 0, on = false, raf = 0, last = 0, slow = 0, frames = 0;
      scene.add(tokens);

      // ---- 地形 ----
      function build(z) {
        if (world) { scene.remove(world); world.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.userData.own) { m.material.uniforms.map.value.dispose(); m.material.dispose(); } }); }
        world = new T.Group(); scene.add(world); beasts = []; clearTokens(); select(null); if (boss) { scene.remove(boss); boss = null; }
        const M = z.map, rng = H.makeRng(z.seed + 77), TN = H.TERRAINS, near = H.ALL.map(i => [i, ...H.NEAR[i]]);
        const cellAt = (x, y) => { let b = -1, d = 9; const c0 = Math.floor(x / 1.5 + 5.5); for (const c of [c0, c0 + 1]) { if (c < 0 || c > 11) continue; const r = clamp(Math.round(y / SQ + 4.25 - (c & 1) / 2), 0, 8), i = r * 12 + c, q = Math.hypot(X(i) - x, Z(i) - y); if (q < d) { d = q; b = i; } } return d < 1.05 ? b : -1; };
        // マスごとの形。縁はどのマスも平らで、真ん中だけを地形の形に彫る
        const sx = z.seed % 97, RIM = [.10, .12, -.5, .09, .05], kind = H.ALL.map(i => TN.indexOf(M.terrain[i]));
        const peaks = H.ALL.map(i => { if (kind[i] !== 1) return []; const a = rng() * 6.28, far = !!M.build[i], k = [];
          if (far) for (let n = 0; n < 4; n++) { const b = a + n * 1.57; k.push([X(i) + Math.cos(b) * .62, Z(i) + Math.sin(b) * .62, .22 + rng() * .2, .3]); }
          else { k.push([X(i) + Math.cos(a) * .12, Z(i) + Math.sin(a) * .12 - .05, .66 + rng() * .36, .64]); for (let n = 0; n < 2; n++) { const b = a + 2 + n * 2.1 + rng() * .6; k.push([X(i) + Math.cos(b) * .42, Z(i) + Math.sin(b) * .42, .28 + rng() * .24, .38]); } }
          return k; });
        const duneA = H.ALL.map(() => rng() * .9 - .45), edgeOf = (c, x, y) => { const a = Math.abs(x - X(c)), b = Math.abs(y - Z(c)); return Math.max(b, a * .8660254 + b * .5) / .8660254; };
        hgt = (x, y) => {
          const c = cellAt(x, y); if (c < 0) return -.4; const k = kind[c], e = edgeOf(c, x, y), f = smooth(.97, .66, e), n = noise(x * 2.1 + sx, y * 2.1); let h = RIM[k];
          if (k === 0) h += f * (.05 + n * .09);
          if (k === 1) { let m = 0; for (const q of peaks[c]) { const d = Math.hypot(x - q[0], y - q[1]) / q[3]; if (d < 1) m = Math.max(m, q[2] * Math.pow(1 - d, 1.12)); } h += f * (m + Math.max(0, n) * .1); }
          if (k === 3) { const u = (x - X(c)) * Math.cos(duneA[c]) + (y - Z(c)) * Math.sin(duneA[c]) + n * .18, w = ((u * 1.9 + 2.3) % 1 + 1) % 1; h += f * (.02 + .17 * (w < .68 ? w / .68 : (1 - w) / .32)); }
          if (k === 4) h += f * (-.10 + noise(x * 1.5 + 40, y * 1.5 + sx) * .5);
          return h;
        };
        hgt.cell = cellAt;

        // 六角マスを輪切りに割る。内側の点は少しずらして、面の大きさをそろえすぎない
        const RINGS = [0, .24, .44, .62, .79, .925, 1], FIT = .968;
        function tess(c, out, rings) { // out(三角形の3点)。点は [x, z, 輪の位置]
          const n = rings.length - 1, pt = (e, i, j) => { const A = e * Math.PI / 3, B = A + Math.PI / 3, p = rings[i] * FIT, q = i ? j / i : 0, x = X(c) + p * (Math.cos(A) * (1 - q) + Math.cos(B) * q), y = Z(c) + p * (Math.sin(A) * (1 - q) + Math.sin(B) * q), w = i && i < n - 1 ? .07 : 0; return [x + noise(x * 5.3, y * 5.3 + 7) * w, y + noise(x * 5.3 + 31, y * 5.3) * w, i / n]; };
          for (let e = 0; e < 6; e++) for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { out(pt(e, i, j), pt(e, i + 1, j + 1), pt(e, i + 1, j)); if (j < i) out(pt(e, i, j), pt(e, i, j + 1), pt(e, i + 1, j + 1)); }
        }
        const pal = [['#6cb052', '#4f9a4a', '#3c8346'], ['#747b8f', '#565d72', '#98a0b2'], [], ['#e9b04f', '#d4943a', '#f4cb78'], ['#6d4a86', '#593c70', '#846f86']].map(a => a.map(col)), snow = col('#f4f8ff'), rimC = [col('#8fcf63'), col('#a4abbd'), null, col('#ffd98c'), col('#9a74b4')], under = [col('#5b4632'), col('#4c4f5c'), col('#1c6f96'), col('#a9753c'), col('#35244a')];
        const pos = [], cc = [], t = new T.Color(), fr = H.makeRng(z.seed + 5), tri = (p, k) => { for (const v of p) pos.push(v[0], v[1], v[2]); for (let i = 0; i < 3; i++) cc.push(k.r, k.g, k.b); };
        for (const c of H.ALL) {
          const k = kind[c];
          if (k !== 2) tess(c, (...v) => {
            const last = v.some(p => p[2] === 1), p = v.map(q => [q[0], hgt(q[0], q[1]) - (q[2] === 1 ? .05 : 0), q[1]]), my = (p[0][1] + p[1][1] + p[2][1]) / 3, mx = (p[0][0] + p[1][0] + p[2][0]) / 3, mz = (p[0][2] + p[1][2] + p[2][2]) / 3;
            const ux = p[1][0] - p[0][0], uy = p[1][1] - p[0][1], uz = p[1][2] - p[0][2], wx = p[2][0] - p[0][0], wy = p[2][1] - p[0][1], wz = p[2][2] - p[0][2], ny = Math.abs(uz * wx - ux * wz) / (Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) || 1), n = noise(mx * 1.3 + 8, mz * 1.3) + .5;
            t.copy(pal[k][0]).lerp(pal[k][1], clamp(n, 0, 1));
            if (k === 0) t.lerp(pal[0][2], fr() * .45);
            if (k === 1) { t.lerp(pal[1][2], smooth(.55, 1, ny) * .6); if (my > .46 + n * .14) t.lerp(snow, .96); }
            if (k === 3) t.lerp(pal[3][2], smooth(.1, .3, my) * .8).lerp(pal[3][1], (1 - ny) * 1.2);
            if (k === 4 && my > .03) t.lerp(pal[4][2], .55);
            if (last) t.lerp(rimC[k], .55); t.multiplyScalar(.92 + fr() * .16); tri(p, t);
          }, RINGS);
          for (let e = 0; e < 6; e++) { // タイルの側面。上は地層の色、下は暗く
            const A = e * Math.PI / 3, B = A + Math.PI / 3, a = [X(c) + Math.cos(A) * FIT, Z(c) + Math.sin(A) * FIT], b = [X(c) + Math.cos(B) * FIT, Z(c) + Math.sin(B) * FIT], top = k === 2 ? LEVEL - .03 : RIM[k] - .05;
            [[top, top - .13, 1], [top - .13, -.52, .5]].forEach(([y0, y1, m]) => { t.copy(under[k]).multiplyScalar(m * (.94 + fr() * .12)); tri([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]]], t); tri([[a[0], y0, a[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], t); });
          }
        }
        const mesh = (p, i, m, extra) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); Object.keys(extra).forEach(k => g.setAttribute(k, new T.Float32BufferAttribute(...extra[k]))); g.setIndex(i); const o = new T.Mesh(g, m); world.add(o); return o; };
        { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(cc, 3)); g.computeVertexNormals(); const land = new T.Mesh(g, mats.ground); land.receiveShadow = land.castShadow = true; world.add(land); }

        // 水面：海は岸までの近さ、沼は深さを持たせる
        { const p = [], dp = [], sw = [], shore = H.ALL.map(i => kind[i] === 2 ? H.NEAR[i].filter(n => kind[n] !== 2).map(n => [(X(n) - X(i)) / SQ, (Z(n) - Z(i)) / SQ]) : []);
          for (const c of H.ALL) if (kind[c] === 2 || kind[c] === 4) tess(c, (...v) => { for (const q of v) { p.push(q[0], LEVEL, q[1]); sw.push(kind[c] === 4 ? 1 : 0); dp.push(kind[c] === 4 ? (q[2] === 1 ? -.1 : LEVEL - hgt(q[0], q[1])) : Math.min(1, ...shore[c].map(d => .8660254 - (q[0] - X(c)) * d[0] - (q[1] - Z(c)) * d[1]))); } }, kind[c] === 4 ? RINGS : [0, .25, .5, .75, 1]);
          const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('aDep', new T.Float32BufferAttribute(dp, 1)); g.setAttribute('aSw', new T.Float32BufferAttribute(sw, 1)); const w = new T.Mesh(g, mats.water); w.renderOrder = 2; world.add(w); }

        // ---- 生えている物 ----
        const L = {}, put = (k, x, y, z2, s, ry, c, sy, tilt) => (L[k] = L[k] || []).push([x, y, z2, s, ry || 0, c, sy || s, tilt || 0]);
        const spot = (c, r0, r1) => { const a = rng() * 6.283, r = r0 + Math.sqrt(rng()) * (r1 - r0); return [X(c) + Math.cos(a) * r, Z(c) + Math.sin(a) * r]; };
        const greens = ['#2b7343', '#37894a', '#4f9440', '#256150', '#2f7d56'].map(col), tips = ['#4c9a58', '#5fb05c', '#7cb956', '#3f8a6c', '#55a674'].map(col), greys = ['#8f939e', '#a9adb8', '#787c89'].map(col), sands = ['#c99a58', '#b8884c'].map(col);
        for (const c of H.ALL) {
          const te = M.terrain[c], r0 = M.build[c] ? .5 : .08, got = [];
          const place = (n, gap, fn, dry) => { for (let i = 0, t2 = 0; i < n && t2 < n * 14; t2++) { const [x, y] = spot(c, r0, .74), h = hgt(x, y); if (dry && h < LEVEL + .02 || got.some(g => Math.hypot(g[0] - x, g[1] - y) < gap)) continue; got.push([x, y]); fn(x, h, y); i++; } };
          if (te === TN[0]) place(9, .24, (x, h, y) => {
            const s = .8 + rng() * .5, g = greens[rng() * greens.length | 0]; put('trunk', x, h - .02, y, s, 0);
            if (rng() < .74) { const ry = rng() * 6; for (let b = 0; b < 3; b++) put('cone', x, h + s * (.12 + b * .14), y, s * (1 - b * .25), ry + b, b === 2 ? tips[greens.indexOf(g)] : g); } else for (let b = 0; b < 3; b++) put('leaf', x + (b ? (rng() - .5) * .16 : 0), h + s * (.3 + (b ? rng() * .06 : .1)), y + (b ? (rng() - .5) * .16 : 0), s * (b ? .75 : 1), rng() * 6, g);
          });
          if (te === TN[1]) { place(3, .3, (x, h, y) => { if (h < .4) put('rock', x, h, y, .4 + rng() * .6, rng() * 6, greys[rng() * 3 | 0]); }); place(2, .3, (x, h, y) => { if (h < .34) for (let b = 0; b < 3; b++) put('cone', x, h + (.1 + b * .13) * .7, y, .7 * (1 - b * .24), 0, greens[3]); }); }
          if (te === TN[2] && rng() < .35) place(1, .3, (x, h, y) => put('rock', x, LEVEL - .04, y, .8 + rng() * .5, rng() * 6, greys[2]));
          if (te === TN[3]) { place(rng() < .6 ? 2 : 1, .4, (x, h, y) => put('cactus', x, h - .02, y, .75 + rng() * .5, rng() * 6)); place(2, .25, (x, h, y) => put('rock', x, h, y, .3 + rng() * .5, rng() * 6, sands[rng() * 2 | 0])); }
          if (te === TN[4]) { place(9, .14, (x, h, y) => put('reed', x, Math.max(h, LEVEL - .08), y, .8 + rng() * .6, rng() * 6)); place(3, .2, (x, h, y) => { if (h < LEVEL) put('pad', x, LEVEL + .012, y, .7 + rng() * .7, rng() * 6); }); place(1, .3, (x, h, y) => put('dead', x, h - .03, y, .8 + rng() * .4, rng() * 6)); }
          if (te === TN[0]) for (let i = 0; i < 6; i++) { const [x, y] = spot(c, r0, .8), h = hgt(x, y); if (h > LEVEL + .02) put('tuft', x, h, y, .7 + rng() * .6, rng() * 6, greens[rng() * 3 | 0]); }
        }
        const D = new T.Object3D();
        for (const k in L) for (const [g, m, no] of parts[k]) {
          const o = new T.InstancedMesh(g, m, L[k].length);
          L[k].forEach((v, i) => { D.position.set(v[0], v[1], v[2]); D.rotation.set(0, v[4], 0); D.scale.set(v[3], v[6], v[3]); D.updateMatrix(); o.setMatrixAt(i, D.matrix); if (v[5]) o.setColorAt(i, v[5]); });
          o.frustumCulled = false; o.castShadow = o.receiveShadow = !no; o.userData.no = no; world.add(o);
        }

        // 建物・縄張り・名札
        for (const c of H.ALL) {
          const b = M.build[c], x = X(c), y = Z(c);
          if (b) {
            const g = new T.Group(), lamp = mats.lamp, k = mat(BCOL[b.color], { roughness: .7 }), st = mat('#cfc8ba'), wd = mat('#3a2a22'), add = (ge, m) => g.add(new T.Mesh(ge, m));
            if (b.type === '祠') {
              const roof = (w, h, d, x, y, z2) => { const v = []; for (const sx of [-1, 1]) for (const [zz, yy] of [[-d, 0], [-d * .45, h * .42], [0, h], [d * .45, h * .42], [d, 0]]) v.push(x + sx * w, y + yy, z2 + zz); const ix = []; for (let q3 = 0; q3 < 4; q3++) ix.push(q3, q3 + 5, q3 + 1, q3 + 1, q3 + 5, q3 + 6); ix.push(0, 1, 2, 0, 2, 3, 0, 3, 4, 5, 7, 6, 5, 8, 7, 5, 9, 8, 0, 4, 5, 4, 9, 5); const ge = new T.BufferGeometry(); ge.setAttribute('position', new T.Float32BufferAttribute(v, 3)); ge.setIndex(ix.reverse()); const f = ge.toNonIndexed(); f.computeVertexNormals(); return f; };
              add(box(.5, .1, .4, 0, .05, -.2), st); add(box(.36, .26, .24, 0, .23, -.22), mat('#d9b98a')); add(box(.14, .18, .03, 0, .2, -.09), lamp); add(roof(.32, .26, .3, 0, .36, -.2), k);
              for (const s2 of [-1, 1]) { add(cyl(.04, .05, .72, 8, s2 * .27, .36, .27), k); add(box(.13, .07, .13, s2 * .27, .03, .27), wd); }
              add(box(.92, .09, .13, 0, .78, .27), k); add(box(.98, .035, .15, 0, .84, .27), wd); add(box(.66, .06, .07, 0, .58, .27), k); add(box(.07, .14, .05, 0, .68, .27), st);
            }
            else { add(cyl(.25, .3, .12, 8, 0, .06, 0), st); add(cyl(.19, .23, .62, 8, 0, .42, 0), k); add(cyl(.27, .22, .12, 8, 0, .78, 0), st); for (let i = 0; i < 6; i++) add(box(.1, .13, .1, Math.cos(i * 1.047) * .22, .9, Math.sin(i * 1.047) * .22), k); add(box(.09, .16, .06, 0, .2, .21), wd); add(box(.07, .13, .06, 0, .55, .19), lamp); add(cyl(.012, .012, .5, 5, 0, 1.05, 0), wd); add(box(.24, .14, .015, .12, 1.22, 0), k); }
            g.position.set(x, Math.max(LEVEL, Math.min(hgt(x, y), hgt(x + .25, y), hgt(x - .25, y), hgt(x, y + .25), hgt(x, y - .25))), y);
            const base = new T.Mesh(cyl(.4, .46, .5, 8, 0, -.23, 0), st); g.add(base); g.scale.setScalar(1.12); world.add(shadow(outline(weld(g))));
          }
        }
        { const cw = 144, ch = 48, tex = canvasTex(1024, 768, g2 => { g2.font = '700 36px sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineWidth = 9; g2.lineJoin = 'round'; g2.strokeStyle = '#0a1d20'; g2.fillStyle = '#fff'; for (const c of H.ALL) { const x = c % 7 * cw + 72, y = (c / 7 | 0) * ch + 25, s = H.cellName(c) + ' ' + M.terrain[c][0]; g2.strokeText(s, x, y); g2.fillText(s, x, y); } });
          const p = [], of = [], uv = [], id = [], ix = []; for (const c of H.ALL) { const x = X(c), y = Z(c) - .64, h = Math.max(LEVEL, hgt(x, y)) + .1, u = c % 7 * cw / 1024, v = 1 - (c / 7 | 0) * ch / 768, k = c * 4; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { p.push(x, h, y); of.push((a - .5) * .96, (.5 - b) * .32); uv.push(u + a * cw / 1024, v - b * ch / 768); id.push(c); } ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
          const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('aOf', new T.Float32BufferAttribute(of, 2)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('aId', new T.Float32BufferAttribute(id, 1)); g.setIndex(ix);
          const m = new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { map: { value: tex }, uHide: uHide }, vertexShader: 'attribute vec2 aOf;attribute float aId;uniform float uHide;varying vec2 vUv;void main(){vUv=uv;vec4 q=modelViewMatrix*vec4(position,1.);q.xy+=aOf*(abs(aId-uHide)<.5?0.:1.);gl_Position=projectionMatrix*q;}', fragmentShader: 'uniform sampler2D map;varying vec2 vUv;void main(){gl_FragColor=texture2D(map,vUv);if(gl_FragColor.a<.02)discard;}' });
          const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 5; o.userData.own = true; world.add(o); }
        // 森の光の粒と、沼の燐光
        { const p = [], k = []; for (const c of H.ALL) { const n = kind[c] === 4 ? 4 : kind[c] === 0 ? 2 : 0; for (let i = 0; i < n; i++) { const [x, y] = spot(c, 0, .8); p.push(x, .25 + rng() * .75, y); k.push(rng(), kind[c] === 4 ? 1 : 0); } }
          if (p.length) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('aK', new T.Float32BufferAttribute(k, 2)); const o = new T.Points(g, mats.motes); o.frustumCulled = false; o.renderOrder = 4; world.add(o); } }
        [H.BEASTS[0], H.BEASTS[1]].forEach((name, bi) => {
          const cells = H.ALL.filter(c => M.beast[c] === name), seg = [], band = [];
          for (const c of cells) for (let e = 0; e < 6; e++) {
            const a = (e + .5) * Math.PI / 3; if (H.NEAR[c].some(n => M.beast[n] === name && Math.hypot(X(n) - X(c) - SQ * Math.cos(a), Z(n) - Z(c) - SQ * Math.sin(a)) < .1)) continue;
            const at = (u, r) => { const A = e * Math.PI / 3, B = A + Math.PI / 3; return [X(c) + r * (Math.cos(A) * (1 - u) + Math.cos(B) * u), Z(c) + r * (Math.sin(A) * (1 - u) + Math.sin(B) * u)]; };
            const pt = (u, r) => [...at(u, r), Math.max(LEVEL, ...[.95, .86, .77].map(q => hgt(...at(u, q))))]; // 帯は幅の向きに水平。斜面でも線が埋もれない
            for (let s = 0; s < 24; s++) { const u = s / 24, w = u + 1 / 24; band.push([pt(u, .955), pt(w, .955), pt(u, .765), pt(w, .765)]); if (bi && (s + 6) % 8 > 3) continue; seg.push([pt(u, .915), pt(w, .915), pt(u, .81), pt(w, .81)]); }
          }
          // 縁取りの帯を下に敷き、どの地形の上でも線が見えるようにする
          [[band, bi ? mats.dark : mats.white, .06], [seg, bi ? mats.white : mats.red, .095]].forEach(([list, mt, up], n) => { const p = [], ix = []; list.forEach(q2 => { const k = p.length / 3; q2.forEach(v => p.push(v[0], v[2] + up, v[1])); ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }); mesh(p, ix, mt, {}).renderOrder = 3 + n; });
          // 縄張りごとに1頭
          const left = new Set(cells);
          while (left.size) {
            const grp = [left.values().next().value]; left.delete(grp[0]); for (let i = 0; i < grp.length; i++) H.NEAR[grp[i]].forEach(n => { if (left.delete(n)) grp.push(n); });
            const mx = grp.reduce((s, c) => s + X(c), 0) / grp.length, mz = grp.reduce((s, c) => s + Z(c), 0) / grp.length;
            const home = grp.filter(c => !M.build[c] && M.terrain[c] !== TN[2]).sort((a, b) => Math.hypot(X(a) - mx, Z(a) - mz) - Math.hypot(X(b) - mx, Z(b) - mz))[0] ?? grp[0];
            const o = bi ? wingBeast() : hornBeast(); o.userData = { bi, x: bi ? mx : X(home), z: bi ? mz : Z(home), ph: rng() * 6 }; world.add(o); beasts.push(o);
          }
        });
        moveBeasts(0); ren.shadowMap.needsUpdate = true;
      }
      const v3 = new T.Vector3();
      function moveBeasts(t) {
        beasts.forEach(o => { const u = o.userData, a = t * (u.bi ? .5 : .16) + u.ph, r = u.bi ? .95 : .3;
          const x = u.x + Math.cos(a) * r, z = u.z + Math.sin(a) * r; o.position.set(x, u.bi ? 1.55 + Math.sin(t * 1.1 + u.ph) * .1 : Math.max(LEVEL, hgt(x, z)) + Math.abs(Math.sin(t * 3 + u.ph)) * .02, z); o.rotation.y = -a - Math.PI / 2; o.scale.setScalar(u.bi ? 1.05 : .95);
          if (o.wings) o.wings.forEach((w, i) => { w.rotation.x = (i ? -1 : 1) * Math.sin(t * 5 + u.ph) * .5; }); });
      }

      // ---- 素材と部品 ----
      const mats = {
        ground: mat(null, { vertexColors: true, side: T.DoubleSide, shadowSide: T.BackSide, roughness: .8 }, { ground: true }),
        lamp: new T.MeshBasicMaterial({ color: col('#ffcf70') }), dark: new T.MeshBasicMaterial({ color: col('#0b1424'), side: T.DoubleSide }), red: new T.MeshBasicMaterial({ color: col('#f0180f'), side: T.DoubleSide }), white: new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }),
        // 水：頂点だけを揺らし、面ごとに平らに光らせる（切り子のような海）。沼は暗い水に燐光
        water: new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, extensions: { derivatives: true }, uniforms: Object.assign({ uSun: { value: sun.position.clone().normalize() } }, U),
          vertexShader: `attribute float aDep,aSw;uniform float uTime;varying float vD,vS;varying vec3 vWp;
void main(){vec3 p=position;float a=(1.-aSw)*.9+.1;p.y+=(sin(p.x*2.3+uTime*1.3+p.z*.7)*.022+sin(p.z*3.1-uTime*1.7+p.x*1.1)*.018+sin((p.x+p.z)*5.3+uTime*2.1)*.009)*a;vD=aDep;vS=aSw;vWp=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
          fragmentShader: HEX.replace('varying vec3 vWp;', '') + `varying float vD,vS;varying vec3 vWp;uniform float uTime;uniform vec3 uSun;
void main(){if(vS>.5&&vD<-.02)discard;vec3 N=normalize(cross(dFdx(vWp),dFdy(vWp)));if(N.y<0.)N=-N;N=normalize(vec3(N.x*2.2,N.y,N.z*2.2));vec3 V=normalize(cameraPosition-vWp),R=normalize(uSun+V);
float f=pow(1.-max(dot(N,V),0.),3.),d=max(dot(N,uSun),0.);
vec3 c=mix(vec3(.05,.50,.58),vec3(.012,.17,.40),smoothstep(.0,.75,vD));c*=.55+.75*d;c+=vec3(.35,.68,.80)*f*.42+vec3(1.,.90,.68)*smoothstep(.90,.99,dot(N,R))*.5;
float w=.055+.03*sin(uTime*1.2+vWp.x*3.+vWp.z*2.);c=mix(c,vec3(.90,.98,1.),(1.-smoothstep(w,w+.05,vD))*.85+(1.-smoothstep(.0,.03,abs(vD-.2-w)))*.28);
vec3 s=mix(vec3(.10,.05,.16),vec3(.035,.02,.075),smoothstep(0.,.14,vD))*(.6+.7*d)+vec3(.20,.55,.42)*(1.-smoothstep(.0,.035,abs(vD-.012)))*(.55+.25*sin(uTime*1.5+vWp.x*4.))+vec3(.45,.35,.6)*f*.3;
c=mix(c,s,vS);c*=1.-.18*cloud(vWp.xz,uTime);gl_FragColor=vec4(c,1.);
#include <encodings_fragment>
gl_FragColor.rgb=show(gl_FragColor.rgb,vWp.xz,uTime,1.);}` }),
        motes: new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: Object.assign({ uPx: uPx }, U),
          vertexShader: 'attribute vec2 aK;uniform float uTime,uPx;varying vec2 vK;void main(){vec3 p=position;float t=uTime*(.25+aK.x*.3)+aK.x*40.;p.x+=sin(t)*.28;p.z+=cos(t*.8)*.28;p.y+=sin(t*1.3)*.14;vK=vec2(.35+.65*pow(.5+.5*sin(uTime*(1.+aK.x)+aK.x*60.),2.),aK.y);vec4 q=modelViewMatrix*vec4(p,1.);gl_PointSize=uPx*.15/-q.z;gl_Position=projectionMatrix*q;}',
          fragmentShader: 'varying vec2 vK;void main(){float d=length(gl_PointCoord-.5)*2.;float a=(pow(max(0.,1.-d),2.)+smoothstep(.3,.1,d))*vK.x;gl_FragColor=vec4(mix(vec3(1.,.82,.35),vec3(.45,1.,.82),vK.y)*a*.75,1.);}' })
      };
      const cone = facet(new T.ConeGeometry(.2, .31, 6)); cone.translate(0, .1, 0);
      const tuft = new T.BufferGeometry(); { const p = []; for (let i = 0; i < 5; i++) { const a = i * 1.26, c = Math.cos(a), s = Math.sin(a); p.push(c * .02 - s * .012, 0, s * .02 + c * .012, c * .02 + s * .012, 0, s * .02 - c * .012, c * .06, .13, s * .06); } tuft.setAttribute('position', new T.Float32BufferAttribute(p, 3)); tuft.setAttribute('normal', new T.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); }
      const cg = [cyl(.05, .055, .4, 7, 0, .2, 0), cyl(.032, .032, .14, 6, .11, .26, 0), cyl(.032, .032, .1, 6, -.1, .2, 0), box(.1, .045, .045, .06, .2, 0), box(.09, .045, .045, -.05, .16, 0)], cm = mat('#3f9a5b'), wd = mat('#6b4a33'), dm = mat('#5d5142');
      const br = (x, y, r) => { const g = cyl(.012, .022, .24, 5, 0, .12, 0); g.rotateZ(r); g.translate(x, y, 0); return g; };
      const parts = {
        trunk: [[cyl(.025, .04, .26, 6, 0, .12, 0), wd]], cone: [[cone, mat(null, {}, { wind: .05 })]], leaf: [[lumpy(.15, .4, .85), mat(null, {}, { wind: .05 })]],
        rock: [[lumpy(.13, .7, .75), mat(null)]], cactus: cg.map(g => [g, cm]), reed: [[cyl(.006, .01, .3, 4, 0, .15, 0), mat('#7d8a45', {}, { wind: .12 }), true], [cyl(.02, .02, .09, 6, 0, .3, 0), mat('#6b3a20', {}, { wind: .12 }), true]],
        pad: [[cyl(.09, .09, .012, 9), mat('#5f9a4a'), true]], dead: [[cyl(.02, .045, .42, 6, 0, .2, 0), dm], [br(.01, .3, -.8), dm], [br(-.01, .22, .9), dm]], tuft: [[tuft, mat(null, { side: T.DoubleSide }, { wind: .2 }), true]]
      };

      // ---- 盤の枠 ---- 木の枠、真鍮の角金具と足跡、奥の2つの灯り。地図が変わっても作り直さない
      { const tray = new T.Group(), rr = (S2, w, h, q) => { S2.moveTo(-w + q, -h); S2.lineTo(w - q, -h); S2.quadraticCurveTo(w, -h, w, -h + q); S2.lineTo(w, h - q); S2.quadraticCurveTo(w, h, w - q, h); S2.lineTo(-w + q, h); S2.quadraticCurveTo(-w, h, -w, h - q); S2.lineTo(-w, -h + q); S2.quadraticCurveTo(-w, -h, -w + q, -h); return S2; };
        const wm = mat(null, { map: wood, roughness: .62 }, { plain: true }), brass = mat('#d9a441', { roughness: .32, metalness: .35 }, { plain: true }), felt = mat('#16302a', { roughness: 1 }, { plain: true });
        const sh = rr(new T.Shape(), 10.02, 9.02, .7); sh.holes.push(rr(new T.Path(), 9.42, 8.42, .35)); const fg = new T.ExtrudeGeometry(sh, { depth: .62, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 1, curveSegments: 5 }); { const a = fg.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * .11, a.getY(i) * .22); } fg.rotateX(-Math.PI / 2); fg.translate(0, -.72, 0);
        const put = (g, m, c) => { const o = new T.Mesh(g, m); o.receiveShadow = true; o.castShadow = !!c; o.userData.no = true; tray.add(o); return o; };
        put(facet(fg), wm, true); put(box(18.9, .1, 16.9, 0, -.5, 0), felt); put(box(19.4, .2, 17.4, 0, -.64, 0), wm);
        const dots = []; for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const x = -7.7 + i * 1.4, z0 = s * 8.72 + (i % 2 ? .1 : -.1); dots.push([x, z0, .085, .065]); for (const [a, b] of [[.11, -.085], [.15, -.03], [.15, .03], [.11, .085]]) dots.push([x + a, z0 + b, .034, .026]); } // 獣の足跡（Fährte）
        const im = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 8), brass, dots.length + 4), D = new T.Object3D(); dots.forEach((d, i) => { D.position.set(d[0], -.035, d[1]); D.scale.set(d[2], .035, d[3]); D.updateMatrix(); im.setMatrixAt(i, D.matrix); });
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b], i) => { D.position.set(a * 9.62, -.02, b * 8.62); D.scale.set(.27, .09, .27); D.updateMatrix(); im.setMatrixAt(dots.length + i, D.matrix); }); im.receiveShadow = true; im.frustumCulled = false; tray.add(im);
        const fire = new T.MeshBasicMaterial({ color: col('#ffd88a') }), halo = new T.SpriteMaterial({ map: canvasTex(64, 64, g => { const q = g.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, 'rgba(255,196,96,.85)'); q.addColorStop(.35, 'rgba(255,160,60,.28)'); q.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }), blending: T.AdditiveBlending, depthWrite: false });
        for (const s of [-1, 1]) { const g = new T.Group(); g.position.set(s * 9.62, .03, -8.62); const add = (ge, m) => { const o = new T.Mesh(facet(ge), m); o.castShadow = true; g.add(o); }; add(cyl(.2, .24, .1, 6, 0, .05, 0), brass); add(cyl(.13, .16, .34, 6, 0, .27, 0), fire); add(cyl(.06, .25, .16, 6, 0, .52, 0), brass); for (let i = 0; i < 6; i++) add(box(.025, .36, .025, Math.cos(i * 1.047) * .17, .27, Math.sin(i * 1.047) * .17), brass); const h = new T.Sprite(halo); h.scale.set(3.2, 3.2, 1); h.position.y = .3; g.add(h); tray.add(g); }
        scene.add(tray); }

      // ---- 駒・選択・答え ----
      // 駒は、いつも正面を向く大きな札。木や建物に隠れない。✕は四角、○は丸。新しい駒は縁が水色
      const face = (c, yes, hot) => new T.SpriteMaterial({ depthTest: false, depthWrite: false, map: canvasTex(128, 128, g => {
        const shape = (r, f) => { g.fillStyle = f; g.beginPath(); if (yes) g.arc(64, 64, r, 0, 6.3); else { const k = r * .9, q = 16; g.moveTo(64 - k + q, 64 - k); g.arcTo(64 + k, 64 - k, 64 + k, 64 + k, q); g.arcTo(64 + k, 64 + k, 64 - k, 64 + k, q); g.arcTo(64 - k, 64 + k, 64 - k, 64 - k, q); g.arcTo(64 - k, 64 - k, 64 + k, 64 - k, q); } g.fill(); };
        shape(63, '#0a1d20'); shape(59, hot ? '#19f0ff' : '#fff'); shape(hot ? 46 : 51, '#0a1d20'); shape(hot ? 42 : 46, c);
        g.strokeStyle = '#0a1d20'; g.lineWidth = 15; g.lineCap = 'round'; g.beginPath(); if (yes) g.arc(64, 64, 20, 0, 6.3); else { g.moveTo(45, 45); g.lineTo(83, 83); g.moveTo(83, 45); g.lineTo(45, 83); } g.stroke(); }) });
      const faces = PCOL.map(c => [false, true].map(yes => [false, true].map(hot => face(c, yes, hot))));
      function clearTokens() { tokens.children.slice().forEach(o => tokens.remove(o)); known = 0; }
      function setMarks(marks, fresh, M) {
        if (marks.length < known) clearTokens();
        for (; known < marks.length; known++) { const o = new T.Sprite(faces[0][0][0]); o.renderOrder = 9; o.userData = { t: known > 0 && on && !calm ? 1 : 0 }; tokens.add(o); }
        const by = {}; marks.forEach((m, i) => (by[m.c] = by[m.c] || []).push(i));
        for (const c in by) { const n = by[c].length, b = M.build[c]; by[c].forEach((i, k) => { // 1つなら大きく真ん中に、増えたら輪に並べる。建物のマスでは建物をよける
          const o = tokens.children[i], m = marks[i], a = H.spin(n, k), r = n === 1 ? 0 : n === 2 ? .36 : .46, x = X(c) + (n === 1 && b ? .45 : Math.cos(a) * r), z = Z(c) + (n === 1 && b ? .4 : .12 + Math.sin(a) * r);
          Object.assign(o.userData, { n, h: Math.max(LEVEL, hgt(X(c), Z(c) + .6)) + .3 }); o.position.set(x, o.userData.h, z); o.material = faces[m.p][m.yes ? 1 : 0][fresh(i) ? 1 : 0]; }); }
        fit();
      }
      function fit() { // 画面上の大きさをほぼ一定に保つ（小さな画面でも読め、近づいても大きくなりすぎない）
        const px = cv.clientWidth / 20.7 / V.zoom || 20; tokens.children.forEach(o => { const u = o.userData; o.scale.setScalar(clamp(24 / px, .3, u.n === 1 ? 1 : u.n === 2 ? .74 : .6)); });
      }
      const glow = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, uniforms: U, vertexShader: 'attribute float aUp;varying float vU;varying vec3 vP;void main(){vU=aUp;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'uniform float uTime;varying float vU;varying vec3 vP;void main(){float a=pow(1.-vU,2.)*(.65+.25*sin(uTime*4.));float s=smoothstep(.86,1.,sin(vP.x*9.+vP.z*7.)*.5+.5)*smoothstep(.12,.0,abs(fract(uTime*.7+vP.x*.6)-vU));gl_FragColor=vec4(mix(vec3(1.,.12,.72),vec3(1.),pow(1.-vU,5.))*a+s,1.);}' });
      const lineM = [new T.MeshBasicMaterial({ color: 0xffffff }), new T.MeshBasicMaterial({ color: col('#ff1fb4') })]; lineM.forEach(m => Object.assign(m, { side: T.DoubleSide, depthTest: false, transparent: true }));
      function select(c) {
        if (ring) { scene.remove(ring); ring.children.forEach(o => o.geometry.dispose()); ring = null; }
        if (c === null || !hgt) return;
        const at = (i, r) => { const e = Math.min(5, i / 8 | 0), u = i / 8 - e, A = e * Math.PI / 3, B = A + Math.PI / 3; return [X(c) + r * (Math.cos(A) * (1 - u) + Math.cos(B) * u), Z(c) + r * (Math.sin(A) * (1 - u) + Math.sin(B) * u)]; };
        const strip = (a, b, m, order) => { const p = [], ix = [], up = []; for (let i = 0; i <= 48; i++) { p.push(...a(i), ...b(i)); up.push(0, 1); if (i < 48) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('aUp', new T.Float32BufferAttribute(up, 1)); g.setIndex(ix); const o = new T.Mesh(g, m); o.renderOrder = order; ring.add(o); };
        const lie = r => i => { const [x, z] = at(i, r); return [x, Math.max(LEVEL, hgt(x, z)) + .09, z]; };
        ring = new T.Group(); scene.add(ring);
        strip(lie(1.03), lie(.78), lineM[0], 6); strip(lie(.98), lie(.84), lineM[1], 7);
        strip(lie(.99), i => { const q2 = lie(.99)(i); q2[1] += 1.1; return q2; }, glow, 8);
      }

      // ---- カメラ ----
      const V = { yaw: 0, tilt: 52, zoom: .93, x: 0, z: .4 }, goal = Object.assign({}, V), PRE = { top: [0, 89.5, 1], slant: [0, 52, .93] };
      let padT = 0, padB = 0, free = 1, first = true; const lean = () => cam.aspect < 1.25 ? 62 : 52; // 縦長の画面では、少し上から見て盤を大きく見せる
      function place() {
        const t = V.tilt * Math.PI / 180, y = V.yaw * Math.PI / 180, f = Math.tan(cam.fov * Math.PI / 360), hh = 8.5 * Math.sin(t) + 1.2 * Math.cos(t) + .3;
        const near = 8.2 * Math.cos(t), dist = (Math.max(hh / (f * free), 10.7 / (f * cam.aspect)) + near * .55) * V.zoom;
        cam.position.set(V.x + Math.sin(y) * Math.cos(t) * dist, Math.sin(t) * dist, V.z + Math.cos(y) * Math.cos(t) * dist);
        cam.up.set(-Math.sin(y) * Math.sin(t), Math.cos(t) + .001, -Math.cos(y) * Math.sin(t)); cam.lookAt(V.x, 0, V.z); cam.updateMatrixWorld();
      }
      const limit = () => { goal.tilt = clamp(goal.tilt, 18, 89.5); goal.zoom = clamp(goal.zoom, .22, 1.3); goal.x = clamp(goal.x, -9, 9); goal.z = clamp(goal.z, -8, 8); };
      const ray = new T.Raycaster(), v2 = new T.Vector2();
      function pick(e) {
        const r = cv.getBoundingClientRect(); v2.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(v2, cam);
        const o = ray.ray.origin, d = ray.ray.direction; if (d.y > -.02) return;
        for (let t = (1.4 - o.y) / d.y, end = (-.3 - o.y) / d.y; t < end; t += .03) { v3.copy(d).multiplyScalar(t).add(o); if (v3.y <= Math.max(LEVEL, hgt(v3.x, v3.z))) { const c = hgt.cell(v3.x, v3.z); if (c >= 0) onPick(c); return; } }
      }
      const pts = new Map(); let moved = 0, gap = 0;
      const pan = (dx, dy) => { const k = 17 * V.zoom / cv.clientHeight, y = V.yaw * Math.PI / 180; goal.x -= (dx * Math.cos(y) + dy * Math.sin(y)) * k; goal.z -= (dy * Math.cos(y) - dx * Math.sin(y)) * k; };
      cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); if (!pts.size) moved = 0; pts.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
      cv.addEventListener('pointermove', e => {
        const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (moved < 7) return;
        if (pts.size === 1) { if (e.buttons & 2 || e.shiftKey) pan(dx, dy); else { goal.yaw -= dx * .28; goal.tilt += dy * .22; } }
        else { const a = [...pts.values()], g = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (gap) goal.zoom *= gap / g; gap = g; pan(dx / 2, dy / 2); }
        limit();
      });
      const up = e => { if (pts.delete(e.pointerId) && e.type === 'pointerup' && !pts.size && moved < 7 && e.button === 0) pick(e); gap = 0; };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault());
      cv.addEventListener('wheel', e => { e.preventDefault(); goal.zoom *= Math.exp(clamp(e.deltaY, -120, 120) * .0012); limit(); }, { passive: false });

      function size() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; ren.setSize(w, h, false); uPx.value = h * ratio / (2 * Math.tan(cam.fov * Math.PI / 360)) * 1.6; cam.aspect = w / h; if (first) { first = false; V.tilt = goal.tilt = lean(); } free = Math.max(.5, 1 - (padT + padB) / h); cam.setViewOffset(w, h, 0, -(padT - padB) / 2 * (free > .5 ? 1 : .5), w, h); }
      const ro = new ResizeObserver(size); ro.observe(host);
      function frame(now) {
        if (!on) return; raf = requestAnimationFrame(frame);
        const gapMs = now - last, dt = Math.min(gapMs / 1000, .1); last = now; if (!calm) U.uTime.value += dt;
        // 重い端末では解像度を下げる
        if (gapMs < 400 && ++frames > 20) { slow = slow * .95 + gapMs * .05; if (slow > 38 && ratio > .8 && frames > 60) { ratio = Math.max(.8, ratio * .8); ren.setPixelRatio(ratio); size(); frames = 0; slow = 0; } }
        const k = calm ? 1 : 1 - Math.exp(-7 * dt); for (const i in V) V[i] += (goal[i] - V[i]) * k;
        if (hgt) {
          moveBeasts(U.uTime.value); 
          tokens.children.forEach(o => { const u = o.userData; if (u.t > 0) { u.t = Math.max(0, u.t - dt * 2.2); o.position.y = u.h + u.t * u.t * 2.2; } }); fit();
          lineM[1].opacity = calm ? 1 : .8 + .2 * Math.sin(now * .006);
          if (boss) { const b = boss.userData; b.t = Math.min(1, b.t + (calm ? 1 : dt * .8)); const e = 1 - Math.pow(1 - b.t, 3); boss.position.y = b.h - 1.1 * (1 - e) + (calm ? 0 : Math.abs(Math.sin(now * .004)) * .07 * e); boss.rotation.y = V.yaw * Math.PI / 180 + (calm ? 0 : Math.sin(now * .0016) * .35); if (b.t < 1) ren.shadowMap.needsUpdate = true; }
        }
        place(); ren.render(scene, cam);
      }
      size();
      return {
        calm: v => { calm = v; },
        canvas: cv, build, info: ren.info,
        pad(t, b) { padT = t; padB = b; size(); },
        update({ marks, fresh, sel, lit, target, map, monster }) {
          setMarks(target === null ? marks : marks.filter(m => m.c !== target), fresh, map); select(target === null ? sel : null); uHide.value = target === null ? -1 : target; U.uOn.value = lit ? 1 : 0;
          for (const i of H.ALL) mask[i * 4] = !lit || lit[i] ? 255 : 0; maskTex.needsUpdate = true;
          if (target !== null && !boss) { boss = quarry(monster); const x = X(target), z = Z(target); boss.userData = { t: 0, h: Math.max(LEVEL, hgt(x, z)) }; boss.position.set(x, -2, z); boss.scale.setScalar(1.25); scene.add(boss); Object.assign(goal, { x, z, zoom: .42, tilt: 38 }); limit(); }
          if (target === null && boss) { scene.remove(boss); boss = null; this.view('slant'); }
        },
        view(n) { if (n === 'top' && goal.tilt > 85) n = 'slant'; /* 真上をもう一度押すと、ななめに戻る */ if (PRE[n]) { const [y, t0, z] = PRE[n], t = n === 'slant' ? lean() : t0; V.yaw = ((V.yaw + 180) % 360 + 360) % 360 - 180; Object.assign(goal, { yaw: y, tilt: t, zoom: z, x: 0, z: .4 }); } else if (n === 'left' || n === 'right') goal.yaw += n === 'left' ? 30 : -30; else { goal.zoom *= n === 'in' ? .8 : 1.25; limit(); } },
        project(c) { Object.assign(V, goal); place(); v3.set(X(c), Math.max(LEVEL, hgt(X(c), Z(c))), Z(c)).project(cam); return [(v3.x + 1) / 2 * cv.clientWidth, (1 - v3.y) / 2 * cv.clientHeight]; },
        active(v) { if (v === on) return; on = v; cancelAnimationFrame(raf); if (v) { size(); last = performance.now(); frames = 0; raf = requestAnimationFrame(frame); } }
      };
    }
  };
})();
