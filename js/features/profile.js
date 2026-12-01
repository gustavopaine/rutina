import { writeRaw } from '../core/store.js';

// ---- Nombre editable del header (Nivel 23) ----
// "Verónica" era hardcodeada en index.html — quien instale la app puede
// ahora poner el nombre que quiera, guardado en localStorage. No renombra
// el cumpleaños semilla de "Verónica" en DEFAULT_BIRTHDAYS (dato
// independiente, editable a mano desde Cumples si hace falta), ni toca
// <title>/manifest.json (archivos estáticos, fuera de alcance).
export const USER_NAME_STORAGE_KEY = 'veronica-user-name';
export const DEFAULT_USER_NAME = 'Verónica';
export let userName = DEFAULT_USER_NAME;

export async function loadUserName(){
  try{
    const raw = localStorage.getItem(USER_NAME_STORAGE_KEY);
    userName = raw && raw.trim() ? raw : DEFAULT_USER_NAME;
  }catch(e){ userName = DEFAULT_USER_NAME; }
}
export async function saveUserName(){
  writeRaw(USER_NAME_STORAGE_KEY, userName, 'No se pudo guardar el nombre.');
}

export function renderUserName(){
  const display = document.getElementById('userNameDisplay');
  if (display) display.textContent = userName;
}

export function startEditUserName(){
  document.getElementById('userNameRow').hidden = true;
  const input = document.getElementById('userNameInput');
  input.value = userName;
  input.hidden = false;
  input.focus();
  input.select();
}

export async function commitEditUserName(){
  const input = document.getElementById('userNameInput');
  if (input.hidden) return; // ya se guardó/canceló (evita doble commit blur+Enter)
  const value = input.value.trim();
  input.hidden = true;
  document.getElementById('userNameRow').hidden = false;
  document.getElementById('userNameEditBtn').focus();
  if (!value) return; // nombre vacío: no se guarda, se mantiene el anterior
  userName = value;
  renderUserName();
  await saveUserName();
}

export function cancelEditUserName(){
  const input = document.getElementById('userNameInput');
  input.hidden = true;
  document.getElementById('userNameRow').hidden = false;
  document.getElementById('userNameEditBtn').focus();
}

export function initProfile(){
  document.getElementById('userNameEditBtn').onclick = startEditUserName;
  document.getElementById('userNameInput').onblur = commitEditUserName;
  document.getElementById('userNameInput').addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter'){ ev.preventDefault(); document.getElementById('userNameInput').blur(); }
    else if (ev.key === 'Escape'){ ev.preventDefault(); cancelEditUserName(); }
  });
  loadUserName().then(renderUserName);
}

// Cambio de nombre desde Ajustes (mismo dato que el lápiz del encabezado).
export async function setUserName(value){
  userName = value;
  renderUserName();
  await saveUserName();
}
