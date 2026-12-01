import { writeJSON } from '../core/store.js';
import { escapeHtml, songOfTheDay } from '../lib/logic.js';

// ---- Biblioteca de música/audios/videos para el camino ----
export const LIB_STORAGE_KEY = 'veronica-media-library';
export let libraryItems = [];
export let editingLibraryId = null;

// Accesos rápidos verificados (canal y perfil oficiales de Euge Quevedo + búsquedas de cuarteto)
export const QUICK_LINKS = [
  { title:"Euge Quevedo · YouTube oficial", url:"https://www.youtube.com/channel/UC2fMc29XAwRkf3w57GRGMlg/videos", icon:"▶️", c1:"#FF5FA8", c2:"#E83D8C" },
  { title:"Euge Quevedo · Spotify", url:"http://smarturl.it/eugeniaquevedosp", icon:"🎧", c1:"#2FD9C4", c2:"#14B39E" },
  { title:"Más cuarteto en YouTube Music", url:"https://music.youtube.com/search?q=cuarteto", icon:"🪗", c1:"#FFC145", c2:"#FFA53D" },
  { title:"Más cuarteto en Spotify", url:"https://open.spotify.com/search/cuarteto", icon:"🎵", c1:"#A487F5", c2:"#8360E8" },
  { title:"Cuarteto en vivo (videos)", url:"https://www.youtube.com/results?search_query=cuarteto+en+vivo", icon:"📺", c1:"#FF8A3D", c2:"#F26A1B" },
  { title:"Podcasts / audios en Spotify", url:"https://open.spotify.com/search/podcasts", icon:"🎙️", c1:"#14B39E", c2:"#0E9483" },
];

// Canción del día (Nivel 19): una sugerencia fija por día, elegida por
// fecha (mismo criterio determinístico que el resto de la app, nada al
// azar). Semilla = mismas URLs ya verificadas de QUICK_LINKS de arriba,
// en vez de temas puntuales inventados que no se puede confirmar que
// existan o funcionen. Desde Nivel 20 la rotación es editable desde la
// UI (ver loadDailySongs()/saveDailySongs() y el form en renderLibrary());
// esta constante es solo la semilla que se usa la primera vez que corre.
export const DAILY_SONGS_SEED = [
  { title:"Euge Quevedo · YouTube oficial", url:"https://www.youtube.com/channel/UC2fMc29XAwRkf3w57GRGMlg/videos", icon:"▶️", c1:"#FF5FA8", c2:"#E83D8C" },
  { title:"Euge Quevedo · Spotify", url:"http://smarturl.it/eugeniaquevedosp", icon:"🎧", c1:"#2FD9C4", c2:"#14B39E" },
  { title:"Más cuarteto en YouTube Music", url:"https://music.youtube.com/search?q=cuarteto", icon:"🪗", c1:"#FFC145", c2:"#FFA53D" },
  { title:"Más cuarteto en Spotify", url:"https://open.spotify.com/search/cuarteto", icon:"🎵", c1:"#A487F5", c2:"#8360E8" },
  { title:"Cuarteto en vivo (videos)", url:"https://www.youtube.com/results?search_query=cuarteto+en+vivo", icon:"📺", c1:"#FF8A3D", c2:"#F26A1B" },
];
// Colores/ícono para canciones agregadas por el usuario (Nivel 20): cicla
// por la misma paleta de la semilla en vez de pedirle a Verónica que
// elija colores para un dato chico.
export const SONG_COLOR_PALETTE = DAILY_SONGS_SEED.map(s => ({ icon: s.icon, c1: s.c1, c2: s.c2 }));
export const DAILY_SONGS_STORAGE_KEY = 'veronica-daily-songs';
export let dailySongs = [];
export let editingSongId = null;

export async function loadDailySongs(){
  try{
    const raw = localStorage.getItem(DAILY_SONGS_STORAGE_KEY);
    if (raw){ dailySongs = JSON.parse(raw); }
    else {
      dailySongs = DAILY_SONGS_SEED.map((s, i) => ({ ...s, id: 'seed-' + i }));
      await saveDailySongs();
    }
  }catch(e){ dailySongs = DAILY_SONGS_SEED.map((s, i) => ({ ...s, id: 'seed-' + i })); }
}
export async function saveDailySongs(){
  writeJSON(DAILY_SONGS_STORAGE_KEY, dailySongs, 'No se pudo guardar el cambio en la canción del día.');
}

// ---- Helper genérico de lista editable (Nivel 20) ----
// La Biblioteca y la rotación de canciones comparten la misma fila (ícono +
// título [+ meta opcional] + editar/borrar), el mismo flujo de guardado
// (nombre + link, con http(s):// forzado si falta) y el mismo patrón de
// confirmación antes de borrar. Antes eran dos copias casi idénticas; esto
// las unifica para que un cambio futuro al patrón (ej. wording, escaping,
// manejo de teclado) se haga en un solo lugar.
export function renderCrudItemsList(containerId, items, { emptyText, getIcon, getMeta, ariaDeleteSuffix, confirmDeleteText, onEdit, onDelete }){
  const el = document.getElementById(containerId);
  if (!el) return;
  if (!items.length){
    el.innerHTML = `<div class="lib-empty">${emptyText}</div>`;
    return;
  }
  el.innerHTML = '';
  [...items].reverse().forEach(item => {
    const row = document.createElement('div');
    row.className = 'lib-item';
    row.innerHTML = `
      <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener">
        <div class="lib-item-icon">${getIcon(item)}</div>
        <div class="lib-item-info">
          <div class="lib-item-title">${escapeHtml(item.title)}</div>
          ${getMeta ? `<div class="lib-item-type">${getMeta(item)}</div>` : ''}
        </div>
      </a>
      <button class="lib-edit" data-id="${item.id}" aria-label="Editar ${escapeHtml(item.title)}">✏️</button>
      <button class="lib-del" data-id="${item.id}" aria-label="Borrar ${escapeHtml(item.title)} ${ariaDeleteSuffix}">✕</button>
    `;
    row.querySelector('.lib-edit').onclick = () => onEdit(item.id);
    row.querySelector('.lib-del').onclick = async () => {
      if (!confirm(confirmDeleteText(item))) return;
      await onDelete(item);
    };
    el.appendChild(row);
  });
}

// Lee y valida el par nombre/link común a ambos forms; null si falta algo.
export function readCrudNameUrlForm(titleId, urlId){
  const title = document.getElementById(titleId).value.trim();
  let url = document.getElementById(urlId).value.trim();
  if (!title || !url) { alert('Completá el nombre y el link.'); return null; }
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  return { title, url };
}

export function renderSongsList(){
  renderCrudItemsList('songItemsList', dailySongs, {
    emptyText: 'Todavía no hay canciones en la rotación 🎵',
    getIcon: (item) => item.icon || '🎵',
    ariaDeleteSuffix: 'de la rotación',
    confirmDeleteText: (item) => `¿Borrar "${item.title}" de la rotación de canciones?`,
    onEdit: (id) => { editingSongId = id; renderLibrary(); },
    onDelete: async (item) => {
      dailySongs = dailySongs.filter(i => i.id !== item.id);
      if (editingSongId === item.id) editingSongId = null;
      await saveDailySongs();
      renderSongsList();
    },
  });
}

export async function submitSongForm(){
  const fields = readCrudNameUrlForm('songTitleInput', 'songUrlInput');
  if (!fields) return;
  const { title, url } = fields;
  if (editingSongId){
    const entry = dailySongs.find(i => i.id === editingSongId);
    if (entry){ entry.title = title; entry.url = url; }
    editingSongId = null;
  } else {
    const palette = SONG_COLOR_PALETTE[dailySongs.length % SONG_COLOR_PALETTE.length];
    dailySongs.push({ id: Date.now().toString(), title, url, icon: palette.icon, c1: palette.c1, c2: palette.c2 });
  }
  await saveDailySongs();
  renderLibrary();
}

export const LIB_TYPE_ICON = { musica:"🎵", audio:"🎙️", video:"📺" };
export const LIB_TYPE_LABEL = { musica:"Música", audio:"Audio / podcast", video:"Video" };

export async function loadLibrary(){
  try{
    const raw = localStorage.getItem(LIB_STORAGE_KEY);
    libraryItems = raw ? JSON.parse(raw) : [];
  }catch(e){ libraryItems = []; }
}
export async function saveLibrary(){
  writeJSON(LIB_STORAGE_KEY, libraryItems, 'No se pudo guardar el cambio en la biblioteca.');
}

export function renderLibraryItems(){
  renderCrudItemsList('libItemsList', libraryItems, {
    emptyText: 'Todavía no agregaste nada a tu biblioteca 🎧',
    getIcon: (item) => LIB_TYPE_ICON[item.type] || '🎵',
    getMeta: (item) => LIB_TYPE_LABEL[item.type] || 'Música',
    ariaDeleteSuffix: 'de la biblioteca',
    confirmDeleteText: (item) => `¿Borrar "${item.title}" de tu biblioteca?`,
    onEdit: (id) => { editingLibraryId = id; renderLibrary(); },
    onDelete: async (item) => {
      libraryItems = libraryItems.filter(i => i.id !== item.id);
      if (editingLibraryId === item.id) editingLibraryId = null;
      await saveLibrary();
      renderLibraryItems();
    },
  });
}

export async function submitLibraryForm(){
  const fields = readCrudNameUrlForm('libTitleInput', 'libUrlInput');
  if (!fields) return;
  const { title, url } = fields;
  const typeEl = document.getElementById('libTypeInput');
  if (editingLibraryId){
    const entry = libraryItems.find(i => i.id === editingLibraryId);
    if (entry){ entry.title = title; entry.url = url; entry.type = typeEl.value; }
    editingLibraryId = null;
  } else {
    libraryItems.push({ id: Date.now().toString(), title, url, type: typeEl.value });
  }
  await saveLibrary();
  renderLibrary();
}

export async function renderLibrary(){
  const wrap = document.getElementById('dayContent');
  await loadDailySongs();
  const song = songOfTheDay(dailySongs, new Date());
  wrap.innerHTML = `
    <div class="lib-banner">
      <div class="name">🎵 Biblioteca para el camino</div>
      <div class="banner-note">Accesos directos a cuarteto y espacio para guardar tus propios temas, audios o videos. Se abren en YouTube, Spotify o la app que tengas instalada.</div>
    </div>

    ${song ? `
    <div class="lib-section-title">🎵 Canción del día</div>
    <a class="lib-card song-of-day" href="${escapeHtml(song.url)}" target="_blank" rel="noopener">
      <div class="lib-icon" style="background:linear-gradient(135deg, ${song.c1}, ${song.c2})">${song.icon}</div>
      <div class="lib-title">${escapeHtml(song.title)}</div>
    </a>
    ` : ''}

    <div class="lib-section-title">${editingSongId ? 'Editar canción' : 'Agregar canción a la rotación'}</div>
    <div class="lib-form">
      <label for="songTitleInput">Nombre</label>
      <input type="text" id="songTitleInput" placeholder="Nombre de la canción o playlist">
      <label for="songUrlInput">Link</label>
      <input type="text" id="songUrlInput" placeholder="Link (YouTube, Spotify, etc.)">
      <button class="lib-add-btn" id="songAddBtn">${editingSongId ? '💾 Guardar cambios' : '+ Agregar a la rotación'}</button>
      ${editingSongId ? '<button class="bday-cancel-btn" id="songCancelBtn" type="button">Cancelar edición</button>' : ''}
    </div>

    <div class="lib-section-title">Tus canciones</div>
    <div id="songItemsList"></div>

    <div class="lib-section-title">Accesos rápidos</div>
    <div class="lib-grid" id="libQuickGrid"></div>

    <div class="lib-section-title">${editingLibraryId ? 'Editar item' : 'Agregar a tu biblioteca'}</div>
    <div class="lib-form">
      <label for="libTitleInput">Nombre</label>
      <input type="text" id="libTitleInput" placeholder="Nombre (ej: Playlist para caminar)">
      <label for="libUrlInput">Link</label>
      <input type="text" id="libUrlInput" placeholder="Link (YouTube, Spotify, etc.)">
      <label for="libTypeInput">Tipo</label>
      <select id="libTypeInput">
        <option value="musica">🎵 Música</option>
        <option value="audio">🎙️ Audio / podcast</option>
        <option value="video">📺 Video</option>
      </select>
      <button class="lib-add-btn" id="libAddBtn">${editingLibraryId ? '💾 Guardar cambios' : '+ Guardar en mi biblioteca'}</button>
      ${editingLibraryId ? '<button class="bday-cancel-btn" id="libCancelBtn" type="button">Cancelar edición</button>' : ''}
    </div>

    <div class="lib-section-title">Tu biblioteca</div>
    <div id="libItemsList"></div>
  `;

  const grid = document.getElementById('libQuickGrid');
  QUICK_LINKS.forEach(l => {
    const a = document.createElement('a');
    a.className = 'lib-card';
    a.href = l.url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.innerHTML = `<div class="lib-icon" style="background:linear-gradient(135deg, ${l.c1}, ${l.c2})">${l.icon}</div><div class="lib-title">${l.title}</div>`;
    grid.appendChild(a);
  });

  document.getElementById('songAddBtn').onclick = submitSongForm;
  if (editingSongId){
    document.getElementById('songCancelBtn').onclick = () => { editingSongId = null; renderLibrary(); };
    const entry = dailySongs.find(i => i.id === editingSongId);
    if (entry){
      document.getElementById('songTitleInput').value = entry.title;
      document.getElementById('songUrlInput').value = entry.url;
    }
  }
  renderSongsList();

  document.getElementById('libAddBtn').onclick = submitLibraryForm;
  if (editingLibraryId){
    document.getElementById('libCancelBtn').onclick = () => { editingLibraryId = null; renderLibrary(); };
  }

  await loadLibrary();

  if (editingLibraryId){
    const entry = libraryItems.find(i => i.id === editingLibraryId);
    if (entry){
      document.getElementById('libTitleInput').value = entry.title;
      document.getElementById('libUrlInput').value = entry.url;
      document.getElementById('libTypeInput').value = entry.type;
    }
  }
  renderLibraryItems();
}
