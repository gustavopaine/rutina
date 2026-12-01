import { burstConfetti } from '../core/effects.js';
import { current } from '../core/nav.js';
import { announce } from '../core/ui.js';
import { DAY_COLORS, ORDER } from '../data/defaults.js';
import { celebrateBlockComplete } from './celebrations.js';
import { addBlock, addRoutineItem, copyDayTo, countDone, deleteBlock, deleteRoutineItem, loadRoutineHistory, moveBlock, moveItem, renderStreakBadge, resetRoutineToDefaults, routine, routineUi, saveCheckState, state, updateBlock, updateDayTag, updateRoutineItem } from './routine.js';
import { readWalkHistoryFromStorage } from './walk.js';
import { currentBlockIndex, escapeHtml, isoDate, mondayOfWeek, todayKey, walkDistanceThisWeek } from '../lib/logic.js';

// Resumen semanal (Nivel 19): solo visible los domingos, arriba del
// checklist del día — no hace falta trackear "ya se mostró esta semana",
// simplemente aparece cada vez que se mira la pestaña domingo. 100% local
// (reusa el historial de racha y de caminatas ya guardados), nada nuevo
// que sincronizar.
export function renderWeeklySummary(){
  const now = new Date();
  const monday = mondayOfWeek(now);
  const history = new Set(loadRoutineHistory());
  const today = isoDate(now);
  const { total, done } = countDone(todayKey(now, ORDER));
  const todayCompleted = total > 0 && done === total;

  let completeDays = 0;
  for (let i = 0; i < 7; i++){
    const iso = isoDate(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
    if (history.has(iso) || (iso === today && todayCompleted)) completeDays++;
  }

  const weekWalks = readWalkHistoryFromStorage();
  const weekKm = walkDistanceThisWeek(weekWalks, now);
  const weekWalksCount = weekWalks.filter(s => typeof s.timestamp === 'number' && s.timestamp >= monday.getTime()).length;

  const el = document.createElement('div');
  el.className = 'weekly-summary';
  el.innerHTML = `
    <div class="weekly-summary-title">📅 Resumen de la semana</div>
    <div class="weekly-summary-grid">
      <div class="weekly-summary-item"><div class="label">Rutina completa</div><div class="value">${completeDays}/7 días</div></div>
      <div class="weekly-summary-item"><div class="label">Caminata</div><div class="value">${weekKm.toFixed(2)} km</div></div>
      <div class="weekly-summary-item"><div class="label">Caminatas</div><div class="value">${weekWalksCount}</div></div>
    </div>
  `;
  return el;
}

export function renderDay(){
  const dayKey = current;
  const day = routine[dayKey];
  const wrap = document.getElementById('dayContent');
  wrap.innerHTML = '';
  wrap.classList.toggle('routine-editing', !!routineUi.editMode);
  const [c1, c2] = DAY_COLORS[dayKey];
  const isToday = dayKey === todayKey(new Date(), ORDER);
  const editMode = routineUi.editMode;
  const nowBlock = isToday ? currentBlockIndex(day.blocks, new Date()) : -1;

  if (dayKey === 'domingo' && !editMode) wrap.appendChild(renderWeeklySummary());

  const banner = document.createElement('div');
  banner.className = 'day-banner' + (editMode ? ' editing' : '');
  // Misma cortina oscura que en las pestañas (ver ahí el porqué).
  banner.style.background = `linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.45)), linear-gradient(120deg, ${c1}, ${c2}, ${c1})`;
  if (editMode){
    banner.innerHTML = `<div class="name">${escapeHtml(day.label)}</div>
      <label class="sr-only" for="dayTagInput">Descripción del día</label>
      <input type="text" id="dayTagInput" class="day-tag-input" maxlength="40" value="${escapeHtml(day.tag || '')}" placeholder="Descripción del día">`;
    banner.querySelector('#dayTagInput').addEventListener('change', (ev) => updateDayTag(dayKey, ev.target.value.trim()));
  } else {
    banner.innerHTML = `<div class="name">${escapeHtml(day.label)}</div><div class="tag">${escapeHtml(day.tag || '')}</div>`;
  }
  wrap.appendChild(banner);

  const progWrap = document.createElement('div');
  progWrap.className = 'progress-wrap';
  progWrap.innerHTML = `<div class="progress-track"><div class="progress-fill" id="progFill" style="background:linear-gradient(90deg, ${c1}, ${c2}, ${c1});"></div></div><div class="progress-label" id="progLabel">0/0</div>`;
  wrap.appendChild(progWrap);

  const toolbar = document.createElement('div');
  toolbar.className = 'routine-toolbar';
  toolbar.innerHTML = `<button type="button" class="routine-mode-btn" id="routineEditToggle" aria-pressed="${editMode}">${editMode ? '✓ Listo' : '⚙️ Editar bloques'}</button>`;
  toolbar.querySelector('#routineEditToggle').onclick = () => {
    routineUi.editMode = !routineUi.editMode;
    routineUi.editingBlockIdx = null; routineUi.addingToBlock = null; routineUi.editingItemId = null;
    renderDay();
  };
  wrap.appendChild(toolbar);

  if (!day.blocks.length){
    const empty = document.createElement('div');
    empty.className = 'lib-empty';
    empty.textContent = editMode ? 'Este día no tiene bloques. Agregá uno abajo 👇' : 'Este día no tiene bloques todavía. Tocá "⚙️ Editar bloques" para armarlo.';
    wrap.appendChild(empty);
  }

  day.blocks.forEach((block, bIdx) => {
    const el = document.createElement('section');
    el.className = 'block' + (bIdx === nowBlock ? ' now' : '');
    el.style.borderLeft = `4px solid ${c1}`;
    el.setAttribute('aria-label', block.title);

    if (editMode && routineUi.editingBlockIdx === bIdx){
      el.appendChild(blockForm({
        block, submitLabel: '💾 Guardar bloque',
        onSubmit: (fields) => { updateBlock(dayKey, bIdx, fields); routineUi.editingBlockIdx = null; renderDay(); },
        onCancel: () => { routineUi.editingBlockIdx = null; renderDay(); },
      }));
      wrap.appendChild(el);
      return;
    }

    const timeLabel = block.time || (block.start ? `desde ${block.start}` : '');
    el.innerHTML = `<div class="block-head">
        <span class="emoji" aria-hidden="true">${escapeHtml(block.emoji)}</span>
        <h2>${escapeHtml(block.title)}</h2>
        ${bIdx === nowBlock ? '<span class="now-badge">Ahora</span>' : ''}
        ${timeLabel ? `<span class="time" style="background:linear-gradient(120deg, ${c1}, ${c2})">${escapeHtml(timeLabel)}</span>` : ''}
      </div>`;

    if (editMode){
      const tools = document.createElement('div');
      tools.className = 'block-tools';
      tools.innerHTML = `
        <button type="button" class="block-tool" data-act="up" aria-label="Subir bloque ${escapeHtml(block.title)}" ${bIdx === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="block-tool" data-act="down" aria-label="Bajar bloque ${escapeHtml(block.title)}" ${bIdx === day.blocks.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" class="block-tool" data-act="edit" aria-label="Editar bloque ${escapeHtml(block.title)}">✏️ Editar</button>
        <button type="button" class="block-tool danger" data-act="del" aria-label="Borrar bloque ${escapeHtml(block.title)}">🗑️</button>`;
      tools.querySelector('[data-act="up"]').onclick = () => { moveBlock(dayKey, bIdx, -1); renderDay(); };
      tools.querySelector('[data-act="down"]').onclick = () => { moveBlock(dayKey, bIdx, 1); renderDay(); };
      tools.querySelector('[data-act="edit"]').onclick = () => { routineUi.editingBlockIdx = bIdx; renderDay(); };
      tools.querySelector('[data-act="del"]').onclick = () => {
        const n = block.items.length;
        if (confirm(`¿Borrar el bloque "${block.title}"${n ? ` y sus ${n} tarea${n === 1 ? '' : 's'}` : ''}?`)){ deleteBlock(dayKey, bIdx); renderDay(); }
      };
      el.appendChild(tools);
    }

    block.items.forEach((item, iIdx) => {
      if (routineUi.editingItemId === item.id){
        const editRow = document.createElement('div');
        editRow.className = 'item-edit-form';
        editRow.innerHTML = `
          <input type="text" class="item-edit-emoji" value="${escapeHtml(item.e)}" maxlength="4" aria-label="Emoji de la tarea">
          <input type="text" class="item-edit-text" value="${escapeHtml(item.t)}" aria-label="Texto de la tarea">
          <button type="button" class="item-edit-save" aria-label="Guardar tarea">💾</button>
          <button type="button" class="item-edit-cancel" aria-label="Cancelar edición">✕</button>
        `;
        const save = () => {
          const text = editRow.querySelector('.item-edit-text').value.trim();
          const emoji = editRow.querySelector('.item-edit-emoji').value.trim();
          if (!text) { alert('La tarea necesita un texto.'); return; }
          updateRoutineItem(dayKey, bIdx, item.id, text, emoji);
          routineUi.editingItemId = null;
          renderDay();
        };
        editRow.querySelector('.item-edit-save').onclick = save;
        editRow.querySelector('.item-edit-text').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') save(); else if (ev.key === 'Escape'){ routineUi.editingItemId = null; renderDay(); } });
        editRow.querySelector('.item-edit-cancel').onclick = () => { routineUi.editingItemId = null; renderDay(); };
        el.appendChild(editRow);
        setTimeout(() => editRow.querySelector('.item-edit-text').focus(), 0);
        return;
      }

      const isDone = state[dayKey].has(item.id);
      const row = document.createElement('label');
      row.className = 'item' + (item.special?' special':'') + (item.walk?' walk':'') + (item.wa?' wa':'') + (isDone?' done':'');
      row.innerHTML = `
        <input type="checkbox" class="item-checkbox" ${isDone ? 'checked' : ''}>
        <span class="checkbox" aria-hidden="true" style="${isDone ? `background:linear-gradient(135deg, ${c1}, ${c2}); border-color:${c1};` : `border-color:${c1};`}"><svg width="12" height="10" viewBox="0 0 12 10" fill="none"><path d="M1 5L4.5 8.5L11 1.5" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
        <span class="item-emoji" aria-hidden="true">${escapeHtml(item.e)}</span>
        <span class="item-text">${escapeHtml(item.t)}</span>
        ${editMode ? `
        <button type="button" class="item-move-btn" data-dir="-1" aria-label="Subir ${escapeHtml(item.t)}" ${iIdx === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="item-move-btn" data-dir="1" aria-label="Bajar ${escapeHtml(item.t)}" ${iIdx === block.items.length - 1 ? 'disabled' : ''}>↓</button>` : ''}
        <button type="button" class="item-edit-btn" aria-label="Editar ${escapeHtml(item.t)}">✏️</button>
        <button type="button" class="item-del-btn" aria-label="Borrar ${escapeHtml(item.t)}">✕</button>`;
      row.querySelector('.item-checkbox').addEventListener('click', (ev) => {
        const checked = ev.target.checked;
        if (checked) {
          state[dayKey].add(item.id);
          burstConfetti(ev.clientX, ev.clientY);
          if (block.items.every(i => state[dayKey].has(i.id))) celebrateBlockComplete(block.title);
        }
        else { state[dayKey].delete(item.id); }
        saveCheckState();
        renderDay();
        const progressText = document.getElementById('progLabel')?.textContent || '';
        announce(`${checked ? 'Tarea marcada como hecha' : 'Tarea desmarcada'}: ${item.t}. Progreso ${progressText}.`);
      });
      row.querySelectorAll('.item-move-btn').forEach(btn => btn.addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        moveItem(dayKey, bIdx, item.id, Number(btn.dataset.dir));
        renderDay();
      }));
      row.querySelector('.item-edit-btn').addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        routineUi.editingItemId = item.id; routineUi.addingToBlock = null;
        renderDay();
      });
      row.querySelector('.item-del-btn').addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        if (confirm(`¿Borrar la tarea "${item.t}"?`)) deleteRoutineItem(dayKey, bIdx, item.id);
        renderDay();
      });
      el.appendChild(row);
    });

    if (routineUi.addingToBlock === bIdx){
      const addRow = document.createElement('div');
      addRow.className = 'item-edit-form';
      addRow.innerHTML = `
        <input type="text" class="item-add-emoji" placeholder="📌" maxlength="4" aria-label="Emoji de la nueva tarea">
        <input type="text" class="item-add-text" placeholder="Nueva tarea" aria-label="Texto de la nueva tarea">
        <button type="button" class="item-edit-save" aria-label="Agregar tarea">+</button>
        <button type="button" class="item-edit-cancel" aria-label="Cancelar">✕</button>
      `;
      const add = () => {
        const text = addRow.querySelector('.item-add-text').value.trim();
        const emoji = addRow.querySelector('.item-add-emoji').value.trim();
        if (!text) { alert('La tarea necesita un texto.'); return; }
        addRoutineItem(dayKey, bIdx, text, emoji);
        routineUi.addingToBlock = null;
        renderDay();
      };
      addRow.querySelector('.item-edit-save').onclick = add;
      addRow.querySelector('.item-add-text').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') add(); else if (ev.key === 'Escape'){ routineUi.addingToBlock = null; renderDay(); } });
      addRow.querySelector('.item-edit-cancel').onclick = () => { routineUi.addingToBlock = null; renderDay(); };
      el.appendChild(addRow);
      setTimeout(() => addRow.querySelector('.item-add-text').focus(), 0);
    } else {
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'block-add-btn';
      addBtn.textContent = '+ Agregar tarea';
      addBtn.onclick = () => { routineUi.addingToBlock = bIdx; routineUi.editingItemId = null; renderDay(); };
      el.appendChild(addBtn);
    }

    wrap.appendChild(el);
  });

  if (editMode) wrap.appendChild(renderDayEditTools(dayKey));

  const { total, done } = countDone(dayKey);
  document.getElementById('progFill').style.width = (total? (done/total*100):0) + '%';
  document.getElementById('progLabel').textContent = done + '/' + total;
  renderStreakBadge();
}

// Formulario de bloque compartido por "editar" y "agregar".
function blockForm({ block, submitLabel, onSubmit, onCancel }){
  const form = document.createElement('form');
  form.className = 'block-form';
  const b = block || { title: '', emoji: '', time: '', start: '' };
  form.innerHTML = `
    <div class="block-form-row">
      <div class="bf-emoji"><label>Emoji<input type="text" name="emoji" maxlength="4" value="${escapeHtml(b.emoji)}" placeholder="⏰"></label></div>
      <div class="bf-title"><label>Nombre del bloque<input type="text" name="title" maxlength="30" required value="${escapeHtml(b.title)}" placeholder="Ej: Mañana"></label></div>
    </div>
    <div class="block-form-row">
      <div><label>Hora de inicio<input type="time" name="start" value="${escapeHtml(b.start || '')}"></label></div>
      <div><label>Texto del horario<input type="text" name="time" maxlength="24" value="${escapeHtml(b.time || '')}" placeholder="6:00 – 12:30 o Libre"></label></div>
    </div>
    <p class="form-hint">La hora de inicio se usa para el recordatorio push de ese bloque y para marcarlo como "Ahora".</p>
    <div class="block-form-actions">
      <button type="submit" class="lib-add-btn">${submitLabel}</button>
      <button type="button" class="bday-cancel-btn" data-act="cancel">Cancelar</button>
    </div>`;
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const fd = new FormData(form);
    const title = String(fd.get('title') || '').trim();
    if (!title){ alert('El bloque necesita un nombre.'); return; }
    onSubmit({ title, emoji: String(fd.get('emoji') || ''), time: String(fd.get('time') || ''), start: String(fd.get('start') || '') });
  });
  form.querySelector('[data-act="cancel"]').onclick = onCancel;
  setTimeout(() => form.querySelector('input[name="title"]').focus(), 0);
  return form;
}

function renderDayEditTools(dayKey){
  const box = document.createElement('div');
  box.className = 'day-edit-tools';

  const addTitle = document.createElement('div');
  addTitle.className = 'lib-section-title';
  addTitle.textContent = 'Agregar bloque';
  box.appendChild(addTitle);
  if (routineUi.addingBlock){
    box.appendChild(blockForm({
      submitLabel: '+ Agregar bloque',
      onSubmit: (fields) => { addBlock(dayKey, fields); routineUi.addingBlock = false; renderDay(); },
      onCancel: () => { routineUi.addingBlock = false; renderDay(); },
    }));
  } else {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'block-add-btn';
    btn.id = 'addBlockBtn';
    btn.textContent = '+ Nuevo bloque (ej: Gimnasio, Siesta)';
    btn.onclick = () => { routineUi.addingBlock = true; renderDay(); };
    box.appendChild(btn);
  }

  const copyTitle = document.createElement('div');
  copyTitle.className = 'lib-section-title';
  copyTitle.textContent = `Copiar ${routine[dayKey].label} a otros días`;
  box.appendChild(copyTitle);
  const copy = document.createElement('div');
  copy.className = 'copy-day';
  copy.innerHTML = `<div class="copy-day-options">${ORDER.filter(k => k !== dayKey).map(k =>
    `<label class="chip-check"><input type="checkbox" value="${k}"><span>${routine[k].label.slice(0, 3)}</span></label>`).join('')}</div>
    <button type="button" class="lib-add-btn" id="copyDayBtn">📋 Copiar rutina</button>`;
  copy.querySelector('#copyDayBtn').onclick = () => {
    const targets = [...copy.querySelectorAll('input:checked')].map(i => i.value);
    if (!targets.length){ alert('Elegí al menos un día.'); return; }
    const names = targets.map(k => routine[k].label).join(', ');
    if (!confirm(`Se reemplaza la rutina de ${names} por la de ${routine[dayKey].label}. ¿Continuar?`)) return;
    copyDayTo(dayKey, targets);
    announce(`Rutina copiada a ${names}.`);
    renderDay();
  };
  box.appendChild(copy);

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'danger-link';
  reset.textContent = '↺ Volver a la rutina de fábrica (toda la semana)';
  reset.onclick = () => {
    if (!confirm('Se reemplaza la rutina de los 7 días por la original y se destilda lo de esta semana. ¿Continuar?')) return;
    resetRoutineToDefaults();
    renderDay();
  };
  box.appendChild(reset);
  return box;
}
