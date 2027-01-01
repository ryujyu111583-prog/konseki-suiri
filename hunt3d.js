// FÄHRTE 対戦版：地図の3D表示（Three.js r128）
// WYRMFALL のアニメ調の陰影・輪郭線・木・風と、蒼海の竜狩りの波・浅瀬の泡・尾根ノイズを、ジオラマ用に作り直したもの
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
  function ridge(x, y) {
    let s = 0, a = .55, p = 1;
    for (let i = 0; i < 4; i++) { let n = Math.max(0, 1 - Math.abs(noise(x + i * 31, y + i * 17)) * 1.55); n *= n; s += n * a * p; p = clamp(n * 1.5, 0, 1); a *= .5; x *= 2.1; y *= 2.1; }
    return s;
  }

  // ---- 全素材に共通：六角マスごとの明暗と、地面の区切り線 ----
  const mask = new Uint8Array(12 * 9 * 4).fill(255);
  const maskTex = new T.DataTexture(mask, 12, 9, T.RGBAFormat); maskTex.magFilter = maskTex.minFilter = T.NearestFilter; maskTex.needsUpdate = true;
  const U = { uTime: { value: 0 }, uMask: { value: maskTex } };
  const HEX = `uniform sampler2D uMask;varying vec3 vWp;
vec2 hexC(float c,vec2 p){float o=mod(c,2.)*.5;return vec2(c,clamp(floor(p.y/1.7320508+4.25-o+.5),0.,8.));}
vec2 hexAt(vec2 c){return vec2((c.x-5.5)*1.5,(c.y-4.25+mod(c.x,2.)*.5)*1.7320508);}
vec2 hexCell(vec2 p){float f=floor(p.x/1.5+5.5);vec2 a=hexC(clamp(f,0.,11.),p),b=hexC(clamp(f+1.,0.,11.),p);return distance(hexAt(a),p)<distance(hexAt(b),p)?a:b;}
float hexLit(vec2 c){return texture2D(uMask,(c+.5)/vec2(12.,9.)).r;}
float hexEdge(vec2 c,vec2 p){vec2 q=abs(p-hexAt(c));return max(q.y,q.x*.8660254+q.y*.5)/.8660254;}
`;
  const TOON_SRC = 'float dotNL = saturate( dot( geometry.normal, directLight.direction ) );';
  const TOON_DST = 'float toonD=dot(geometry.normal,directLight.direction);float dotNL=mix(.22,1.,smoothstep(-.02,.10,toonD)*.82+smoothstep(.45,.62,toonD)*.18);';
  function patch(m, o) {
    o = o || {};
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uMask = U.uMask;
      sh.vertexShader = 'uniform float uTime;varying vec3 vWp;\n' + sh.vertexShader.replace('#include <project_vertex>', `
vec4 wq=vec4(transformed,1.);
#ifdef USE_INSTANCING
wq=instanceMatrix*wq;
#endif
wq=modelMatrix*wq;vWp=wq.xyz;` + (o.wind ? `float wk=max(position.y,0.)*${o.wind.toFixed(3)};transformed.x+=(sin(uTime*1.7+wq.x*1.9+wq.z*1.3)+.5*sin(uTime*3.3+wq.x*4.))*wk;` : '') + '\n#include <project_vertex>');
      sh.fragmentShader = HEX + sh.fragmentShader
        .replace('#include <lights_physical_pars_fragment>', T.ShaderChunk.lights_physical_pars_fragment.replace(TOON_SRC, TOON_DST))
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{float rf=1.-saturate(dot(geometry.normal,geometry.viewDir));totalEmissiveRadiance+=vec3(1.,.9,.72)*smoothstep(.6,.76,rf)*' + (o.ground ? '.0' : '.16') + ';}')
        .replace('#include <tonemapping_fragment>', '#include <tonemapping_fragment>\n{vec2 hc=hexCell(vWp.xz);' + (o.ground ? 'float he=hexEdge(hc,vWp.xz);gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.015,.05,.06),smoothstep(.945,.975,he)*.75);' : '')
          + 'float hl=hexLit(hc);gl_FragColor.rgb=mix(vec3(dot(gl_FragColor.rgb,vec3(.3,.6,.1)))*vec3(.10,.15,.17),gl_FragColor.rgb,hl);}');
    };
    m.customProgramCacheKey = () => 'hunt|' + (o.wind || 0) + '|' + (o.ground ? 1 : 0);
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
  const shadow = g => { g.traverse(m => { if (m.isMesh && !m.userData.ol) { m.castShadow = true; m.receiveShadow = true; } }); return g; };

  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }
  const mottle = canvasTex(256, 256, (g, s) => { // 筆で置いたようなムラ
    g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, s, s); const r = H.makeRng(4242);
    for (let i = 0; i < 520; i++) { const x = r() * s, y = r() * s, w = 4 + r() * 13, h = w * (.35 + r() * .3), a = r() * 3.14, v = 200 + r() * 55 | 0; g.fillStyle = `rgba(${v},${v},${v},.45)`; for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) { g.beginPath(); g.ellipse(x + ox, y + oy, w, h, a, 0, 6.3); g.fill(); } }
  });
  mottle.wrapS = mottle.wrapT = T.RepeatWrapping;

  function box(w, h, d, x, y, z) { const g = new T.BoxGeometry(w, h, d); g.translate(x || 0, y || 0, z || 0); return g; }
  function cyl(a, b, h, n, x, y, z) { const g = new T.CylinderGeometry(a, b, h, n); g.translate(x || 0, y || 0, z || 0); return g; }
  function lumpy(r, k, sy) { const g = new T.SphereGeometry(r, 9, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r, f = 1 - k / 2 + k * (fbm(x * 1.6 + 5, y * 1.6 + z * 1.4, 2) + .5); p.setXYZ(i, x * r * f, y * r * f * sy, z * r * f); } g.computeVertexNormals(); return g; }

  // ---- 生き物 ----
  function hornBeast() {
    const g = new T.Group(), a = mat('#8d3b2a'), b = mat('#f3e2bd'), d = mat('#4a2019'), add = (ge, m) => { const q = new T.Mesh(ge, m); g.add(q); return q; };
    add(lumpy(.2, .15, .85), a).scale.set(1.45, 1, 1); g.children[0].position.y = .26;
    const head = add(lumpy(.12, .1, .95), a); head.position.set(.33, .34, 0); add(box(.1, .07, .1, .44, .3, 0), d);
    for (const s of [-1, 1]) { const h = add(new T.ConeGeometry(.035, .26, 6), b); h.position.set(.35, .5, s * .1); h.rotation.set(s * .7, 0, -.35); for (const x of [-.17, .17]) add(cyl(.045, .05, .2, 6, x, .1, s * .1), d); }
    for (let i = 0; i < 4; i++) { const h = add(new T.ConeGeometry(.04, .12, 5), b); h.position.set(-.2 + i * .12, .46, 0); }
    return shadow(outline(g));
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
    K[id](); return shadow(outline(g));
  }

  window.Hunt3D = {
    create(host, onPick) {
      const ren = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      ren.outputEncoding = T.sRGBEncoding; ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false;
      let ratio = Math.min(window.devicePixelRatio || 1, 2); ren.setPixelRatio(ratio);
      const cv = ren.domElement; cv.id = 'map3d'; cv.tabIndex = 0; cv.setAttribute('role', 'application'); cv.setAttribute('aria-label', '3D地図。矢印キーでマスを選べます'); host.append(cv);
      const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .5, 120);
      scene.add(new T.HemisphereLight(col('#dff2ff'), col('#7a6a4c'), .62));
      const sun = new T.DirectionalLight(col('#fff0d0'), 1.05); sun.position.set(-9, 15, 7); sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 40 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; scene.add(sun);
      let calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      let world = null, hgt = null, beasts = [], tokens = new T.Group(), ring = null, boss = null, known = 0, on = false, raf = 0, last = 0, slow = 0, frames = 0;
      scene.add(tokens);

      // ---- 地形 ----
      function build(z) {
        if (world) { scene.remove(world); world.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.isSprite) { m.material.map.dispose(); m.material.dispose(); } }); }
        world = new T.Group(); scene.add(world); beasts = []; clearTokens(); select(null); if (boss) { scene.remove(boss); boss = null; }
        const M = z.map, rng = H.makeRng(z.seed + 77), TN = H.TERRAINS, near = H.ALL.map(i => [i, ...H.NEAR[i]]);
        const cellAt = (x, y) => { let b = -1, d = 9; const c0 = Math.floor(x / 1.5 + 5.5); for (const c of [c0, c0 + 1]) { if (c < 0 || c > 11) continue; const r = clamp(Math.round(y / SQ + 4.25 - (c & 1) / 2), 0, 8), i = r * 12 + c, q = Math.hypot(X(i) - x, Z(i) - y); if (q < d) { d = q; b = i; } } return d < 1.05 ? b : -1; };
        // その点の地形の混ざり具合（境目だけ混ぜる）
        const wt = [0, 0, 0, 0, 0];
        function weights(x, y, soft) {
          wt.fill(0); let c = cellAt(x, y); if (c < 0) { let b = 99; H.ALL.forEach(i => { const q = Math.hypot(X(i) - x, Z(i) - y); if (q < b) { b = q; c = i; } }); }
          const d0 = Math.hypot(X(c) - x, Z(c) - y); let s = 0;
          for (const i of near[c]) { const k = Math.max(0, 1 - (Math.hypot(X(i) - x, Z(i) - y) - d0) / soft); if (k) { const v = k * k; wt[TN.indexOf(M.terrain[i])] += v; s += v; } }
          for (let i = 0; i < 5; i++) wt[i] /= s; return wt;
        }
        const S = .07, GW = Math.ceil(19.4 / S), GD = Math.ceil(17.6 / S), G = new Float32Array(GW * GD), sx = z.seed % 97;
        for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) {
          const x = i * S - 9.7, y = j * S - 8.8, w = weights(x, y, .55), n = fbm(x * .9 + sx, y * .9, 3); let h = 0;
          if (w[0]) h += w[0] * (.10 + n * .16);
          if (w[1]) h += w[1] * (.16 + ridge(x * .62 + sx, y * .62 + 9) * .95);
          if (w[2]) h += w[2] * (-.46 + n * .1);
          if (w[3]) h += w[3] * (.11 + .09 * Math.pow(1 - Math.abs(Math.sin(x * 1.1 + y * 2.3 + n * 4)), 1.4) + n * .1);
          if (w[4]) h += w[4] * (-.09 + fbm(x * 2.2 + 40, y * 2.2 + sx, 2) * .34);
          G[j * GW + i] = h;
        }
        hgt = (x, y) => { const u = clamp((x + 9.7) / S, 0, GW - 1.001), v = clamp((y + 8.8) / S, 0, GD - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * GW + i; return (G[k] * (1 - a) + G[k + 1] * a) * (1 - b) + (G[k + GW] * (1 - a) + G[k + GW + 1] * a) * b; };
        hgt.cell = cellAt;

        // 六角マスを細かい三角形に割る
        function tess(cells, n, vert) {
          const idx = []; let k = 0;
          for (const c of cells) for (let e = 0; e < 6; e++) {
            const a = e * Math.PI / 3, b = a + Math.PI / 3;
            for (let i = 0; i <= n; i++) for (let j = 0; j <= i; j++) { const p = i / n, q = i ? j / i : 0; vert(X(c) + p * (Math.cos(a) * (1 - q) + Math.cos(b) * q), Z(c) + p * (Math.sin(a) * (1 - q) + Math.sin(b) * q)); }
            const at = (i, j) => k + i * (i + 1) / 2 + j;
            for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { idx.push(at(i, j), at(i + 1, j + 1), at(i + 1, j)); if (j < i) idx.push(at(i, j), at(i, j + 1), at(i + 1, j + 1)); }
            k += (n + 1) * (n + 2) / 2;
          }
          return idx;
        }
        const C = { f: col('#5fa052'), f2: col('#3f7f45'), r: col('#a3a7b2'), r2: col('#6c7080'), sn: col('#f6f8ff'), se: col('#d9c58a'), d: col('#efc56c'), d2: col('#dba24c'), m: col('#7d5f8c'), m2: col('#4b3360'), gr: col('#7f9a5c') };
        const pos = [], nor = [], cc = [], uv = [], t = new T.Color(), q = new T.Color();
        const nrm = (x, y) => { const a = .05, gx = (hgt(x + a, y) - hgt(x - a, y)) / (2 * a), gz = (hgt(x, y + a) - hgt(x, y - a)) / (2 * a), l = 1 / Math.hypot(gx, 1, gz); return [-gx * l, l, -gz * l]; };
        const gi = tess(H.ALL, 9, (x, y) => {
          const h = hgt(x, y), N = nrm(x, y), w = weights(x, y, .22), n = clamp(fbm(x * 1.7, y * 1.7 + 3, 3) + .5, 0, 1);
          pos.push(x, h, y); nor.push(...N); uv.push(x * .3, y * .3); t.setRGB(0, 0, 0);
          const mix = (k, a, b, f) => { q.copy(a).lerp(b, clamp(f, 0, 1)); t.r += q.r * k; t.g += q.g * k; t.b += q.b * k; };
          if (w[0]) mix(w[0], C.f, C.f2, n);
          if (w[1]) { const s = smooth(.52, .72, h + (n - .5) * .2) * smooth(.45, .75, N[1]); q.copy(C.r2).lerp(C.r, n * .6 + N[1] * .4).lerp(C.sn, s); t.r += q.r * w[1]; t.g += q.g * w[1]; t.b += q.b * w[1]; }
          if (w[2]) mix(w[2], C.se, C.r2, smooth(-.15, -.45, h));
          if (w[3]) mix(w[3], C.d, C.d2, n * .7 + (1 - N[1]) * 1.6);
          if (w[4]) mix(w[4], C.m, C.m2, n + smooth(.02, -.12, h) * .5);
          cc.push(t.r, t.g, t.b);
        });
        const mesh = (p, i, m, extra) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); Object.keys(extra).forEach(k => g.setAttribute(k, new T.Float32BufferAttribute(...extra[k]))); g.setIndex(i); const o = new T.Mesh(g, m); world.add(o); return o; };
        const land = mesh(pos, gi, mats.ground, { normal: [nor, 3], color: [cc, 3], uv: [uv, 2] }); land.receiveShadow = true; land.castShadow = true;

        // ジオラマの断面
        { const p = [], c = [], ix = [], N = [], e1 = col('#7a5a3c'), e2 = col('#3c2a20'), wa = col('#2f93b8');
          for (const i of H.ALL) for (let e = 0; e < 6; e++) {
            const a = (e + .5) * Math.PI / 3; if (H.NEAR[i].some(n => Math.hypot(X(n) - X(i) - SQ * Math.cos(a), Z(n) - Z(i) - SQ * Math.sin(a)) < .1)) continue;
            for (let s = 0; s < 8; s++) {
              const pt = k => { const u = k / 8, A = e * Math.PI / 3, B = A + Math.PI / 3; return [X(i) + Math.cos(A) * (1 - u) + Math.cos(B) * u, Z(i) + Math.sin(A) * (1 - u) + Math.sin(B) * u]; };
              const A = pt(s), B = pt(s + 1), hA = hgt(...A), hB = hgt(...B);
              const quad = (a0, b0, a1, b1, c0, c1) => { const k = p.length / 3; p.push(A[0], a0, A[1], B[0], b0, B[1], A[0], a1, A[1], B[0], b1, B[1]); for (const v of [c0, c0, c1, c1]) c.push(v.r, v.g, v.b); for (let n = 0; n < 4; n++) N.push(Math.cos(a), .2, Math.sin(a)); ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); };
              if (Math.min(hA, hB) < LEVEL) quad(Math.max(hA, LEVEL), Math.max(hB, LEVEL), hA, hB, wa, wa);
              quad(hA, hB, -1.15, -1.15, e1, e2);
            }
          }
          mesh(p, ix, mats.side, { normal: [N, 3], color: [c, 3] }); }

        // 水面：深さと沼の度合いを頂点に持たせる
        { const wet = H.ALL.filter(i => near[i].some(n => M.terrain[n] === TN[2] || M.terrain[n] === TN[4])), p = [], dp = [], sw = [];
          const ix = tess(wet, 8, (x, y) => { const w = weights(x, y, .5); p.push(x, LEVEL, y); dp.push(LEVEL - hgt(x, y)); sw.push(w[4] / Math.max(.001, w[4] + w[2])); });
          mesh(p, ix, mats.water, { aDep: [dp, 1], aSw: [sw, 1] }).renderOrder = 2; }

        // ---- 生えている物 ----
        const L = {}, put = (k, x, y, z2, s, ry, c, sy, tilt) => (L[k] = L[k] || []).push([x, y, z2, s, ry || 0, c, sy || s, tilt || 0]);
        const spot = (c, r0, r1) => { const a = rng() * 6.283, r = r0 + Math.sqrt(rng()) * (r1 - r0); return [X(c) + Math.cos(a) * r, Z(c) + Math.sin(a) * r]; };
        const greens = ['#2f7a45', '#3b8f4d', '#569a43', '#2a6a4a'].map(col), greys = ['#8f939e', '#a9adb8', '#787c89'].map(col), sands = ['#c99a58', '#b8884c'].map(col);
        for (const c of H.ALL) {
          const te = M.terrain[c], r0 = M.build[c] ? .5 : .08, got = [];
          const place = (n, gap, fn, dry) => { for (let i = 0, t2 = 0; i < n && t2 < n * 14; t2++) { const [x, y] = spot(c, r0, .74), h = hgt(x, y); if (dry && h < LEVEL + .02 || got.some(g => Math.hypot(g[0] - x, g[1] - y) < gap)) continue; got.push([x, y]); fn(x, h, y); i++; } };
          if (te === TN[0]) place(9, .24, (x, h, y) => {
            const s = .75 + rng() * .5, g = greens[rng() * 4 | 0]; put('trunk', x, h - .02, y, s, 0);
            if (rng() < .6) for (let b = 0; b < 3; b++) put('cone', x, h + s * (.12 + b * .13), y, s * (1 - b * .24), rng() * 6, g); else for (let b = 0; b < 3; b++) put('leaf', x + (b ? (rng() - .5) * .16 : 0), h + s * (.3 + (b ? rng() * .06 : .1)), y + (b ? (rng() - .5) * .16 : 0), s * (b ? .75 : 1), rng() * 6, g);
          });
          if (te === TN[1]) { place(3, .3, (x, h, y) => put('rock', x, h, y, .5 + rng() * .8, rng() * 6, greys[rng() * 3 | 0])); place(2, .3, (x, h, y) => { if (h < .45) for (let b = 0; b < 3; b++) put('cone', x, h + (.1 + b * .13) * .7, y, .7 * (1 - b * .24), 0, greens[3]); }); }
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
            const g = new T.Group(), k = mat(BCOL[b.color]), st = mat('#cfc8ba'), wd = mat('#3a2a22'), add = (ge, m) => g.add(new T.Mesh(ge, m));
            if (b.type === '祠') {
              const roof = (w, h, d, x, y, z2) => { const v = []; for (const sx of [-1, 1]) for (const [zz, yy] of [[-d, 0], [-d * .45, h * .42], [0, h], [d * .45, h * .42], [d, 0]]) v.push(x + sx * w, y + yy, z2 + zz); const ix = []; for (let q3 = 0; q3 < 4; q3++) ix.push(q3, q3 + 5, q3 + 1, q3 + 1, q3 + 5, q3 + 6); ix.push(0, 1, 2, 0, 2, 3, 0, 3, 4, 5, 7, 6, 5, 8, 7, 5, 9, 8, 0, 4, 5, 4, 9, 5); const ge = new T.BufferGeometry(); ge.setAttribute('position', new T.Float32BufferAttribute(v, 3)); ge.setIndex(ix.reverse()); const f = ge.toNonIndexed(); f.computeVertexNormals(); return f; };
              add(box(.5, .1, .4, 0, .05, -.2), st); add(box(.36, .26, .24, 0, .23, -.22), mat('#d9b98a')); add(box(.14, .18, .03, 0, .2, -.09), wd); add(roof(.32, .26, .3, 0, .36, -.2), k);
              for (const s2 of [-1, 1]) { add(cyl(.04, .05, .72, 8, s2 * .27, .36, .27), k); add(box(.13, .07, .13, s2 * .27, .03, .27), wd); }
              add(box(.92, .09, .13, 0, .78, .27), k); add(box(.98, .035, .15, 0, .84, .27), wd); add(box(.66, .06, .07, 0, .58, .27), k); add(box(.07, .14, .05, 0, .68, .27), st);
            }
            else { add(cyl(.25, .3, .12, 8, 0, .06, 0), st); add(cyl(.19, .23, .62, 8, 0, .42, 0), k); add(cyl(.27, .22, .12, 8, 0, .78, 0), st); for (let i = 0; i < 6; i++) add(box(.1, .13, .1, Math.cos(i * 1.047) * .22, .9, Math.sin(i * 1.047) * .22), k); add(box(.09, .16, .06, 0, .2, .21), wd); add(box(.06, .12, .06, 0, .55, .19), wd); add(cyl(.012, .012, .5, 5, 0, 1.05, 0), wd); add(box(.24, .14, .015, .12, 1.22, 0), k); }
            g.position.set(x, Math.max(LEVEL, Math.min(hgt(x, y), hgt(x + .25, y), hgt(x - .25, y), hgt(x, y + .25), hgt(x, y - .25))), y);
            const base = new T.Mesh(cyl(.4, .46, .5, 8, 0, -.23, 0), st); g.add(base); world.add(shadow(outline(g)));
          }
          const s = new T.Sprite(new T.SpriteMaterial({ map: canvasTex(144, 48, (g2) => { g2.font = '700 36px sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineWidth = 9; g2.strokeStyle = '#0a1d20'; g2.strokeText(H.cellName(c) + ' ' + M.terrain[c][0], 72, 25); g2.fillStyle = '#fff'; g2.fillText(H.cellName(c) + ' ' + M.terrain[c][0], 72, 25); }), depthTest: false, transparent: true }));
          s.scale.set(.93, .31, 1); s.position.set(x, Math.max(LEVEL, hgt(x, y - .66)) + .08, y - .66); s.renderOrder = 5; s.userData.c = c; world.add(s);
        }
        [H.BEASTS[0], H.BEASTS[1]].forEach((name, bi) => {
          const cells = H.ALL.filter(c => M.beast[c] === name), seg = [], band = [];
          for (const c of cells) for (let e = 0; e < 6; e++) {
            const a = (e + .5) * Math.PI / 3; if (H.NEAR[c].some(n => M.beast[n] === name && Math.hypot(X(n) - X(c) - SQ * Math.cos(a), Z(n) - Z(c) - SQ * Math.sin(a)) < .1)) continue;
            const at = (u, r) => { const A = e * Math.PI / 3, B = A + Math.PI / 3; return [X(c) + r * (Math.cos(A) * (1 - u) + Math.cos(B) * u), Z(c) + r * (Math.sin(A) * (1 - u) + Math.sin(B) * u)]; };
            const pt = (u, r) => [...at(u, r), Math.max(LEVEL, ...[.98, .88, .78].map(q => hgt(...at(u, q))))]; // 帯は幅の向きに水平。斜面でも線が埋もれない
            for (let s = 0; s < 24; s++) { const u = s / 24, w = u + 1 / 24; band.push([pt(u, .98), pt(w, .98), pt(u, .78), pt(w, .78)]); if (bi && (s + 6) % 8 > 3) continue; seg.push([pt(u, .935), pt(w, .935), pt(u, .825), pt(w, .825)]); }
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
        ground: mat(null, { vertexColors: true, map: mottle }, { ground: true }), side: mat(null, { vertexColors: true, side: T.DoubleSide }),
        dark: new T.MeshBasicMaterial({ color: col('#0b1424'), side: T.DoubleSide }), red: new T.MeshBasicMaterial({ color: col('#f0180f'), side: T.DoubleSide }), white: new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }),
        water: new T.ShaderMaterial({ transparent: true, uniforms: Object.assign({ uSun: { value: sun.position.clone().normalize() }, uNoise: { value: mottle } }, U),
          vertexShader: `attribute float aDep,aSw;uniform float uTime;varying float vD,vS;varying vec3 vWp,vN;
void main(){vec3 p=position;float a=(1.-aSw)*smoothstep(0.,.25,aDep);vec3 n=vec3(0.,1.,0.);
${[[.21, .98, 3.1, .022, 1.5], [-.37, .93, 5.2, .013, 2.1], [.82, .57, 8.3, .008, 2.9], [-.77, .64, 13., .004, 3.8]].map(w => `{float f=dot(vec2(${w[0].toFixed(2)},${w[1].toFixed(2)}),p.xz)*${w[2].toFixed(1)}-uTime*${w[4].toFixed(1)};p.y+=sin(f)*${w[3].toFixed(3)}*a;n.xz-=vec2(${w[0].toFixed(2)},${w[1].toFixed(2)})*cos(f)*${(w[2] * w[3]).toFixed(4)}*a;}`).join('')}
vD=aDep;vS=aSw;vN=n;vec4 w=modelMatrix*vec4(p,1.);vWp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
          fragmentShader: HEX.replace('varying vec3 vWp;', '') + `varying float vD,vS;varying vec3 vWp,vN;uniform float uTime;uniform vec3 uSun;uniform sampler2D uNoise;
void main(){if(vD<-.05)discard;float n1=texture2D(uNoise,vWp.xz*.23+uTime*.012).r,n2=texture2D(uNoise,vWp.zx*.41-uTime*.017).r;
vec3 N=normalize(vN+vec3(n1-.84,0.,n2-.84)*mix(1.5,.4,vS)),V=normalize(cameraPosition-vWp),R=normalize(uSun+V);
float f=pow(1.-max(dot(N,V),0.),4.);
vec3 c=mix(vec3(.08,.50,.62),vec3(.008,.13,.42),smoothstep(.02,.36,vD));c=mix(c,vec3(.55,.80,.92),f*.6);
c+=vec3(1.,.93,.75)*smoothstep(.965,.985,dot(N,R))*.55;
float sh=vD+(n1-.84)*.5,fo=smoothstep(.09,.03,sh)+smoothstep(.02,.0,abs(sh-.14-.025*sin(uTime*1.1)))*.7;c=mix(c,vec3(.93,.98,1.),clamp(fo,0.,1.)*.85);
vec3 s=mix(vec3(.17,.075,.24),vec3(.075,.03,.13),smoothstep(.0,.16,vD));s=mix(s,vec3(.34,.42,.14),smoothstep(.86,.9,n1)*.6);s+=vec3(.5,.4,.6)*f*.35;
c=mix(c,s,smoothstep(.3,.6,vS));float a=mix(mix(.62,.95,smoothstep(0.,.3,vD)),.86,vS)*smoothstep(-.03,.01,vD);
vec2 hc=hexCell(vWp.xz);c=mix(c,vec3(.01,.06,.08),smoothstep(.945,.975,hexEdge(hc,vWp.xz))*.65);
gl_FragColor=vec4(c,a);
#include <encodings_fragment>
gl_FragColor.rgb=mix(vec3(dot(gl_FragColor.rgb,vec3(.3,.6,.1)))*vec3(.25,.32,.35),gl_FragColor.rgb,hexLit(hc));}` })
      };
      const cone = new T.ConeGeometry(.19, .3, 8); cone.translate(0, .1, 0);
      const tuft = new T.BufferGeometry(); { const p = []; for (let i = 0; i < 5; i++) { const a = i * 1.26, c = Math.cos(a), s = Math.sin(a); p.push(c * .02 - s * .012, 0, s * .02 + c * .012, c * .02 + s * .012, 0, s * .02 - c * .012, c * .06, .13, s * .06); } tuft.setAttribute('position', new T.Float32BufferAttribute(p, 3)); tuft.setAttribute('normal', new T.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); }
      const cg = [cyl(.05, .055, .4, 7, 0, .2, 0), cyl(.032, .032, .14, 6, .11, .26, 0), cyl(.032, .032, .1, 6, -.1, .2, 0), box(.1, .045, .045, .06, .2, 0), box(.09, .045, .045, -.05, .16, 0)], cm = mat('#3f9a5b'), wd = mat('#6b4a33'), dm = mat('#5d5142');
      const br = (x, y, r) => { const g = cyl(.012, .022, .24, 5, 0, .12, 0); g.rotateZ(r); g.translate(x, y, 0); return g; };
      const parts = {
        trunk: [[cyl(.025, .04, .26, 6, 0, .12, 0), wd]], cone: [[cone, mat(null, {}, { wind: .05 })]], leaf: [[lumpy(.15, .4, .85), mat(null, {}, { wind: .05 })]],
        rock: [[lumpy(.13, .7, .75), mat(null)]], cactus: cg.map(g => [g, cm]), reed: [[cyl(.006, .01, .3, 4, 0, .15, 0), mat('#7d8a45', {}, { wind: .12 }), true], [cyl(.02, .02, .09, 6, 0, .3, 0), mat('#6b3a20', {}, { wind: .12 }), true]],
        pad: [[cyl(.09, .09, .012, 9), mat('#5f9a4a'), true]], dead: [[cyl(.02, .045, .42, 6, 0, .2, 0), dm], [br(.01, .3, -.8), dm], [br(-.01, .22, .9), dm]], tuft: [[tuft, mat(null, { side: T.DoubleSide }, { wind: .2 }), true]]
      };

      // ---- 駒・選択・答え ----
      const faces = PCOL.map((c, p) => [false, true].map(yes => canvasTex(64, 64, g => { g.fillStyle = c; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#0a1d20'; g.lineWidth = 10; g.beginPath(); if (yes) g.arc(32, 32, 15, 0, 6.3); else { g.moveTo(17, 17); g.lineTo(47, 47); g.moveTo(47, 17); g.lineTo(17, 47); } g.stroke(); })));
      const tm = faces.map((f, p) => ({ x: mat(null, { map: f[0], roughness: .6 }), o: mat(null, { map: f[1], roughness: .6 }), s: mat(PCOL[p], { roughness: .6 }) }));
      const cubeG = new T.BoxGeometry(.27, .27, .27), discG = new T.CylinderGeometry(.17, .17, .1, 20), ringG = new T.TorusGeometry(.23, .03, 6, 20); ringG.rotateX(Math.PI / 2);
      const pink = new T.MeshBasicMaterial({ color: col('#19f0ff') }), poleM = mat('#f4efe2');
      function clearTokens() { tokens.children.slice().forEach(o => { tokens.remove(o); o.userData.pole.geometry.dispose(); }); known = 0; }
      function setMarks(marks, fresh, M) {
        if (marks.length < known) clearTokens();
        for (; known < marks.length; known++) {
          const m = marks[known], a = (-15 + m.p * 52.5) * Math.PI / 180, x = X(m.c) + .54 * Math.cos(a), z = Z(m.c) + .54 * Math.sin(a), h = Math.max(LEVEL, hgt(x, z)), up = M.terrain[m.c] === H.TERRAINS[0] || M.build[m.c] ? .72 : .34;
          const g = new T.Group(), k = tm[m.p], tk = new T.Mesh(m.yes ? discG : cubeG, m.yes ? [k.s, k.o, k.o] : k.x); tk.position.y = up; if (m.yes) tk.scale.setScalar(1.1);
          const pole = new T.Mesh(cyl(.018, .018, up, 5, 0, up / 2, 0), poleM), r = new T.Mesh(ringG, pink); r.position.y = up; r.userData.no = true;
          g.add(tk, pole, r); const ol = new T.Mesh(tk.geometry, olMat); ol.userData.ol = true; tk.add(ol); shadow(tk); shadow(pole);
          g.position.set(x, h, z); g.userData = { pole, ring: r, h, t: known > 0 && on && !calm ? 1 : 0 }; tokens.add(g);
        }
        tokens.children.forEach((g, i) => { g.userData.ring.visible = fresh(i); }); ren.shadowMap.needsUpdate = true;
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
      let padT = 0, padB = 0, free = 1;
      function place() {
        const t = V.tilt * Math.PI / 180, y = V.yaw * Math.PI / 180, f = Math.tan(cam.fov * Math.PI / 360), hh = 8.5 * Math.sin(t) + 1.2 * Math.cos(t) + .3;
        const near = 8.2 * Math.cos(t), dist = (Math.max(hh / (f * free), 9.6 / (f * cam.aspect)) + near * .55) * V.zoom;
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

      function size() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; ren.setSize(w, h, false); cam.aspect = w / h; free = Math.max(.5, 1 - (padT + padB) / h); cam.setViewOffset(w, h, 0, -(padT - padB) / 2 * (free > .5 ? 1 : .5), w, h); }
      const ro = new ResizeObserver(size); ro.observe(host);
      function frame(now) {
        if (!on) return; raf = requestAnimationFrame(frame);
        const gapMs = now - last, dt = Math.min(gapMs / 1000, .1); last = now; if (!calm) U.uTime.value += dt;
        // 重い端末では解像度を下げる
        if (gapMs < 400 && ++frames > 20) { slow = slow * .95 + gapMs * .05; if (slow > 38 && ratio > .8 && frames > 60) { ratio = Math.max(.8, ratio * .8); ren.setPixelRatio(ratio); size(); frames = 0; slow = 0; } }
        const k = calm ? 1 : 1 - Math.exp(-7 * dt); for (const i in V) V[i] += (goal[i] - V[i]) * k;
        if (hgt) {
          moveBeasts(U.uTime.value); let drop = false;
          tokens.children.forEach(g => { const u = g.userData; if (u.t > 0) { u.t = Math.max(0, u.t - dt * 2.2); g.position.y = u.h + u.t * u.t * 2.2; drop = true; } }); if (drop) ren.shadowMap.needsUpdate = true;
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
          setMarks(target === null ? marks : marks.filter(m => m.c !== target), fresh, map); select(target === null ? sel : null); world.children.forEach(o => { if (o.isSprite) o.visible = o.userData.c !== target; });
          for (const i of H.ALL) mask[i * 4] = !lit || lit[i] ? 255 : 0; maskTex.needsUpdate = true;
          if (target !== null && !boss) { boss = quarry(monster); const x = X(target), z = Z(target); boss.userData = { t: 0, h: Math.max(LEVEL, hgt(x, z)) }; boss.position.set(x, -2, z); boss.scale.setScalar(1.25); scene.add(boss); Object.assign(goal, { x, z, zoom: .42, tilt: 38 }); limit(); }
          if (target === null && boss) { scene.remove(boss); boss = null; this.view('slant'); }
        },
        view(n) { if (n === 'top' && goal.tilt > 85) n = 'slant'; /* 真上をもう一度押すと、ななめに戻る */ if (PRE[n]) { const [y, t, z] = PRE[n]; V.yaw = ((V.yaw + 180) % 360 + 360) % 360 - 180; Object.assign(goal, { yaw: y, tilt: t, zoom: z, x: 0, z: .4 }); } else if (n === 'left' || n === 'right') goal.yaw += n === 'left' ? 30 : -30; else { goal.zoom *= n === 'in' ? .8 : 1.25; limit(); } },
        project(c) { Object.assign(V, goal); place(); v3.set(X(c), Math.max(LEVEL, hgt(X(c), Z(c))), Z(c)).project(cam); return [(v3.x + 1) / 2 * cv.clientWidth, (1 - v3.y) / 2 * cv.clientHeight]; },
        active(v) { if (v === on) return; on = v; cancelAnimationFrame(raf); if (v) { size(); last = performance.now(); frames = 0; raf = requestAnimationFrame(frame); } }
      };
    }
  };
})();
