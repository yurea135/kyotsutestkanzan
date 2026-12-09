// 共通テスト 傾斜配点・得点率シミュレーター メインロジック

(function () {
  'use strict';

  const STORAGE_KEY_STATE = 'kyotsu_keisha_state_v2';
  const SUBJECTS = window.SUBJECT_DEFS;

  const state = {
    scores: {},
    enabled: {},
    weights: {},
    targetPct: 85.0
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
  function calculate() {
    let rawSum = 0;
    let rawMax = 0;
    let weightedSum = 0;
    let weightedMax = 0;
    const details = [];

    for (const subj of SUBJECTS) {
      const isEnabled = Boolean(state.enabled[subj.id]);
      const rawScore = isEnabled ? Math.min(Math.max(Number(state.scores[subj.id]) || 0, 0), subj.rawMax) : 0;
      const wMax = Math.max(Number(state.weights[subj.id]) || 0, 0);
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

  // --- Rendering UI ---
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
    safeSetStorage(STORAGE_KEY_STATE, {
      scores: state.scores,
      enabled: state.enabled,
      weights: state.weights,
      targetPct: state.targetPct
    });

    const res = calculate();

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

    document.getElementById('rawTotalScore').textContent = fmtScore(res.rawSum);
    document.getElementById('rawTotalMax').textContent = `/ ${fmtScore(res.rawMax)} 点`;
    document.getElementById('rawPctValue').textContent = fmtPct(res.rawPct);
    document.getElementById('rawProgressBar').style.width = `${Math.min(res.rawPct, 100)}%`;

    document.getElementById('weightedTotalScore').textContent = fmtScore(res.weightedSum);
    document.getElementById('weightedTotalMax').textContent = `/ ${fmtScore(res.weightedMax)} 点`;
    document.getElementById('weightedPctValue').textContent = fmtPct(res.weightedPct);
    document.getElementById('weightedProgressBar').style.width = `${Math.min(res.weightedPct, 100)}%`;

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

  // --- Event Listeners ---
  function bindEvents() {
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

    const targetInput = document.getElementById('targetPctInput');
    if (targetInput) {
      targetInput.addEventListener('input', (e) => {
        state.targetPct = parseFloat(e.target.value) || 0;
        safeSetStorage(STORAGE_KEY_STATE, {
          scores: state.scores,
          enabled: state.enabled,
          weights: state.weights,
          targetPct: state.targetPct
        });
        updateTargetSimulator(calculate());
      });
    }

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

    document.getElementById('copySummaryBtn')?.addEventListener('click', () => {
      const res = calculate();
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
