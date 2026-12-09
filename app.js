// 共通テスト 傾斜配点・得点率シミュレーター（登録校比較・スマホ対応版）

(function () {
  'use strict';

  const STORAGE_KEY_STATE = 'kyotsu_keisha_state_v3';
  const STORAGE_KEY_SCHOOLS = 'kyotsu_keisha_schools_v1';
  const SUBJECTS = window.SUBJECT_DEFS;

  const state = {
    scores: {},
    enabled: {},
    weights: {},
    targetPct: 85.0,
    schools: [],
    activeTab: 'simulator',
    compareSortDesc: true
  };

  let comparisonChart = null;
  let schoolsChart = null;

  // --- Safe localStorage helpers ---
  function safeGetStorage(key) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function safeSetStorage(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  // --- Toast notification ---
  function showToast(message, type) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    const bgClass = type === 'error'
      ? 'bg-rose-600 text-white'
      : type === 'warn'
        ? 'bg-amber-600 text-white'
        : 'bg-slate-900 text-white';
    toast.className = `toast-enter px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium flex items-center gap-2 ${bgClass}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 2600);
  }

  // --- Formatting helpers ---
  function fmtScore(num) {
    if (!Number.isFinite(num)) return '0';
    const rounded = Math.round(num * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0$/, '');
  }

  function fmtPct(num) {
    if (!Number.isFinite(num)) return '0.00';
    return (Math.round(num * 100) / 100).toFixed(2);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // --- Core Calculation ---
  function calculateForWeights(weightsMap) {
    let rawSum = 0;
    let rawMax = 0;
    let weightedSum = 0;
    let weightedMax = 0;
    const details = [];

    for (const subj of SUBJECTS) {
      const isEnabled = Boolean(state.enabled[subj.id]);
      const rawScore = isEnabled ? Math.min(Math.max(Number(state.scores[subj.id]) || 0, 0), subj.rawMax) : 0;
      const wMax = Math.max(Number(weightsMap[subj.id]) || 0, 0);
      const ratio = subj.rawMax > 0 ? wMax / subj.rawMax : 0;
      const wScore = rawScore * ratio;

      if (isEnabled) {
        rawSum += rawScore;
        rawMax += subj.rawMax;
      }
      weightedSum += wScore;
      weightedMax += wMax;

      details.push({
        id: subj.id,
        name: subj.name,
        shortName: subj.shortName,
        enabled: isEnabled,
        rawScore,
        rawMax: subj.rawMax,
        rawPct: subj.rawMax > 0 ? (rawScore / subj.rawMax) * 100 : 0,
        weightMax: wMax,
        ratio,
        weightedScore: wScore,
        weightedPct: wMax > 0 ? (wScore / wMax) * 100 : 0
      });
    }

    const rawPct = rawMax > 0 ? (rawSum / rawMax) * 100 : 0;
    const weightedPct = weightedMax > 0 ? (weightedSum / weightedMax) * 100 : 0;
    const diffPct = (rawMax > 0 && weightedMax > 0) ? (weightedPct - rawPct) : 0;

    return {
      rawSum,
      rawMax,
      rawPct,
      weightedSum,
      weightedMax,
      weightedPct,
      diffPct,
      details
    };
  }

  // --- Initialization ---
  function initState() {
    const saved = safeGetStorage(STORAGE_KEY_STATE);
    const savedSchools = safeGetStorage(STORAGE_KEY_SCHOOLS);

    if (Array.isArray(savedSchools)) {
      state.schools = savedSchools;
    }

    for (const subj of SUBJECTS) {
      state.scores[subj.id] = saved && typeof saved.scores?.[subj.id] === 'number'
        ? saved.scores[subj.id]
        : subj.defaultScore;
      state.enabled[subj.id] = saved && typeof saved.enabled?.[subj.id] === 'boolean'
        ? saved.enabled[subj.id]
        : subj.defaultEnabled;
      state.weights[subj.id] = saved && typeof saved.weights?.[subj.id] === 'number'
        ? saved.weights[subj.id]
        : subj.defaultWeight;
    }
    if (saved && typeof saved.targetPct === 'number') {
      state.targetPct = saved.targetPct;
    }
    const targetInput = document.getElementById('targetPctInput');
    if (targetInput) targetInput.value = state.targetPct;

    renderSubjectRows();
    updateAllResults();
  }

  // --- Rendering Subject Rows (Responsive Card on Mobile / Grid on Desktop) ---
  function renderSubjectRows() {
    const listEl = document.getElementById('subjectList');
    if (!listEl) return;
    listEl.innerHTML = '';

    for (const subj of SUBJECTS) {
      const isEnabled = Boolean(state.enabled[subj.id]);
      const scoreVal = state.scores[subj.id] ?? 0;
      const weightVal = state.weights[subj.id] ?? 0;

      const row = document.createElement('div');
      row.className = `p-3.5 sm:p-4 md:px-4 md:py-3 border-b border-slate-100 transition-colors ${isEnabled ? 'bg-white' : 'bg-slate-50/80 opacity-65'}`;
      row.dataset.subjId = subj.id;

      row.innerHTML = `
        <div class="flex flex-col md:grid md:grid-cols-12 md:items-center gap-3 md:gap-2">
          <!-- Subject Name + Mobile Weighted Result -->
          <div class="md:col-span-4 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <input type="checkbox" id="chk_${subj.id}" data-action="toggle-enabled" data-id="${subj.id}"
                ${isEnabled ? 'checked' : ''}
                class="w-5 h-5 md:w-4 md:h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                title="共通テストの受験科目に含める">
              <label for="chk_${subj.id}" class="cursor-pointer select-none min-w-0">
                <span class="block text-sm font-bold text-slate-800 truncate">${subj.name}</span>
                <span class="block text-[11px] text-slate-500">素点満点 ${subj.rawMax}点</span>
              </label>
            </div>
            <!-- Mobile-only quick weighted score badge -->
            <div class="md:hidden text-right shrink-0">
              <span id="wscore_mob_${subj.id}" class="text-base font-extrabold text-indigo-700">0</span>
              <span id="wpct_mob_${subj.id}" class="text-[11px] text-slate-500 ml-1">(0.0%)</span>
            </div>
          </div>

          <!-- Raw Score Slider + Number Input -->
          <div class="md:col-span-4 flex items-center gap-2.5">
            <span class="md:hidden text-xs font-semibold text-slate-500 w-14 shrink-0">素点</span>
            <input type="range" id="range_${subj.id}" min="0" max="${subj.rawMax}" step="1" value="${scoreVal}"
              data-action="score-range" data-id="${subj.id}" ${isEnabled ? '' : 'disabled'}
              class="score-slider flex-1 min-w-0">
            <div class="flex items-center gap-1 shrink-0">
              <input type="number" id="num_${subj.id}" min="0" max="${subj.rawMax}" step="1" value="${scoreVal}"
                inputmode="numeric" data-action="score-num" data-id="${subj.id}" ${isEnabled ? '' : 'disabled'}
                class="no-spinner w-16 min-h-[42px] md:min-h-[36px] px-2 py-1 text-right text-base md:text-sm font-bold border border-slate-300 rounded-xl md:rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100">
              <span class="text-xs text-slate-400">/${subj.rawMax}</span>
            </div>
          </div>

          <!-- Weighted Max Input + Ratio + Desktop Output -->
          <div class="md:col-span-4 flex items-center justify-between md:grid md:grid-cols-12 md:items-center gap-2">
            <div class="md:col-span-6 flex items-center gap-2 flex-1">
              <span class="md:hidden text-xs font-semibold text-indigo-700 w-14 shrink-0">傾斜満点</span>
              <div class="flex items-center gap-1">
                <input type="number" id="weight_${subj.id}" min="0" max="2000" step="0.5" value="${weightVal}"
                  inputmode="decimal" data-action="weight-num" data-id="${subj.id}"
                  class="no-spinner w-20 md:w-16 min-h-[42px] md:min-h-[36px] px-2 py-1 text-right text-base md:text-sm font-bold border border-indigo-200 bg-indigo-50/50 rounded-xl md:rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <span class="text-xs text-slate-500">点</span>
              </div>
            </div>
            <div class="md:col-span-3 text-right">
              <span id="ratio_${subj.id}" class="text-xs font-mono text-slate-500 bg-slate-100 md:bg-transparent px-2 py-1 md:p-0 rounded-md">×0.000</span>
            </div>
            <div class="hidden md:block md:col-span-3 text-right">
              <div id="wscore_${subj.id}" class="text-sm font-bold text-indigo-700">0</div>
              <div id="wpct_${subj.id}" class="text-[11px] text-slate-400">0.0%</div>
            </div>
          </div>
        </div>
      `;
      listEl.appendChild(row);
    }
  }

  function updateAllResults() {
    safeSetStorage(STORAGE_KEY_STATE, {
      scores: state.scores,
      enabled: state.enabled,
      weights: state.weights,
      targetPct: state.targetPct
    });

    const res = calculateForWeights(state.weights);

    for (const d of res.details) {
      const ratioEl = document.getElementById(`ratio_${d.id}`);
      const wScoreEl = document.getElementById(`wscore_${d.id}`);
      const wPctEl = document.getElementById(`wpct_${d.id}`);
      const wScoreMobEl = document.getElementById(`wscore_mob_${d.id}`);
      const wPctMobEl = document.getElementById(`wpct_mob_${d.id}`);

      const scoreStr = fmtScore(d.weightedScore);
      const pctStr = d.weightMax > 0 ? `${d.weightedPct.toFixed(1)}%` : '配点なし';

      if (ratioEl) ratioEl.textContent = `×${d.ratio.toFixed(3)}`;
      if (wScoreEl) wScoreEl.textContent = scoreStr;
      if (wPctEl) wPctEl.textContent = pctStr;
      if (wScoreMobEl) wScoreMobEl.textContent = `${scoreStr}点`;
      if (wPctMobEl) wPctMobEl.textContent = `(${pctStr})`;
    }

    document.getElementById('rawTotalScore').textContent = fmtScore(res.rawSum);
    document.getElementById('rawTotalMax').textContent = `/ ${fmtScore(res.rawMax)} 点`;
    document.getElementById('rawPctValue').textContent = fmtPct(res.rawPct);
    document.getElementById('rawProgressBar').style.width = `${Math.min(res.rawPct, 100)}%`;

    document.getElementById('weightedTotalScore').textContent = fmtScore(res.weightedSum);
    document.getElementById('weightedTotalMax').textContent = `/ ${fmtScore(res.weightedMax)} 点`;
    document.getElementById('weightedPctValue').textContent = fmtPct(res.weightedPct);
    document.getElementById('weightedProgressBar').style.width = `${Math.min(res.weightedPct, 100)}%`;

    // Mobile sticky footer bar
    const mobRaw = document.getElementById('stickyRawPct');
    const mobWeighted = document.getElementById('stickyWeightedPct');
    const mobWeightedScore = document.getElementById('stickyWeightedScore');
    if (mobRaw) mobRaw.textContent = `${fmtPct(res.rawPct)}%`;
    if (mobWeighted) mobWeighted.textContent = `${fmtPct(res.weightedPct)}%`;
    if (mobWeightedScore) mobWeightedScore.textContent = `${fmtScore(res.weightedSum)}/${fmtScore(res.weightedMax)}`;

    // School count badge
    const badge = document.getElementById('schoolCountBadge');
    if (badge) badge.textContent = String(state.schools.length);

    const diffBadge = document.getElementById('diffPctBadge');
    const diffHint = document.getElementById('diffHintText');
    if (diffBadge && diffHint) {
      const sign = res.diffPct > 0.005 ? '+' : '';
      diffBadge.textContent = `${sign}${res.diffPct.toFixed(2)} pt`;
      if (res.diffPct > 0.05) {
        diffBadge.className = 'inline-flex items-center px-2.5 py-1 rounded-full text-sm font-bold bg-emerald-100 text-emerald-800';
        diffHint.textContent = 'この傾斜配点は、あなたの得点バランスに有利に働いています。';
      } else if (res.diffPct < -0.05) {
        diffBadge.className = 'inline-flex items-center px-2.5 py-1 rounded-full text-sm font-bold bg-rose-100 text-rose-800';
        diffHint.textContent = '配点の高い科目を伸ばすと、傾斜後得点率が大きく改善します。';
      } else {
        diffBadge.className = 'inline-flex items-center px-2.5 py-1 rounded-full text-sm font-bold bg-slate-100 text-slate-700';
        diffHint.textContent = '素点とほぼ同等の得点率バランスです。';
      }
    }

    updateTargetSimulator(res);
    updateChart(res);
    if (state.activeTab === 'compare') {
      renderSchoolComparison();
    }
  }

  function updateTargetSimulator(res) {
    const targetPct = Math.min(Math.max(Number(state.targetPct) || 0, 0), 100);
    const targetPoints = (res.weightedMax * targetPct) / 100;
    const gapPoints = targetPoints - res.weightedSum;

    const targetPointsEl = document.getElementById('targetPointsNeeded');
    const targetGapEl = document.getElementById('targetGapText');
    if (targetPointsEl) {
      targetPointsEl.textContent = `${fmtScore(targetPoints)} 点`;
    }
    if (targetGapEl) {
      if (res.weightedMax <= 0) {
        targetGapEl.textContent = '傾斜配点が0点のため算出できません';
        targetGapEl.className = 'text-xs text-slate-500 mt-1 text-right';
      } else if (gapPoints <= 0) {
        targetGapEl.textContent = `目標達成済み（+${fmtScore(Math.abs(gapPoints))} 点の余裕）`;
        targetGapEl.className = 'text-xs font-semibold text-emerald-700 mt-1 text-right';
      } else {
        targetGapEl.textContent = `目標まで傾斜後あと ${fmtScore(gapPoints)} 点必要`;
        targetGapEl.className = 'text-xs font-semibold text-amber-700 mt-1 text-right';
      }
    }
  }

  // --- Subject Chart ---
  function updateChart(res) {
    const canvas = document.getElementById('subjectChart');
    if (!canvas || typeof window.Chart === 'undefined') return;

    const activeDetails = res.details.filter((d) => d.enabled || d.weightMax > 0);
    const labels = activeDetails.map((d) => d.shortName);
    const rawPctData = activeDetails.map((d) => Number(d.rawPct.toFixed(1)));
    const weightedShareData = activeDetails.map((d) => {
      if (res.weightedMax <= 0) return 0;
      return Number(((d.weightedScore / res.weightedMax) * 100).toFixed(2));
    });

    if (comparisonChart) {
      comparisonChart.data.labels = labels;
      comparisonChart.data.datasets[0].data = rawPctData;
      comparisonChart.data.datasets[1].data = weightedShareData;
      comparisonChart.update();
      return;
    }

    const ctx = canvas.getContext('2d');
    comparisonChart = new window.Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: '科目別 素点得点率 (%)',
            data: rawPctData,
            backgroundColor: 'rgba(37, 99, 235, 0.78)',
            borderColor: 'rgba(37, 99, 235, 1)',
            borderWidth: 1,
            borderRadius: 6,
            yAxisID: 'y'
          },
          {
            label: '全体傾斜得点への寄与 (%)',
            data: weightedShareData,
            backgroundColor: 'rgba(16, 185, 129, 0.82)',
            borderColor: 'rgba(5, 150, 105, 1)',
            borderWidth: 1,
            borderRadius: 6,
            yAxisID: 'y1'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            labels: { boxWidth: 12, font: { size: 11 } }
          },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y}%`
            }
          }
        },
        scales: {
          y: {
            type: 'linear',
            position: 'left',
            min: 0,
            max: 100,
            title: { display: true, text: '素点得点率 (%)' },
            grid: { color: 'rgba(148, 163, 184, 0.18)' }
          },
          y1: {
            type: 'linear',
            position: 'right',
            min: 0,
            suggestedMax: 30,
            title: { display: true, text: '全体への寄与 (%)' },
            grid: { drawOnChartArea: false }
          }
        }
      }
    });
  }

  // --- Registered Schools Comparison ---
  function renderSchoolComparison() {
    const emptyEl = document.getElementById('compareEmptyState');
    const contentEl = document.getElementById('compareContent');
    const listEl = document.getElementById('compareSchoolList');
    const rawRefEl = document.getElementById('compareRawRef');
    if (!emptyEl || !contentEl || !listEl) return;

    const currentRaw = calculateForWeights(state.weights);
    if (rawRefEl) {
      rawRefEl.textContent = `${fmtScore(currentRaw.rawSum)} / ${fmtScore(currentRaw.rawMax)} 点 (${fmtPct(currentRaw.rawPct)}%)`;
    }

    if (state.schools.length === 0) {
      emptyEl.classList.remove('hidden');
      contentEl.classList.add('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    contentEl.classList.remove('hidden');

    const rows = state.schools.map((school) => {
      const r = calculateForWeights(school.weights || {});
      return { school, result: r };
    });

    rows.sort((a, b) => state.compareSortDesc
      ? b.result.weightedPct - a.result.weightedPct
      : a.result.weightedPct - b.result.weightedPct
    );

    listEl.innerHTML = '';
    for (const item of rows) {
      const { school, result } = item;
      const diffSign = result.diffPct > 0.005 ? '+' : '';
      const diffClass = result.diffPct > 0.05
        ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
        : result.diffPct < -0.05
          ? 'text-rose-700 bg-rose-50 border-rose-200'
          : 'text-slate-600 bg-slate-100 border-slate-200';

      let targetBadgeHtml = '';
      if (typeof school.targetPct === 'number' && school.targetPct > 0 && result.weightedMax > 0) {
        const targetPts = (result.weightedMax * school.targetPct) / 100;
        const gap = result.weightedSum - targetPts;
        if (gap >= 0) {
          targetBadgeHtml = `<span class="text-xs font-semibold text-emerald-700">目標${school.targetPct}% 達成 (+${fmtScore(gap)}点)</span>`;
        } else {
          targetBadgeHtml = `<span class="text-xs font-semibold text-amber-700">目標${school.targetPct}% まであと ${fmtScore(Math.abs(gap))}点</span>`;
        }
      }

      const card = document.createElement('div');
      card.className = 'p-4 border-b border-slate-100 hover:bg-slate-50/80 transition-colors';
      card.innerHTML = `
        <div class="flex flex-col md:grid md:grid-cols-12 md:items-center gap-3">
          <div class="md:col-span-4 min-w-0">
            <div class="font-bold text-base md:text-sm text-slate-900 truncate">${escapeHtml(school.name)}</div>
            <div class="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>傾斜満点 ${fmtScore(result.weightedMax)}点</span>
              ${targetBadgeHtml}
            </div>
          </div>

          <div class="md:col-span-4 flex items-center justify-between md:justify-end gap-4 bg-slate-50 md:bg-transparent p-3 md:p-0 rounded-xl">
            <div class="text-left md:text-right">
              <div class="text-[11px] text-slate-500 md:hidden">傾斜後得点</div>
              <div class="font-mono text-sm font-bold text-slate-800">
                ${fmtScore(result.weightedSum)} <span class="text-xs font-normal text-slate-400">/ ${fmtScore(result.weightedMax)}</span>
              </div>
            </div>
            <div class="text-right">
              <div class="text-[11px] text-slate-500 md:hidden">傾斜後得点率</div>
              <div class="text-xl md:text-lg font-extrabold text-indigo-700">${fmtPct(result.weightedPct)}%</div>
            </div>
          </div>

          <div class="md:col-span-4 flex items-center justify-between md:justify-end gap-2">
            <span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${diffClass}">
              素点差 ${diffSign}${result.diffPct.toFixed(2)} pt
            </span>
            <div class="flex items-center gap-1.5">
              <button type="button" data-action="load-school" data-id="${escapeHtml(school.id)}"
                class="px-3 py-2 md:py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100">
                編集
              </button>
              <button type="button" data-action="delete-school" data-id="${escapeHtml(school.id)}"
                class="px-3 py-2 md:py-1.5 text-xs font-semibold rounded-lg bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100">
                削除
              </button>
            </div>
          </div>
        </div>
      `;
      listEl.appendChild(card);
    }

    updateSchoolsChart(rows);
  }

  function updateSchoolsChart(rows) {
    const canvas = document.getElementById('schoolsChart');
    if (!canvas || typeof window.Chart === 'undefined') return;

    const labels = rows.map((r) => r.school.name.length > 14 ? r.school.name.slice(0, 14) + '…' : r.school.name);
    const pcts = rows.map((r) => Number(r.result.weightedPct.toFixed(2)));
    const rawPct = rows.length > 0 ? Number(rows[0].result.rawPct.toFixed(2)) : 0;

    if (schoolsChart) {
      schoolsChart.data.labels = labels;
      schoolsChart.data.datasets[0].data = pcts;
      schoolsChart.data.datasets[1].data = labels.map(() => rawPct);
      schoolsChart.update();
      return;
    }

    const ctx = canvas.getContext('2d');
    schoolsChart = new window.Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: '傾斜後得点率 (%)',
            data: pcts,
            backgroundColor: 'rgba(79, 70, 229, 0.82)',
            borderColor: 'rgba(67, 56, 202, 1)',
            borderWidth: 1,
            borderRadius: 6
          },
          {
            label: '共通テスト素点率 (%)',
            data: labels.map(() => rawPct),
            type: 'line',
            borderColor: 'rgba(37, 99, 235, 0.9)',
            borderDash: [5, 4],
            borderWidth: 2,
            pointRadius: 0,
            fill: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: 'y',
        scales: {
          x: {
            min: 0,
            max: 100,
            title: { display: true, text: '得点率 (%)' }
          }
        },
        plugins: {
          legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11 } } }
        }
      }
    });
  }

  // --- Modal Helpers ---
  function openRegisterModal() {
    const modal = document.getElementById('registerModal');
    const nameInput = document.getElementById('schoolNameInput');
    const targetInput = document.getElementById('schoolTargetInput');
    if (nameInput) nameInput.value = '';
    if (targetInput) targetInput.value = state.targetPct || 85;
    modal?.classList.remove('hidden');
    setTimeout(() => nameInput?.focus(), 60);
  }

  function closeRegisterModal() {
    document.getElementById('registerModal')?.classList.add('hidden');
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('[data-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tabName);
      if (b.dataset.tab !== tabName) {
        b.classList.add('text-slate-300');
      } else {
        b.classList.remove('text-slate-300');
      }
    });
    document.getElementById('panelSimulator')?.classList.toggle('hidden', tabName !== 'simulator');
    document.getElementById('panelCompare')?.classList.toggle('hidden', tabName !== 'compare');
    if (tabName === 'compare') {
      renderSchoolComparison();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // --- Event Listeners ---
  function bindEvents() {
    // Tab switching
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.getElementById('goToSimulatorBtn')?.addEventListener('click', () => {
      switchTab('simulator');
    });

    // Subject inputs
    const listEl = document.getElementById('subjectList');
    if (listEl) {
      listEl.addEventListener('input', (e) => {
        const el = e.target;
        const action = el.dataset.action;
        const id = el.dataset.id;
        if (!action || !id) return;

        const subj = SUBJECTS.find((s) => s.id === id);
        if (!subj) return;

        if (action === 'score-range' || action === 'score-num') {
          let val = parseFloat(el.value);
          if (Number.isNaN(val)) val = 0;
          val = Math.min(Math.max(val, 0), subj.rawMax);
          state.scores[id] = val;

          const otherEl = document.getElementById(action === 'score-range' ? `num_${id}` : `range_${id}`);
          if (otherEl) otherEl.value = val;
          updateAllResults();
        } else if (action === 'weight-num') {
          let val = parseFloat(el.value);
          if (Number.isNaN(val) || val < 0) val = 0;
          state.weights[id] = val;
          updateAllResults();
        }
      });

      listEl.addEventListener('change', (e) => {
        const el = e.target;
        if (el.dataset.action === 'toggle-enabled') {
          const id = el.dataset.id;
          state.enabled[id] = el.checked;
          renderSubjectRows();
          updateAllResults();
        }
      });
    }

    // Target % input
    document.getElementById('targetPctInput')?.addEventListener('input', (e) => {
      state.targetPct = parseFloat(e.target.value) || 0;
      safeSetStorage(STORAGE_KEY_STATE, {
        scores: state.scores,
        enabled: state.enabled,
        weights: state.weights,
        targetPct: state.targetPct
      });
      updateTargetSimulator(calculateForWeights(state.weights));
    });

    // Quick fill buttons
    document.getElementById('fillFullBtn')?.addEventListener('click', () => {
      for (const s of SUBJECTS) {
        if (state.enabled[s.id]) state.scores[s.id] = s.rawMax;
      }
      renderSubjectRows();
      updateAllResults();
      showToast('有効科目をすべて満点に設定しました');
    });

    document.getElementById('fillSampleBtn')?.addEventListener('click', () => {
      for (const s of SUBJECTS) {
        if (state.enabled[s.id]) state.scores[s.id] = Math.round(s.rawMax * 0.85);
      }
      renderSubjectRows();
      updateAllResults();
      showToast('全科目85%のサンプル得点を入力しました');
    });

    document.getElementById('resetScoresBtn')?.addEventListener('click', () => {
      for (const s of SUBJECTS) {
        state.scores[s.id] = 0;
      }
      renderSubjectRows();
      updateAllResults();
      showToast('素点を0点にリセットしました');
    });

    document.getElementById('resetWeightsBtn')?.addEventListener('click', () => {
      for (const s of SUBJECTS) {
        state.weights[s.id] = state.enabled[s.id] ? s.rawMax : 0;
      }
      renderSubjectRows();
      updateAllResults();
      showToast('傾斜後満点を素点満点（等倍）に戻しました');
    });

    // Register school buttons (header/toolbar + sticky mobile bar)
    document.getElementById('openRegisterBtn')?.addEventListener('click', openRegisterModal);
    document.getElementById('stickyRegisterBtn')?.addEventListener('click', openRegisterModal);
    document.getElementById('closeRegisterModalBtn')?.addEventListener('click', closeRegisterModal);

    document.getElementById('confirmRegisterBtn')?.addEventListener('click', () => {
      const nameInput = document.getElementById('schoolNameInput');
      const targetInput = document.getElementById('schoolTargetInput');
      const name = (nameInput?.value || '').trim();
      if (!name) {
        showToast('学校・学部名を入力してください', 'warn');
        nameInput?.focus();
        return;
      }
      const tPct = parseFloat(targetInput?.value);
      const newSchool = {
        id: 'sch_' + Date.now(),
        name,
        targetPct: Number.isFinite(tPct) && tPct > 0 ? tPct : null,
        weights: { ...state.weights }
      };
      state.schools.push(newSchool);
      safeSetStorage(STORAGE_KEY_SCHOOLS, state.schools);
      closeRegisterModal();
      updateAllResults();
      showToast(`「${name}」を登録しました`);
    });

    // Compare actions
    document.getElementById('toggleSortBtn')?.addEventListener('click', () => {
      state.compareSortDesc = !state.compareSortDesc;
      const label = document.getElementById('sortLabel');
      if (label) label.textContent = state.compareSortDesc ? '得点率 高い順' : '得点率 低い順';
      renderSchoolComparison();
    });

    document.getElementById('compareSchoolList')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      if (action === 'load-school') {
        const school = state.schools.find((s) => s.id === id);
        if (!school) return;
        for (const subj of SUBJECTS) {
          state.weights[subj.id] = Number(school.weights?.[subj.id]) || 0;
        }
        if (typeof school.targetPct === 'number') {
          state.targetPct = school.targetPct;
          const ti = document.getElementById('targetPctInput');
          if (ti) ti.value = school.targetPct;
        }
        renderSubjectRows();
        updateAllResults();
        switchTab('simulator');
        showToast(`「${school.name}」の配点を読み込みました`);
      } else if (action === 'delete-school') {
        const idx = state.schools.findIndex((s) => s.id === id);
        if (idx === -1) return;
        const removed = state.schools[idx].name;
        state.schools.splice(idx, 1);
        safeSetStorage(STORAGE_KEY_SCHOOLS, state.schools);
        updateAllResults();
        renderSchoolComparison();
        showToast(`「${removed}」を削除しました`);
      }
    });

    // Copy result summary
    document.getElementById('copySummaryBtn')?.addEventListener('click', () => {
      const res = calculateForWeights(state.weights);
      const lines = [
        `【共通テスト 傾斜配点換算結果】`,
        `共通テスト素点: ${fmtScore(res.rawSum)} / ${fmtScore(res.rawMax)} 点 (${fmtPct(res.rawPct)}%)`,
        `傾斜換算得点: ${fmtScore(res.weightedSum)} / ${fmtScore(res.weightedMax)} 点 (${fmtPct(res.weightedPct)}%)`,
        `素点との得点率差: ${res.diffPct >= 0 ? '+' : ''}${res.diffPct.toFixed(2)} pt`,
        `--- 科目別内訳 ---`
      ];
      for (const d of res.details) {
        if (!d.enabled && d.weightMax === 0) continue;
        lines.push(`${d.shortName}: 素点 ${d.rawScore}/${d.rawMax} → 傾斜 ${fmtScore(d.weightedScore)}/${fmtScore(d.weightMax)}`);
      }
      const text = lines.join('\n');

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
          showToast('計算結果をクリップボードにコピーしました');
        }).catch(() => fallbackCopy(text));
      } else {
        fallbackCopy(text);
      }
    });
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('計算結果をクリップボードにコピーしました');
    } catch (e) {
      showToast('コピーに失敗しました', 'error');
    }
    ta.remove();
  }

  window.addEventListener('DOMContentLoaded', () => {
    initState();
    bindEvents();
  });
})();
