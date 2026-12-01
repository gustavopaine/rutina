// ---- Anuncios puntuales para lectores de pantalla (no releer todo el panel) ----
export function announce(message){
  const el = document.getElementById('srAnnouncer');
  if (el) el.textContent = message;
}

// ---- Aviso visible si falla un guardado (antes quedaba solo en la consola) ----
export let saveErrorTimeout = null;
export function showSaveError(message){
  let banner = document.getElementById('saveErrorBanner');
  if (!banner){
    banner = document.createElement('div');
    banner.id = 'saveErrorBanner';
    banner.setAttribute('role', 'alert');
    document.body.appendChild(banner);
  }
  banner.textContent = '⚠️ ' + message;
  banner.classList.add('visible');
  clearTimeout(saveErrorTimeout);
  saveErrorTimeout = setTimeout(() => banner.classList.remove('visible'), 6000);
}
