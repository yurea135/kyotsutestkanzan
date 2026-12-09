// 共通テスト 科目定義および大学・学部傾斜配点プリセット
// 2025〜2027年度 新課程（6教科8科目・情報Ⅰ含む）対応

window.SUBJECT_DEFS = [
  { id: 'kokugo',  name: '国語',               shortName: '国語',     group: '国語',     rawMax: 200, defaultScore: 162, defaultEnabled: true,  color: '#ef4444' },
  { id: 'math1a',  name: '数学Ⅰ・A',          shortName: '数ⅠA',    group: '数学',     rawMax: 100, defaultScore: 86,  defaultEnabled: true,  color: '#3b82f6' },
  { id: 'math2bc', name: '数学Ⅱ・B・C',       shortName: '数ⅡBC',   group: '数学',     rawMax: 100, defaultScore: 84,  defaultEnabled: true,  color: '#2563eb' },
  { id: 'eng_r',   name: '英語 リーディング',   shortName: '英R',      group: '外国語',   rawMax: 100, defaultScore: 88,  defaultEnabled: true,  color: '#10b981' },
  { id: 'eng_l',   name: '英語 リスニング',     shortName: '英L',      group: '外国語',   rawMax: 100, defaultScore: 82,  defaultEnabled: true,  color: '#059669' },
  { id: 'sci1',    name: '理科①（物理/化学等）', shortName: '理科①',   group: '理科',     rawMax: 100, defaultScore: 85,  defaultEnabled: true,  color: '#8b5cf6' },
  { id: 'sci2',    name: '理科②（化学/生物等）', shortName: '理科②',   group: '理科',     rawMax: 100, defaultScore: 83,  defaultEnabled: true,  color: '#7c3aed' },
  { id: 'soc1',    name: '地歴・公民①',        shortName: '地公①',   group: '地歴公民', rawMax: 100, defaultScore: 80,  defaultEnabled: true,  color: '#f59e0b' },
  { id: 'soc2',    name: '地歴・公民②（選択）', shortName: '地公②',   group: '地歴公民', rawMax: 100, defaultScore: 0,   defaultEnabled: false, color: '#d97706' },
  { id: 'info',    name: '情報Ⅰ',             shortName: '情報Ⅰ',   group: '情報',     rawMax: 100, defaultScore: 78,  defaultEnabled: true,  color: '#06b6d4' }
];

window.BUILTIN_PRESETS = [
  {
    id: 'kpu_med',
    name: '京都府立医科大学 医学部 医学科（前期）',
    category: '国公立・医学部',
    totalNote: '500点満点（素点1000点を均等0.5倍）',
    borderPct: 83.0,
    enabledOverrides: { sci2: true, soc2: false },
    weights: {
      kokugo: 100, math1a: 50, math2bc: 50, eng_r: 50, eng_l: 50,
      sci1: 50, sci2: 50, soc1: 50, soc2: 0, info: 50
    }
  },
  {
    id: 'osaka_med',
    name: '大阪大学 医学部 医学科（前期）',
    category: '国公立・医学部',
    totalNote: '500点満点（英R:L=3:1、地公75、情報25）',
    borderPct: 90.0,
    enabledOverrides: { sci2: true, soc2: false },
    weights: {
      kokugo: 100, math1a: 50, math2bc: 50, eng_r: 75, eng_l: 25,
      sci1: 50, sci2: 50, soc1: 75, soc2: 0, info: 25
    }
  },
  {
    id: 'kyoto_med',
    name: '京都大学 医学部 医学科（前期）',
    category: '国公立・医学部',
    totalNote: '275点満点（2次重視圧縮・英R:L=3:1）',
    borderPct: 89.0,
    enabledOverrides: { sci2: true, soc2: false },
    weights: {
      kokugo: 50, math1a: 25, math2bc: 25, eng_r: 37.5, eng_l: 12.5,
      sci1: 25, sci2: 25, soc1: 50, soc2: 0, info: 25
    }
  },
  {
    id: 'kobe_med',
    name: '神戸大学 医学部 医学科（前期）',
    category: '国公立・医学部',
    totalNote: '380点満点（英R:L=4:1、地公40、情報20）',
    borderPct: 86.0,
    enabledOverrides: { sci2: true, soc2: false },
    weights: {
      kokugo: 80, math1a: 40, math2bc: 40, eng_r: 64, eng_l: 16,
      sci1: 40, sci2: 40, soc1: 40, soc2: 0, info: 20
    }
  },
  {
    id: 'std_science',
    name: '標準・素点そのまま（理系 6教科8科目）',
    category: '標準テンプレート',
    totalNote: '1000点満点（全科目 等倍）',
    borderPct: 80.0,
    enabledOverrides: { sci2: true, soc2: false },
    weights: {
      kokugo: 200, math1a: 100, math2bc: 100, eng_r: 100, eng_l: 100,
      sci1: 100, sci2: 100, soc1: 100, soc2: 0, info: 100
    }
  },
  {
    id: 'std_humanities',
    name: '標準・文系型（6教科8科目・地公2/理科基礎100）',
    category: '標準テンプレート',
    totalNote: '1000点満点（地歴公民2科目・理科100点）',
    borderPct: 80.0,
    enabledOverrides: { sci2: false, soc2: true },
    weights: {
      kokugo: 200, math1a: 100, math2bc: 100, eng_r: 100, eng_l: 100,
      sci1: 100, sci2: 0, soc1: 100, soc2: 100, info: 100
    }
  }
];
