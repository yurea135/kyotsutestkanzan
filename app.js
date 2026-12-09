// 共通テスト 傾斜配点・得点率シミュレーター メインロジック

(function () {
  'use strict';

  const STORAGE_KEY_SCORES = 'kyotsu_keisha_scores_v1';
  const STORAGE_KEY_CUSTOM = 'kyotsu_keisha_custom_presets_v1';

  const SUBJECTS = window.SUBJECT_DEFS;
  const BUILTIN_PRESETS = window.BUILTIN_PRESETS;

  const state = {
    scores: {},
    enabled: {},
    weights: {},
    activePresetId: BUILTIN_PRESETS[0].id,
    targetPct: BUILTIN_PRESETS[0].borderPct || 85.0,
    customPresets: [],
    activeTab: 'simulator',
    compareSortDesc: true
  };

  let comparisonChart = null;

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
    toast.className = `toast-enter px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium flex items-center gap-2 ${bgClass}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 2600);
  }

  // --- Formatting helpers ---
  function fmtNum(num, decimals) {
    if (!Number.isFinite(num)) return '0';
    const factor = Math.pow(10, decimals);
    const rounded = Math.round(num * factor) / factor;
    return decimals === 0 ? String(Math.round(rounded)) : rounded.toFixed(decimals).replace(/\.0+$/, (m) => decimals === 2 ? m : '');
  }

  function fmtScore(num) {
    if (!Number.isFinite(num)) return '0';
    const rounded = Math.round(num * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0$/, '');
  }

  function fmtPct(num) {
    if (!Number.isFinite(num)) return '0.00';
    return (Math.round(num * 100) / 100).toFixed(2);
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
        group: subj.group,
        enabled: isEnabled,
        rawScore,
        rawMax: subj.rawMax,
        rawPct: subj.rawMax > 0 ? (rawScore / subj.rawMax) * 100 : 0,
        weightMax: wMax,
        ratio,
        weightedScore: wScore,
        weightedPct: wMax > 0 ? (wScore / wMax) * 100 : 0,
        color: subj.color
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
    const savedScores = safeGetStorage(STORAGE_KEY_SCORES);
    const savedCustom = safeGetStorage(STORAGE_KEY_CUSTOM);

    if (Array.isArray(savedCustom)) {
      state.customPresets = savedCustom;
    }

    for (const subj of SUBJECTS) {
      state.scores[subj.id] = savedScores && typeof savedScores.scores?.[subj.id] === 'number'
        ? savedScores.scores[subj.id]
        : subj.defaultScore;
      state.enabled[subj.id] = savedScores && typeof savedScores.enabled?.[subj.id] === 'boolean'
        ? savedScores.enabled[subj.id]
        : subj.defaultEnabled;
    }

    applyPreset(BUILTIN_PRESETS[0].id, true);
  }

  function getAllPresets() {
    return [...BUILTIN_PRESETS, ...state.customPresets];
  }

  function applyPreset(presetId, skipToast) {
    const preset = getAllPresets().find((p) => p.id === presetId);
    if (!preset) return;

    state.activePresetId = preset.id;
    for (const subj of SUBJECTS) {
      state.weights[subj.id] = Number(preset.weights?.[subj.id]) || 0;
    }
    if (preset.enabledOverrides) {
      for (const [k, v] of Object.entries(preset.enabledOverrides)) {
        state.enabled[k] = Boolean(v);
      }
    }
    if (typeof preset.borderPct === 'number') {
      state.targetPct = preset.borderPct;
      const targetInput = document.getElementById('targetPctInput');
      if (targetInput) targetInput.value = preset.borderPct;
    }

    renderPresetSelect();
    renderSubjectRows();
    updateAllResults();
    if (!skipToast) {
      showToast(`「${preset.name}」の配点を適用しました`);
    }
  }

  // --- Rendering UI ---
  function renderPresetSelect() {
    const select = document.getElementById('presetSelect');
    const noteEl = document.getElementById('presetNote');
    const deleteBtn = document.getElementById('deletePresetBtn');
    if (!select) return;

    select.innerHTML = '';

    const builtinGroup = document.createElement('optgroup');
    builtinGroup.label = '登録済み大学・標準テンプレート';
    for (const p of BUILTIN_PRESETS) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      builtinGroup.appendChild(opt);
    }
    select.appendChild(builtinGroup);

    if (state.customPresets.length > 0) {
      const customGroup = document.createElement('optgroup');
      customGroup.label = 'マイ保存プリセット';
      for (const p of state.customPresets) {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = `★ ${p.name}`;
        customGroup.appendChild(opt);
      }
      select.appendChild(customGroup);
    }

    const customOpt = document.createElement('option');
    customOpt.value = '__custom__';
    customOpt.textContent = '（カスタム編集中）';
    select.appendChild(customOpt);

    const active = getAllPresets().find((p) => p.id === state.activePresetId);
    select.value = active ? active.id : '__custom__';

    if (noteEl) {
      noteEl.textContent = active ? (active.totalNote || '') : '各科目の傾斜後満点を自由に編集しています';
    }
    if (deleteBtn) {
      const isCustomSaved = state.customPresets.some((p) => p.id === state.activePresetId);
      deleteBtn.classList.toggle('hidden', !isCustomSaved);
    }
  }

  function renderSubjectRows() {
    const tbody = document.getElementById('subjectTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    for (const subj of SUBJECTS) {
      const isEnabled = Boolean(state.enabled[subj.id]);
      const scoreVal = state.scores[subj.id] ?? 0;
      const weightVal = state.weights[subj.id] ?? 0;

      const tr = document.createElement('tr');
      tr.className = `border-b border-slate-100 transition-colors ${isEnabled ? 'bg-white' : 'bg-slate-50/70 opacity-65'}`;
      tr.dataset.subjId = subj.id;

      tr.innerHTML = `
        <td class="py-2.5 pl-3 pr-2 align-middle">
          <div class="flex items-center gap-2">
            <input type="checkbox" id="chk_${subj.id}" data-action="toggle-enabled" data-id="${subj.id}"
              ${isEnabled ? 'checked' : ''}
              class="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
              title="共通テストの受験科目に含める">
            <label for="chk_${subj.id}" class="cursor-pointer select-none">
              <span class="block text-sm font-semibold text-slate-800 leading-tight">${subj.name}</span>
              <span class="block text-[11px] text-slate-500">素点満点 ${subj.rawMax}点</span>
            </label>
          </div>
        </td>
        <td class="py-2.5 px-2 align-middle">
          <div class="flex items-center gap-2">
            <input type="range" id="range_${subj.id}" min="0" max="${subj.rawMax}" step="1" value="${scoreVal}"
              data-action="score-range" data-id="${subj.id}" ${isEnabled ? '' : 'disabled'}
              class="score-slider w-20 sm:w-28 hidden sm:block">
            <div class="flex items-center gap-1">
              <input type="number" id="num_${subj.id}" min="0" max="${subj.rawMax}" step="1" value="${scoreVal}"
                data-action="score-num" data-id="${subj.id}" ${isEnabled ? '' : 'disabled'}
                class="no-spinner w-16 px-2 py-1.5 text-right text-sm font-semibold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100">
              <span class="text-xs text-slate-400">/${subj.rawMax}</span>
            </div>
          </div>
        </td>
        <td class="py-2.5 px-2 align-middle">
          <div class="flex items-center gap-1">
            <input type="number" id="weight_${subj.id}" min="0" max="2000" step="0.5" value="${weightVal}"
              data-action="weight-num" data-id="${subj.id}"
              class="no-spinner w-16 sm:w-20 px-2 py-1.5 text-right text-sm font-semibold border border-indigo-200 bg-indigo-50/40 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500">
            <span class="text-xs text-slate-400">点</span>
          </div>
        </td>
        <td class="py-2.5 px-2 text-right align-middle hidden md:table-cell">
          <span id="ratio_${subj.id}" class="text-xs font-mono text-slate-500">×0.000</span>
        </td>
        <td class="py-2.5 pl-2 pr-3 text-right align-middle">
          <div id="wscore_${subj.id}" class="text-sm font-bold text-indigo-700">0</div>
          <div id="wpct_${subj.id}" class="text-[11px] text-slate-400">0.0%</div>
        </td>
      `;
      tbody.appendChild(tr);
    }
  }

  function updateAllResults() {
    safeSetStorage(STORAGE_KEY_SCORES, {
      scores: state.scores,
      enabled: state.enabled
    });

    const res = calculateForWeights(state.weights);

    // Update row readouts
    for (const d of res.details) {
      const ratioEl = document.getElementById(`ratio_${d.id}`);
      const wScoreEl = document.getElementById(`wscore_${d.id}`);
      const wPctEl = document.getElementById(`wpct_${d.id}`);
      if (ratioEl) ratioEl.textContent = `×${d.ratio.toFixed(3)}`;
      if (wScoreEl) wScoreEl.textContent = fmtScore(d.weightedScore);
      if (wPctEl) {
        wPctEl.textContent = d.weightMax > 0
          ? `${d.weightedPct.toFixed(1)}%`
          : '配点なし';
      }
    }

    // Update Summary KPIs
    document.getElementById('rawTotalScore').textContent = fmtScore(res.rawSum);
    document.getElementById('rawTotalMax').textContent = `/ ${fmtScore(res.rawMax)} 点`;
    document.getElementById('rawPctValue').textContent = fmtPct(res.rawPct);
    document.getElementById('rawProgressBar').style.width = `${Math.min(res.rawPct, 100)}%`;

    document.getElementById('weightedTotalScore').textContent = fmtScore(res.weightedSum);
    document.getElementById('weightedTotalMax').textContent = `/ ${fmtScore(res.weightedMax)} 点`;
    document.getElementById('weightedPctValue').textContent = fmtPct(res.weightedPct);
    document.getElementById('weightedProgressBar').style.width = `${Math.min(res.weightedPct, 100)}%`;

    // Diff badge
    const diffBadge = document.getElementById('diffPctBadge');
    const diffHint = document.getElementById('diffHintText');
    if (diffBadge && diffHint) {
      const sign = res.diffPct > 0.005 ? '+' : '';
      diffBadge.textContent = `${sign}${res.diffPct.toFixed(2)} pt`;
      if (res.diffPct > 0.05) {
        diffBadge.className = 'inline-flex items-center px-2.5 py-1 rounded-full text-sm font-bold bg-emerald-100 text-emerald-800';
        diffHint.textContent = 'この学部の傾斜配点は、あなたの得点バランスに有利に働いています。';
      } else if (res.diffPct < -0.05) {
        diffBadge.className = 'inline-flex items-center px-2.5 py-1 rounded-full text-sm font-bold bg-rose-100 text-rose-800';
        diffHint.textContent = '配点の高い科目を伸ばすと、傾斜後得点率が大きく改善します。';
      } else {
        diffBadge.className = 'inline-flex items-center px-2.5 py-1 rounded-full text-sm font-bold bg-slate-100 text-slate-700';
        diffHint.textContent = '素点とほぼ同等の得点率バランスです。';
      }
    }

    // Target simulator
    updateTargetSimulator(res);

    // Chart
    updateChart(res);

    // Comparison Table (always keep synced)
    renderComparisonTable();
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
        targetGapEl.className = 'text-xs text-slate-500 mt-1';
      } else if (gapPoints <= 0) {
        targetGapEl.textContent = `目標達成済み（+${fmtScore(Math.abs(gapPoints))} 点の余裕）`;
        targetGapEl.className = 'text-xs font-semibold text-emerald-700 mt-1';
      } else {
        targetGapEl.textContent = `目標まで傾斜後あと ${fmtScore(gapPoints)} 点必要`;
        targetGapEl.className = 'text-xs font-semibold text-amber-700 mt-1';
      }
    }
  }

  // --- Chart.js Rendering ---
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
        interaction: {
          mode: 'index',
          intersect: false
        },
        plugins: {
          legend: {
            position: 'top',
            labels: {
              boxWidth: 12,
              font: { size: 12 }
            }
          },
          tooltip: {
            callbacks: {
              label: function (context) {
                return `${context.dataset.label}: ${context.parsed.y}%`;
              }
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

  // --- Comparison Table ---
  function renderComparisonTable() {
    const tbody = document.getElementById('compareTableBody');
    if (!tbody) return;

    const presets = getAllPresets();
    const rows = presets.map((p) => {
      const r = calculateForWeights(p.weights);
      return { preset: p, result: r };
    });

    rows.sort((a, b) => state.compareSortDesc
      ? b.result.weightedPct - a.result.weightedPct
      : a.result.weightedPct - b.result.weightedPct
    );

    tbody.innerHTML = '';
    for (const item of rows) {
      const { preset, result } = item;
      const isCurrent = preset.id === state.activePresetId;
      const diffSign = result.diffPct > 0.005 ? '+' : '';
      const diffClass = result.diffPct > 0.05
        ? 'text-emerald-700 bg-emerald-50'
        : result.diffPct < -0.05
          ? 'text-rose-700 bg-rose-50'
          : 'text-slate-600 bg-slate-100';

      const tr = document.createElement('tr');
      tr.className = `border-b border-slate-100 hover:bg-slate-50 transition-colors ${isCurrent ? 'bg-blue-50/50' : ''}`;
      tr.innerHTML = `
        <td class="py-3 px-4">
          <div class="font-semibold text-sm text-slate-900">${preset.name}</div>
          <div class="text-xs text-slate-500">${preset.totalNote || 'カスタム保存'}</div>
        </td>
        <td class="py-3 px-3 text-right font-mono text-sm font-semibold text-slate-800">
          ${fmtScore(result.weightedSum)} <span class="text-xs font-normal text-slate-400">/ ${fmtScore(result.weightedMax)}</span>
        </td>
        <td class="py-3 px-3 text-right">
          <span class="text-base font-bold text-indigo-700">${fmtPct(result.weightedPct)}%</span>
        </td>
        <td class="py-3 px-3 text-right">
          <span class="inline-block px-2 py-0.5 rounded-full text-xs font-bold ${diffClass}">
            ${diffSign}${result.diffPct.toFixed(2)} pt
          </span>
        </td>
        <td class="py-3 px-4 text-right">
          <button type="button" data-action="apply-from-compare" data-id="${preset.id}"
            class="px-3 py-1.5 text-xs font-semibold rounded-lg border ${isCurrent ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'}">
            ${isCurrent ? '選択中' : 'この配点を開く'}
          </button>
        </td>
      `;
      tbody.appendChild(tr);
    }
  }

  // --- Event Listeners ---
  function bindEvents() {
    // Tab switching
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetTab = btn.dataset.tab;
        state.activeTab = targetTab;
        document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === targetTab));
        document.getElementById('panelSimulator').classList.toggle('hidden', targetTab !== 'simulator');
        document.getElementById('panelCompare').classList.toggle('hidden', targetTab !== 'compare');
        if (targetTab === 'compare') {
          renderComparisonTable();
        }
      });
    });

    // Preset select
    const presetSelect = document.getElementById('presetSelect');
    if (presetSelect) {
      presetSelect.addEventListener('change', (e) => {
        if (e.target.value !== '__custom__') {
          applyPreset(e.target.value, false);
        }
      });
    }

    // Subject table delegated input/change
    const tbody = document.getElementById('subjectTableBody');
    if (tbody) {
      tbody.addEventListener('input', (e) => {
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
          state.activePresetId = '__custom__';
          renderPresetSelect();
          updateAllResults();
        }
      });

      tbody.addEventListener('change', (e) => {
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
    const targetInput = document.getElementById('targetPctInput');
    if (targetInput) {
      targetInput.addEventListener('input', (e) => {
        state.targetPct = parseFloat(e.target.value) || 0;
        const res = calculateForWeights(state.weights);
        updateTargetSimulator(res);
      });
    }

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

    // Save custom preset modal
    const modal = document.getElementById('saveModal');
    document.getElementById('openSaveModalBtn')?.addEventListener('click', () => {
      const input = document.getElementById('customPresetNameInput');
      if (input) input.value = '';
      modal?.classList.remove('hidden');
      input?.focus();
    });

    document.getElementById('closeSaveModalBtn')?.addEventListener('click', () => {
      modal?.classList.add('hidden');
    });

    document.getElementById('confirmSavePresetBtn')?.addEventListener('click', () => {
      const input = document.getElementById('customPresetNameInput');
      const name = (input?.value || '').trim();
      if (!name) {
        showToast('学部・方式名を入力してください', 'warn');
        return;
      }
      const totalW = Object.values(state.weights).reduce((a, b) => a + (Number(b) || 0), 0);
      const newPreset = {
        id: 'custom_' + Date.now(),
        name,
        category: 'マイ保存プリセット',
        totalNote: `傾斜満点 ${fmtScore(totalW)}点`,
        borderPct: state.targetPct,
        weights: { ...state.weights }
      };
      state.customPresets.push(newPreset);
      safeSetStorage(STORAGE_KEY_CUSTOM, state.customPresets);
      modal?.classList.add('hidden');
      applyPreset(newPreset.id, true);
      showToast(`「${name}」を保存しました`);
    });

    // Delete custom preset
    document.getElementById('deletePresetBtn')?.addEventListener('click', () => {
      const idx = state.customPresets.findIndex((p) => p.id === state.activePresetId);
      if (idx === -1) return;
      const removedName = state.customPresets[idx].name;
      state.customPresets.splice(idx, 1);
      safeSetStorage(STORAGE_KEY_CUSTOM, state.customPresets);
      applyPreset(BUILTIN_PRESETS[0].id, true);
      showToast(`「${removedName}」を削除しました`);
    });

    // Compare tab sort & apply
    document.getElementById('toggleSortBtn')?.addEventListener('click', () => {
      state.compareSortDesc = !state.compareSortDesc;
      const label = document.getElementById('sortLabel');
      if (label) label.textContent = state.compareSortDesc ? '得点率 高い順' : '得点率 低い順';
      renderComparisonTable();
    });

    document.getElementById('compareTableBody')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="apply-from-compare"]');
      if (!btn) return;
      applyPreset(btn.dataset.id, false);
      document.querySelector('[data-tab="simulator"]')?.click();
    });

    // Copy result summary
    document.getElementById('copySummaryBtn')?.addEventListener('click', () => {
      const res = calculateForWeights(state.weights);
      const active = getAllPresets().find((p) => p.id === state.activePresetId);
      const presetName = active ? active.name : 'カスタム配点';
      const lines = [
        `【共通テスト 傾斜配点換算結果】`,
        `志望学部: ${presetName}`,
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

  // Boot
  window.addEventListener('DOMContentLoaded', () => {
    initState();
    bindEvents();
  });
})();
