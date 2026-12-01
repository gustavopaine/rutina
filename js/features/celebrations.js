import { burstConfetti } from '../core/effects.js';
import { readJSON, writeJSON } from '../core/store.js';
import { announce } from '../core/ui.js';
import { motivationalPhrases } from './phrases.js';
import { isoDate, pickRandomPhrase } from '../lib/logic.js';

// Hito de racha (Nivel 20). Históricamente declarados junto a
// renderStreakBadge() (antes del primer renderDay() al final del viejo app.js monolítico) porque celebrateStreakMilestone() se llama de forma
// síncrona desde renderStreakBadge() ya en el boot inicial — si estas
// constantes vivieran más abajo (junto a celebrateStreakMilestone(), cerca de
// celebrateBlockComplete()), estarían en temporal dead zone en ese primer
// render y tirarían ReferenceError. streakCelebrationPending por el mismo
// motivo: en un boot fresco #blockCelebration todavía no existe en el DOM,
// así que celebrateStreakMilestone() puede llamar a show() inmediatamente
// (sin demora) ya en ese primer render si el hito se detecta ahí mismo.
export const STREAK_MILESTONES = [5, 10, 30, 60, 100];
export const STREAK_MILESTONE_KEY = 'veronica-last-streak-milestone';
export let streakCelebrationPending = false;
// Nivel 23: la celebración ya no se cierra sola con un timer — queda visible
// hasta que se toca/activa (ver dismissCelebrationBanner()). Si un hito de
// racha queda encolado porque el banner de bloque ya está mostrándose, esta
// variable guarda qué mostrar recién cuando esa se cierre.
export let blockCelebrationDismissCallback = null;

// ---- Celebración de bloque completo (Nivel 19) ----
// Además del confetti chico de cada tarea: una ráfaga más grande repartida
// por el ancho de la pantalla, un banner breve y un anuncio para lectores
// de pantalla. Dispara solo cuando se tilda el último ítem del bloque (ver
// el handler de checkbox en renderDay()), nunca al desmarcar ni en un render.
// Compartido con el hito de racha (Nivel 20) vía showCelebrationBanner() —
// mismo banner (#blockCelebration), mismo patrón de confetti/anuncio.
// blockCelebrationDismissCallback está declarado arriba, junto a
// STREAK_MILESTONES (ver esa nota) — showCelebrationBanner() es alcanzable
// desde el primer renderDay() del boot vía celebrateStreakMilestone(), así
// que no puede vivir acá abajo sin caer en temporal dead zone en ese primer
// render.
//
// Nivel 23: antes se cerraba sola a los 3s — muy poco tiempo para leer una
// frase motivacional completa. Ahora queda visible sin timer, hasta que se
// toca o se activa con teclado (dismissCelebrationBanner(), más abajo).
export function showCelebrationBanner(text, announceText){
  const w = window.innerWidth;
  [0.2, 0.4, 0.6, 0.8].forEach((frac, i) => {
    setTimeout(() => burstConfetti(w * frac, 80), i * 80);
  });

  let banner = document.getElementById('blockCelebration');
  if (!banner){
    banner = document.createElement('div');
    banner.id = 'blockCelebration';
    banner.setAttribute('role', 'status');
    banner.tabIndex = 0;
    banner.addEventListener('click', dismissCelebrationBanner);
    banner.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' '){ ev.preventDefault(); dismissCelebrationBanner(); }
    });
    document.body.appendChild(banner);
  }
  banner.textContent = text;
  banner.classList.add('visible');

  announce(announceText);
}

// Cierra la celebración visible (tap, Enter/Espacio con teclado) y, si había
// un hito de racha esperando su turno porque el banner de bloque ya estaba
// ocupado (ver celebrateStreakMilestone() más abajo), lo muestra recién acá.
export function dismissCelebrationBanner(){
  const banner = document.getElementById('blockCelebration');
  if (banner) banner.classList.remove('visible');
  const next = blockCelebrationDismissCallback;
  blockCelebrationDismissCallback = null;
  if (next) next();
}

// Nivel 23: el texto genérico fijo ("¡Mañana completa!") se reemplaza por
// una frase motivacional al azar del banco editable — el banner ya no
// menciona qué bloque se completó (eso ya se ve en la barra de progreso
// de la pantalla), pero el announce() para lectores de pantalla sí lo
// sigue mencionando, porque esa audiencia no tiene la barra de progreso
// como referencia visual.
export function celebrateBlockComplete(blockTitle){
  const phrase = pickRandomPhrase(motivationalPhrases);
  // Comillas angulares en vez de rectas: si la frase en sí cita algo entre
  // comillas rectas (común en dichos en español), evita el choque visual
  // de comillas anidadas idénticas.
  const bannerText = phrase ? `🎉 «${phrase.text}» 🎉` : '🎉 ¡Bloque completo! 🎉';
  const announceText = phrase ? `¡Bloque ${blockTitle} completo! ${phrase.text}` : `¡Bloque ${blockTitle} completo!`;
  showCelebrationBanner(bannerText, announceText);
}

// ---- Hito de racha (Nivel 20) ----
// Mismo tratamiento visual que celebrateBlockComplete() (confetti grande +
// banner + anuncio), disparado cuando la racha de rutina cruza un valor de
// STREAK_MILESTONES (declarado arriba, junto a renderStreakBadge() — ver esa
// nota). 100% local: no hay push, no se sincroniza nada al Worker (ver spec
// de Nivel 20 — se descartó reabrir la privacidad de Nivel 16 para esto).
//
// El último hito celebrado se guarda en localStorage como {value, date} —
// no solo el número, también el día calendario en que se guardó. Esto
// importa porque renderStreakBadge() (y por lo tanto esta función) se llama
// en cada render, no solo al completar el día: destildar un ítem por error,
// o agregar una tarea nueva a un bloque ya completo, hace que la racha de
// HOY fluctúe hacia abajo y para arriba varias veces sin que eso sea un
// corte real de racha. Solo se trata como corte real (y se resetea el hito
// para poder volver a celebrarlo) cuando cambió el día calendario Y la
// racha bajó — nunca dentro del mismo día. streakCelebrationPending y
// blockCelebrationDismissCallback (usados más abajo, este último compartido
// con celebrateBlockComplete()) están declarados arriba, junto a
// STREAK_MILESTONES — ver esa nota.
export function celebrateStreakMilestone(streak){
  const todayIso = isoDate(new Date());
  const saved = readJSON(STREAK_MILESTONE_KEY, null);

  if (!saved || typeof saved.value !== 'number'){
    // Primera vez que corre este nivel: no celebrar retroactivamente una
    // racha que ya venía de antes, arrancar en el hito más alto ya superado.
    const alreadyPassed = STREAK_MILESTONES.filter(m => streak >= m);
    const start = alreadyPassed.length ? Math.max(...alreadyPassed) : 0;
    writeJSON(STREAK_MILESTONE_KEY, { value: start, date: todayIso });
    return;
  }

  let last = saved.value;
  if (todayIso !== saved.date && streak < last) last = 0; // corte real, no fluctuación del mismo día

  const reached = STREAK_MILESTONES.filter(m => m > last && streak >= m);
  if (!reached.length){
    if (last !== saved.value || todayIso !== saved.date){
      writeJSON(STREAK_MILESTONE_KEY, { value: last, date: todayIso });
    }
    return;
  }
  const milestone = Math.max(...reached);

  // El hito se marca "celebrado" en localStorage recién cuando la
  // celebración se muestra de verdad (dentro de show()), no antes: si se
  // marcara acá arriba y el usuario cierra o recarga mientras el banner de
  // bloque todavía está visible (ver abajo), quedaría marcado como
  // celebrado sin haberse mostrado nunca — se perdería para siempre.
  //
  // Por eso mismo el localStorage todavía no refleja este hito mientras
  // show() está encolado (ver abajo) — así que un segundo llamado de
  // celebrateStreakMilestone() mientras el banner de bloque sigue abierto
  // (ej. destildar/tildar de nuevo antes de cerrarlo) volvería a detectar el
  // mismo hito como "recién alcanzado" y encolaría un show() duplicado
  // (confetti/banner/announce() dos veces). streakCelebrationPending evita
  // eso: mientras haya un show() ya encolado, un llamado re-entrante no
  // encola otro.
  const show = () => {
    streakCelebrationPending = false;
    writeJSON(STREAK_MILESTONE_KEY, { value: milestone, date: todayIso });
    showCelebrationBanner(`🔥 ¡${milestone} días seguidos! 🔥`, `¡Racha de ${milestone} días seguidos!`);
  };

  // Si el banner ya está mostrando otra celebración (ej. completaste el
  // último bloque del día en el mismo tilde que cruzó el hito), esperar a
  // que la cierren (tap/teclado, ver dismissCelebrationBanner()) en vez de
  // pisarla — así no se pierde ninguna de las dos.
  const existingBanner = document.getElementById('blockCelebration');
  if (existingBanner && existingBanner.classList.contains('visible')){
    if (streakCelebrationPending) return;
    streakCelebrationPending = true;
    blockCelebrationDismissCallback = show;
  } else {
    show();
  }
}
