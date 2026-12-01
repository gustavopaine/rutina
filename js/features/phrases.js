import { writeJSON } from '../core/store.js';
import { escapeHtml } from '../lib/logic.js';

// ---- Frases motivacionales (Nivel 23) ----
// Banco editable de frases que celebrateBlockComplete() (más abajo) sortea
// al completar un bloque, en vez del texto genérico fijo que tenía antes.
// Mismo patrón de agregar/editar/borrar que Biblioteca/Cumpleaños, pero sin
// link (un solo campo de texto) — filas sin-link como el historial de
// Ciclo (Nivel 21), no renderCrudItemsList() (esa exige item.url).
export const MOTIVATIONAL_PHRASES_SEED = [
  "Un paso hoy vale más que diez promesas para mañana.",
  "La constancia le gana al talento cuando el talento no es constante.",
  "No tenés que ser perfecta, tenés que ser vos, todos los días un poco más.",
  "Cada hábito chico de hoy es la persona que vas a ser mañana.",
  "El descanso también es parte del progreso, no su opuesto.",
  "Lo que se repite, se vuelve fuerte — elegí bien qué repetís.",
  "No hace falta motivación todos los días, alcanza con la costumbre.",
  "Sé amable con vos misma: nadie construye nada bueno a los gritos.",
  "El orden de afuera ayuda a que la cabeza descanse un poco.",
  "Hoy alcanza con hacer lo que podés, no lo que idealizás.",
  "Cada tarea tildada es una prueba de que sos capaz de sostener algo.",
  "La calma no es no tener nada que hacer, es hacer las cosas una por vez.",
  "Nadie ve todos los días que elegiste seguir — pero cuentan igual.",
  "El cuerpo también aprende: moverte hoy le enseña a mañana.",
  "No compares tu día de hoy con tu mejor día — comparalo con ayer.",
  "Terminar lo chico también es terminar algo.",
  "La disciplina es quererte lo suficiente como para no abandonarte.",
  "Un día sin todo tildado sigue siendo un día que intentaste.",
  "Lo simple sostenido en el tiempo vale más que lo grande hecho una vez.",
  "Agradecé lo que ya lograste antes de mirar lo que falta.",
  "La rutina no te achica el mundo, te da un lugar firme para pararte.",
  "Cuidarte a vos también es cuidar a los que te rodean.",
  "No es necesario sentir ganas para empezar — las ganas a veces llegan después.",
  "Lo que hoy parece rutina, en un año va a ser una versión mejor de vos.",
  "Cada bloque completo es una decisión de no dejarte para después.",
  "El progreso real no se nota de un día para el otro, se nota mirando para atrás.",
  "Está bien pedir ayuda — sostener todo sola no te hace más fuerte.",
  "Hoy hiciste lo que pudiste con lo que tenías: eso ya es bastante.",
  "La paciencia con una misma es la base de cualquier cambio de verdad.",
  "Un mal día no borra todos los días buenos que vinieron antes.",
  "Elegí hoy de nuevo lo que ya elegiste ayer — ahí está la fuerza.",
  "No se trata de nunca cansarte, se trata de volver a intentarlo.",
  "Cada tarea de hoy es un mensaje para la vos de dentro de un año.",
  "Ir despacio también es ir — no hace falta correr para avanzar.",
];
export const PHRASES_STORAGE_KEY = 'veronica-motivational-phrases';
export let motivationalPhrases = [];
export let editingPhraseId = null;
// El banco de frases solo se ve como celebración de bloque (Nivel 23.1): la
// edición vive colapsada por defecto en el pie, para no ocupar espacio
// visible en las pestañas del día a día. phrasesDetailsOpen recuerda el
// estado abierto/cerrado entre renders (cada uno reconstruye el <details>
// desde cero, así que sin esto se cerraría solo cada vez que se
// agrega/edita/borra una frase).
export let phrasesDetailsOpen = false;

export async function loadMotivationalPhrases(){
  try{
    const raw = localStorage.getItem(PHRASES_STORAGE_KEY);
    if (raw){ motivationalPhrases = JSON.parse(raw); return; }
  }catch(e){ /* cae a la semilla de abajo */ }
  motivationalPhrases = MOTIVATIONAL_PHRASES_SEED.map((text, i) => ({ id: 'seed-' + i, text }));
  await saveMotivationalPhrases();
}
export async function saveMotivationalPhrases(){
  writeJSON(PHRASES_STORAGE_KEY, motivationalPhrases, 'No se pudo guardar el cambio en las frases motivacionales.');
}

export function editPhraseEntry(id){
  editingPhraseId = id;
  renderMotivationalPhrasesSection();
}
export async function deletePhraseEntry(id){
  motivationalPhrases = motivationalPhrases.filter(p => p.id !== id);
  if (editingPhraseId === id) editingPhraseId = null;
  await saveMotivationalPhrases();
  renderMotivationalPhrasesSection();
}
export async function submitPhraseForm(){
  const input = document.getElementById('phraseTextInput');
  const text = input.value.trim();
  if (!text){ alert('Completá el texto de la frase.'); return; }
  if (editingPhraseId){
    const entry = motivationalPhrases.find(p => p.id === editingPhraseId);
    if (entry) entry.text = text;
    editingPhraseId = null;
  } else {
    motivationalPhrases.push({ id: Date.now().toString(), text });
  }
  await saveMotivationalPhrases();
  renderMotivationalPhrasesSection();
}

export function renderPhrasesList(){
  const el = document.getElementById('phraseItemsList');
  if (!el) return;
  if (!motivationalPhrases.length){
    el.innerHTML = '<div class="lib-empty">Todavía no hay frases en el banco 💬</div>';
    return;
  }
  el.innerHTML = '';
  [...motivationalPhrases].reverse().forEach(entry => {
    const row = document.createElement('div');
    row.className = 'lib-item';
    row.innerHTML = `
      <div class="lib-item-info-wrap">
        <div class="lib-item-icon">💬</div>
        <div class="lib-item-info">
          <div class="lib-item-title">${escapeHtml(entry.text)}</div>
        </div>
      </div>
      <button class="lib-edit" aria-label="Editar frase">✏️</button>
      <button class="lib-del" aria-label="Borrar frase">✕</button>
    `;
    row.querySelector('.lib-edit').onclick = () => editPhraseEntry(entry.id);
    row.querySelector('.lib-del').onclick = async () => {
      if (!confirm('¿Borrar esta frase del banco?')) return;
      await deletePhraseEntry(entry.id);
    };
    el.appendChild(row);
  });
}

export async function renderMotivationalPhrasesSection(){
  await loadMotivationalPhrases();
  const wrap = document.getElementById('phrasesSection');
  if (!wrap) return;
  wrap.innerHTML = `
    <details id="phrasesDetails" class="phrases-details" ${phrasesDetailsOpen ? 'open' : ''}>
      <summary>⚙️ Editar banco de frases motivacionales</summary>
      <div class="lib-form">
        <label for="phraseTextInput">Texto</label>
        <input type="text" id="phraseTextInput" placeholder="Una frase motivacional o de crecimiento personal">
        <button class="lib-add-btn" id="phraseFormSubmit">${editingPhraseId ? '💾 Guardar cambios' : '+ Agregar frase'}</button>
        ${editingPhraseId ? '<button class="bday-cancel-btn" id="phraseFormCancel" type="button">Cancelar edición</button>' : ''}
      </div>
      <div id="phraseItemsList"></div>
    </details>
  `;
  const details = document.getElementById('phrasesDetails');
  details.addEventListener('toggle', () => { phrasesDetailsOpen = details.open; });
  document.getElementById('phraseFormSubmit').onclick = submitPhraseForm;
  if (editingPhraseId){
    document.getElementById('phraseFormCancel').onclick = () => { editingPhraseId = null; renderMotivationalPhrasesSection(); };
    const entry = motivationalPhrases.find(p => p.id === editingPhraseId);
    if (entry) document.getElementById('phraseTextInput').value = entry.text;
  }
  renderPhrasesList();
}
