import { current } from './nav.js';

// Notas musicales flotando de fondo (Nivel 22: contextuales — se
// suprimen en Ciclo, dato de salud con un tono más calmo que el resto
// de la app; se llama desde switchTo() en cada cambio de pestaña, no
// solo una vez al bootear).
export const NOTE_EMOJIS = ['🎵','🎶','🎸','🥁','✨'];
export function renderFloatingNotes(){
  document.querySelectorAll('.note').forEach(el => el.remove());
  if (current === 'ciclo') return;
  const n = window.innerWidth < 480 ? 12 : 20;
  for (let i=0; i<n; i++){
    const s = document.createElement('div');
    s.className = 'note';
    s.setAttribute('aria-hidden', 'true');
    s.textContent = NOTE_EMOJIS[Math.floor(Math.random()*NOTE_EMOJIS.length)];
    s.style.left = Math.random()*100 + 'vw';
    s.style.top = Math.random()*100 + 'vh';
    s.style.animationDuration = (4 + Math.random()*4) + 's';
    s.style.animationDelay = (Math.random()*4) + 's';
    s.style.fontSize = (14 + Math.random()*14) + 'px';
    document.body.appendChild(s);
  }
}

// Confeti cayendo de forma continua desde arriba
export const FALL_COLORS = ['#FF5FA8','#FFC145','#2FD9C4','#A487F5','#FF8A3D'];
export const FALL_SHAPES = ['🎊','🎉','●','▮'];
export function spawnFallingConfetti(){
  const field = document.getElementById('confettiField');
  const n = window.innerWidth < 480 ? 14 : 22;
  for (let i=0; i<n; i++){
    const c = document.createElement('div');
    c.className = 'confetti-fall';
    const shape = FALL_SHAPES[Math.floor(Math.random()*FALL_SHAPES.length)];
    if (shape === '●' || shape === '▮'){
      c.textContent = shape;
      c.style.color = FALL_COLORS[Math.floor(Math.random()*FALL_COLORS.length)];
      c.style.fontSize = (8 + Math.random()*8) + 'px';
    } else {
      c.textContent = shape;
      c.style.fontSize = (12 + Math.random()*10) + 'px';
    }
    c.style.left = Math.random()*100 + 'vw';
    c.style.animationDuration = (9 + Math.random()*8) + 's';
    c.style.animationDelay = (Math.random()*10) + 's';
    c.style.opacity = 0.5 + Math.random()*0.4;
    field.appendChild(c);
  }
}

export const CONFETTI_EMOJIS = ['🎉','🎶','✨','🔥'];
export function burstConfetti(x, y){
  for (let i=0; i<10; i++){
    const c = document.createElement('div');
    c.textContent = CONFETTI_EMOJIS[Math.floor(Math.random()*CONFETTI_EMOJIS.length)];
    c.style.position = 'fixed';
    c.style.left = x + 'px';
    c.style.top = y + 'px';
    c.style.fontSize = (12 + Math.random()*10) + 'px';
    c.style.pointerEvents = 'none';
    c.style.zIndex = 999;
    const angle = Math.random()*Math.PI*2;
    const dist = 40 + Math.random()*50;
    const dx = Math.cos(angle)*dist;
    const dy = Math.sin(angle)*dist - 20;
    c.animate([
      { transform:'translate(0,0) scale(1)', opacity:1 },
      { transform:`translate(${dx}px, ${dy}px) scale(0.4)`, opacity:0 }
    ], { duration: 650 + Math.random()*300, easing:'cubic-bezier(.22,.61,.36,1)' });
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 1000);
  }
}
