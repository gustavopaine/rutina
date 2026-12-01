import { renderFloatingNotes } from './effects.js';
import { DAY_COLORS, DEFAULT_DATA, ORDER } from '../data/defaults.js';
import { renderBirthdays } from '../features/birthdays.js';
import { renderCycle } from '../features/cycle.js';
import { renderLibrary } from '../features/library.js';
import { renderProgress } from '../features/progress.js';
import { renderDay } from '../features/routine-view.js';
import { routineUi } from '../features/routine.js';
import { renderSettings } from '../features/settings-view.js';
import { renderWalk } from '../features/walk.js';
import { todayKey } from '../lib/logic.js';

export let current = todayKey(new Date(), ORDER);

// Navegación en 2 niveles (Nivel 22): antes un único tablist de 11
// ítems (7 días + 4 secciones) no entraba en una fila en celular. Ahora
// una barra inferior fija con las 5 secciones (Rutina + las 4 de
// siempre) y, aparte, el selector de día (7 días) que solo se muestra
// dentro de Rutina. `current` sigue siendo la única fuente de verdad
// (un día de semana o el nombre de una sección) — no se agregó estado
// nuevo, solo se separó el render en dos grupos.
// Etapa 3: + Progreso (estadísticas). Ajustes no va en la barra (se abre
// desde el ⚙️ del encabezado) para no pasar de 6 ítems en 360px.
export const SECTIONS = ["progreso", "caminata", "biblioteca", "cumples", "ciclo"];
export const SECTION_ICON = { progreso: '📊', caminata: '📍', biblioteca: '🎵', cumples: '🎂', ciclo: '🩸' };
export const SECTION_LABEL = { progreso: 'Progreso', caminata: 'Caminata', biblioteca: 'Biblioteca', cumples: 'Cumples', ciclo: 'Ciclo' };
export const RUTINA_NAV_COLOR = ['#F26A1B', '#F26A1B']; // naranja estable: Rutina abarca los 7 colores de día, el ítem de nav no salta de color

export function isDayKey(key){ return ORDER.includes(key); }

// Último día visitado (revisión de código): sin esto, volver a "Rutina"
// desde una sección con el botón de la barra inferior siempre caía en el
// día de hoy, perdiendo el día que el usuario tenía elegido (ej. entrar a
// Biblioteca desde el viernes y volver a Rutina te tiraba de nuevo a hoy).
export let lastDayKey = current;

export function switchTo(key){
  current = key;
  if (isDayKey(current)) lastDayKey = current;
  routineUi.addingToBlock = null; routineUi.editingItemId = null;
  routineUi.editingBlockIdx = null; routineUi.addingBlock = false;
  document.getElementById('dayContent').classList.remove('routine-editing');
  document.body.dataset.section = isDayKey(key) ? 'rutina' : key;
  renderDayTabs();
  renderSectionNav();
  renderFloatingNotes();
  const settingsBtn = document.getElementById('settingsBtn');
  if (settingsBtn) settingsBtn.setAttribute('aria-pressed', String(current === 'ajustes'));
  if (current==='ajustes') renderSettings();
  else if (current==='progreso') renderProgress();
  else if (current==='cumples') renderBirthdays();
  else if (current==='ciclo') renderCycle();
  else if (current==='caminata') renderWalk();
  else if (current==='biblioteca') renderLibrary();
  else renderDay();
}

export function renderDayTabs(){
  const wrap = document.getElementById('dayTabsWrap');
  const tabs = document.getElementById('dayTabs');
  const onDay = isDayKey(current);
  wrap.hidden = !onDay;
  if (!onDay) return;
  tabs.innerHTML = '';
  ORDER.forEach(key => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', key===current ? 'true' : 'false');
    btn.setAttribute('aria-controls', 'dayContent');
    // Roving tabindex: Tab entra una sola vez al grupo (en la pestaña
    // activa); dentro del grupo se navega con las flechas.
    btn.tabIndex = key===current ? 0 : -1;
    const [c1, c2] = DAY_COLORS[key];
    const d = DEFAULT_DATA[key];
    btn.className = 'tab' + (key===current?' active':'');
    btn.textContent = d.label.slice(0,3);
    if (key===current){
      // Cortina oscura semitransparente para que el texto blanco llegue al
      // contraste mínimo (WCAG 4.5:1) sin cambiar el color propio del día
      // en el resto de la app (banner, barra de progreso, bordes, etc.).
      btn.style.background = `linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.45)), linear-gradient(135deg, ${c1}, ${c2})`;
      btn.style.color = '#fff';
    }
    btn.onclick = () => switchTo(key);
    tabs.appendChild(btn);
  });
}

export function renderSectionNav(){
  const nav = document.getElementById('bottomNav');
  nav.innerHTML = '';
  const items = [
    { key: 'rutina', icon: '🏠', label: 'Rutina', colors: RUTINA_NAV_COLOR },
    ...SECTIONS.map(s => ({ key: s, icon: SECTION_ICON[s], label: SECTION_LABEL[s], colors: DAY_COLORS[s] })),
  ];
  const activeKey = isDayKey(current) ? 'rutina' : current;
  items.forEach(({ key, icon, label, colors }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    const isActive = key === activeKey;
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    btn.setAttribute('aria-controls', 'dayContent');
    btn.tabIndex = isActive ? 0 : -1;
    btn.className = 'nav-item' + (isActive ? ' active' : '');
    btn.innerHTML = `<span class="icon" aria-hidden="true">${icon}</span><span class="label">${label}</span>`;
    if (isActive){
      // Misma cortina oscura que en el selector de día (ver renderDayTabs) —
      // sin esto, el texto blanco no llega a 4.5:1 con colores como
      // --teal/--pink/--orange-deep de fondo (revisión de código).
      const [c1, c2] = colors;
      btn.style.background = `linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.45)), linear-gradient(120deg, ${c1}, ${c2})`;
    }
    btn.onclick = () => switchTo(key === 'rutina' ? lastDayKey : key);
    nav.appendChild(btn);
  });
}

// Navegación por teclado (patrón ARIA de tabs): flechas izq/der mueven
// y activan, Home/End van al extremo. Un mismo helper para los dos
// grupos (día / secciones) — antes era una sola lista de 11, ahora dos
// listas separadas de 7 y 5. El listener se agrega una sola vez sobre
// cada contenedor, que no se recrea entre renders (solo su innerHTML).
export function attachTabsKeyboardNav(containerId){
  document.getElementById(containerId).addEventListener('keydown', (ev) => {
    const KEYS = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!KEYS.includes(ev.key)) return;
    const tabButtons = [...document.querySelectorAll(`#${containerId} [role="tab"]`)];
    const idx = tabButtons.indexOf(document.activeElement);
    if (idx === -1) return;
    ev.preventDefault();
    let newIdx = idx;
    if (ev.key === 'ArrowRight') newIdx = (idx + 1) % tabButtons.length;
    else if (ev.key === 'ArrowLeft') newIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
    else if (ev.key === 'Home') newIdx = 0;
    else if (ev.key === 'End') newIdx = tabButtons.length - 1;
    tabButtons[newIdx].click();
    document.querySelector(`#${containerId} [role="tab"][aria-selected="true"]`)?.focus();
  });
}
export function initNav(){
  attachTabsKeyboardNav('dayTabs');
  attachTabsKeyboardNav('bottomNav');
  const settingsBtn = document.getElementById('settingsBtn');
  if (settingsBtn) settingsBtn.onclick = () => switchTo(current === 'ajustes' ? lastDayKey : 'ajustes');
}
