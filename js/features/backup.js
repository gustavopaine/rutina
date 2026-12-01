import { updateSettings } from '../core/settings.js';
import { SCHEMA_VERSION, restoreData, snapshotData } from '../core/store.js';
import { isoDate } from '../lib/logic.js';

// ---- Exportar / importar datos (respaldo manual en archivo .json) ----
// El formato del archivo es plano y estable desde Nivel 3 ({ app, campo:
// "json-como-texto", ... }); desde la v2 del esquema además lleva
// schemaVersion, y las claves salen del registro único de store.js — una
// clave nueva queda incluida en el backup sin tocar este archivo.

export function buildBackupPayload(options){
  return {
    app: 'rutina-veronica',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    ...snapshotData(options),
  };
}

export function exportData(){
  const payload = buildBackupPayload();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rutina-backup-${isoDate(new Date())}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  updateSettings({ lastExportAt: new Date().toISOString() });
}

// Aplica un backup ya parseado. Devuelve false si el usuario cancela.
export function applyBackupPayload(payload, confirmText){
  if (!payload || payload.app !== 'rutina-veronica') throw new Error('formato desconocido');
  if (!confirm(confirmText || 'Esto va a reemplazar todos los datos actuales (rutina, cumpleaños, caminatas, biblioteca) con los del archivo. ¿Continuar?')) return false;
  restoreData(payload);
  return true;
}

export function importData(file){
  const reader = new FileReader();
  reader.onload = () => {
    try{
      const payload = JSON.parse(reader.result);
      if (!applyBackupPayload(payload)) return;
      alert('Datos importados correctamente. La página se va a recargar.');
      location.reload();
    }catch(e){
      console.error('No se pudo importar el archivo', e);
      alert('No se pudo leer el archivo. ¿Es un backup válido de esta app?');
    }
  };
  reader.readAsText(file);
}

// Engancha un par botón-exportar / botón-importar / <input type=file>. Se
// usa en la pantalla de Ajustes (los ids son los de siempre).
export function bindBackupButtons(){
  const exportBtn = document.getElementById('exportBtn');
  const importBtn = document.getElementById('importBtn');
  const importFile = document.getElementById('importFile');
  if (exportBtn) exportBtn.onclick = exportData;
  if (importBtn && importFile){
    importBtn.onclick = () => importFile.click();
    importFile.onchange = (ev) => {
      const file = ev.target.files[0];
      if (file) importData(file);
      ev.target.value = '';
    };
  }
}

export function initBackup(){
  bindBackupButtons();
}
