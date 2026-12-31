// 隠れているモンスター。すむ地形ごとに2種類、合わせて10種類。
// どれになるかは問題番号と居場所の地形で決まり、推理の内容には影響しない（決着するまで名前は出さない）。
(function (root) {
  const eye = (x, y, r = 2.4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x}" cy="${y}" r="${r * .5}" fill="#1a1420"/>`;
  const eyes = (x, y, r) => eye(-x, y, r) + eye(x, y, r);
  const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const L = (d, c, w) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const LIST = [
    { id: 'kokezuno', name: 'コケヅノ', at: '森', text: '背中にコケを育てる、のんびり屋。角は木の枝にそっくり。',
      art: L('M-6-8L-10-16M-8-12L-14-13M6-8L10-16M8-12L14-13', '#7a5330', 2.6) + P('M-13 15Q-16-9 0-10 16-9 13 15z', '#8a6542') + P('M-13-1Q-10-13 0-12 10-13 13-1 9 3 6-2 3 3 0-2-3 3-6-2-9 3-13-1z', '#5fae4a') + eyes(5, 4) + P('M-3 9h6l-3 3z', '#3a2618') },
    { id: 'kasagame', name: 'カサガメ', at: '森', text: '大きなキノコを背負ったカメ。雨の日だけ早足になる。',
      art: P('M-7 2H7V9H-7z', '#f3e6cb') + P('M-17 3Q-15-15 0-15 15-15 17 3z', '#d8443a') + '<circle cx="-7" cy="-5" r="2.8" fill="#fff"/><circle cx="4" cy="-9" r="2.4" fill="#fff"/><circle cx="10" cy="-2" r="2" fill="#fff"/>' + P('M-12 8h5v8h-5zM7 8h5v8H7z', '#6f9a4b') + '<ellipse cx="0" cy="9" rx="8" ry="6.5" fill="#86b45c"/>' + eyes(3.4, 7.5, 2) },
    { id: 'iwatoge', name: 'イワトゲ', at: '山', text: '岩に化けて眠る巨体。背中の水晶は、夜になると青く光る。',
      art: P('M-10-6-13-15-6-9-1-18 4-9 11-15 10-6z', '#62d6ee') + P('M-15 15-13-4-5-9 7-9 14-3 15 15z', '#7d8290') + P('M-15 15-13-4-5-9-7 4z', '#666b79') + P('M-8 2h6l-1 4h-4zM2 2h6l-1 4H3z', '#ffd65c') + L('M-6 11H6', '#3b3f4a', 2) },
    { id: 'yukihige', name: 'ユキヒゲ', at: '山', text: '吹雪の中を歩く白い毛むくじゃら。足あとだけが見つかる。',
      art: P('M-14 15Q-18-13 0-14 18-13 14 15L10 11 6 16 2 11-2 16-6 11-10 16z', '#f4f8fc') + P('M-10-10Q-17-10-16-17-12-13-7-13zM10-10Q17-10 16-17 12-13 7-13z', '#8a7a68') + '<ellipse cx="0" cy="-1" rx="8.5" ry="6.5" fill="#7fb4dc"/>' + eyes(3.6, -2) + P('M-3 3h6l-1.5 3L0 4-1.5 6z', '#fff') },
    { id: 'ohasami', name: 'オオハサミ', at: '海', text: '左だけ特大のハサミを持つカニ。横にしか歩けない。',
      art: L('M-9 10L-15 15M-5 12L-8 17M9 10L15 15M5 12L8 17', '#c93b22', 2.4) + P('M-12-2Q-20-4-19-12-17-18-10-17L-13-11-7-13Q-6-5-12-2zM12 0Q16-1 16-6 15-10 11-10L13-6.5 9-7Q8-2 12 0z', '#e8512f') + '<ellipse cx="0" cy="6" rx="12" ry="8" fill="#f0623a"/>' + L('M-4-1V-5M4-1V-5', '#e8512f', 2) + eyes(4, -6) + L('M-4 8Q0 11 4 8', '#7a1f10', 1.6) },
    { id: 'shimadako', name: 'シマダコ', at: '海', text: '波の色に合わせて、しま模様を変えるタコ。かくれんぼの名人。',
      art: L('M-9 5Q-17 7-16 15M-5 8Q-9 12-8 17M0 8V17M5 8Q9 12 8 17M9 5Q17 7 16 15', '#1fa39a', 3.6) + P('M-11 5Q-15-16 0-16 15-16 11 5 6 10 0 10-6 10-11 5z', '#2cc0b4') + L('M-9-9Q0-13 9-9M-11-4Q0-8 11-4', '#e9fffb', 1.8) + eyes(4.5, 1.5, 2.8) },
    { id: 'sunabire', name: 'スナビレ', at: '砂漠', text: '砂の中を泳ぐサメ。背びれが見えたら、もう真下にいる。',
      art: P('M-1-9Q1-17 8-18 5-12 8-7z', '#a9702f') + P('M-13 12Q-14-9 0-10 14-9 13 12z', '#c98f45') + P('M-9 12Q-9 2 0 2 9 2 9 12z', '#5b1f1a') + P('M-8 5l2.5 3.5L-3 3.5 0 7 3 3.5 5.5 8.5 8 5 6 2H-6z', '#fff') + eyes(7, -2, 2) + P('M-18 12Q-9 8 0 11 9 8 18 12V17H-18z', '#f2cf7a') },
    { id: 'hanasasori', name: 'ハナサソリ', at: '砂漠', text: 'しっぽの先に花が咲くサソリ。花の香りで獲物を呼ぶ。',
      art: L('M4 6Q17 5 14-5 12-11 4-11', '#7d4a9e', 4.4) + '<g fill="#ff7fb2"><circle cx="3" cy="-16" r="3"/><circle cx="-1.5" cy="-13" r="3"/><circle cx="0" cy="-8" r="3"/><circle cx="5" cy="-8" r="3"/><circle cx="7.5" cy="-13" r="3"/></g><circle cx="3" cy="-11.5" r="2.8" fill="#ffd65c"/>' + L('M-9 11L-14 16M-3 13L-5 17M4 13L7 17', '#7d4a9e', 2.2) + P('M-11 4Q-19 4-18-4L-14-1-11-5Q-8 1-11 4z', '#9a62bd') + '<ellipse cx="-2" cy="8" rx="11" ry="6.5" fill="#9a62bd"/>' + eye(-7, 6, 2) + eye(-1, 6, 2) },
    { id: 'numaoni', name: 'ヌマオニ', at: '沼地', text: '霧の夜に現れる一族の長。金色の目は、遠くからでも光って見える。',
      art: P('M-7-8L-15-17-13-4zM7-8L15-17 13-4z', '#fff6e0') + P('M-14 15Q-17-10 0-11 17-10 14 15z', '#6a3590') + '<ellipse cx="0" cy="9" rx="9" ry="6.5" fill="#a872cc"/><circle cx="-5.5" cy="-1" r="3.4" fill="#ffd65c"/><circle cx="5.5" cy="-1" r="3.4" fill="#ffd65c"/><path d="M-5.5-3.5v5M5.5-3.5v5" stroke="#2b1240" stroke-width="1.8"/>' + P('M-6 7h12l-2 4-2-3-2 3-2-3-2 3z', '#fff') },
    { id: 'oguchi', name: 'オオグチ', at: '沼地', text: '体の半分が口のカエル。あくびをすると、沼の水が少し減る。',
      art: P('M-16 15Q-19-7 0-8 19-7 16 15z', '#7fb93c') + '<circle cx="-8" cy="-8" r="5" fill="#7fb93c"/><circle cx="8" cy="-8" r="5" fill="#7fb93c"/>' + eye(-8, -9, 3.2) + eye(8, -9, 3.2) + P('M-14 1Q0-3 14 1 12 13 0 13-12 13-14 1z', '#7a2338') + P('M-7 11Q0 3 7 11 0 14-7 11z', '#ff8fa3') }
  ];
  // 問題の答えのマスにすむモンスター
  const pick = z => { const two = LIST.filter(m => m.at === z.map.terrain[z.target]); return two[(Math.imul(z.seed | 0, 2654435761) >>> 15) % two.length]; };
  const api = { LIST, pick };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Monsters = api;
})(typeof window !== 'undefined' ? window : globalThis);
