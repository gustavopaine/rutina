import { writeJSON } from '../core/store.js';
import { CAT_COLOR, DEFAULT_BIRTHDAYS, MONTH_NAMES } from '../data/defaults.js';
import { syncBirthdaysToWorker } from './reminders.js';
import { escapeHtml, sortBirthdaysByNextOccurrence } from '../lib/logic.js';

export function getSortedBirthdays(){
  return sortBirthdaysByNextOccurrence(birthdays, new Date());
}

// ---- Cumpleaños editables desde la app (persisten en localStorage) ----
export const BIRTHDAYS_STORAGE_KEY = 'veronica-birthdays';
export let birthdays = [];
export let editingBirthdayId = null;

export async function loadBirthdays(){
  try{
    const raw = localStorage.getItem(BIRTHDAYS_STORAGE_KEY);
    if (raw){
      birthdays = JSON.parse(raw);
      return;
    }
  }catch(e){ console.error('No se pudo leer la lista de cumpleaños', e); }
  birthdays = DEFAULT_BIRTHDAYS.map((b, i) => ({ ...b, id: 'seed-' + i }));
  await saveBirthdays();
}
export async function saveBirthdays(){
  writeJSON(BIRTHDAYS_STORAGE_KEY, birthdays, 'No se pudo guardar el cumpleaños.');
  // Sin await a propósito: es un best-effort en segundo plano (tiene su
  // propio try/catch), no queremos que agregar/editar/borrar un cumpleaños
  // se sienta colgado esperando una respuesta de red.
  syncBirthdaysToWorker();
}

export async function submitBirthdayForm(){
  const nameEl = document.getElementById('bdayNameInput');
  const dayEl = document.getElementById('bdayDayInput');
  const monthEl = document.getElementById('bdayMonthInput');
  const catEl = document.getElementById('bdayCatInput');
  const name = nameEl.value.trim();
  const day = parseInt(dayEl.value, 10);
  const month = parseInt(monthEl.value, 10);
  const cat = catEl.value;
  if (!name || !day || day < 1 || day > 31 || !month){
    alert('Completá el nombre, el día (1-31) y el mes.');
    return;
  }
  if (editingBirthdayId){
    const entry = birthdays.find(b => b.id === editingBirthdayId);
    if (entry){ entry.name = name; entry.day = day; entry.month = month; entry.cat = cat; }
    editingBirthdayId = null;
  } else {
    birthdays.push({ id: Date.now().toString(), name, day, month, cat });
  }
  await saveBirthdays();
  renderBirthdays();
}

export function fillBirthdayForm(b){
  editingBirthdayId = b.id;
  document.getElementById('bdayNameInput').value = b.name;
  document.getElementById('bdayDayInput').value = b.day;
  document.getElementById('bdayMonthInput').value = b.month;
  document.getElementById('bdayCatInput').value = b.cat;
  document.getElementById('bdayFormSubmit').textContent = '💾 Guardar cambios';
  document.getElementById('bdayNameInput').focus();
}

export async function deleteBirthday(id){
  birthdays = birthdays.filter(b => b.id !== id);
  if (editingBirthdayId === id) editingBirthdayId = null;
  await saveBirthdays();
  renderBirthdays();
}

export async function renderBirthdays(){
  await loadBirthdays();
  const wrap = document.getElementById('dayContent');
  wrap.innerHTML = '';

  if (birthdays.length){
    const sorted = getSortedBirthdays();
    const next = sorted[0];
    const hero = document.createElement('div');
    hero.className = 'bday-hero';
    // Misma cortina oscura que en las pestañas/banner del día (ver ahí el porqué).
    hero.style.background = `linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.45)), linear-gradient(120deg, #8B6BFF, #FF4FA0, #8B6BFF)`;
    const whenTxt = next.diff === 0 ? '¡Es hoy! 🎉' : (next.diff === 1 ? 'Es mañana' : `${MONTH_NAMES[next.targetMonth]} ${next.day}`);
    const countdownTxt = next.diff === 0 ? '¡No te olvides de saludar!' : (next.diff === 1 ? 'Faltan 1 día' : `Faltan ${next.diff} días`);
    hero.innerHTML = `
      <div class="eyebrow">Próximo cumpleaños</div>
      <div class="who">${escapeHtml(next.name)}</div>
      <div class="when">${whenTxt} · ${escapeHtml(next.cat)}</div>
      <div class="countdown">⏰ ${countdownTxt}</div>
    `;
    wrap.appendChild(hero);
  }

  const formTitle = document.createElement('div');
  formTitle.className = 'lib-section-title';
  formTitle.textContent = editingBirthdayId ? 'Editar cumpleaños' : 'Agregar cumpleaños';
  wrap.appendChild(formTitle);

  const form = document.createElement('div');
  form.className = 'bday-form';
  const catOptions = Object.keys(CAT_COLOR).map(c => `<option value="${c}">${c}</option>`).join('');
  form.innerHTML = `
    <label for="bdayNameInput">Nombre</label>
    <input type="text" id="bdayNameInput" placeholder="Nombre">
    <div class="bday-form-row">
      <div>
        <label for="bdayDayInput">Día</label>
        <input type="number" id="bdayDayInput" min="1" max="31" placeholder="Día">
      </div>
      <div>
        <label for="bdayMonthInput">Mes</label>
        <select id="bdayMonthInput">
          <option value="">Mes</option>
          ${MONTH_NAMES.map((m, i) => `<option value="${i+1}">${m}</option>`).join('')}
        </select>
      </div>
    </div>
    <label for="bdayCatInput">Categoría</label>
    <select id="bdayCatInput">${catOptions}</select>
    <button class="bday-add-btn" id="bdayFormSubmit">${editingBirthdayId ? '💾 Guardar cambios' : '+ Agregar cumpleaños'}</button>
    ${editingBirthdayId ? '<button class="bday-cancel-btn" id="bdayFormCancel" type="button">Cancelar edición</button>' : ''}
  `;
  wrap.appendChild(form);
  document.getElementById('bdayFormSubmit').onclick = submitBirthdayForm;
  if (editingBirthdayId){
    document.getElementById('bdayFormCancel').onclick = () => { editingBirthdayId = null; renderBirthdays(); };
  }
  if (editingBirthdayId){
    const entry = birthdays.find(b => b.id === editingBirthdayId);
    if (entry){
      document.getElementById('bdayNameInput').value = entry.name;
      document.getElementById('bdayDayInput').value = entry.day;
      document.getElementById('bdayMonthInput').value = entry.month;
      document.getElementById('bdayCatInput').value = entry.cat;
    }
  }

  if (!birthdays.length){
    const empty = document.createElement('div');
    empty.className = 'lib-empty';
    empty.textContent = 'Todavía no hay cumpleaños cargados 🎂';
    wrap.appendChild(empty);
    return;
  }

  const listTitle = document.createElement('div');
  listTitle.className = 'lib-section-title';
  listTitle.textContent = 'Todos los cumpleaños';
  wrap.appendChild(listTitle);

  const sorted = getSortedBirthdays();
  let lastMonth = null;
  sorted.forEach((b, i) => {
    if (b.targetMonth !== lastMonth){
      lastMonth = b.targetMonth;
      const mh = document.createElement('div');
      mh.className = 'month-header';
      mh.textContent = MONTH_NAMES[lastMonth];
      wrap.appendChild(mh);
    }
    const row = document.createElement('div');
    row.className = 'bday-item' + (b.diff===0?' today':'');
    row.style.animation = 'popIn .3s ease backwards';
    row.style.animationDelay = Math.min(i*0.02, 0.4) + 's';
    const color = CAT_COLOR[b.cat] || '#999';
    const daysTxt = b.diff===0 ? '¡Hoy! 🎂' : (b.diff===1 ? 'Mañana' : `en ${b.diff} días`);
    row.innerHTML = `
      <div class="bday-date">${b.day}</div>
      <div class="bday-info">
        <div class="bday-name">${escapeHtml(b.name)}</div>
        <span class="bday-tag" style="background:${color}">${escapeHtml(b.cat)}</span>
      </div>
      <div class="bday-days">${daysTxt}</div>
      <div class="bday-actions">
        <button class="bday-edit" aria-label="Editar ${escapeHtml(b.name)}">✏️</button>
        <button class="bday-del" aria-label="Borrar ${escapeHtml(b.name)}">✕</button>
      </div>
    `;
    row.querySelector('.bday-edit').onclick = () => fillBirthdayForm(b);
    row.querySelector('.bday-del').onclick = () => {
      if (confirm(`¿Borrar el cumpleaños de ${b.name}?`)) deleteBirthday(b.id);
    };
    wrap.appendChild(row);
  });
}
