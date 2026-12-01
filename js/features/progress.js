import { getSettings } from '../core/settings.js';
import { DAY_COLORS, MONTH_NAMES, ORDER } from '../data/defaults.js';
import { countDone, loadDailyLog, loadRoutineHistory, routine } from './routine.js';
import { readWalkHistoryFromStorage } from './walk.js';
import { STREAK_FORGIVE_PER_WEEK, addDaysIso, buildMonthGrid, completionSummary, computeStreak, dayCompletionPct, escapeHtml, isoDate, longestStreak, mostMissedItems, todayKey, weekdayCompletion, weeklyWalkTotals } from '../lib/logic.js';

// ---- Progreso: estadísticas e historial (Etapa 3) ----
// 100% local: se calcula del registro diario (routine.js), del historial de
// racha y del de caminatas. Toda la matemática vive en logic.js (testeada).

const WEEKDAY_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const WEEKDAY_LONG = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos'];

// Mes visible en el calendario (se recuerda mientras la app está abierta).
const view = { year: null, month: null };

function pctLevel(pct){
  if (pct === null) return 'none';
  if (pct >= 100) return 'full';
  if (pct >= 50) return 'high';
  if (pct > 0) return 'low';
  return 'zero';
}

function itemNameById(){
  const names = new Map();
  ORDER.forEach(k => routine[k].blocks.forEach(b => b.items.forEach(i => names.set(i.id, { text: i.t, emoji: i.e, day: routine[k].label }))));
  return names;
}

function todayCompletedNow(){
  const { total, done } = countDone(todayKey(new Date(), ORDER));
  return total > 0 && done === total;
}

export function renderProgress(){
  const wrap = document.getElementById('dayContent');
  const now = new Date();
  const today = isoDate(now);
  if (view.year === null){ view.year = now.getFullYear(); view.month = now.getMonth(); }

  const log = loadDailyLog();
  // Hoy todavía está en curso: se ve en el calendario, pero no cuenta para
  // promedios ni para "tareas salteadas" (si no, a la mañana todo parece mal).
  const pastLog = { ...log };
  delete pastLog[today];
  const goal = getSettings().dailyGoalPct || 100;
  const historyAll = loadRoutineHistory();
  const history = historyAll.filter(d => d !== today);
  const completedToday = todayCompletedNow();
  const currentStreak = computeStreak(history, today, completedToday, STREAK_FORGIVE_PER_WEEK);
  const bestStreak = Math.max(currentStreak, longestStreak(completedToday ? [...history, today] : history));
  const last30 = completionSummary(pastLog, addDaysIso(today, -30), addDaysIso(today, -1), goal);
  const totalDone = new Set([...historyAll, ...(completedToday ? [today] : [])]).size;

  const monthStart = isoDate(new Date(view.year, view.month, 1));
  const monthEnd = isoDate(new Date(view.year, view.month + 1, 0));
  const month = completionSummary(pastLog, monthStart, monthEnd, goal);
  const isCurrentMonth = view.year === now.getFullYear() && view.month === now.getMonth();

  wrap.innerHTML = `
    <div class="progress-hero">
      <div class="eyebrow">Tu progreso</div>
      <div class="big">🔥 ${currentStreak} día${currentStreak === 1 ? '' : 's'}</div>
      <div class="sub">de racha actual · mejor racha: ${bestStreak}</div>
    </div>

    <div class="walk-stats stats-grid">
      <div class="walk-stat"><div class="label">Promedio 30 días</div><div class="value">${last30.daysWithData ? last30.avgPct + '%' : '—'}</div></div>
      <div class="walk-stat"><div class="label">Días cumplidos (30d)</div><div class="value">${last30.goalDays}</div></div>
      <div class="walk-stat"><div class="label">Mejor racha</div><div class="value">🏆 ${bestStreak}</div></div>
      <div class="walk-stat"><div class="label">Días completos (total)</div><div class="value">${totalDone}</div></div>
    </div>

    <div class="lib-section-title">Calendario</div>
    <div class="cal-card">
      <div class="cal-head">
        <button type="button" class="cal-nav" id="calPrev" aria-label="Mes anterior">‹</button>
        <div class="cal-title" id="calTitle" aria-live="polite">${MONTH_NAMES[view.month]} ${view.year}</div>
        <button type="button" class="cal-nav" id="calNext" aria-label="Mes siguiente" ${isCurrentMonth ? 'disabled' : ''}>›</button>
      </div>
      <div class="cal-grid" role="grid" aria-labelledby="calTitle">
        <div class="cal-row" role="row">${WEEKDAY_SHORT.map(d => `<div class="cal-wd" role="columnheader">${d}</div>`).join('')}</div>
        ${buildMonthGrid(view.year, view.month).map(week => `<div class="cal-row" role="row">${week.map(cell => {
          const future = cell.iso > today;
          const pct = future || !cell.inMonth ? null : dayCompletionPct(log[cell.iso]);
          const level = cell.inMonth ? (future ? 'future' : pctLevel(pct)) : 'out';
          const label = cell.inMonth ? `${cell.day} de ${MONTH_NAMES[view.month].toLowerCase()}: ${future ? 'todavía no llegó' : (pct === null ? 'sin datos' : pct + '%')}` : '';
          return `<div class="cal-cell lvl-${level}${cell.iso === today ? ' today' : ''}" role="gridcell" ${cell.inMonth ? `aria-label="${label}" title="${label}"` : 'aria-hidden="true"'}>${cell.inMonth ? cell.day : ''}</div>`;
        }).join('')}</div>`).join('')}
      </div>
      <div class="cal-legend" aria-hidden="true">
        <span><i class="cal-cell lvl-zero"></i>0%</span>
        <span><i class="cal-cell lvl-low"></i>1-49%</span>
        <span><i class="cal-cell lvl-high"></i>50-99%</span>
        <span><i class="cal-cell lvl-full"></i>100%</span>
      </div>
      <div class="cal-summary">${month.daysWithData
        ? `${month.goalDays} día${month.goalDays === 1 ? '' : 's'} cumplido${month.goalDays === 1 ? '' : 's'} · promedio ${month.avgPct}%`
        : 'Sin datos registrados este mes.'}</div>
    </div>

    <div class="lib-section-title">¿Qué días te cuestan más?</div>
    <div class="bars-card" id="weekdayBars"></div>

    <div class="lib-section-title">Tareas que más se saltean (30 días)</div>
    <div id="missedList"></div>

    <div class="lib-section-title">Caminatas por semana</div>
    <div class="bars-card vertical" id="walkBars"></div>

    <div class="walk-stats-note">El calendario guarda el porcentaje de cada día desde esta versión de la app; los días completos anteriores aparecen al 100%. Todo se calcula en tu teléfono.</div>
  `;

  document.getElementById('calPrev').onclick = () => {
    view.month--; if (view.month < 0){ view.month = 11; view.year--; }
    renderProgress();
    document.getElementById('calPrev').focus();
  };
  document.getElementById('calNext').onclick = () => {
    if (isCurrentMonth) return;
    view.month++; if (view.month > 11){ view.month = 0; view.year++; }
    renderProgress();
    const next = document.getElementById('calNext');
    (next.disabled ? document.getElementById('calPrev') : next).focus();
  };

  // Barras por día de la semana (últimos 90 días).
  const wd = weekdayCompletion(pastLog, addDaysIso(today, -90));
  const withData = wd.filter(w => w.avgPct !== null);
  const weekdayEl = document.getElementById('weekdayBars');
  if (!withData.length){
    weekdayEl.innerHTML = '<div class="lib-empty">Todavía no hay datos suficientes. Volvé en unos días 💪</div>';
  } else {
    const worst = withData.reduce((a, b) => (b.avgPct < a.avgPct ? b : a));
    weekdayEl.innerHTML = wd.map(w => `
      <div class="hbar" aria-label="${WEEKDAY_SHORT[w.weekday]}: ${w.avgPct === null ? 'sin datos' : w.avgPct + '%'}">
        <span class="hbar-label">${WEEKDAY_SHORT[w.weekday]}</span>
        <span class="hbar-track"><span class="hbar-fill" style="width:${w.avgPct || 0}%;background:linear-gradient(90deg, ${DAY_COLORS[ORDER[w.weekday]][0]}, ${DAY_COLORS[ORDER[w.weekday]][1]})"></span></span>
        <span class="hbar-value">${w.avgPct === null ? '—' : w.avgPct + '%'}</span>
      </div>`).join('') +
      (withData.length > 1 && worst.avgPct < 100 ? `<div class="bars-note">Los ${WEEKDAY_LONG[worst.weekday]} son los que más cuestan. ¿Quizás conviene aliviar ese día?</div>` : '');
  }

  // Tareas más salteadas.
  const names = itemNameById();
  const missed = mostMissedItems(pastLog, addDaysIso(today, -30), 10).filter(m => names.has(m.id)).slice(0, 5);
  const missedEl = document.getElementById('missedList');
  if (!missed.length){
    missedEl.innerHTML = '<div class="lib-empty">Nada para marcar acá. ¡Vas bárbaro! ✨</div>';
  } else {
    missedEl.innerHTML = missed.map(m => {
      const it = names.get(m.id);
      return `<div class="lib-item"><div class="lib-item-info-wrap">
        <div class="lib-item-icon">${escapeHtml(it.emoji || '📌')}</div>
        <div class="lib-item-info"><div class="lib-item-title">${escapeHtml(it.text)}</div>
        <div class="lib-item-type">${escapeHtml(it.day)} · sin hacer ${m.count} ${m.count === 1 ? 'vez' : 'veces'}</div></div>
      </div></div>`;
    }).join('');
  }

  // Caminatas: últimas 8 semanas.
  const weeks = weeklyWalkTotals(readWalkHistoryFromStorage(), now, 8);
  const maxKm = Math.max(...weeks.map(w => w.km), 0);
  const walkEl = document.getElementById('walkBars');
  if (maxKm === 0){
    walkEl.innerHTML = '<div class="lib-empty">Sin caminatas en las últimas 8 semanas 🚶‍♀️</div>';
  } else {
    walkEl.innerHTML = `<div class="vbars">${weeks.map(w => {
      const [, m, d] = w.weekStartIso.split('-').map(Number);
      const h = Math.max(4, Math.round(w.km / maxKm * 100));
      return `<div class="vbar" aria-label="Semana del ${d}/${m}: ${w.km.toFixed(1)} km en ${w.count} caminata${w.count === 1 ? '' : 's'}">
        <span class="vbar-value">${w.km ? w.km.toFixed(1) : ''}</span>
        <span class="vbar-col"><span class="vbar-fill" style="height:${w.km ? h : 0}%"></span></span>
        <span class="vbar-label">${d}/${m}</span>
      </div>`;
    }).join('')}</div><div class="bars-note">Kilómetros por semana (lunes a domingo).</div>`;
  }
}
