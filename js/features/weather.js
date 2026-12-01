import { DEFAULT_SETTINGS, getSettings } from '../core/settings.js';
import { readJSON, writeJSON } from '../core/store.js';
import { clothingSuggestion, isoDate } from '../lib/logic.js';

// ---- Sugerencia de vestimenta según el clima (Nivel 19) ----
// Open-Meteo: gratis, sin API key, sin tarjeta (mismo criterio "gratis"
// que Leaflet/OSM en Caminata). Desde la Etapa 2 la ubicación se elige en
// Ajustes (antes fija en Viedma). Se cachea una vez por día calendario y
// por ubicación, para no repetir el fetch en cada render. Si falla (sin
// conexión, API caída), la card simplemente no aparece.
export const WEATHER_STORAGE_KEY = 'veronica-weather-cache';

// Dos renglones (temperatura / sugerencia) para que entre en el encabezado
// de 360px junto al nombre y el botón de Ajustes. El texto completo sigue
// siendo "🌤️ 14°C — Sugerencia" para lectores de pantalla.
function showWeather(el, tempC, suggestion, loc){
  el.hidden = false;
  el.innerHTML = '';
  const t = document.createElement('span'); t.className = 'w-temp'; t.textContent = `🌤️ ${tempC}°C`;
  const sep = document.createElement('span'); sep.className = 'sr-only'; sep.textContent = ' — ';
  const s = document.createElement('span'); s.className = 'w-sug'; s.textContent = suggestion;
  el.append(t, sep, s);
  el.title = `${loc.name || ''}: ${tempC}°C — ${suggestion}`;
}

function placeKey(loc){ return `${loc.lat.toFixed(3)},${loc.lng.toFixed(3)}`; }

export async function updateWeatherCard({ force = false } = {}){
  const el = document.getElementById('weatherCard');
  if (!el) return;
  const today = isoDate(new Date());
  const loc = getSettings().weatherLocation || DEFAULT_SETTINGS.weatherLocation;
  const key = placeKey(loc);

  const cached = readJSON(WEATHER_STORAGE_KEY, null);
  // Cachés de antes de la Etapa 2 no tienen `place`: eran siempre de Viedma.
  const cachedPlace = cached && (cached.place || placeKey(DEFAULT_SETTINGS.weatherLocation));
  if (!force && cached && cached.date === today && cachedPlace === key){
    showWeather(el, cached.tempC, cached.suggestion, loc);
    return;
  }

  try{
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lng}&current=temperature_2m,precipitation,wind_speed_10m`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Respuesta ' + response.status);
    const data = await response.json();
    const tempC = Math.round(data.current.temperature_2m);
    const suggestion = clothingSuggestion(data.current.temperature_2m, data.current.precipitation, data.current.wind_speed_10m);
    writeJSON(WEATHER_STORAGE_KEY, { date: today, tempC, suggestion, place: key });
    showWeather(el, tempC, suggestion, loc);
  }catch(e){
    console.error('No se pudo obtener el clima', e);
    el.hidden = true;
  }
}

// Buscador de ciudades (geocoding de Open-Meteo, también gratis y sin key).
export async function searchPlaces(query){
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=es&format=json`;
  const response = await fetch(url);
  if (!response.ok) throw new Error('Respuesta ' + response.status);
  const data = await response.json();
  return (data.results || []).map(r => ({
    name: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude, lng: r.longitude,
  }));
}
