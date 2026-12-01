/* =========================================================================
   DATOS EDITABLES — rutina semanal, cumpleaños y accesos de biblioteca.
   Para cambiar un horario, agregar un cumpleaños o un link, editá acá abajo.
   No hace falta tocar nada debajo del bloque "LÓGICA" más adelante.
   ========================================================================= */
export const DAY_COLORS = {
  lunes:    ['#FF7A3D', '#E8551C'],
  martes:   ['#3ADEC0', '#1FB39A'],
  miercoles:['#FFC145', '#E8A320'],
  jueves:   ['#3ADEC0', '#1FB39A'],
  viernes:  ['#8B6BFF', '#6A46E0'],
  sabado:   ['#FF4FA0', '#D6317F'],
  domingo:  ['#FF7A3D', '#8B6BFF'],
  cumples:  ['#FF4FA0', '#8B6BFF'],
  caminata: ['#2FD9C4', '#14B39E'],
  biblioteca: ['#A487F5', '#8360E8'],
  ciclo: ['#FF5FA8', '#E83D8C'],
  progreso: ['#FF8A3D', '#8B6BFF'],
  ajustes: ['#6B5B68', '#4A3B47'],
};

export const DEFAULT_DATA = {
  lunes: { label:"Lunes", tag:"Escuela + caminata", weekend:false, blocks:[
    { title:"Mañana", emoji:"🌅", time:"6:00 – 12:30", items:[
      {t:"Despertar", e:"⏰"},
      {t:"Café / mate y desayuno", e:"☕"},
      {t:"Escuchar cuarteto de Euge Quevedo", e:"🎶"},
      {t:"Llevar a Lara a la escuela (8:00)", e:"🚗", special:true},
      {t:"Actividades / changas de la mañana", e:"🛠️"},
      {t:"Buscar a Lara (12:00)", e:"🚗", special:true},
    ]},
    { title:"Tarde", emoji:"☀️", time:"12:30 – 19:00", items:[
      {t:"Almorzar", e:"🍽️"},
      {t:"Grupo de WhatsApp compra/venta (1h)", e:"💬", special:true, wa:true},
      {t:"Tiempo libre / descanso", e:"😌"},
      {t:"Caminata (45 min)", e:"🚶‍♂️", special:true, walk:true},
    ]},
    { title:"Noche", emoji:"🌙", time:"19:00 – 23:00", items:[
      {t:"Ducharse", e:"🚿"},
      {t:"Cenar en familia", e:"🍲"},
      {t:"Escuchar cuarteto a la noche", e:"🎵"},
      {t:"Organizar el día siguiente", e:"📝"},
      {t:"Dormir", e:"🥱"},
    ]},
  ]},
  martes: { label:"Martes", tag:"Escuela", weekend:false, blocks:[
    { title:"Mañana", emoji:"🌅", time:"6:00 – 12:30", items:[
      {t:"Despertar", e:"⏰"},
      {t:"Café / mate y desayuno", e:"☕"},
      {t:"Llevar a Lara a la escuela (8:00)", e:"🚗", special:true},
      {t:"Actividades / changas de la mañana", e:"🛠️"},
      {t:"Buscar a Lara (12:00)", e:"🚗", special:true},
    ]},
    { title:"Tarde", emoji:"☀️", time:"12:30 – 19:00", items:[
      {t:"Almorzar", e:"🍽️"},
      {t:"Grupo de WhatsApp compra/venta (1h)", e:"💬", special:true, wa:true},
      {t:"Tiempo libre", e:"😌"},
    ]},
    { title:"Noche", emoji:"🌙", time:"19:00 – 23:00", items:[
      {t:"Ducharse", e:"🚿"},
      {t:"Cenar en familia", e:"🍲"},
      {t:"Escuchar música tranquilo", e:"🎧"},
      {t:"Dormir", e:"🥱"},
    ]},
  ]},
  miercoles: { label:"Miércoles", tag:"Escuela + caminata", weekend:false, blocks:[
    { title:"Mañana", emoji:"🌅", time:"6:00 – 12:30", items:[
      {t:"Despertar", e:"⏰"},
      {t:"Café / mate y desayuno", e:"☕"},
      {t:"Escuchar cuarteto de Euge Quevedo", e:"🎶"},
      {t:"Llevar a Lara a la escuela (8:00)", e:"🚗", special:true},
      {t:"Actividades / changas de la mañana", e:"🛠️"},
      {t:"Buscar a Lara (12:00)", e:"🚗", special:true},
    ]},
    { title:"Tarde", emoji:"☀️", time:"12:30 – 19:00", items:[
      {t:"Almorzar", e:"🍽️"},
      {t:"Grupo de WhatsApp compra/venta (1h)", e:"💬", special:true, wa:true},
      {t:"Tiempo libre / descanso", e:"😌"},
      {t:"Caminata (45 min)", e:"🚶‍♂️", special:true, walk:true},
    ]},
    { title:"Noche", emoji:"🌙", time:"19:00 – 23:00", items:[
      {t:"Ducharse", e:"🚿"},
      {t:"Cenar en familia", e:"🍲"},
      {t:"Escuchar cuarteto a la noche", e:"🎵"},
      {t:"Dormir", e:"🥱"},
    ]},
  ]},
  jueves: { label:"Jueves", tag:"Escuela", weekend:false, blocks:[
    { title:"Mañana", emoji:"🌅", time:"6:00 – 12:30", items:[
      {t:"Despertar", e:"⏰"},
      {t:"Café / mate y desayuno", e:"☕"},
      {t:"Llevar a Lara a la escuela (8:00)", e:"🚗", special:true},
      {t:"Actividades / changas de la mañana", e:"🛠️"},
      {t:"Buscar a Lara (12:00)", e:"🚗", special:true},
    ]},
    { title:"Tarde", emoji:"☀️", time:"12:30 – 19:00", items:[
      {t:"Almorzar", e:"🍽️"},
      {t:"Grupo de WhatsApp compra/venta (1h)", e:"💬", special:true, wa:true},
      {t:"Tiempo libre", e:"😌"},
    ]},
    { title:"Noche", emoji:"🌙", time:"19:00 – 23:00", items:[
      {t:"Ducharse", e:"🚿"},
      {t:"Cenar en familia", e:"🍲"},
      {t:"Escuchar música tranquilo", e:"🎧"},
      {t:"Dormir", e:"🥱"},
    ]},
  ]},
  viernes: { label:"Viernes", tag:"Escuela + caminata", weekend:false, blocks:[
    { title:"Mañana", emoji:"🌅", time:"6:00 – 12:30", items:[
      {t:"Despertar", e:"⏰"},
      {t:"Café / mate y desayuno", e:"☕"},
      {t:"Escuchar cuarteto de Euge Quevedo", e:"🎶"},
      {t:"Llevar a Lara a la escuela (8:00)", e:"🚗", special:true},
      {t:"Actividades / changas de la mañana", e:"🛠️"},
      {t:"Buscar a Lara (12:00)", e:"🚗", special:true},
    ]},
    { title:"Tarde", emoji:"☀️", time:"12:30 – 19:00", items:[
      {t:"Almorzar", e:"🍽️"},
      {t:"Grupo de WhatsApp compra/venta (1h)", e:"💬", special:true, wa:true},
      {t:"Caminata (45 min)", e:"🚶‍♂️", special:true, walk:true},
    ]},
    { title:"Noche", emoji:"🌙", time:"19:00 – 23:30", items:[
      {t:"Ducharse", e:"🚿"},
      {t:"Cenar en familia", e:"🍲"},
      {t:"Escuchar cuarteto a la noche", e:"🎵"},
      {t:"Arrancar el finde con buena onda", e:"🎉"},
      {t:"Dormir", e:"🥱"},
    ]},
  ]},
  sabado: { label:"Sábado", tag:"Fin de semana", weekend:true, blocks:[
    { title:"Mañana", emoji:"🌤️", time:"Libre", items:[
      {t:"Despertar sin apuro", e:"😴"},
      {t:"Desayuno tranquilo", e:"☕"},
      {t:"Grupo de WhatsApp compra/venta (1h)", e:"💬", special:true, wa:true},
      {t:"Mandados / changas", e:"🛠️"},
    ]},
    { title:"Tarde", emoji:"☀️", time:"Libre", items:[
      {t:"Almorzar", e:"🍽️"},
      {t:"Tiempo con la familia", e:"👨‍👧"},
      {t:"Escuchar cuarteto", e:"🎶"},
    ]},
    { title:"Noche", emoji:"🌙", time:"Libre", items:[
      {t:"Cenar", e:"🍲"},
      {t:"Salida o música en casa", e:"🎉"},
      {t:"Dormir", e:"🥱"},
    ]},
  ]},
  domingo: { label:"Domingo", tag:"Fin de semana", weekend:true, blocks:[
    { title:"Mañana", emoji:"🌤️", time:"Libre", items:[
      {t:"Despertar sin apuro", e:"😴"},
      {t:"Desayuno tranquilo", e:"☕"},
      {t:"Grupo de WhatsApp compra/venta (1h)", e:"💬", special:true, wa:true},
    ]},
    { title:"Tarde", emoji:"☀️", time:"Libre", items:[
      {t:"Almuerzo familiar", e:"🍽️"},
      {t:"Descanso", e:"😌"},
      {t:"Preparar la semana", e:"📝"},
    ]},
    { title:"Noche", emoji:"🌙", time:"Libre", items:[
      {t:"Cenar liviano", e:"🍲"},
      {t:"Dejar todo listo para el lunes", e:"🎒"},
      {t:"Dormir temprano", e:"🥱"},
    ]},
  ]},
};

export const ORDER = ["lunes","martes","miercoles","jueves","viernes","sabado","domingo"];
// ---- Cumpleaños (mismos datos que la rutina de Lara) ----
// Versiones oscurecidas de los colores de categoría: los tonos pastel
// originales no llegan al contraste mínimo (WCAG AA 4.5:1) con texto
// blanco encima en los tags chicos. Mismo tono, más oscuro.
export const CAT_COLOR = {
  "Familia":"#E40068",
  "Hermano/a":"#D64300",
  "Sobrino/a":"#16836F",
  "Bisabuela":"#7B57FF",
  "Abuela":"#7B57FF",
  "Tío/a":"#A16B00",
  "Primo/a":"#16836F",
};
export const DEFAULT_BIRTHDAYS = [
  {name:"Verónica", day:19, month:8, cat:"Familia"},
  {name:"Lara", day:21, month:8, cat:"Familia"},
  {name:"Papá", day:23, month:4, cat:"Familia"},
  {name:"Ton", day:12, month:5, cat:"Hermano/a"},
  {name:"Luján", day:8, month:12, cat:"Hermano/a"},
  {name:"Luz", day:1, month:12, cat:"Hermano/a"},
  {name:"Malena", day:2, month:8, cat:"Hermano/a"},
  {name:"Meli", day:25, month:11, cat:"Hermano/a"},
  {name:"Delfina", day:3, month:11, cat:"Hermano/a"},
  {name:"Yamila", day:30, month:12, cat:"Hermano/a"},
  {name:"Ignacio", day:11, month:2, cat:"Hermano/a"},
  {name:"Manu", day:1, month:4, cat:"Hermano/a"},
  {name:"Juliano", day:2, month:9, cat:"Hermano/a"},
  {name:"Mía", day:9, month:6, cat:"Sobrino/a"},
  {name:"Lucio", day:28, month:7, cat:"Sobrino/a"},
  {name:"Ema", day:10, month:7, cat:"Sobrino/a"},
  {name:"Julián", day:30, month:10, cat:"Sobrino/a"},
  {name:"Tomás", day:2, month:2, cat:"Sobrino/a"},
  {name:"Rafa", day:19, month:9, cat:"Sobrino/a"},
  {name:"Julieta", day:20, month:7, cat:"Sobrino/a"},
  {name:"Agustina", day:30, month:12, cat:"Sobrino/a"},
  {name:"María Lu", day:23, month:8, cat:"Sobrino/a"},
  {name:"Bisabuela Marta", day:25, month:11, cat:"Bisabuela"},
  {name:"Abuela Cristina", day:7, month:6, cat:"Abuela"},
  {name:"Mario", day:19, month:2, cat:"Tío/a"},
  {name:"Susana", day:17, month:10, cat:"Tío/a"},
  {name:"Esteban", day:17, month:2, cat:"Tío/a"},
  {name:"Noelia", day:27, month:6, cat:"Tío/a"},
  {name:"Betiana", day:31, month:1, cat:"Tío/a"},
  {name:"Cristian", day:3, month:7, cat:"Tío/a"},
  {name:"Mariana", day:27, month:10, cat:"Tío/a"},
  {name:"Ariel", day:14, month:8, cat:"Tío/a"},
  {name:"Manuel", day:22, month:9, cat:"Tío/a"},
  {name:"Daniela", day:5, month:8, cat:"Tío/a"},
  {name:"Natali", day:7, month:9, cat:"Tío/a"},
  {name:"Claudio", day:24, month:5, cat:"Tío/a"},
  {name:"Juan Cruz", day:18, month:3, cat:"Tío/a"},
  {name:"Luis", day:5, month:5, cat:"Tío/a"},
  {name:"Laura", day:21, month:4, cat:"Tío/a"},
  {name:"Maca", day:14, month:4, cat:"Tío/a"},
  {name:"Miguel", day:10, month:10, cat:"Tío/a"},
  {name:"Cande", day:17, month:10, cat:"Tío/a"},
  {name:"Facu", day:3, month:3, cat:"Primo/a"},
  {name:"Anita", day:28, month:8, cat:"Primo/a"},
  {name:"Camila", day:19, month:10, cat:"Primo/a"},
  {name:"Tati", day:14, month:6, cat:"Primo/a"},
  {name:"Matías", day:22, month:11, cat:"Primo/a"},
  {name:"Ignacio Cortez", day:8, month:5, cat:"Primo/a"},
  {name:"Mateo", day:29, month:1, cat:"Primo/a"},
  {name:"Yanet", day:1, month:8, cat:"Primo/a"},
  {name:"Francisco", day:8, month:1, cat:"Primo/a"},
  {name:"Lucrecia", day:1, month:9, cat:"Primo/a"},
  {name:"Lurdes", day:1, month:10, cat:"Primo/a"},
  {name:"Agustín", day:2, month:7, cat:"Primo/a"},
  {name:"Facundo", day:26, month:9, cat:"Primo/a"},
  {name:"Olivia", day:16, month:9, cat:"Primo/a"},
  {name:"Magalí", day:18, month:7, cat:"Primo/a"},
  {name:"Ingrí", day:14, month:5, cat:"Primo/a"},
  {name:"Emi", day:11, month:9, cat:"Primo/a"},
  {name:"Melina", day:3, month:3, cat:"Primo/a"},
  {name:"Thiago", day:17, month:12, cat:"Primo/a"},
  {name:"Felipe", day:22, month:9, cat:"Primo/a"},
  {name:"Valentín", day:30, month:5, cat:"Primo/a"},
  {name:"Gema", day:6, month:6, cat:"Primo/a"},
  {name:"Genaro", day:30, month:5, cat:"Primo/a"},
  {name:"Yobani", day:22, month:3, cat:"Primo/a"},
];
export const MONTH_NAMES = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
/* ========================== FIN DE DATOS EDITABLES =====================
   (La lista de accesos rápidos QUICK_LINKS de la Biblioteca también es
   editable y está más abajo, cerca de la sección "Biblioteca".)
   LÓGICA a partir de acá — no hace falta tocarla para editar contenido.
   ========================================================================= */
