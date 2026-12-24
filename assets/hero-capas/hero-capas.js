// Hero «capas» — prototipo animado (design/hero-capas/prototipo.html).
//
// Núcleo puro (sin DOM): estadoEn(t, poses, opciones), estadoCapa(...),
// estadoRetorno(...) y reanudarEn(...) se pueden importar
// desde Node para probar la línea de tiempo. El DOM se toca recién en iniciar().
//
// Una sola pasada: entrada de planos → vuelo/encastre de piezas → descanso →
// cambio de foto → mensaje → reposo final (composición con la foto nueva).
// Criterios de movimiento: solo transform y opacity; un reloj rAF con delta
// acotado; poses leídas de la CSS; entradas ease-out y salidas más cortas;
// caídas con un muelle amortiguado de un solo rebote muy chico (<= 1 %).

export const PIEZAS = ['encabezado', 'titulo', 'texto', 'foto', 'boton', 'tarjeta-montana', 'tarjeta-lago', 'tarjeta-bosque'];
export const PLANOS = ['estructura', 'contenido', 'placa'];
export const CAPAS = ['diseno', 'contenido', 'estructura'];
export const ORDEN_BASE = ['placa', 'contenido', 'estructura'];
export const MOVILES = ['foto', 'boton', 'tarjeta-montana', 'tarjeta-lago', 'tarjeta-bosque'];
export const CAPA_A_PLANO = { diseno: 'placa', contenido: 'contenido', estructura: 'estructura' };

const PLANO_A_CAPA = { placa: 'diseno', contenido: 'contenido', estructura: 'estructura' };
const INDICE_ORIGINAL = { placa: 0, contenido: 1, estructura: 2 };
const Z_BASE = { estructura: 1, contenido: 2, placa: 3 };
export const Z_LINEAS = 0;
export const Z_CAPAS = 10;
export const Z_CHIP = 20;
export const Z_MENSAJE = 21;
const Z_TOPE_PLANO = 3;
const SUELTAS = new Set(['foto', 'boton', 'tarjeta-montana', 'tarjeta-lago', 'tarjeta-bosque']);
const CAMPOS_PIEZA = [
  'x', 'y', 's', 'r', 'o', 'casa', 'suelta', 'nueva', 'nuevaSuelta',
  'sombra', 'sombraNueva', 'tenue', 'sombraEscala', 'sombraNuevaEscala',
  'sx', 'sy', 'ss', 'sr', 'nx', 'ny', 'ns', 'nr',
];

// Orden de pintura de las piezas dentro del grupo (el z de .hero-capas-piezas
// no se toca): una pieza levantada sobre su caja se promueve por encima de las
// sentadas; entre levantadas, más altura pinta arriba; a igual altura manda el
// orden base. Al volver a su caja recupera su z base. Así la sombra de la
// pieza levantada (hija de la pieza) también queda por encima de sus vecinas.
export const PIEZA_Z_BASE = {
  foto: 1,
  'tarjeta-montana': 2,
  'tarjeta-lago': 3,
  'tarjeta-bosque': 4,
  boton: 5,
  encabezado: 6,
  titulo: 7,
  texto: 8,
};
export const PIEZA_Z_GESTO_BASE = {
  'c-foto': 1,
  'c-tarjeta-1': 2,
  'c-tarjeta-2': 3,
  'c-tarjeta-3': 4,
};
export const PIEZA_Z_PROMO = 9;
export const PIEZA_Z_GESTO_PROMO = 5;
const PIEZA_LIFT_EPS = 0.002;
export const PIEZA_LIFT_STEP = 0.002;

// Altura efectiva sobre la caja de una pieza (en cqw). En la foto se suman los
// desplazamientos de los cortes visibles (sy para la vieja, ny para la nueva),
// porque la imagen se mueve dentro de la caja de la pieza.
export function elevacionPieza(estado, p, poses) {
  const q = estado && estado.piezas ? estado.piezas[p] : null;
  if (!q) return 0;
  const h = poses && poses.home && poses.home[p] ? poses.home[p] : { y: 0 };
  const homeY = Number.isFinite(h.y) ? h.y : 0;
  const pieceY = Number.isFinite(q.y) ? q.y : homeY;
  let lift = homeY - pieceY;
  if (p === 'foto') {
    const lifts = [];
    const viejaVisible = (Number(q.casa) || 0) > 0.01 || (Number(q.suelta) || 0) > 0.01;
    const nuevaVisible = (Number(q.nueva) || 0) > 0.01 || (Number(q.nuevaSuelta) || 0) > 0.01;
    if (viejaVisible) lifts.push(lift - (Number.isFinite(q.sy) ? q.sy : 0));
    if (nuevaVisible) lifts.push(lift - (Number.isFinite(q.ny) ? q.ny : 0));
    if (lifts.length) lift = Math.max(...lifts);
  }
  return lift;
}

function ordenZPiezas(baseMap, elevaciones, promoBase) {
  const z = {};
  const levantadas = [];
  for (const p of Object.keys(baseMap)) {
    const raw = Number(elevaciones[p]) || 0;
    // Altura en escalones de 0.002 cqw (~0.01 px): ignora ruido numérico en
    // las mesetas de las curvas sin alterar el orden visual por altura.
    const nivel = raw > PIEZA_LIFT_EPS ? Math.round(raw / PIEZA_LIFT_STEP) : 0;
    if (nivel > 0) levantadas.push({ p, nivel, base: baseMap[p] });
    else z[p] = baseMap[p];
  }
  levantadas.sort((a, b) => (a.nivel - b.nivel) || (a.base - b.base));
  levantadas.forEach((item, i) => { z[item.p] = promoBase + i; });
  return z;
}

export function zPiezasDe(estado, poses) {
  const lifts = {};
  for (const p of PIEZAS) lifts[p] = elevacionPieza(estado, p, poses);
  return ordenZPiezas(PIEZA_Z_BASE, lifts, PIEZA_Z_PROMO);
}

export function elevacionPiezaGesto(estado, clave) {
  const piezas = estado && estado.gestos && estado.gestos.contenido && estado.gestos.contenido.piezas;
  const q = piezas ? piezas[clave] : null;
  if (!q) return 0;
  return -(Number.isFinite(q.y) ? q.y : 0);
}

export function zPiezasGestoDe(estado) {
  const lifts = {};
  for (const k of Object.keys(PIEZA_Z_GESTO_BASE)) lifts[k] = elevacionPiezaGesto(estado, k);
  return ordenZPiezas(PIEZA_Z_GESTO_BASE, lifts, PIEZA_Z_GESTO_PROMO);
}

// ---------- Título editable (geometría compacta) ----------
// Sólo lo necesario para animar: caja de cada arte, plumas por letra, puntos de
// cursor (arriba/abajo, que también definen el corte por letra) y dirección de
// corte. Datos mínimos embebidos (~3 KB), sin el JSON completo de 450 KB.
export const TITULO_GEO = {"viejo":{"caja":{"x":14.312,"y":24.125,"w":27.125,"h":15.062},"lineas":[{"plumas":[[16.924,36.217],[18.941,35.353],[19.619,35.062],[21.109,34.423],[22.724,33.731],[24.401,33.013],[25.977,32.337],[26.561,32.087],[27.579,31.65],[29.256,30.932],[29.84,30.681],[31.556,29.946],[32.613,29.493],[34.282,28.778],[35.827,28.116],[36.504,27.825],[39.056,26.731],[40.632,26.056]],"cursores":[[[14.821,34.229],[17.446,36.712]],[[16.839,33.365],[19.464,35.847]],[[17.516,33.074],[20.141,35.557]],[[19.007,32.435],[21.632,34.918]],[[20.622,31.743],[23.247,34.226]],[[22.298,31.025],[24.924,33.507]],[[23.874,30.349],[26.5,32.832]],[[24.459,30.099],[27.084,32.581]],[[25.477,29.662],[28.102,32.145]],[[27.154,28.944],[29.779,31.426]],[[27.738,28.693],[30.363,31.176]],[[29.453,27.958],[32.079,30.44]],[[30.51,27.505],[33.136,29.987]],[[32.179,26.79],[34.804,29.272]],[[33.724,26.127],[36.35,28.61]],[[34.402,25.837],[37.027,28.32]],[[36.954,24.743],[39.579,27.226]],[[38.53,24.068],[41.155,26.55]]],"direccion":[0.72648,0.68718]},{"plumas":[[18.958,38.115],[20.716,37.361],[22.35,36.661],[24.092,35.914],[25.819,35.174],[27.686,34.374],[29.412,33.634],[31.287,32.831],[33.013,32.091]],"cursores":[[[16.787,36.062],[19.504,38.631]],[[18.545,35.308],[21.262,37.877]],[[20.179,34.608],[22.896,37.177]],[[21.921,33.861],[24.638,36.43]],[[23.648,33.121],[26.365,35.69]],[[25.515,32.321],[28.231,34.89]],[[27.241,31.581],[29.958,34.15]],[[29.115,30.778],[31.832,33.347]],[[30.842,30.037],[33.559,32.607]]],"direccion":[0.72662,0.68704]}]},"nuevo":{"caja":{"x":15.0,"y":26.5,"w":21.875,"h":12.062},"lineas":[{"plumas":[[16.924,36.217],[18.964,35.343],[19.642,35.052],[21.241,34.367],[21.911,34.08],[22.495,33.83],[23.513,33.393],[25.19,32.674],[25.774,32.424],[27.49,31.689],[28.547,31.236],[30.216,30.52],[31.761,29.858],[32.438,29.568],[34.99,28.474],[36.566,27.799]],"cursores":[[[14.821,34.229],[17.446,36.712]],[[16.862,33.355],[19.487,35.837]],[[17.539,33.064],[20.165,35.547]],[[19.139,32.379],[21.764,34.861]],[[19.808,32.092],[22.433,34.574]],[[20.393,31.841],[23.018,34.324]],[[21.411,31.405],[24.036,33.887]],[[23.087,30.686],[25.713,33.169]],[[23.672,30.436],[26.297,32.918]],[[25.387,29.701],[28.012,32.183]],[[26.444,29.248],[29.069,31.73]],[[28.113,28.532],[30.738,31.015]],[[29.658,27.87],[32.283,30.353]],[[30.335,27.58],[32.961,30.062]],[[32.888,26.486],[35.513,28.968]],[[34.464,25.81],[37.089,28.293]]],"direccion":[0.72648,0.68718]},{"plumas":[[18.958,38.115],[20.685,37.375],[22.427,36.628],[24.185,35.874],[26.021,35.088],[27.167,34.597],[29.002,33.81],[30.187,33.302],[31.914,32.562]],"cursores":[[[16.787,36.062],[19.504,38.631]],[[18.514,35.321],[21.231,37.89]],[[20.256,34.575],[22.973,37.144]],[[22.014,33.821],[24.731,36.39]],[[23.85,33.035],[26.566,35.604]],[[24.996,32.543],[27.712,35.112]],[[26.831,31.757],[29.548,34.326]],[[28.016,31.249],[30.732,33.818]],[[29.743,30.509],[32.459,33.078]]],"direccion":[0.72662,0.68704]}]}};

const TITULO_EDIT_BASE = { espera: 200, borrado: 550, escritura: 1000, caretQueda: 250, hold: 500, etiquetaDur: 200, etiquetaSaleDur: 200 };
function armarTimingsTitulo(base, escala = 1) {
  const r = (v) => Math.round(v * escala);
  const espera = r(base.espera);
  const borrado = r(base.borrado);
  const escritura = r(base.escritura);
  const caretQueda = r(base.caretQueda);
  const hold = r(base.hold);
  const inicioBorrado = espera;
  const finBorrado = espera + borrado;
  const inicioEscritura = finBorrado;
  const finEscritura = finBorrado + escritura;
  const finCaret = finEscritura + caretQueda;
  const total = finCaret + hold;
  const etiquetaDur = r(base.etiquetaDur);
  const etiquetaSaleDur = r(base.etiquetaSaleDur);
  return {
    ...base, espera, borrado, escritura, caretQueda, hold,
    inicioBorrado, finBorrado, inicioEscritura, finEscritura,
    completo: finEscritura, finCaret, total, etiquetaDur, etiquetaSaleDur,
    etiquetaSaleIni: total - etiquetaSaleDur,
  };
}
export const TITULO_EDIT = armarTimingsTitulo(TITULO_EDIT_BASE, 1);
export const TITULO_EDIT_DESKTOP = TITULO_EDIT;
export const TITULO_EDIT_MOVIL = armarTimingsTitulo(TITULO_EDIT_BASE, 1.15);
export const TITULO_RETORNO = { borrado: 320, escritura: 580, total: 900, completo: 900 };
export const TITULO_RETORNO_MOVIL = { borrado: 368, escritura: 667, total: 1035, completo: 1035 };
export function timingsTituloEdit(opciones = {}) { return opciones && opciones.movil ? TITULO_EDIT_MOVIL : TITULO_EDIT_DESKTOP; }
export function timingsTituloRetorno(opciones = {}) { return opciones && opciones.movil ? TITULO_RETORNO_MOVIL : TITULO_RETORNO; }
export function tituloDisponible(opciones = {}) { return !(opciones && opciones.tituloNuevoDisponible === false); }
export function fotoDisponible(opciones = {}) { return !(opciones && opciones.fotoNuevaDisponible === false); }

// Espera pura del título nuevo al llegar su beat: si no está decodificado se
// espera dentro del descanso hasta 600 ms; si se decodifica antes sigue, y al
// agotar la espera se saltea el beat limpio (el sobrante avanza a la pasada).
export const ESPERA_TITULO_MAX = 600;
export function resolverEsperaTitulo(listo, espera = 0, dt = 0, max = ESPERA_TITULO_MAX) {
  const m = Math.max(0, Number(max) || 0);
  const e = Math.max(0, Number(espera) || 0);
  const d = Math.max(0, Number(dt) || 0);
  if (listo) return { fase: 'listo', espera: 0, avance: d, restante: 0 };
  const total = e + d;
  if (total < m) return { fase: 'esperando', espera: total, avance: 0, restante: m - total };
  return { fase: 'saltar', espera: m, avance: total - m, restante: 0 };
}

// ¿El tiempo t del ciclo está en el tramo en que la imagen del título nuevo
// determina lo que se ve? (edición, foto/mensaje con título nuevo, retorno).
export function tituloNuevoEnCurso(t, opciones = {}) {
  const tp = tiemposDe(opciones);
  const ret = timingsTituloRetorno(opciones);
  const tiempo = Number(t);
  if (!Number.isFinite(tiempo)) return false;
  return tiempo >= tp.titulo && tiempo < tp.vueltaFoto + ret.total;
}

const TITULO_JITTER = [0.9, 1.1, 0.96, 1.12, 0.86, 1.04, 1.08, 0.92, 1.0, 1.12, 0.88, 1.02];
const PROGRAMAS_TITULO = {};
function programaTitulo(grupo) {
  if (PROGRAMAS_TITULO[grupo]) return PROGRAMAS_TITULO[grupo];
  const lineas = TITULO_GEO[grupo].lineas;
  const n = lineas.map((l) => l.cursores.length - 1);
  const ancho = (li, i) => {
    const p0 = lineas[li].plumas[i];
    const p1 = lineas[li].plumas[i + 1];
    return Math.max(0.4, Math.hypot(p1[0] - p0[0], p1[1] - p0[1]));
  };
  // Borrado: línea 2 (índice 1) de derecha a izquierda y después línea 1 (índice 0).
  const pesosB = [];
  for (let li = 1; li >= 0; li -= 1) {
    for (let i = n[li] - 1; i >= 0; i -= 1) pesosB.push(ancho(li, i));
  }
  const sumB = pesosB.reduce((a, b) => a + b, 0) || 1;
  const bordesB = [];
  let accB = 0;
  for (const w of pesosB) { accB += w; bordesB.push(accB / sumB); }
  bordesB[bordesB.length - 1] = 1;
  // Escritura: línea 1 y después línea 2; primera letra en 0, resto con ritmo
  // levemente irregular y determinista hasta 1.
  const total = n[0] + n[1];
  const bordesE = new Array(total);
  bordesE[0] = 0;
  const ints = [];
  for (let k = 1; k < total; k += 1) ints.push(TITULO_JITTER[(k - 1) % TITULO_JITTER.length]);
  const sumE = ints.reduce((a, b) => a + b, 0) || 1;
  let accE = 0;
  for (let k = 1; k < total; k += 1) { accE += ints[k - 1]; bordesE[k] = accE / sumE; }
  bordesE[total - 1] = 1;
  const prog = { n, borrado: bordesB, escritura: bordesE };
  PROGRAMAS_TITULO[grupo] = prog;
  return prog;
}
function contarHasta(bordes, t, dur) {
  if (t <= 0) return 0;
  if (t >= dur) return bordes.length;
  const f = t / dur;
  let c = 0;
  while (c < bordes.length && bordes[c] <= f + 1e-12) c += 1;
  return c;
}
function letrasBorradoRestantes(grupo, t, dur) {
  const p = programaTitulo(grupo);
  const hechas = contarHasta(p.borrado, t, dur);
  const e1 = Math.min(hechas, p.n[1]);
  const e0 = Math.min(Math.max(hechas - p.n[1], 0), p.n[0]);
  return [p.n[0] - e0, p.n[1] - e1];
}
function letrasEscrituraHechas(grupo, t, dur) {
  const p = programaTitulo(grupo);
  // La primera letra ya aparece en el arranque de la escritura (sin hueco entre
  // el último borrado y la primera letra, y sin mostrar los dos títulos).
  const hechas = t <= 0 ? 1 : contarHasta(p.escritura, t, dur);
  const v0 = Math.min(hechas, p.n[0]);
  const v1 = Math.min(Math.max(hechas - p.n[0], 0), p.n[1]);
  return [v0, v1];
}
export function letrasTitulo(grupo) {
  const p = programaTitulo(grupo);
  return p.n.slice();
}
export function clipTituloLinea(grupo, linea, k) {
  const g = TITULO_GEO[grupo];
  if (!g || !g.lineas[linea]) return [];
  const ls = g.lineas[linea];
  const n = ls.cursores.length - 1;
  const kk = Math.max(0, Math.min(n, Math.floor(Number(k) || 0)));
  if (kk <= 0) return [];
  const a = ls.cursores[0];
  const b = ls.cursores[kk];
  const box = g.caja;
  const loc = (p) => [
    Math.round((((p[0] - box.x) / box.w) * 100) * 1000) / 1000,
    Math.round((((p[1] - box.y) / box.h) * 100) * 1000) / 1000,
  ];
  return [loc(a[0]), loc(b[0]), loc(b[1]), loc(a[1])];
}
export function caretaTitulo(fuente, linea, indice) {
  const g = TITULO_GEO[fuente] || TITULO_GEO.viejo;
  const ls = g.lineas[Math.max(0, Math.min(g.lineas.length - 1, linea || 0))];
  const idx = Math.max(0, Math.min(ls.cursores.length - 1, Math.round(indice || 0)));
  const par = ls.cursores[idx];
  const box = TITULO_GEO.viejo.caja;
  const loc = (p) => [
    Math.round((((p[0] - box.x) / box.w) * 100) * 1000) / 1000,
    Math.round((((p[1] - box.y) / box.h) * 100) * 1000) / 1000,
  ];
  const a = loc(par[0]);
  const b = loc(par[1]);
  return { x1: a[0], y1: a[1], x2: b[0], y2: b[1] };
}
function tituloCompletoVisual(nuevo) {
  const nv = letrasTitulo('viejo');
  const nn = letrasTitulo('nuevo');
  const base = { viejo: { o: 0, letras: [0, 0] }, nuevo: { o: 0, letras: [0, 0] }, caret: { o: 0, fuente: nuevo ? 'nuevo' : 'viejo', linea: 1, indice: nuevo ? nn[1] : nv[1] }, fase: 'completo' };
  if (nuevo) { base.nuevo = { o: 1, letras: nn }; }
  else { base.viejo = { o: 1, letras: nv }; }
  return base;
}
function visualTituloEdicion(te, cfg) {
  const nv = letrasTitulo('viejo');
  const nn = letrasTitulo('nuevo');
  const vis = tituloCompletoVisual(false);
  vis.viejo = { o: 0, letras: [0, 0] };
  vis.nuevo = { o: 0, letras: [0, 0] };
  let caret = { o: 0, fuente: 'viejo', linea: 0, indice: 0 };
  if (te < cfg.finBorrado) {
    vis.viejo.o = 1;
    if (te < cfg.inicioBorrado) {
      vis.fase = 'espera';
      vis.viejo.letras = nv;
      caret = { o: Math.floor(Math.max(0, te) / 80) % 2 === 0 ? 1 : 0, fuente: 'viejo', linea: 1, indice: nv[1] };
    } else {
      vis.fase = 'borrado';
      const r = letrasBorradoRestantes('viejo', te - cfg.inicioBorrado, cfg.borrado);
      vis.viejo.letras = r;
      if (r[1] > 0) caret = { o: 1, fuente: 'viejo', linea: 1, indice: r[1] };
      else caret = { o: 1, fuente: 'viejo', linea: 0, indice: r[0] };
    }
  } else if (te < cfg.finEscritura) {
    vis.nuevo.o = 1;
    vis.fase = 'escritura';
    const k = te - cfg.inicioEscritura;
    const h = letrasEscrituraHechas('nuevo', k, cfg.escritura);
    vis.nuevo.letras = h;
    const total = h[0] + h[1];
    if (total <= nn[0]) caret = { o: 1, fuente: 'nuevo', linea: 0, indice: total };
    else caret = { o: 1, fuente: 'nuevo', linea: 1, indice: total - nn[0] };
  } else {
    vis.nuevo.o = 1;
    vis.nuevo.letras = nn;
    if (te < cfg.finCaret) {
      vis.fase = 'caret';
      caret = { o: 1, fuente: 'nuevo', linea: 1, indice: nn[1] };
    } else {
      vis.fase = 'hold';
      caret.o = 0;
    }
  }
  vis.caret = caret;
  return vis;
}
function visualTituloRetorno(m, cfg) {
  const nv = letrasTitulo('viejo');
  const nn = letrasTitulo('nuevo');
  const vis = tituloCompletoVisual(false);
  vis.viejo = { o: 0, letras: [0, 0] };
  vis.nuevo = { o: 0, letras: [0, 0] };
  let caret = { o: 0, fuente: 'nuevo', linea: 0, indice: 0 };
  if (m <= 0) {
    vis.nuevo = { o: 1, letras: nn };
    vis.fase = 'retorno-inicio';
    return vis;
  }
  if (m < cfg.borrado) {
    vis.fase = 'retorno-borrado';
    vis.nuevo.o = 1;
    const r = letrasBorradoRestantes('nuevo', m, cfg.borrado);
    vis.nuevo.letras = r;
    if (r[1] > 0) caret = { o: 1, fuente: 'nuevo', linea: 1, indice: r[1] };
    else caret = { o: 1, fuente: 'nuevo', linea: 0, indice: r[0] };
  } else if (m < cfg.total) {
    vis.fase = 'retorno-escritura';
    vis.viejo.o = 1;
    const h = letrasEscrituraHechas('viejo', m - cfg.borrado, cfg.escritura);
    vis.viejo.letras = h;
    const total = h[0] + h[1];
    if (total <= nv[0]) caret = { o: 1, fuente: 'viejo', linea: 0, indice: total };
    else caret = { o: 1, fuente: 'viejo', linea: 1, indice: total - nv[0] };
  } else {
    vis.fase = 'retorno-completo';
    vis.viejo = { o: 1, letras: nv };
  }
  vis.caret = caret;
  return vis;
}
function estadoTituloRetornoEn(m, opciones) {
  if (!tituloDisponible(opciones)) return { tituloNuevo: false, titulo: tituloCompletoVisual(false) };
  const cfg = timingsTituloRetorno(opciones);
  if (m <= 0) return { tituloNuevo: true, titulo: tituloCompletoVisual(true) };
  if (m >= cfg.total) return { tituloNuevo: false, titulo: tituloCompletoVisual(false) };
  return { tituloNuevo: m < cfg.total - 1e-6, titulo: visualTituloRetorno(m, cfg) };
}

// 100 ms: en teléfonos un cuadro lento no debe estirar la duración real de la
// animación; los pestañeos largos siguen acotados y el regreso de pestaña
// reinicia el reloj (ultimoTs = null).
export const DELTA_MAXIMO = 100;

// ---------- Entrada de planos (mismos valores que view.js / tokens.css) ----------
// 740 + 460 + 600 acumulados; opacidad 0->1 y desplazamiento ±4 % / 10 px con
// cubic-bezier(0.22, 1, 0.36, 1) (--rw-motion-ease-out).
export const ENTRADA = [
  { plano: 'estructura', demora: 0, duracion: 740, signo: -1 },
  { plano: 'contenido', demora: 740, duracion: 460, signo: 1 },
  { plano: 'placa', demora: 1200, duracion: 600, signo: -1 },
];
export const ENTRADA_FIN = 1800;
export const ENTRADA_X = 4; // cqw (4 % del plano)
export const ENTRADA_Y = 1.852; // cqw (10 px de 540)

export const PIEZAS_INICIO = 1800;
export const HOVER_LIFT = 3.6; // cqw: punto de espera sobre la caja
export const ARCO = 3.0; // cqw: comba del acercamiento (solo vertical)
export const LEVANTAR = 3.8; // cqw: levante de piezas (3-4 % del lienzo)

// Vuelo de entrada: encabezado, título, texto, foto, botón, tarjetas.
// Solapados, escalonados 70-110 ms, 600-800 ms cada uno.
export const VUELO = {
  encabezado: { demora: 0, acerca: 380, caida: 240 },
  titulo: { demora: 90, acerca: 380, caida: 260 },
  texto: { demora: 180, acerca: 360, caida: 260 },
  foto: { demora: 270, acerca: 440, caida: 280 },
  boton: { demora: 360, acerca: 400, caida: 280 },
  'tarjeta-montana': { demora: 450, acerca: 380, caida: 260 },
  'tarjeta-lago': { demora: 520, acerca: 360, caida: 260 },
  'tarjeta-bosque': { demora: 600, acerca: 340, caida: 260 },
};

// Celular: solo foto, botón y las tarjetas como grupo; encabezado, título y
// texto llegan con la placa (quedan en su caja).
export const VUELO_MOVIL = {
  encabezado: null,
  titulo: null,
  texto: null,
  foto: { demora: 0, acerca: 400, caida: 280 },
  boton: { demora: 250, acerca: 360, caida: 280 },
  'tarjeta-montana': { demora: 500, acerca: 360, caida: 260 },
  'tarjeta-lago': { demora: 500, acerca: 360, caida: 260 },
  'tarjeta-bosque': { demora: 500, acerca: 360, caida: 260 },
};

// Perfil móvil: vuelos de piezas +30 %, con curvas suaves (se calculan acá
// para no tocar las constantes de escritorio).
const ESCALA_VUELO_MOVIL = 1.3;
function escalarVuelo(cfg) {
  if (!cfg) return null;
  return {
    demora: Math.round(cfg.demora * ESCALA_VUELO_MOVIL),
    acerca: Math.round(cfg.acerca * ESCALA_VUELO_MOVIL),
    caida: Math.round(cfg.caida * ESCALA_VUELO_MOVIL),
  };
}
const VUELO_MOVIL_PERFIL = Object.fromEntries(Object.entries(VUELO).map(([p, cfg]) => [p, escalarVuelo(cfg)]));
const VUELO_CELULAR_MOVIL_PERFIL = Object.fromEntries(Object.entries(VUELO_MOVIL).map(([p, cfg]) => [p, escalarVuelo(cfg)]));

// Pila de capas: mismos valores que view.js (rw-blocks/hero).
export const SLOT_STEP = 14;
export const EXTRACTION_X = 25;
export const EXTRACTION_Y = 9;
export const CLEARANCE_SCALE = 0.46;
export const STACK_DURACION = 900;

export const CRUCE = 180;
export const DURACION_RETORNO = 520;

// ---------- Línea de tiempo (ms absolutos) ----------
export const TIEMPOS = {
  armado: 3020, // todas las piezas asentadas
  retencion: 1600,
  titulo: 4620, // 3020 + 1600: empieza la edición del título
  tituloDur: 2500, // espera 200 + borrado 550 + escritura 1000 + caret 250 + hold 500
  cambio: 7120, // 4620 + 2500: cambio de foto
  cambioDur: 4060, // incluye el cruce de 180 ms al volver a la composición
  mensaje: 11180, // 7120 + 4060
  mensajeDur: 5910, // botón → Montaña y Lago (Lago queda arriba) → mensaje (3.6 s) → Lago reasienta
  retornoFoto: 17090, // 11180 + 5910: arranca el respiro tras Lago asentada
  respiroFoto: 500, // respiro antes de la vuelta de la foto original
  vueltaFoto: 17590, // retornoFoto + 500: empieza la vuelta de la foto y del título
  vueltaFotoDur: 1044, // nueva sale / original aterriza / placa se hunde
  finCiclo: 18634, // retornoFoto + 1544 (500 + 1044): reposo final con el arte original completo
};
export const DURACION_CICLO = TIEMPOS.finCiclo;

// Perfil móvil (container marco < 560): movimientos más largos y suaves, tomando
// tiempo de las esperas; el total queda dentro de ±5 % del escritorio.
export const TIEMPOS_MOVIL = {
  armado: 3380,
  retencion: 1500,
  titulo: 4880,
  tituloDur: 2876,
  cambio: 7756,
  cambioDur: 4180,
  mensaje: 11936,
  mensajeDur: 6352,
  retornoFoto: 18288,
  respiroFoto: 500,
  vueltaFoto: 18788,
  vueltaFotoDur: 1690,
  finCiclo: 20478,
};
export const DURACION_CICLO_MOVIL = TIEMPOS_MOVIL.finCiclo;
export function tiemposDe(opciones = {}) {
  return opciones && opciones.movil ? TIEMPOS_MOVIL : TIEMPOS;
}

// Sub-tiempos del cambio de foto (relativos al inicio de `cambio`).
const CAMBIO = {
  cruceFin: 180,
  levantaFin: 400,
  viajaFin: 820,
  nuevaApareceIni: 440,
  nuevaAcercaFin: 860,
  nuevaCaidaDur: 280,
  nuevaFin: 1140,
  viejaSaleIni: 3740,
  viejaSaleFin: 4060,
  overlaySalidaFin: 4000,
};

// Sub-tiempos del mensaje (relativos al inicio de `mensaje`).
// Botón (0) → Montaña (200, sube 300, pausa 220, cae 380) y Lago (850) sube
// y se queda arriba (arriba a 1150) → tarjeta desde Lago (1250-1710) → sostén
// 3.6 s → sale (5310-5530) → Lago reasienta (5530-5910). Bosque no se mueve.
const MENSAJE = {
  pulsoFin: 180,
  tarjetasIni: 200,
  tarjetasPaso: 650,
  tarjetasPausa: 220,
  tarjetaEntraIni: 1250,
  tarjetaEntraFin: 1710,
  tarjetaSaleIni: 5310,
  tarjetaSaleFin: 5530,
  lagoCaidaIni: 5530,
  sueltaIni: 5310,
  sueltaFin: 5530,
};

// Selección de capa.
const OTROS_DURACION = 520;
const SALIDA_DURACION = 260;
const PLANOS_OP_DURACION = 300;
const PLANOS_RESOLVER = 420;
const CRUCE_PILA = 120;
const LEVANTAR_DUR = 300;
const LEVANTAR_PAUSA = 120;
const LEVANTAR_CAIDA = 380;
const LEVANTAR_PASO = 45;
const LEVANTAR_ALIVIO = 320;

// ---------- Curvas ----------

function bezierEje(a, b, u) {
  const uno = 1 - u;
  return 3 * uno * uno * u * a + 3 * uno * u * u * b + u * u * u;
}

// Evalúa y para una x dada resolviendo x(u) = x por bisección.
export function cubicBezier(x1, y1, x2, y2) {
  return function evaluar(t) {
    const x = Math.min(1, Math.max(0, t));
    if (x === 0 || x === 1) return x;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i += 1) {
      const u = (lo + hi) / 2;
      if (bezierEje(x1, x2, u) < x) lo = u;
      else hi = u;
    }
    return bezierEje(y1, y2, (lo + hi) / 2);
  };
}

// cubic-bezier(0.22, 1, 0.36, 1) = --rw-motion-ease-out (tokens.css).
const EASE_OUT = cubicBezier(0.22, 1, 0.36, 1);
// cubic-bezier(0.77, 0, 0.175, 1) para el desplazamiento en pantalla.
const EASE_IN_OUT = cubicBezier(0.77, 0, 0.175, 1);

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function suave(u) {
  const x = clamp01(u);
  return x * x * (3 - 2 * x);
}

// Cruce de cortes de una misma pieza/foto con la regla de capas: los cortes
// del estado de destino se suman arriba mientras los del origen siguen
// opacos, y recién cuando el destino está completo se apaga el origen. Así la
// cobertura se mantiene en 1 (si el origen ya la tenía) y nunca se cruzan dos
// translucideces complementarias.
function cruzarCortes(inferiorA, superiorA, inferiorB, superiorB, k) {
  const t = clamp01(k);
  if (t <= 0.55) {
    const r = suave(clamp01(t / 0.55));
    return [
      Math.max(clamp01(inferiorA), clamp01(inferiorB) * r),
      Math.max(clamp01(superiorA), clamp01(superiorB) * r),
    ];
  }
  const r = suave(clamp01((t - 0.55) / 0.45));
  const quedaA = 1 - r;
  return [
    Math.max(clamp01(inferiorB), clamp01(inferiorA) * quedaA),
    Math.max(clamp01(superiorB), clamp01(superiorA) * quedaA),
  ];
}
function cerca(a, b, eps = 1e-6) {
  return Math.abs(a - b) <= eps;
}

export function limitarDelta(delta) {
  if (!Number.isFinite(delta) || delta <= 0) return 0;
  return Math.min(delta, DELTA_MAXIMO);
}

// Reloj suave: si un cuadro llega tarde no se salta todo el retraso de una vez;
// se avanza hasta PASO_RELOJ_MAX en ese cuadro y el resto se recupera en los
// siguientes a lo sumo +25 % de velocidad, manteniendo la duración real.
export const RELOJ_SUAVE = { pasoMax: 32, recuperacion: 0.25 };
export function pasoRelojSuave(dtCrudo, atraso = 0, opciones = {}) {
  const pasoMax = Number.isFinite(opciones.pasoMax) ? opciones.pasoMax : RELOJ_SUAVE.pasoMax;
  const recuperacion = Number.isFinite(opciones.recuperacion) ? opciones.recuperacion : RELOJ_SUAVE.recuperacion;
  const dt = Math.max(0, Number(dtCrudo) || 0);
  let deuda = Math.max(0, Number(atraso) || 0);
  if (dt === 0) return { paso: 0, atraso: deuda };
  let paso = dt;
  let extra = 0;
  if (dt > pasoMax) {
    paso = pasoMax;
    deuda += dt - pasoMax;
  } else if (deuda > 0) {
    extra = Math.min(deuda, paso * recuperacion);
    deuda -= extra;
  }
  return { paso: paso + extra, atraso: deuda };
}

// Modo de promoción will-change en móvil: 'auto' durante la pasada, 'seleccion'
// durante una selección/retorno en movimiento, '' en reposo.
export function promocionMovil(modo, seleccionReposo, esMovil) {
  if (!esMovil) return '';
  if (modo === 'auto') return 'auto';
  if (modo === 'capas' && !seleccionReposo) return 'seleccion';
  if (modo === 'retorno') return 'seleccion';
  return '';
}

// ---------- Control único (pausar / reanudar / repetir) y repetición ----------
export const DURACION_REINICIO = 320;

// Estado accesible del único botón: sin texto visible, sin aria-pressed.
// Las etiquetas se reciben desde los data attributes de la raíz (markup).
export function estadoControl(opciones = {}, etiquetas = {}) {
  const modo = opciones && opciones.modo ? opciones.modo : 'auto';
  const pausado = Boolean(opciones && opciones.pausado);
  const terminado = Boolean(opciones && opciones.terminado);
  const labels = etiquetas || {};
  if (modo === 'reducido' || modo === 'cargando') {
    return { oculto: true, estado: null, icono: null, etiqueta: '' };
  }
  if (terminado || modo === 'fin') {
    return { oculto: false, estado: 'repetir', icono: 'repetir', etiqueta: labels.repetir || '' };
  }
  if ((modo === 'auto' || modo === 'reinicio') && !pausado) {
    return { oculto: false, estado: 'pausar', icono: 'pausar', etiqueta: labels.pausar || '' };
  }
  return { oculto: false, estado: 'reanudar', icono: 'reanudar', etiqueta: labels.reanudar || '' };
}

// Velo de salida (1 → 0) y de restauración (desde → 1) de la repetición.
export function opacidadReinicio(ms, duracion = DURACION_REINICIO, desde = 1) {
  const total = Number.isFinite(duracion) && duracion > 0 ? duracion : DURACION_REINICIO;
  const u = clamp01((Number(ms) || 0) / total);
  const inicio = Number.isFinite(desde) ? clamp01(desde) : 1;
  return inicio * (1 - suave(u));
}

export function opacidadRestauracion(desde, ms, duracion = DURACION_REINICIO) {
  const total = Number.isFinite(duracion) && duracion > 0 ? duracion : DURACION_REINICIO;
  const u = clamp01((Number(ms) || 0) / total);
  const inicio = Number.isFinite(desde) ? clamp01(desde) : 1;
  return inicio + (1 - inicio) * suave(u);
}

// Geometría del control en móvil. El objetivo 44 × 44 apoya su borde inferior
// en el borde superior del marco (inset-block-end:100%) y su borde derecho en
// la columna de texto (24 px de margen). La caja visible 36 × 36 va centrada
// 4 px; el texto de la nota llega al borde inferior de la copia, separado por
// los 48 px del gap de la grilla: 48 − 44 + 4 = 8 px mínimos.
export const CONTROL_MOVIL = {
  objetivo: 44,
  visible: 36,
  inset: 4,
  gutter: 24,
  gapGrilla: 48,
  gapNotaMin: 8,
};

export function geometriaControlMovil(viewport) {
  const ancho = Number.isFinite(Number(viewport)) ? Number(viewport) : 0;
  const derecha = ancho - CONTROL_MOVIL.gutter;
  const target = {
    x: derecha - CONTROL_MOVIL.objetivo,
    y: CONTROL_MOVIL.gapGrilla - CONTROL_MOVIL.objetivo,
    w: CONTROL_MOVIL.objetivo,
    h: CONTROL_MOVIL.objetivo,
  };
  const visible = {
    x: target.x + CONTROL_MOVIL.inset,
    y: target.y + CONTROL_MOVIL.inset,
    w: CONTROL_MOVIL.visible,
    h: CONTROL_MOVIL.visible,
  };
  return {
    target,
    visible,
    derechaColumna: derecha,
    gapNotaVisible: visible.y,
    gapNotaObjetivo: target.y,
  };
}

// ---------- Layout móvil (container marco < 560px, sin tocar escritorio) ----------
export const MOVIL_LAYOUT = {
  anchoMaxZona: 460,
  extraZona: 48, // .rw-container: 24px por lado -> zona calc(100% + 48px)
  factorW: 1 / 0.838,
  margenCanvas: 16, // W = (V - 16) / 0.838
  leftOffset: 8, // left = 8px - 0.053 W
  leftPct: 5.3,
  leftFactor: -0.053,
  topPct: 4, // stage y = (y% - 4) W / 100
  topFactor: -0.04,
  altoFactor: 0.81, // H = 0.81 W + 38
  altoExtra: 38,
  cajaAncho: 96,
  cajaAlto: 32,
  cajaGolpe: 44,
  entradasPorSlotY: 14, // el ancla de slot s evalúa el arte con +14 s en y
  frontX: 8,
  frontY: 6,
  middleRight: 8,
  middleYFactor: 0.72,
  backX: 8,
  backYFactor: 0.81,
  chipTopPct: 4,
  chipRightPct: 37,
  leaderX: 59.9,
  leaderY: 15.4,
  mensajeLeftPct: 5.3,
  mensajeWidthPct: 83.8,
  mensajeBottomPct: 24,
  mensajeBottomGap: 8,
};
export const MOVIL_ANCLAS = {
  // Valores afinados contra el alfa real de placa-diseno, contenido y
  // estructura (residuo < 0.3 px en 446 px); el tope izquierdo usa la recta
  // y = topBase - 0.455 * (x - 17) en % de lienzo crudo.
  diseno: { right: [83.2, 31], left: [5.4, 32], topBase: 25.9, indice: 0 },
  contenido: { right: [85.6, 34], left: [7.5, 36], topBase: 30.4, indice: 1 },
  estructura: { right: [89, 32.6], left: [11, 33.8], topBase: 30.1, indice: 2 },
};

export function geometriaMovil(vista) {
  const V = Math.min(Math.max(Number(vista) || 0, 0), MOVIL_LAYOUT.anchoMaxZona);
  const W = (V - MOVIL_LAYOUT.margenCanvas) / 0.838;
  const H = 0.81 * W + 38;
  return {
    V,
    W,
    H,
    left: 8 - 0.053 * W,
    top: -0.04 * W,
  };
}

// Convierte un punto en % del lienzo a px de escenario (zona).
export function canvasPctAMovil(xPct, yPct, geo) {
  return {
    x: 8 + (xPct - 5.3) * geo.W / 100,
    y: (yPct - 4) * geo.W / 100,
  };
}

export function cajaNombreMovil(slot, geo) {
  if (slot === 0) {
    return { x: 8, y: 6, w: 96, h: 32, centroY: 22 };
  }
  if (slot === 1) {
    const y = 0.72 * geo.W;
    const x = geo.V - 8 - 96;
    return { x, y, w: 96, h: 32, centroY: y + 16 };
  }
  const y = 0.81 * geo.W;
  return { x: 8, y, w: 96, h: 32, centroY: y + 16 };
}

// Anclas en % de lienzo para un plano en el slot indicado (0 frente, 1 medio,
// 2 atrás), según los valores medidos sobre el arte real.
export function anclaMovil(capa, tipo, slot) {
  const a = MOVIL_ANCLAS[capa] || MOVIL_ANCLAS.diseno;
  const dy = 14 * (Number(slot) || 0);
  if (tipo === 'right') return [a.right[0], a.right[1] + dy];
  if (tipo === 'left') return [a.left[0], a.left[1] + dy];
  return [null, a.topBase + dy];
}

function puntoRawPlanoMovil(capa, punto, planoEstado) {
  const q = planoEstado || { x: 0, y: 0, s: 1 };
  const s = Number.isFinite(q.s) ? q.s : 1;
  const xc = 50 + (punto[0] - 50) * s + (Number.isFinite(q.x) ? q.x : 0);
  const yc = 50 + (punto[1] - 50) * s + (Number.isFinite(q.y) ? q.y : 0);
  return [xc, yc];
}

function anclaCanvasMovil(capa, tipo, slot, planoEstado) {
  const a = MOVIL_ANCLAS[capa] || MOVIL_ANCLAS.diseno;
  const dySlot = 14 * (Number(slot) || 0);
  const raw = tipo === 'right'
    ? [a.right[0], a.right[1] + a.indice * 14]
    : [a.left[0], a.left[1] + a.indice * 14];
  if (planoEstado) return puntoRawPlanoMovil(capa, raw, planoEstado);
  return tipo === 'right'
    ? [a.right[0], a.right[1] + dySlot]
    : [a.left[0], a.left[1] + dySlot];
}

// Devuelve los puntos (px de escenario) de la línea de una caja de nombre a su
// plano. Sin `planoEstado` usa las anclas medidas por slot; con estado del
// plano acompaña su transform durante entrada/movimiento.
export function lineaNombreMovil(capa, slot, geo, planoEstado = null) {
  const caja = cajaNombreMovil(slot, geo);
  if (slot === 0) {
    const xStage = 56;
    const xCanvas = 5.3 + (xStage - 8) * 100 / geo.W;
    let yCanvas;
    if (planoEstado) {
      const a = MOVIL_ANCLAS[capa] || MOVIL_ANCLAS.diseno;
      const rawBase = a.topBase + a.indice * 14;
      const s = Number.isFinite(planoEstado.s) ? planoEstado.s : 1;
      const tx = Number.isFinite(planoEstado.x) ? planoEstado.x : 0;
      const ty = Number.isFinite(planoEstado.y) ? planoEstado.y : 0;
      const rawX = 50 + (xCanvas - 50 - tx) / s;
      const rawY = rawBase - 0.455 * (rawX - 17);
      yCanvas = 50 + (rawY - 50) * s + ty;
    } else {
      const a = MOVIL_ANCLAS[capa] || MOVIL_ANCLAS.diseno;
      yCanvas = a.topBase + 14 * (Number(slot) || 0) - 0.455 * (xCanvas - 17);
    }
    const fin = canvasPctAMovil(xCanvas, yCanvas, geo);
    return [
      { x: xStage, y: caja.y + caja.h },
      { x: xStage, y: fin.y },
    ];
  }
  const pct = anclaCanvasMovil(capa, slot === 1 ? 'right' : 'left', slot, planoEstado);
  const ancla = canvasPctAMovil(pct[0], pct[1], geo);
  if (slot === 1) {
    return [
      ancla,
      { x: geo.V - 4, y: ancla.y },
      { x: geo.V - 4, y: caja.centroY },
      { x: caja.x + caja.w, y: caja.centroY },
    ];
  }
  return [
    ancla,
    { x: 4, y: ancla.y },
    { x: 4, y: caja.centroY },
    { x: caja.x, y: caja.centroY },
  ];
}

export function puntosAPath(puntos) {
  if (!puntos || !puntos.length) return '';
  return puntos.map((p, i) => `${i ? 'L' : 'M'} ${Number(p.x.toFixed(2))} ${Number(p.y.toFixed(2))}`).join(' ');
}

// Recorta una polilínea por longitud (0..1) para el crecimiento de las líneas
// móviles sin dasharray (Chrome mide el dash en pantalla con non-scaling-stroke).
export function recortarPolilinea(puntos, fraccion) {
  if (!Array.isArray(puntos) || puntos.length < 2) return [];
  const f = clamp01(Number(fraccion) || 0);
  if (f <= 0) return [];
  if (f >= 1) return puntos.map((p) => ({ x: p.x, y: p.y }));
  let total = 0;
  const largos = [];
  for (let i = 0; i + 1 < puntos.length; i += 1) {
    const l = Math.hypot(puntos[i + 1].x - puntos[i].x, puntos[i + 1].y - puntos[i].y);
    largos.push(l);
    total += l;
  }
  if (total <= 0) return [puntos[0], puntos[0]];
  const objetivo = total * f;
  const salida = [{ x: puntos[0].x, y: puntos[0].y }];
  let acum = 0;
  for (let i = 0; i + 1 < puntos.length; i += 1) {
    const l = largos[i];
    if (acum + l >= objetivo) {
      const r = l > 0 ? (objetivo - acum) / l : 0;
      salida.push({
        x: puntos[i].x + (puntos[i + 1].x - puntos[i].x) * r,
        y: puntos[i].y + (puntos[i + 1].y - puntos[i].y) * r,
      });
      return salida;
    }
    acum += l;
    salida.push({ x: puntos[i + 1].x, y: puntos[i + 1].y });
  }
  return salida;
}

// Geometría del chip móvil: ancla arriba 4% / derecha 37% del lienzo; la guía
// baja vertical en x = 59.9% desde el borde inferior del chip hasta y = 15.4%.
export function chipMovil(geo, anchoChip, altoChip) {
  const rightPct = 100 - MOVIL_LAYOUT.chipRightPct; // 63% del lienzo
  const derecha = canvasPctAMovil(rightPct, MOVIL_LAYOUT.chipTopPct, geo).x;
  const arriba = canvasPctAMovil(rightPct, MOVIL_LAYOUT.chipTopPct, geo).y; // 0px
  const ancho = Number.isFinite(anchoChip) ? anchoChip : 96.8;
  const alto = Number.isFinite(altoChip) ? altoChip : 18.4;
  const y1 = MOVIL_LAYOUT.chipTopPct + (alto / geo.W) * 100;
  return {
    left: derecha - ancho,
    top: arriba,
    right: derecha,
    bottom: arriba + alto,
    width: ancho,
    height: alto,
    leader: { x: MOVIL_LAYOUT.leaderX, y1, y2: MOVIL_LAYOUT.leaderY },
  };
}

// Caja de mensaje móvil: 8px de margen a cada lado del escenario y 8px arriba
// del slot medio (y = 0.72 W); su borde inferior cae en 0.72 W - 8px.
export const ETIQUETA_TITULO = {
  movil: { x: 110, y: 0, ancho: 96.8, alto: 18.4, inicioX: 12 },
  escritorio: { x: 30, y: 25, marco: 600, ancho: 107.2, alto: 21.6, inicioFactor: 0.78 },
  anclaPct: [38.53, 24.068], // borde superior derecho de la línea 1 del título viejo
};

// Caja y guía de la etiqueta cuando está en el título. Devuelve la caja en px
// del escenario y la guía en % de lienzo (para el SVG) y en px de escenario.
export function geometriaEtiquetaTitulo(layout, datos = {}) {
  const movil = layout === 'movil';
  const ancho = Number.isFinite(datos.ancho) ? datos.ancho : (movil ? ETIQUETA_TITULO.movil.ancho : ETIQUETA_TITULO.escritorio.ancho);
  const alto = Number.isFinite(datos.alto) ? datos.alto : (movil ? ETIQUETA_TITULO.movil.alto : ETIQUETA_TITULO.escritorio.alto);
  let caja; let W; let left; let top;
  if (movil) {
    const geo = datos.geo || geometriaMovil(Number.isFinite(datos.V) ? datos.V : 390);
    caja = { x: ETIQUETA_TITULO.movil.x, y: ETIQUETA_TITULO.movil.y, w: ancho, h: alto };
    W = geo.W; left = geo.left; top = geo.top;
  } else {
    const marco = Number.isFinite(datos.marco) ? datos.marco : ETIQUETA_TITULO.escritorio.marco;
    const s = marco / ETIQUETA_TITULO.escritorio.marco;
    caja = {
      x: ETIQUETA_TITULO.escritorio.x * s,
      y: ETIQUETA_TITULO.escritorio.y * s,
      w: ancho,
      h: alto,
    };
    W = marco * 0.9;
    left = -W * (4.8333 / 90);
    top = 0;
  }
  const ancla = ETIQUETA_TITULO.anclaPct;
  const fin = { x: left + (ancla[0] / 100) * W, y: top + (ancla[1] / 100) * W };
  const ini = movil
    ? { x: caja.x + ETIQUETA_TITULO.movil.inicioX, y: caja.y + caja.h }
    : { x: caja.x + caja.w * ETIQUETA_TITULO.escritorio.inicioFactor, y: caja.y + caja.h };
  const pct = (p) => [
    Math.round((((p.x - left) / W) * 100) * 1000) / 1000,
    Math.round((((p.y - top) / W) * 100) * 1000) / 1000,
  ];
  const a = pct(ini);
  const b = pct(fin);
  return {
    caja,
    guiaStage: { x1: ini.x, y1: ini.y, x2: fin.x, y2: fin.y },
    guia: { x1: a[0], y1: a[1], x2: b[0], y2: b[1] },
  };
}

export function cajaMensajeMovil(geo) {
  return {
    left: 8,
    right: geo.V - 8,
    width: geo.V - 16,
    bottom: 0.72 * geo.W - 8,
  };
}

// ---------- Muelle de caída ----------
// Respuesta al escalón de un resorte subamortiguado, normalizada para que el
// primer contacto con la caja sea en pContacto y el segundo cero en p = 1.
// ζ = 0.55 => rebote ≈ 12.6 % del levante (≈ 0.45 cqw), un solo rebote.
const MUELLE_ZETA = 0.55;
const MUELLE_K = MUELLE_ZETA / Math.sqrt(1 - MUELLE_ZETA * MUELLE_ZETA);
const MUELLE_THETA_CONTACTO = Math.PI - Math.atan(1 / MUELLE_K);
const MUELLE_THETA_FIN = 2 * Math.PI - Math.atan(1 / MUELLE_K);
export const MUELLE = {
  pContacto: MUELLE_THETA_CONTACTO / MUELLE_THETA_FIN,
  reboteMaximo: Math.exp(-Math.PI * MUELLE_K),
};

export function fMuelle(p) {
  if (p >= 1) return 0;
  if (p <= 0) return 1;
  const th = p * MUELLE_THETA_FIN;
  return Math.exp(-MUELLE_K * th) * (Math.cos(th) + MUELLE_K * Math.sin(th));
}

// Desplazamiento vertical de la caída: arranca en -lift (sobre la caja),
// toca 0 en el contacto y rebota apenas por debajo antes de asentarse.
function caidaY(lift, p) {
  return -lift * fMuelle(p);
}

// Acercamiento: x lineal en el parámetro (nunca sobrepasa el destino) e y con
// una comba vertical (Bézier cuadrática con el control elevado).
function arcoY(a, b, e, arco) {
  const cy = (a + b) / 2 - 2 * arco;
  const u = 1 - e;
  return u * u * a + 2 * u * e * cy + e * e * b;
}

// Hundimiento de la placa: ~2 px (0.37 cqw sobre 540) en 70 ms y vuelta en 180.
const DIP = 0.37;
const DIP_DUR = 250;
function dipEn(d) {
  if (d <= 0 || d >= DIP_DUR) return 0;
  if (d < 70) return DIP * EASE_OUT(d / 70);
  return DIP * (1 - EASE_OUT((d - 70) / 180));
}
// Hundimiento móvil suave: entrada y salida con velocidad cero.
function dipEnMovil(d) {
  if (d <= 0 || d >= DIP_DUR) return 0;
  if (d < 70) return DIP * suave(d / 70);
  return DIP * (1 - suave((d - 70) / 180));
}
function dipDe(d, movil) {
  return movil ? dipEnMovil(d) : dipEn(d);
}
function stackDuracionDe(opciones) {
  return opciones && opciones.movil ? STACK_DURACION_MOVIL : STACK_DURACION;
}
function easeTransicion(movil) {
  return movil ? suave : EASE_OUT;
}

// ---------- Curvas suaves móviles ----------
function hermiteCubic(t, T, y0, y1, v0, v1) {
  const u = clamp01(t / T);
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * y0 + (u3 - 2 * u2 + u) * T * v0
    + (-2 * u3 + 3 * u2) * y1 + (u3 - u2) * T * v1;
}

// Caída móvil suave: tramo de caída + rebote amortiguado, ambos con velocidad
// continua en el contacto y velocidad final cero. El rebote máximo es 5 % del
// levante (menos de la mitad del rebote del muelle de escritorio, 12,6 %).
export const CAIDA_MOVIL = { fraccionCaida: 320 / 420, factorRebote: 0.05 };
export const CAIDA_PIEZA_MOVIL = { fraccionCaida: 0.45, factorRebote: 0.05 };
export function contactoCaidaMovil(duracion, fraccion = CAIDA_MOVIL.fraccionCaida) {
  return duracion * fraccion;
}
export function caidaMovilY(lift, duracion, t, vInicial = 0, perfil = CAIDA_MOVIL) {
  if (duracion <= 0) return 0;
  const Tf = contactoCaidaMovil(duracion, perfil.fraccionCaida);
  const Tr = Math.max(1e-6, duracion - Tf);
  const rMax = lift * perfil.factorRebote;
  const vContacto = (rMax * 27) / (4 * Tr);
  if (t <= 0) return -lift;
  if (t < Tf) return hermiteCubic(t, Tf, -lift, 0, vInicial, vContacto);
  if (t < duracion) {
    const u = (t - Tf) / Tr;
    return vContacto * Tr * u * (1 - u) * (1 - u);
  }
  return 0;
}
// Velocidad de llegada al punto de hover para la foto que entra (cqw/ms).
const VELOCIDAD_HOVER_FOTO_MOVIL = 0.006;

const CONTACTO_CAMBIO = CAMBIO.nuevaAcercaFin + MUELLE.pContacto * CAMBIO.nuevaCaidaDur;
// Instante absoluto del contacto de la foto nueva: desde aquí la foto nueva es
// la vigente hasta el contacto de vuelta de la original.
export const T_CONTACTO_FOTO = TIEMPOS.cambio + CONTACTO_CAMBIO;

// Vuelta de la foto original: mismos tramos aprobados del cambio en roles
// invertidos (la nueva se levanta, deriva a la pose suelta y sale; la original
// aparece, se acerca, cae con el muelle y aterriza). Relativos al inicio del
// movimiento (después del respiro de 500 ms).
const VUELTA = {
  levanta: CAMBIO.levantaFin - CAMBIO.cruceFin, // 220: sube recta
  viajeDur: CAMBIO.viajaFin - CAMBIO.levantaFin, // 420: deriva a pose suelta
  saleDur: CAMBIO.viejaSaleFin - CAMBIO.viejaSaleIni, // 320: funde y achica al salir
  apareceIni: CAMBIO.nuevaApareceIni - CAMBIO.cruceFin, // 260: asoma la original
  apareceDur: 160,
  acercaDur: CAMBIO.nuevaAcercaFin - CAMBIO.nuevaApareceIni, // 420
  caidaDur: CAMBIO.nuevaCaidaDur, // 280 con el mismo muelle
};
const VUELTA_CONTACTO = VUELTA.apareceIni + VUELTA.acercaDur + MUELLE.pContacto * VUELTA.caidaDur; // 793.8646
const VUELTA_DURACION = Math.ceil(VUELTA_CONTACTO + DIP_DUR); // 1044: incluye el hundimiento
// Instante absoluto del contacto de la foto original en la vuelta.
export const T_CONTACTO_VUELTA = TIEMPOS.vueltaFoto + VUELTA_CONTACTO;

// ---------- Perfil móvil: foto, mensaje y piezas ----------
const LEVANTAR_DUR_MOVIL = 390; // 300 * 1.3
const LEVANTAR_CAIDA_MOVIL = 494; // 380 * 1.3
const STACK_DURACION_MOVIL = 1150; // 900 -> ~1150 en móvil

const CAMBIO_MOVIL = {
  levanta: 380,
  viajaIni: 380,
  viajaDur: 700,
  saleIni: 1080, // fin de la deriva
  saleDur: 450,
  apareceIni: 420,
  apareceDur: 320,
  acercaDur: 700,
  caidaDur: 420,
  cruceInicio: 160,
  cruceCorte: 100,
  chipFade: 320,
  chipHold: 2100,
};
CAMBIO_MOVIL.contacto = CAMBIO_MOVIL.apareceIni + CAMBIO_MOVIL.acercaDur + contactoCaidaMovil(CAMBIO_MOVIL.caidaDur); // 1440
CAMBIO_MOVIL.total = CAMBIO_MOVIL.contacto + CAMBIO_MOVIL.chipFade + CAMBIO_MOVIL.chipHold + CAMBIO_MOVIL.chipFade; // 4180
const RETORNO_FOTO_MOVIL = {
  respiro: TIEMPOS_MOVIL.respiroFoto,
  levanta: 380,
  viajaIni: 380,
  viajaDur: 700,
  saleIni: 1080,
  saleDur: 450,
  apareceIni: 420,
  apareceDur: 320,
  acercaDur: 700,
  caidaDur: 420,
  cruceInicio: 160,
  cruceCorte: 100,
};
RETORNO_FOTO_MOVIL.contacto = RETORNO_FOTO_MOVIL.apareceIni + RETORNO_FOTO_MOVIL.acercaDur + contactoCaidaMovil(RETORNO_FOTO_MOVIL.caidaDur); // 1440
RETORNO_FOTO_MOVIL.finMovimiento = Math.max(
  RETORNO_FOTO_MOVIL.contacto + RETORNO_FOTO_MOVIL.cruceCorte * 2,
  RETORNO_FOTO_MOVIL.contacto + DIP_DUR,
  RETORNO_FOTO_MOVIL.apareceIni + RETORNO_FOTO_MOVIL.acercaDur + RETORNO_FOTO_MOVIL.caidaDur,
); // 1690 (fin del hundimiento)
RETORNO_FOTO_MOVIL.total = RETORNO_FOTO_MOVIL.respiro + RETORNO_FOTO_MOVIL.finMovimiento; // 2190

const MENSAJE_MOVIL = {
  pulsoFin: 180,
  tarjetasIni: 200,
  tarjetasPaso: 650,
  tarjetasPausa: 220,
  tarjetaEntraIni: 850 + LEVANTAR_DUR_MOVIL + 100, // 1340: 100 ms tras Lago arriba (1240)
  tarjetaEntraDur: Math.round(460 * 1.35), // 621
  tarjetaOpFade: Math.round(260 * 1.35), // 351
  tarjetaSaleDur: Math.round(220 * 1.35), // 297
};
MENSAJE_MOVIL.tarjetaEntraFin = MENSAJE_MOVIL.tarjetaEntraIni + MENSAJE_MOVIL.tarjetaEntraDur; // 1961
MENSAJE_MOVIL.tarjetaSaleIni = MENSAJE_MOVIL.tarjetaEntraFin + 3600; // 5561
MENSAJE_MOVIL.tarjetaSaleFin = MENSAJE_MOVIL.tarjetaSaleIni + MENSAJE_MOVIL.tarjetaSaleDur; // 5858
MENSAJE_MOVIL.lagoCaidaIni = MENSAJE_MOVIL.tarjetaSaleFin;
MENSAJE_MOVIL.sueltaIni = MENSAJE_MOVIL.tarjetaSaleIni;
MENSAJE_MOVIL.sueltaFin = MENSAJE_MOVIL.tarjetaSaleFin;
MENSAJE_MOVIL.total = MENSAJE_MOVIL.lagoCaidaIni + LEVANTAR_CAIDA_MOVIL; // 6352

export const T_CONTACTO_FOTO_MOVIL = TIEMPOS_MOVIL.cambio + CAMBIO_MOVIL.contacto;
export const T_CONTACTO_VUELTA_MOVIL = TIEMPOS_MOVIL.vueltaFoto + RETORNO_FOTO_MOVIL.contacto;

// ---------- Datos de los gestos (embebidos de hero-capas-recortes/trazos.json y contenido.json) ----------
export const TRAZOS = [
  { id: "encabezado-logo", grupo: "encabezado", largo: 175.99, d: "M 285.84 952.87 L 331.26 933.55 L 361.41 957.98 L 316.44 977.02 Z" },
  { id: "encabezado-guion-1", grupo: "encabezado", largo: 57.33, d: "M 786.59 765.13 L 839.39 742.81" },
  { id: "encabezado-guion-2", grupo: "encabezado", largo: 56.01, d: "M 868.66 730.31 L 920.18 708.31" },
  { id: "encabezado-guion-3", grupo: "encabezado", largo: 55.62, d: "M 951.08 695.28 L 1002.15 673.26" },
  { id: "encabezado-regla", grupo: "encabezado", largo: 828.49, d: "M 278.76 1013.54 L 1041.60 690.31" },
  { id: "titulo-caja", grupo: "titulo", largo: 857.64, d: "M 364.60 1036.95 L 711.33 887.66 L 751.39 920.00 L 404.11 1068.89 Z" },
  { id: "titulo-renglon-1", grupo: "titulo", largo: 346.73, d: "M 439.72 1094.44 L 758.58 958.26" },
  { id: "titulo-renglon-2", grupo: "titulo", largo: 310.48, d: "M 466.70 1115.40 L 752.04 992.99" },
  { id: "foto-caja", grupo: "foto", largo: 995.12, d: "M 769.58 853.90 L 1062.34 730.00 L 1202.08 843.00 L 908.79 966.72 Z" },
  { id: "foto-diagonal-1", grupo: "foto", largo: 432.64, d: "M 769.58 853.90 L 1202.08 843.00" },
  { id: "foto-diagonal-2", grupo: "foto", largo: 282.16, d: "M 1062.34 730.00 L 908.79 966.72" },
  { id: "tarjeta-1", grupo: "tarjetas", largo: 709.35, d: "M 532.71 1164.65 L 749.82 1070.70 L 841.44 1145.24 L 626.00 1239.41 Z" },
  { id: "tarjeta-2", grupo: "tarjetas", largo: 666.31, d: "M 789.84 1057.12 L 991.62 972.22 L 1079.85 1043.66 L 880.12 1130.26 Z" },
  { id: "tarjeta-3", grupo: "tarjetas", largo: 658.74, d: "M 1030.37 960.70 L 1231.78 874.57 L 1317.18 943.77 L 1118.07 1030.99 Z" },
  { id: "cierre-regla", grupo: "cierre", largo: 785.84, d: "M 633.91 1284.87 L 1353.01 967.94" },
];
export const GROSOR_MASCARA = 26; // trazos.json grosor_mascara (viewBox 0 0 1600 1600)

export const CONTENIDO_GEOM = {
  lienzo: 1600,
  piezas: {
    "c-foto": { x: 41.688, y: 30.75, w: 32.062, h: 19.062 },
    "c-tarjeta-1": { x: 27.812, y: 53.5, w: 22.812, h: 13.938 },
    "c-tarjeta-2": { x: 43.25, y: 46.625, w: 22.5, h: 13.875 },
    "c-tarjeta-3": { x: 58.312, y: 39.625, w: 23.0, h: 14.125 },
  },
  textos: {
    "c-titulo": { x: 17.5, y: 41.625, w: 25.5, h: 12.875, inicio: [19.301, 52.792], fin: [41.141, 43.217] },
    "c-renglon-1": { x: 20.562, y: 44.25, w: 23.562, h: 11.562, inicio: [21.455, 54.851], fin: [43.191, 45.257] },
    "c-renglon-2": { x: 22.0, y: 46.625, w: 21.25, h: 10.312, inicio: [22.867, 56.0], fin: [42.327, 47.453] },
    "c-renglon-3": { x: 23.312, y: 49.5, w: 17.188, h: 8.438, inicio: [24.362, 57.116], fin: [39.537, 50.44] },
  },
  piezasOrden: ['c-foto', 'c-tarjeta-1', 'c-tarjeta-2', 'c-tarjeta-3'],
  textosOrden: ['c-titulo', 'c-renglon-1', 'c-renglon-2', 'c-renglon-3'],
};

// ---------- Gestos de capa: cronogramas, curvas y estado puro ----------

const GES_EST_GRUPOS = { encabezado: 0, titulo: 260, foto: 560, tarjetas: 860, cierre: 1340 };
const GES_EST_VEL = 2.7; // px del lienzo 1600 por ms (velocidad ~ constante)
const GES_EST_MIN = 70; // duración mínima de un trazo corto

function construirTrazos() {
  const cursor = {};
  return TRAZOS.map((z) => {
    const inicio = Object.prototype.hasOwnProperty.call(cursor, z.grupo) ? cursor[z.grupo] : GES_EST_GRUPOS[z.grupo];
    const dur = Math.max(GES_EST_MIN, z.largo / GES_EST_VEL);
    cursor[z.grupo] = inicio + dur;
    return { id: z.id, grupo: z.grupo, largo: z.largo, inicio, fin: inicio + dur, d: z.d };
  });
}

export const GES_ESTRUCTURA = {
  dur: 1800,
  fundido: [1640, 1800], // cruce de vuelta a la imagen original (píxeles coinciden)
  grupos: GES_EST_GRUPOS,
  velocidad: GES_EST_VEL,
  duracionMin: GES_EST_MIN,
  trazos: construirTrazos(),
};

export const GES_CONTENIDO = {
  dur: 2000,
  fundido: [1840, 2000],
  acerca: 420,
  caida: 320,
  altoInicial: -9, // cqw sobre su caja
  // Primero se escriben el título y los renglones; recién cuando termina el
  // último renglón (700) empieza a acercarse la foto (680, leve solape) y
  // después las tarjetas, hasta asentarse todas a los 1680.
  inicioPieza: { 'c-foto': 680, 'c-tarjeta-1': 780, 'c-tarjeta-2': 860, 'c-tarjeta-3': 940 },
  inicioPiezaMovil: { 'c-foto': 720, 'c-tarjeta-1': 720, 'c-tarjeta-2': 720, 'c-tarjeta-3': 720 },
  escritura: {
    'c-titulo': [100, 560],
    'c-renglon-1': [180, 600],
    'c-renglon-2': [260, 650],
    'c-renglon-3': [340, 700],
  },
};

// Gestos móviles: las partes propias +20 % respecto de escritorio.
const ESCALA_GESTO_MOVIL = 1.2;
const GES_EST_GRUPOS_MOVIL = Object.fromEntries(
  Object.entries(GES_EST_GRUPOS).map(([k, v]) => [k, Math.round(v * ESCALA_GESTO_MOVIL)]),
);
const GES_EST_VEL_MOVIL = GES_EST_VEL / ESCALA_GESTO_MOVIL;
const GES_EST_MIN_MOVIL = GES_EST_MIN * ESCALA_GESTO_MOVIL;
function construirTrazosMovil() {
  const cursor = {};
  return TRAZOS.map((z) => {
    const inicio = Object.prototype.hasOwnProperty.call(cursor, z.grupo) ? cursor[z.grupo] : GES_EST_GRUPOS_MOVIL[z.grupo];
    const dur = Math.max(GES_EST_MIN_MOVIL, z.largo / GES_EST_VEL_MOVIL);
    cursor[z.grupo] = inicio + dur;
    return { id: z.id, grupo: z.grupo, largo: z.largo, inicio, fin: inicio + dur, d: z.d };
  });
}
export const GES_ESTRUCTURA_MOVIL = {
  dur: Math.round(GES_ESTRUCTURA.dur * ESCALA_GESTO_MOVIL), // 2160
  fundido: GES_ESTRUCTURA.fundido.map((v) => Math.round(v * ESCALA_GESTO_MOVIL)), // 1968..2160
  grupos: GES_EST_GRUPOS_MOVIL,
  velocidad: GES_EST_VEL_MOVIL,
  duracionMin: GES_EST_MIN_MOVIL,
  trazos: construirTrazosMovil(),
};
function escalarPar(p) { return [Math.round(p[0] * ESCALA_GESTO_MOVIL), Math.round(p[1] * ESCALA_GESTO_MOVIL)]; }
export const GES_CONTENIDO_MOVIL = {
  dur: Math.round(GES_CONTENIDO.dur * ESCALA_GESTO_MOVIL), // 2400
  fundido: GES_CONTENIDO.fundido.map((v) => Math.round(v * ESCALA_GESTO_MOVIL)), // 2208..2400
  acerca: Math.round(GES_CONTENIDO.acerca * ESCALA_GESTO_MOVIL), // 504
  caida: Math.round(GES_CONTENIDO.caida * ESCALA_GESTO_MOVIL), // 384
  altoInicial: GES_CONTENIDO.altoInicial,
  inicioPieza: Object.fromEntries(Object.entries(GES_CONTENIDO.inicioPieza).map(([k, v]) => [k, Math.round(v * ESCALA_GESTO_MOVIL)])),
  inicioPiezaMovil: Object.fromEntries(Object.entries(GES_CONTENIDO.inicioPiezaMovil).map(([k, v]) => [k, Math.round(v * ESCALA_GESTO_MOVIL)])),
  escritura: Object.fromEntries(Object.entries(GES_CONTENIDO.escritura).map(([k, v]) => [k, escalarPar(v)])),
};

// Retracción/crecimiento de las guías del riel de nombres en móvil.
export const GUIA_RIEL = { retraccion: 160, crecimiento: 250 };
export const GUIA_RIEL_MOVIL = { retraccion: 220, crecimiento: 300 };

const PREP_GESTO = 260;
const GES_ALIVIO = 320;
const GES_RESOLVER = 240;
const GES_FUNDIDO_INI = 120;
const GES_FUNDIDO_DUR = 240;
const GES_CONTACTO_FOTO = GES_CONTENIDO.acerca + MUELLE.pContacto * GES_CONTENIDO.caida;

function progresoTrazo(trazo, gl) {
  if (gl <= trazo.inicio) return 0;
  if (gl >= trazo.fin) return 1;
  return EASE_IN_OUT(clamp01((gl - trazo.inicio) / (trazo.fin - trazo.inicio)));
}

function progresoTexto(clave, gl, movil = false) {
  const cfg = movil ? GES_CONTENIDO_MOVIL : GES_CONTENIDO;
  const [ini, fin] = cfg.escritura[clave];
  if (gl <= ini) return 0;
  if (gl >= fin) return 1;
  return (movil ? suave : EASE_IN_OUT)(clamp01((gl - ini) / (fin - ini)));
}

function piezaContenidoGesto(clave, gl, movil) {
  const cfg = movil ? GES_CONTENIDO_MOVIL : GES_CONTENIDO;
  const ini = (movil ? cfg.inicioPiezaMovil : cfg.inicioPieza)[clave] || 0;
  const rel = gl - ini;
  const alto = cfg.altoInicial;
  if (rel <= 0) {
    return { x: 0, y: alto, s: 1, r: 0, o: 0, casa: 0, suelta: 1, sombra: 1, sombraEscala: 1 };
  }
  const acerca = cfg.acerca;
  const caida = cfg.caida;
  const perfilCaida = movil ? CAIDA_PIEZA_MOVIL : null;
  const contacto = movil
    ? contactoCaidaMovil(caida, CAIDA_PIEZA_MOVIL.fraccionCaida)
    : MUELLE.pContacto * caida;
  const cruce = movil ? 96 : 80;
  if (rel < acerca) {
    const e = movil ? suave(rel / acerca) : EASE_OUT(rel / acerca);
    return {
      x: 0, y: alto + (-HOVER_LIFT - alto) * e, s: 1, r: 0,
      o: (movil ? suave : EASE_OUT)(clamp01(rel / (movil ? 192 : 160))),
      casa: 0, suelta: 1, sombra: 1, sombraEscala: 1,
    };
  }
  if (rel < acerca + caida) {
    const relC = rel - acerca;
    const pd = relC / caida;
    const cae = clamp01(relC / contacto);
    const yCaida = movil
      ? caidaMovilY(HOVER_LIFT, caida, relC, 0, perfilCaida)
      : caidaY(HOVER_LIFT, pd);
    if (relC < contacto) {
      return {
        x: 0, y: yCaida, s: 1, r: 0, o: 1,
        casa: 0, suelta: 1, sombra: 1 - suave(cae), sombraEscala: 1 - 0.12 * suave(cae),
      };
    }
    return {
      x: 0, y: yCaida, s: 1, r: 0, o: 1,
      casa: suave(clamp01((relC - contacto) / cruce)),
      suelta: relC >= contacto + cruce ? 1 - suave(clamp01((relC - contacto - cruce) / cruce)) : 1,
      sombra: 0,
      sombraEscala: movil ? 1 : 0.88,
    };
  }
  return { x: 0, y: 0, s: 1, r: 0, o: 1, casa: 1, suelta: 0, sombra: 0, sombraEscala: 1 };
}

function curvaEstructura(gl, movil = false) {
  const cfg = movil ? GES_ESTRUCTURA_MOVIL : GES_ESTRUCTURA;
  const progreso = {};
  for (const tr of cfg.trazos) progreso[tr.id] = progresoTrazo(tr, gl);
  return { progreso };
}

function curvaContenido(gl, movil) {
  const cfg = movil ? GES_CONTENIDO_MOVIL : GES_CONTENIDO;
  const piezas = {};
  for (const k of CONTENIDO_GEOM.piezasOrden) piezas[k] = piezaContenidoGesto(k, gl, movil);
  const textos = {};
  for (const k of CONTENIDO_GEOM.textosOrden) textos[k] = { p: progresoTexto(k, gl, movil) };
  const inicioFoto = (movil ? cfg.inicioPiezaMovil : cfg.inicioPieza)['c-foto'] || 0;
  const contactoFoto = movil
    ? inicioFoto + cfg.acerca + contactoCaidaMovil(cfg.caida, CAIDA_PIEZA_MOVIL.fraccionCaida)
    : inicioFoto + GES_CONTACTO_FOTO;
  let placaY = 0;
  if (gl > contactoFoto) placaY += (movil ? dipEnMovil : dipEn)(gl - contactoFoto);
  return { piezas, textos, placaY };
}

function progresoCompleto() {
  const progreso = {};
  for (const tr of GES_ESTRUCTURA.trazos) progreso[tr.id] = 1;
  return progreso;
}

function piezaContenidoCompleta() {
  return { x: 0, y: 0, s: 1, r: 0, o: 1, casa: 1, suelta: 0, sombra: 0, sombraEscala: 1 };
}

function piezasContenidoRest() {
  const piezas = {};
  for (const k of CONTENIDO_GEOM.piezasOrden) piezas[k] = piezaContenidoCompleta();
  return piezas;
}

function textosContenidoRest() {
  const textos = {};
  for (const k of CONTENIDO_GEOM.textosOrden) textos[k] = { p: 1 };
  return textos;
}

// Estado de los gestos en reposo: internos completos y capa de gesto oculta
// (opacidad 0) sobre la imagen original del plano, que queda como base opaca.
function gestosBase() {
  return {
    estructura: { original: 1, progreso: progresoCompleto() },
    contenido: { original: 1, piezas: piezasContenidoRest(), textos: textosContenidoRest(), placaY: 0 },
  };
}

// Corrección por interrupción: mantiene el valor muestreado en t = 0 y lo
// desvanece hacia la curva nueva (mismo criterio que el levante de piezas).
function corregirEstructura(curve, from, corr, movil = false) {
  const cfg = movil ? GES_ESTRUCTURA_MOVIL : GES_ESTRUCTURA;
  const progreso = {};
  for (const tr of cfg.trazos) {
    progreso[tr.id] = clamp01(curve.progreso[tr.id] + (from.progreso[tr.id] - 0) * corr);
  }
  return { progreso };
}

function corregirContenido(curve, from, corr, movil) {
  const piezas = {};
  for (const k of CONTENIDO_GEOM.piezasOrden) {
    const c = curve.piezas[k];
    const f = (from.piezas && from.piezas[k]) || piezaContenidoCompleta();
    const s0 = piezaContenidoGesto(k, -1e9, movil);
    piezas[k] = {
      x: c.x + (f.x - s0.x) * corr,
      y: c.y + (f.y - s0.y) * corr,
      s: c.s + (f.s - s0.s) * corr,
      r: c.r + (f.r - s0.r) * corr,
      o: clamp01(c.o + (f.o - s0.o) * corr),
      casa: clamp01(c.casa + (f.casa - s0.casa) * corr),
      suelta: clamp01(c.suelta + (f.suelta - s0.suelta) * corr),
      sombra: clamp01(c.sombra + (f.sombra - s0.sombra) * corr),
      sombraEscala: c.sombraEscala + (f.sombraEscala - s0.sombraEscala) * corr,
    };
  }
  const textos = {};
  for (const k of CONTENIDO_GEOM.textosOrden) {
    const f = from.textos && from.textos[k] ? from.textos[k].p : 0;
    textos[k] = { p: clamp01(curve.textos[k].p + f * corr) };
  }
  return {
    piezas,
    textos,
    placaY: curve.placaY + ((from.placaY || 0) - 0) * corr,
  };
}

// Resolución rápida de un gesto interrumpido: los internos llegan al completo
// en GES_RESOLVER y la capa de gesto (encima) se desvanece a opacidad 0
// (original → 1) cuando ya coinciden los píxeles.
function resolverGestoPlano(plano, from, tiempo, movil = false) {
  const ev = easeTransicion(movil)(clamp01(tiempo / GES_RESOLVER));
  const kOrig = suave(clamp01((tiempo - GES_FUNDIDO_INI) / GES_FUNDIDO_DUR));
  const original = from.original + (1 - from.original) * kOrig;
  if (plano === 'estructura') {
    const cfg = movil ? GES_ESTRUCTURA_MOVIL : GES_ESTRUCTURA;
    const progreso = {};
    for (const tr of cfg.trazos) {
      progreso[tr.id] = clamp01(lerp(from.progreso[tr.id], 1, ev));
    }
    return { original, progreso };
  }
  const piezas = {};
  for (const k of CONTENIDO_GEOM.piezasOrden) {
    const f = from.piezas[k];
    piezas[k] = {
      x: lerp(f.x, 0, ev),
      y: lerp(f.y, 0, ev),
      s: lerp(f.s, 1, ev),
      r: lerp(f.r, 0, ev),
      o: clamp01(lerp(f.o, 1, ev)),
      ...(() => {
        const [casa, suelta] = cruzarCortes(f.casa, f.suelta, 1, 0, ev);
        return { casa, suelta };
      })(),
      sombra: clamp01(lerp(f.sombra, 0, ev)),
      sombraEscala: lerp(f.sombraEscala, 1, ev),
    };
  }
  const textos = {};
  for (const k of CONTENIDO_GEOM.textosOrden) {
    textos[k] = { p: clamp01(lerp(from.textos[k].p, 1, ev)) };
  }
  return { original, piezas, textos, placaY: lerp(from.placaY || 0, 0, ev) };
}

// Recorte de un texto de Contenido a lo largo de su dirección isométrica:
// devuelve el polígono (en % locales de la caja de la pieza) que queda detrás
// del frente de escritura; [] en 0 (nada) y null en 1 (toda la imagen).
export function clipContenido(clave, progreso) {
  const g = CONTENIDO_GEOM.textos[clave];
  if (!g) return null;
  const p = clamp01(Number(progreso) || 0);
  if (p <= 0) return [];
  if (p >= 1) return null;
  const sx = g.inicio[0];
  const sy = g.inicio[1];
  const dx = g.fin[0] - sx;
  const dy = g.fin[1] - sy;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  const px = sx + dx * p;
  const py = sy + dy * p;
  const poly = [[g.x, g.y], [g.x + g.w, g.y], [g.x + g.w, g.y + g.h], [g.x, g.y + g.h]];
  const salida = [];
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = (a[0] - px) * nx + (a[1] - py) * ny;
    const db = (b[0] - px) * nx + (b[1] - py) * ny;
    const inA = da <= 1e-9;
    const inB = db <= 1e-9;
    if (inA) salida.push(a);
    if (inA !== inB) {
      const tt = da / (da - db);
      salida.push([a[0] + (b[0] - a[0]) * tt, a[1] + (b[1] - a[1]) * tt]);
    }
  }
  if (salida.length < 3) return [];
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return salida.map((q) => [r3(((q[0] - g.x) / g.w) * 100), r3(((q[1] - g.y) / g.h) * 100)]);
}


// ---------- Estados base ----------

function planoBase() {
  return { x: 0, y: 0, s: 1, o: 1 };
}

function piezaHome(poses, p) {
  const h = poses.home && poses.home[p] ? poses.home[p] : { x: 0, y: 0, s: 1, r: 0 };
  return {
    x: h.x, y: h.y, s: h.s, r: h.r, o: 1,
    casa: 1, suelta: 0, nueva: 0, nuevaSuelta: 0,
    sombra: 0, sombraNueva: 0, tenue: 0, sombraEscala: 1, sombraNuevaEscala: 1,
    sx: 0, sy: 0, ss: 1, sr: 0,
    nx: 0, ny: 0, ns: 1, nr: 0,
  };
}

function piezaHomeFoto(poses, p, fotoNueva) {
  const q = piezaHome(poses, p);
  if (p === 'foto' && fotoNueva) {
    q.casa = 0;
    q.nueva = 1;
  }
  return q;
}

function capasBase() {
  return {
    diseno: { o: 1, guia: 1 },
    contenido: { o: 1, guia: 1 },
    estructura: { o: 1, guia: 1 },
  };
}

const ORDEN_CAPAS_BASE = ['diseno', 'contenido', 'estructura'];

function nombresBaseMovil() {
  return {
    orden: ORDEN_CAPAS_BASE.slice(),
    cajas: { diseno: 1, contenido: 1, estructura: 1 },
    guias: { diseno: 1, contenido: 1, estructura: 1 },
  };
}

function nombresMovilesDe(estado) {
  if (estado && estado.nombres) return estado.nombres;
  const ordenPl = (estado && estado.orden) ? estado.orden : ORDEN_BASE;
  return {
    orden: ordenPl.map((p) => PLANO_A_CAPA[p]),
    cajas: { diseno: 1, contenido: 1, estructura: 1 },
    guias: { diseno: 1, contenido: 1, estructura: 1 },
  };
}

// Transición de cajas/líneas de nombres en móvil. Todo cambio de orden recoge
// caja y línea en 150 ms, cambia de slot con opacidad 0 y recién ahí aparece de
// nuevo; la línea crece terminando en el asentamiento de la pila. Arranca del
// valor muestreado para poder interrumpirse sin saltos.
function actualizarNombresMovil(est, inicio, objetivo, tiempo, cambiaOrden, retrasoPila, tFinPila) {
  if (!est || !est.nombres) return;
  const from = nombresMovilesDe(inicio);
  const dest = (objetivo && objetivo.nombres) ? objetivo.nombres : nombresBaseMovil();
  const retraccion = GUIA_RIEL_MOVIL.retraccion; // 220 ms en móvil
  const inicioMovil = retrasoPila;
  const fromOrden = from.orden.slice();
  const destOrden = dest.orden.slice();
  const mismaOrden = fromOrden.join('|') === destOrden.join('|');
  if (!cambiaOrden || mismaOrden) {
    const k = suave(clamp01((tiempo - inicioMovil) / 260));
    est.nombres.orden = destOrden;
    for (const c of CAPAS) {
      est.nombres.cajas[c] = clamp01(lerp(from.cajas[c], 1, k));
      est.nombres.guias[c] = clamp01(lerp(from.guias[c], 1, k));
    }
    return;
  }
  const swap = inicioMovil + retraccion;
  if (tiempo <= inicioMovil) {
    est.nombres.orden = fromOrden;
    for (const c of CAPAS) {
      est.nombres.cajas[c] = clamp01(from.cajas[c]);
      est.nombres.guias[c] = clamp01(from.guias[c]);
    }
    return;
  }
  if (tiempo < swap) {
    const out = suave(clamp01((tiempo - inicioMovil) / retraccion));
    est.nombres.orden = fromOrden;
    for (const c of CAPAS) {
      est.nombres.cajas[c] = clamp01(from.cajas[c] * (1 - out));
      est.nombres.guias[c] = clamp01(from.guias[c] * (1 - out));
    }
    return;
  }
  est.nombres.orden = destOrden;
  const inBox = suave(clamp01((tiempo - swap) / retraccion));
  const fin = Math.max(swap + 1, tFinPila);
  const creceIni = Math.max(swap, fin - GUIA_RIEL_MOVIL.crecimiento);
  const guia = tiempo <= creceIni
    ? 0
    : suave(clamp01((tiempo - creceIni) / (fin - creceIni)));
  for (const c of CAPAS) {
    est.nombres.cajas[c] = clamp01(inBox);
    est.nombres.guias[c] = clamp01(guia);
  }
}

// `conNueva`: la foto vigente es la nueva (desde el primer contacto hasta el
// contacto de vuelta); en el resto manda la original.
function armarBase(poses, opciones, conNueva, conTituloNuevo = false) {
  const nueva = Boolean(conNueva) && fotoDisponible(opciones);
  const tituloNuevoActual = Boolean(conTituloNuevo);
  const piezas = {};
  for (const p of PIEZAS) piezas[p] = piezaHomeFoto(poses, p, nueva);
  const est = {
    fase: '',
    reposo: false,
    pila: false,
    capa: null,
    fotoNueva: nueva,
    tituloNuevo: tituloNuevoActual,
    titulo: tituloCompletoVisual(tituloNuevoActual),
    orden: ORDEN_BASE.slice(),
    z: zDeOrden(ORDEN_BASE),
    original: 0,
    comp: 1,
    planos: { estructura: planoBase(), contenido: planoBase(), placa: planoBase() },
    piezas,
    quad: 0,
    chip: { o: 0, s: 1, modo: 'foto' },
    mensaje: { o: 0, x: 0, y: 0, s: 1 },
    capas: capasBase(),
    gestos: gestosBase(),
    quieto: false,
  };
  if (opciones && opciones.movil) est.nombres = nombresBaseMovil();
  return est;
}

// Orden de pintura real: el orden es de frente a fondo. El plano más al frente
// queda en 3, el siguiente en 2 y el de atrás en 1; piezas, original (y su
// sombra) y quad comparten SIEMPRE el z de la placa, y por DOM quedan por
// encima de ella y por debajo de cualquier plano que esté delante. Las líneas
// van debajo de todo el arte (0) y chip/mensaje por encima de todo (20/21).
export function zDeOrden(orden) {
  const lista = Array.isArray(orden) ? orden.filter((p) => PLANOS.includes(p)) : [];
  const completa = [...new Set(lista)];
  for (const p of ORDEN_BASE) if (!completa.includes(p)) completa.push(p);
  const z = { ...Z_BASE };
  completa.forEach((p, i) => { z[p] = Math.max(1, Z_TOPE_PLANO - i); });
  const zPlaca = z.placa;
  return {
    ...z,
    piezas: zPlaca,
    original: zPlaca,
    originalSombra: zPlaca,
    quad: zPlaca,
    guia: Z_LINEAS,
    capas: Z_CAPAS,
    chip: Z_CHIP,
    mensaje: Z_MENSAJE,
  };
}

// Recorrido de la tarjeta desde su origen medido (la tarjeta Lago levantada)
// hasta su caja, en cqw del lienzo. Lo mide el renderer una vez por layout.
function deltaTarjeta(opciones) {
  const d = opciones && opciones.tarjeta;
  if (!d) return { x: 0, y: 0 };
  return {
    x: Number.isFinite(d.x) ? d.x : 0,
    y: Number.isFinite(d.y) ? d.y : 0,
  };
}

function indiceLevante(p, movil) {
  if (!movil) return PIEZAS.indexOf(p);
  if (p === 'foto') return 0;
  if (p === 'boton') return 1;
  if (p === 'tarjeta-montana' || p === 'tarjeta-lago' || p === 'tarjeta-bosque') return 2;
  return null;
}

function asignarPieza(destino, origen) {
  for (const k of CAMPOS_PIEZA) destino[k] = origen[k];
}

// Reposo sin animación: la composición completa (planos + piezas en casa),
// usada por movimiento reducido y la carga previa. Sin JS no aplica porque el
// HTML ya trae data-moment="rest" con la misma composición.
export function estadoReposo(poses, opciones = {}) {
  const est = armarBase(poses, opciones, false);
  est.fase = 'reposo';
  est.reposo = true;
  est.pila = false;
  est.original = 0;
  est.comp = 1;
  return est;
}

// Reposo final de la pasada: composición (placa + piezas en casa) con la foto
// original de vuelta, los tres planos visibles, nada suelto y sin volver al
// arte original como imagen única.
export function estadoFinal(poses, opciones = {}) {
  const est = armarBase(poses, opciones, false);
  est.fase = 'reposo';
  est.reposo = true;
  est.pila = false;
  est.original = 0;
  est.comp = 1;
  return est;
}

// ---------- Entrada y vuelo de piezas (perfil móvil) ----------

function estadoEntradaMovil(t, poses, opciones) {
  const est = armarBase(poses, opciones, false);
  est.fase = t < ENTRADA_FIN ? 'entrada' : 'piezas';
  for (const cfg of ENTRADA) {
    const u = (t - cfg.demora) / cfg.duracion;
    const pl = est.planos[cfg.plano];
    if (u <= 0) {
      pl.x = cfg.signo * ENTRADA_X;
      pl.y = ENTRADA_Y;
      pl.s = 1;
      pl.o = 0;
    } else if (u >= 1) {
      pl.x = 0; pl.y = 0; pl.s = 1; pl.o = 1;
    } else {
      const e = suave(u);
      pl.x = cfg.signo * ENTRADA_X * (1 - e);
      pl.y = ENTRADA_Y * (1 - e);
      pl.s = 1;
      pl.o = e;
    }
    const capa = PLANO_A_CAPA[cfg.plano];
    if (capa) est.capas[capa] = { o: pl.o, guia: pl.o };
  }

  // En móvil los vuelos usan la config celular (+30 %) con curvas suaves.
  const config = VUELO_CELULAR_MOVIL_PERFIL;
  for (const p of PIEZAS) {
    const cfg = config[p];
    const q = est.piezas[p];
    const h = poses.home[p];
    if (!cfg) {
      q.x = h.x; q.y = h.y; q.s = h.s; q.r = h.r; q.o = 1;
      q.casa = 1; q.suelta = 0; q.sombra = 0; q.sombraEscala = 1;
      continue;
    }
    const scat = poses.scattered[p] || h;
    const inicio = PIEZAS_INICIO + cfg.demora;
    const tHover = inicio + cfg.acerca;
    const caida = cfg.caida;
    const contactoLocal = contactoCaidaMovil(caida, CAIDA_PIEZA_MOVIL.fraccionCaida);
    const contacto = tHover + contactoLocal;
    const tFin = tHover + caida;
    const tieneSuelta = SUELTAS.has(p);
    q.nueva = 0; q.nx = 0; q.ny = 0; q.ns = 1; q.nr = 0;
    q.sx = 0; q.sy = 0; q.ss = 1; q.sr = 0;
    if (t < inicio) {
      q.x = scat.x; q.y = scat.y; q.s = scat.s; q.r = scat.r; q.o = 0;
      q.casa = tieneSuelta ? 0 : 1; q.suelta = tieneSuelta ? 1 : 0;
      q.sombra = 1; q.sombraEscala = 1;
    } else if (t < tHover) {
      const e = suave((t - inicio) / cfg.acerca);
      const hy = h.y - HOVER_LIFT;
      q.x = scat.x + (h.x - scat.x) * e;
      q.y = arcoY(scat.y, hy, e, ARCO);
      q.s = scat.s + (h.s - scat.s) * e;
      q.r = scat.r + (h.r - scat.r) * e;
      q.o = suave(clamp01((t - inicio) / (180 * 1.3)));
      q.casa = tieneSuelta ? 0 : 1; q.suelta = tieneSuelta ? 1 : 0;
      q.sombra = 1; q.sombraEscala = 1;
    } else {
      q.x = h.x; q.s = h.s; q.r = h.r; q.o = 1;
      if (t < tFin) {
        const rel = t - tHover;
        q.y = h.y + caidaMovilY(HOVER_LIFT, caida, rel, 0, CAIDA_PIEZA_MOVIL);
        const cae = clamp01(rel / contactoLocal);
        q.sombra = 1 - suave(cae);
        q.sombraEscala = 1 - 0.12 * suave(cae);
        if (tieneSuelta) {
          q.suelta = 1;
          q.casa = suave(clamp01((rel - contactoLocal) / 90));
          if (rel >= contactoLocal + 90) {
            q.suelta = 1 - suave(clamp01((rel - contactoLocal - 90) / 90));
          }
        } else {
          q.casa = 1; q.suelta = 0;
        }
      } else {
        q.y = h.y; q.sombra = 0; q.sombraEscala = 1;
        if (tieneSuelta) { q.casa = 1; q.suelta = 0; } else { q.casa = 1; q.suelta = 0; }
      }
    }
  }
  let dip = 0;
  for (const p of ['foto', 'boton']) {
    const cfg = config[p];
    if (!cfg) continue;
    const c = PIEZAS_INICIO + cfg.demora + cfg.acerca + contactoCaidaMovil(cfg.caida, CAIDA_PIEZA_MOVIL.fraccionCaida);
    dip = Math.max(dip, dipEnMovil(t - c));
  }
  est.planos.placa.y += dip;
  if (est.nombres) {
    est.nombres.orden = ORDEN_CAPAS_BASE.slice();
    for (const c of CAPAS) {
      const pl = est.planos[CAPA_A_PLANO[c]];
      est.nombres.cajas[c] = pl.o;
      est.nombres.guias[c] = pl.o;
    }
  }
  return est;
}

// ---------- Entrada y vuelo de piezas ----------

function estadoEntrada(t, poses, opciones) {
  if (opciones && opciones.movil) return estadoEntradaMovil(t, poses, opciones);
  const movil = Boolean(opciones.movil);
  const est = armarBase(poses, opciones, false);
  est.fase = t < ENTRADA_FIN ? 'entrada' : 'piezas';

  for (const cfg of ENTRADA) {
    const u = (t - cfg.demora) / cfg.duracion;
    const pl = est.planos[cfg.plano];
    if (u <= 0) {
      pl.x = cfg.signo * ENTRADA_X;
      pl.y = ENTRADA_Y;
      pl.s = 1;
      pl.o = 0;
    } else if (u >= 1) {
      pl.x = 0;
      pl.y = 0;
      pl.s = 1;
      pl.o = 1;
    } else {
      const e = EASE_OUT(u);
      pl.x = cfg.signo * ENTRADA_X * (1 - e);
      pl.y = ENTRADA_Y * (1 - e);
      pl.s = 1;
      pl.o = e;
    }
    // Cada recuadro con su nombre y su línea aparecen con su plano: misma
    // opacidad ease-out y la línea crece desde el recuadro hasta el plano.
    const capa = PLANO_A_CAPA[cfg.plano];
    if (capa) est.capas[capa] = { o: pl.o, guia: pl.o };
  }

  const config = movil ? VUELO_MOVIL : VUELO;
  for (const p of PIEZAS) {
    const cfg = config[p];
    const q = est.piezas[p];
    const h = poses.home[p];
    if (!cfg) {
      // No se mueve: queda en su caja (en celular llega con la placa).
      q.x = h.x; q.y = h.y; q.s = h.s; q.r = h.r; q.o = 1;
      q.casa = 1; q.suelta = 0; q.sombra = 0; q.sombraEscala = 1;
      continue;
    }
    const scat = poses.scattered[p] || h;
    const inicio = PIEZAS_INICIO + cfg.demora;
    const tHover = inicio + cfg.acerca;
    const tFin = tHover + cfg.caida;
    const contacto = tHover + MUELLE.pContacto * cfg.caida;
    const tieneSuelta = SUELTAS.has(p);
    q.nueva = 0;
    q.nx = 0; q.ny = 0; q.ns = 1; q.nr = 0;
    q.sx = 0; q.sy = 0; q.ss = 1; q.sr = 0;

    if (t < inicio) {
      q.x = scat.x; q.y = scat.y; q.s = scat.s; q.r = scat.r; q.o = 0;
      q.casa = tieneSuelta ? 0 : 1;
      q.suelta = tieneSuelta ? 1 : 0;
      q.sombra = 1;
      q.sombraEscala = 1;
    } else if (t < tHover) {
      const e = EASE_OUT((t - inicio) / cfg.acerca);
      const hy = h.y - HOVER_LIFT;
      q.x = scat.x + (h.x - scat.x) * e;
      q.y = arcoY(scat.y, hy, e, ARCO);
      q.s = scat.s + (h.s - scat.s) * e;
      q.r = scat.r + (h.r - scat.r) * e;
      q.o = EASE_OUT(clamp01((t - inicio) / 180));
      q.casa = tieneSuelta ? 0 : 1;
      q.suelta = tieneSuelta ? 1 : 0;
      q.sombra = 1;
      q.sombraEscala = 1;
    } else {
      if (t < tFin) {
        const pd = (t - tHover) / cfg.caida;
        const cae = clamp01(pd / MUELLE.pContacto);
        q.y = h.y + caidaY(HOVER_LIFT, pd);
        q.sombra = 1 - suave(cae);
        q.sombraEscala = 1 - 0.12 * suave(cae);
      } else {
        q.y = h.y;
        q.sombra = 0;
        q.sombraEscala = 1;
      }
      q.x = h.x; q.s = h.s; q.r = h.r; q.o = 1;
      if (tieneSuelta) {
        q.suelta = 1;
        q.casa = t < contacto ? 0 : suave(clamp01((t - contacto) / 80));
        if (t >= contacto + 80) q.suelta = 1 - suave(clamp01((t - contacto - 80) / 80));
      } else {
        q.casa = 1;
        q.suelta = 0;
      }
    }
  }

  let dip = 0;
  for (const p of ['foto', 'boton']) {
    const cfg = config[p];
    if (!cfg) continue;
    const c = PIEZAS_INICIO + cfg.demora + cfg.acerca + MUELLE.pContacto * cfg.caida;
    dip = Math.max(dip, dipEn(t - c));
  }
  est.planos.placa.y += dip;
  if (est.nombres) {
    est.nombres.orden = ORDEN_CAPAS_BASE.slice();
    for (const c of CAPAS) {
      const pl = est.planos[CAPA_A_PLANO[c]];
      est.nombres.cajas[c] = pl.o;
      est.nombres.guias[c] = pl.o;
    }
  }
  return est;
}

// ---------- Descanso: retención armada sobre la composición ----------

function estadoArmado(h, poses, opciones) {
  // La composición queda siempre encendida (sin cruce al arte original): sus
  // piezas en casa recomponen el mismo arte y la sombra de plano es una sola.
  const est = armarBase(poses, opciones, false);
  est.fase = 'armado';
  est.original = 0;
  est.comp = 1;
  return est;
}

// Edición del título: espera (caret parpadeando) → borrado letra a letra de
// derecha a izquierda (línea 2 → línea 1) → escritura letra a letra (línea 1 →
// línea 2) → caret queda ~250 ms → hold. El título viejo y el nuevo nunca se
// muestran a la vez. Si la imagen nueva no está decodificada, el beat se saltea
// limpio y queda el título viejo completo.
function estadoTituloEdicion(te, poses, opciones) {
  const est = armarBase(poses, opciones, false, false);
  est.fase = 'titulo';
  est.original = 0;
  est.comp = 1;
  if (!tituloDisponible(opciones)) {
    est.chip = { o: 0, s: 1, modo: 'foto' };
    return est;
  }
  const cfg = timingsTituloEdit(opciones);
  const t = Math.max(0, Number(te) || 0);
  est.tituloNuevo = t >= cfg.completo - 1e-6;
  est.titulo = visualTituloEdicion(t, cfg);
  const entra = EASE_OUT(clamp01(t / cfg.etiquetaDur));
  const sale = t <= cfg.etiquetaSaleIni
    ? 1
    : 1 - suave(clamp01((t - cfg.etiquetaSaleIni) / cfg.etiquetaSaleDur));
  est.chip = { o: clamp01(entra * sale), s: 1, modo: 'titulo' };
  return est;
}

// ---------- Cambio de foto (perfil móvil) ----------
function estadoCambioMovil(c, poses, opciones) {
  const est = armarBase(poses, opciones, false, tituloDisponible(opciones));
  est.fase = 'cambio';
  const contacto = CAMBIO_MOVIL.contacto; // 1440
  const enContacto = c >= contacto - 1e-6;
  est.fotoNueva = enContacto;
  est.original = 0;
  est.comp = 1;
  if (!fotoDisponible(opciones)) {
    est.fotoNueva = false;
    return est;
  }
  const q = est.piezas.foto;
  const m2 = poses.fotoSuelta || { x: 22, y: -11, s: 0.85, r: 3 };

  // Foto original que sale: levanta 380 (ease-in-out), deriva 700 a M2,
  // funde 450 solapada con la que entra.
  const cruceInicio = CAMBIO_MOVIL.cruceInicio;
  const topOld = suave(clamp01(c / cruceInicio));
  const casaOld = c <= cruceInicio ? 1 : 1 - suave(clamp01((c - cruceInicio) / cruceInicio));
  const eLev = suave(clamp01(c / CAMBIO_MOVIL.levanta));
  const yLev = -4.2 * eLev;
  const eViaje = c <= CAMBIO_MOVIL.viajaIni
    ? 0
    : suave(clamp01((c - CAMBIO_MOVIL.viajaIni) / CAMBIO_MOVIL.viajaDur));
  const uSal = c <= CAMBIO_MOVIL.saleIni
    ? 0
    : suave(clamp01((c - CAMBIO_MOVIL.saleIni) / CAMBIO_MOVIL.saleDur));
  let ox = m2.x * eViaje;
  let oy = yLev + (m2.y - yLev) * eViaje;
  let os = 1 + (m2.s - 1) * eViaje;
  let or = m2.r * eViaje;
  if (c > CAMBIO_MOVIL.saleIni) {
    ox = m2.x + 2 * uSal;
    oy = m2.y - 2 * uSal;
    os = m2.s * (1 - 0.08 * uSal);
    or = m2.r + 1.5 * uSal;
  }
  q.casa = clamp01(casaOld);
  q.suelta = clamp01(topOld * (1 - uSal));
  q.sombra = q.suelta;
  q.sombraEscala = 1;
  q.sx = ox; q.sy = oy; q.ss = os; q.sr = or;
  q.nueva = 0; q.nuevaSuelta = 0; q.sombraNueva = 0; q.sombraNuevaEscala = 1;
  q.nx = 0; q.ny = -9; q.ns = 1; q.nr = 0;

  // Foto nueva que entra: aparece 320, acerca 700 con velocidad continua
  // (sin detenerse en el hover), cae 420 con rebote ≤ mitad del de escritorio
  // y cruza a su corte de casa en el contacto.
  const r = c - CAMBIO_MOVIL.apareceIni;
  if (r > 0) {
    const eAp = suave(clamp01(r / CAMBIO_MOVIL.apareceDur));
    const contactoLocal = contactoCaidaMovil(CAMBIO_MOVIL.caidaDur, CAIDA_MOVIL.fraccionCaida);
    let ny;
    if (r <= CAMBIO_MOVIL.acercaDur) {
      ny = hermiteCubic(r, CAMBIO_MOVIL.acercaDur, -9, -HOVER_LIFT, 0, VELOCIDAD_HOVER_FOTO_MOVIL);
    } else {
      ny = caidaMovilY(HOVER_LIFT, CAMBIO_MOVIL.caidaDur, r - CAMBIO_MOVIL.acercaDur, VELOCIDAD_HOVER_FOTO_MOVIL, CAIDA_MOVIL);
    }
    q.nx = 0; q.ny = ny; q.ns = 1; q.nr = 0;
    const relC = r - (CAMBIO_MOVIL.acercaDur + contactoLocal);
    if (relC < 0) {
      q.nueva = 0;
      q.nuevaSuelta = eAp;
      const cae = clamp01((r - CAMBIO_MOVIL.acercaDur) / contactoLocal);
      q.sombraNueva = eAp * (1 - suave(cae));
      q.sombraNuevaEscala = 1 - 0.12 * suave(cae);
    } else {
      const cruce = CAMBIO_MOVIL.cruceCorte;
      q.nueva = suave(clamp01(relC / cruce));
      q.nuevaSuelta = relC >= cruce
        ? 1 - suave(clamp01((relC - cruce) / cruce))
        : 1;
      q.sombraNueva = 0;
      q.sombraNuevaEscala = 1;
    }
  }

  const total = CAMBIO_MOVIL.total;
  const eQuad = suave(clamp01((c - contacto) / CAMBIO_MOVIL.chipFade));
  const eOut = suave(clamp01((c - (total - CAMBIO_MOVIL.chipFade)) / CAMBIO_MOVIL.chipFade));
  est.quad = clamp01(eQuad * (1 - eOut));
  est.chip.o = clamp01(eQuad * (1 - eOut));
  est.chip.s = 0.94 + 0.06 * eQuad - 0.04 * eOut;
  est.planos.placa.y += dipEnMovil(c - contacto);
  return est;
}

// ---------- Cambio de foto ----------

function estadoCambio(c, poses, opciones) {
  if (opciones && opciones.movil) return estadoCambioMovil(c, poses, opciones);
  const est = armarBase(poses, opciones, false, tituloDisponible(opciones));
  est.fase = 'cambio';
  const enContactoFoto = c >= CONTACTO_CAMBIO - 1e-6;
  est.fotoNueva = enContactoFoto;
  // Misma regla que en el descanso: composición encendida y sin cruce; el
  // cambio de foto se ve sobre la placa, nunca contra el arte original.
  est.original = 0;
  est.comp = 1;
  if (!fotoDisponible(opciones)) {
    est.fotoNueva = false;
    return est;
  }

  const q = est.piezas.foto;
  const m2 = poses.fotoSuelta || { x: 22, y: -11, s: 0.85, r: 3 };
  const contacto = CONTACTO_CAMBIO;

  if (c < CAMBIO.cruceFin) {
    // Foto original intacta en la caja.
  } else if (c < CAMBIO.viejaSaleIni) {
    // Vieja foto: se levanta recta y deriva a su pose M2 (22, -11, .85, 3).
    const eCasa = suave(clamp01((c - 300) / 120));
    const eLev = EASE_OUT(clamp01((c - CAMBIO.cruceFin) / 220));
    const eViaje = c <= CAMBIO.levantaFin ? 0 : EASE_IN_OUT(clamp01((c - CAMBIO.levantaFin) / 420));
    const yLev = -4.2 * eLev;
    // La opacidad de la vieja empieza a bajar recién cuando su casa terminó de
    // fundirse (420): durante el cruce casa/suelto la cobertura queda en 1.
    const fadeViejaIni = CAMBIO.cruceFin + 240;
    const eFadeVieja = c <= fadeViejaIni
      ? 0
      : EASE_IN_OUT(clamp01((c - fadeViejaIni) / (CAMBIO.viajaFin - fadeViejaIni)));
    q.casa = 1 - eCasa;
    q.suelta = suave(clamp01((c - CAMBIO.cruceFin) / 120)) * (1 - 0.3 * eFadeVieja);
    q.sx = 0 + (m2.x - 0) * eViaje;
    q.sy = yLev + (m2.y - yLev) * eViaje;
    q.ss = 1 + (m2.s - 1) * eViaje;
    q.sr = 0 + m2.r * eViaje;
    q.sombra = q.suelta;
    q.sombraEscala = 1;

    // Nueva foto: aparece con su corte suelto (sin la sombra horneada de la
    // placa), baja al punto de espera y cae con el muelle. Su sombra propia
    // sigue nx/ny, aparece con ella y se apaga/encoge hasta el contacto, donde
    // cruza a su corte de casa igual que las demás piezas.
    const eAparece = EASE_OUT(clamp01((c - CAMBIO.nuevaApareceIni) / 160));
    q.nuevaSuelta = eAparece;
    if (c < CAMBIO.nuevaApareceIni) {
      q.nx = 0; q.ny = -9; q.ns = 1; q.nr = 0;
      q.nueva = 0;
      q.sombraNueva = 0;
      q.sombraNuevaEscala = 1;
    } else if (c < CAMBIO.nuevaAcercaFin) {
      const e = EASE_OUT((c - CAMBIO.nuevaApareceIni) / 420);
      q.nx = 0;
      q.ny = -9 + (-HOVER_LIFT + 9) * e;
      q.ns = 1;
      q.nr = 0;
      q.nueva = 0;
      q.sombraNueva = eAparece;
      q.sombraNuevaEscala = 1;
    } else if (c < CAMBIO.nuevaFin) {
      const pd = (c - CAMBIO.nuevaAcercaFin) / CAMBIO.nuevaCaidaDur;
      q.nx = 0;
      q.ny = caidaY(HOVER_LIFT, pd);
      q.ns = 1;
      q.nr = 0;
      if (c < contacto) {
        q.nueva = 0;
        const cae = clamp01((c - CAMBIO.nuevaAcercaFin) / (MUELLE.pContacto * CAMBIO.nuevaCaidaDur));
        q.sombraNueva = eAparece * (1 - suave(cae));
        q.sombraNuevaEscala = 1 - 0.12 * suave(cae);
      } else {
        q.nueva = suave(clamp01((c - contacto) / 80));
        q.sombraNueva = 0;
        q.sombraNuevaEscala = 1;
        if (c >= contacto + 80) q.nuevaSuelta = 1 - suave(clamp01((c - contacto - 80) / 80));
      }
    } else {
      q.nx = 0; q.ny = 0; q.ns = 1; q.nr = 0;
      q.nueva = suave(clamp01((c - contacto) / 80));
      q.sombraNueva = 0;
      q.sombraNuevaEscala = 1;
      if (c >= contacto + 80) q.nuevaSuelta = 1 - suave(clamp01((c - contacto - 80) / 80));
    }
  } else {
    // La vieja se va: se apaga y se achica un poco; la nueva queda en la caja.
    const u = EASE_OUT(clamp01((c - CAMBIO.viejaSaleIni) / 320));
    q.casa = 0;
    q.suelta = 0.7 * (1 - u);
    q.sombra = 0.7 * (1 - u);
    q.sx = m2.x + 2 * u;
    q.sy = m2.y - 2 * u;
    q.ss = m2.s * (1 - 0.08 * u);
    q.sr = m2.r + 1.5 * u;
    q.nueva = 1;
    q.nuevaSuelta = 0;
    q.sombraNueva = 0;
    q.sombraNuevaEscala = 1;
    q.nx = 0; q.ny = 0; q.ns = 1; q.nr = 0;
  }

  // Contorno + guía (quad) y chip «Foto nueva».
  const eQuad = EASE_OUT(clamp01((c - contacto) / 220));
  const eQuadOut = EASE_OUT(clamp01((c - CAMBIO.viejaSaleIni) / 260));
  est.quad = clamp01(eQuad * (1 - eQuadOut));
  const eChip = EASE_OUT(clamp01((c - contacto) / 200));
  const eChipOut = EASE_OUT(clamp01((c - CAMBIO.viejaSaleIni) / 260));
  est.chip.o = clamp01(eChip * (1 - eChipOut));
  est.chip.s = 0.94 + 0.06 * eChip - 0.04 * eChipOut;

  est.planos.placa.y += dipEn(c - contacto);
  return est;
}

// ---------- Mensaje móvil: misma cadencia, curvas más suaves ----------
function estadoMensajeMovil(m, poses, opciones) {
  const est = armarBase(poses, opciones, true, tituloDisponible(opciones));
  est.fase = 'mensaje';
  const press = suave(clamp01(m / MENSAJE_MOVIL.pulsoFin))
    * (1 - suave(clamp01((m - MENSAJE_MOVIL.sueltaIni) / (MENSAJE_MOVIL.sueltaFin - MENSAJE_MOVIL.sueltaIni))));
  const b = est.piezas.boton;
  b.y += 0.5 * press;
  b.s *= 1 - 0.04 * press;
  b.tenue = press;
  est.planos.placa.y += dipEnMovil(m);

  const tarjetas = [['tarjeta-montana', 0], ['tarjeta-lago', 1]];
  const retencionTope = LEVANTAR_DUR_MOVIL + MENSAJE_MOVIL.tarjetasPausa;
  for (const [p, i] of tarjetas) {
    const inicio = MENSAJE_MOVIL.tarjetasIni + i * MENSAJE_MOVIL.tarjetasPaso;
    const lev = p === 'tarjeta-lago'
      ? curvaLevante(m, inicio, poses, p, true, MENSAJE_MOVIL.lagoCaidaIni, true)
      : curvaLevante(m, inicio, poses, p, true, inicio + retencionTope, true);
    asignarPieza(est.piezas[p], lev);
  }

  const d = deltaTarjeta(opciones);
  const card = est.mensaje;
  if (m < MENSAJE_MOVIL.tarjetaEntraIni) {
    card.o = 0; card.x = d.x; card.y = d.y; card.s = 0.9;
  } else if (m < MENSAJE_MOVIL.tarjetaEntraFin) {
    const e = suave((m - MENSAJE_MOVIL.tarjetaEntraIni) / MENSAJE_MOVIL.tarjetaEntraDur);
    card.o = suave(clamp01((m - MENSAJE_MOVIL.tarjetaEntraIni) / MENSAJE_MOVIL.tarjetaOpFade));
    card.x = d.x * (1 - e);
    card.y = d.y * (1 - e);
    card.s = 0.9 + 0.1 * e;
  } else if (m < MENSAJE_MOVIL.tarjetaSaleIni) {
    card.o = 1; card.x = 0; card.y = 0; card.s = 1;
  } else if (m < MENSAJE_MOVIL.tarjetaSaleFin) {
    const e = suave((m - MENSAJE_MOVIL.tarjetaSaleIni) / MENSAJE_MOVIL.tarjetaSaleDur);
    card.o = 1 - e;
    card.x = d.x * 0.25 * e;
    card.y = d.y * 0.25 * e;
    card.s = 1 - 0.04 * e;
  } else {
    card.o = 0; card.x = d.x * 0.25; card.y = d.y * 0.25; card.s = 0.96;
  }
  return est;
}

// ---------- Mensaje: «Ver destinos» → tarjetas → consulta por el Lago ----------

function estadoMensaje(m, poses, opciones) {
  if (opciones && opciones.movil) return estadoMensajeMovil(m, poses, opciones);
  const est = armarBase(poses, opciones, true, tituloDisponible(opciones));
  est.fase = 'mensaje';

  // Pulsación del botón (misma pose M3 y mismos tiempos que antes).
  const press = EASE_OUT(clamp01(m / MENSAJE.pulsoFin))
    * (1 - EASE_OUT(clamp01((m - MENSAJE.sueltaIni) / (MENSAJE.sueltaFin - MENSAJE.sueltaIni))));
  const b = est.piezas.boton;
  b.y += 0.5 * press;
  b.s *= 1 - 0.04 * press;
  b.tenue = press;
  est.planos.placa.y += dipEn(m);

  // Recorrido de tarjetas (escritorio y celular): Montaña, Lago y Bosque
  // suben y se asientan una por una con el levante de piezas aprobado, pero
  // con más aire en este recorrido: paso 650 ms y pausa arriba 220 ms (subida
  // 300 y muelle 380 sin cambios). La pausa general de 120 ms del levante de
  // La capa frontal no se toca. Después Lago —ya asentada— vuelve a subir y se
  // queda arriba hasta que sale el mensaje.
  const tarjetas = [['tarjeta-montana', 0], ['tarjeta-lago', 1]];
  const retencionTope = LEVANTAR_DUR + MENSAJE.tarjetasPausa; // 300 + 220
  for (const [p, i] of tarjetas) {
    const inicio = MENSAJE.tarjetasIni + i * MENSAJE.tarjetasPaso;
    const lev = p === 'tarjeta-lago'
      ? curvaLevante(m, inicio, poses, p, true, MENSAJE.lagoCaidaIni)
      : curvaLevante(m, inicio, poses, p, true, inicio + retencionTope);
    asignarPieza(est.piezas[p], lev);
  }

  // Tarjeta de mensaje: mismo movimiento que antes (translate + escala desde
  // .9 + opacidad) desde el origen medido (centro de la tarjeta Lago levantada).
  const d = deltaTarjeta(opciones);
  const card = est.mensaje;
  if (m < MENSAJE.tarjetaEntraIni) {
    card.o = 0; card.x = d.x; card.y = d.y; card.s = 0.9;
  } else if (m < MENSAJE.tarjetaEntraFin) {
    const e = EASE_OUT((m - MENSAJE.tarjetaEntraIni) / (MENSAJE.tarjetaEntraFin - MENSAJE.tarjetaEntraIni));
    card.o = EASE_OUT(clamp01((m - MENSAJE.tarjetaEntraIni) / 260));
    card.x = d.x * (1 - e);
    card.y = d.y * (1 - e);
    card.s = 0.9 + 0.1 * e;
  } else if (m < MENSAJE.tarjetaSaleIni) {
    card.o = 1; card.x = 0; card.y = 0; card.s = 1;
  } else if (m < MENSAJE.tarjetaSaleFin) {
    const e = EASE_OUT((m - MENSAJE.tarjetaSaleIni) / (MENSAJE.tarjetaSaleFin - MENSAJE.tarjetaSaleIni));
    card.o = 1 - e;
    card.x = d.x * 0.25 * e;
    card.y = d.y * 0.25 * e;
    card.s = 1 - 0.04 * e;
  } else {
    card.o = 0; card.x = d.x * 0.25; card.y = d.y * 0.25; card.s = 0.96;
  }
  return est;
}

// ---------- Vuelta de foto original móvil ----------
function estadoRetornoFotoMovil(r, poses, opciones) {
  const d = deltaTarjeta(opciones);
  const est = armarBase(poses, opciones, true, tituloDisponible(opciones));
  est.fase = 'retorno-foto';
  est.mensaje = { o: 0, x: d.x * 0.25, y: d.y * 0.25, s: 0.96 };
  const m = r - RETORNO_FOTO_MOVIL.respiro;
  const tRet = estadoTituloRetornoEn(m, opciones);
  est.tituloNuevo = tRet.tituloNuevo;
  est.titulo = tRet.titulo;
  if (!fotoDisponible(opciones)) {
    est.fotoNueva = false;
    return est;
  }
  if (m <= 0) return est;
  if (m >= RETORNO_FOTO_MOVIL.finMovimiento) {
    const fin = estadoFinal(poses, opciones);
    fin.fase = 'retorno-foto';
    return fin;
  }
  const q = est.piezas.foto;
  const m2 = poses.fotoSuelta || { x: 22, y: -11, s: 0.85, r: 3 };

  // Nueva foto que se va (mismos tramos suaves que la saliente del cambio).
  const cruceInicio = RETORNO_FOTO_MOVIL.cruceInicio;
  const topNueva = suave(clamp01(m / cruceInicio));
  const casaNueva = m <= cruceInicio ? 1 : 1 - suave(clamp01((m - cruceInicio) / cruceInicio));
  const eLev = suave(clamp01(m / RETORNO_FOTO_MOVIL.levanta));
  const yLev = -4.2 * eLev;
  const eViaje = m <= RETORNO_FOTO_MOVIL.viajaIni
    ? 0
    : suave(clamp01((m - RETORNO_FOTO_MOVIL.viajaIni) / RETORNO_FOTO_MOVIL.viajaDur));
  const uSal = m <= RETORNO_FOTO_MOVIL.saleIni
    ? 0
    : suave(clamp01((m - RETORNO_FOTO_MOVIL.saleIni) / RETORNO_FOTO_MOVIL.saleDur));
  let nx = m2.x * eViaje;
  let ny = yLev + (m2.y - yLev) * eViaje;
  let ns = 1 + (m2.s - 1) * eViaje;
  let nr = m2.r * eViaje;
  if (m > RETORNO_FOTO_MOVIL.saleIni) {
    nx = m2.x + 2 * uSal;
    ny = m2.y - 2 * uSal;
    ns = m2.s * (1 - 0.08 * uSal);
    nr = m2.r + 1.5 * uSal;
  }
  q.nueva = clamp01(casaNueva);
  q.nuevaSuelta = clamp01(topNueva * (1 - uSal));
  q.sombraNueva = q.nuevaSuelta;
  q.sombraNuevaEscala = 1;
  q.nx = nx; q.ny = ny; q.ns = ns; q.nr = nr;
  q.casa = 0; q.suelta = 0; q.sombra = 0; q.sombraEscala = 1;
  q.sx = 0; q.sy = -9; q.ss = 1; q.sr = 0;

  // Original que entra (aproximación sin pausa, caída y rebote suaves).
  const rOrig = m - RETORNO_FOTO_MOVIL.apareceIni;
  if (rOrig > 0) {
    const eAp = suave(clamp01(rOrig / RETORNO_FOTO_MOVIL.apareceDur));
    const contactoLocal = contactoCaidaMovil(RETORNO_FOTO_MOVIL.caidaDur, CAIDA_MOVIL.fraccionCaida);
    let sy;
    if (rOrig <= RETORNO_FOTO_MOVIL.acercaDur) {
      sy = hermiteCubic(rOrig, RETORNO_FOTO_MOVIL.acercaDur, -9, -HOVER_LIFT, 0, VELOCIDAD_HOVER_FOTO_MOVIL);
    } else {
      sy = caidaMovilY(HOVER_LIFT, RETORNO_FOTO_MOVIL.caidaDur, rOrig - RETORNO_FOTO_MOVIL.acercaDur, VELOCIDAD_HOVER_FOTO_MOVIL, CAIDA_MOVIL);
    }
    q.sx = 0; q.sy = sy; q.ss = 1; q.sr = 0;
    const relC = rOrig - (RETORNO_FOTO_MOVIL.acercaDur + contactoLocal);
    if (relC < 0) {
      q.casa = 0; q.suelta = eAp;
      const cae = clamp01((rOrig - RETORNO_FOTO_MOVIL.acercaDur) / contactoLocal);
      q.sombra = eAp * (1 - suave(cae));
      q.sombraEscala = 1 - 0.12 * suave(cae);
    } else {
      const cruce = RETORNO_FOTO_MOVIL.cruceCorte;
      q.casa = suave(clamp01(relC / cruce));
      q.suelta = relC >= cruce ? 1 - suave(clamp01((relC - cruce) / cruce)) : 1;
      q.sombra = 0;
      q.sombraEscala = 1;
    }
  }
  est.fotoNueva = !(m >= RETORNO_FOTO_MOVIL.contacto - 1e-6);
  est.planos.placa.y += dipEnMovil(m - RETORNO_FOTO_MOVIL.contacto);
  return est;
}

// ---------- Vuelta de la foto original (después del mensaje) ----------
// Tras el respiro de 500 ms: la nueva se levanta recta, deriva a la pose suelta
// y sale (funde y achica) mientras la original aparece, se acerca, cae con el
// mismo muelle y aterriza con el mismo hundimiento de placa. Sin chip, guía ni
// contorno. La foto vigente pasa a original en el contacto de vuelta.
function estadoRetornoFoto(r, poses, opciones) {
  if (opciones && opciones.movil) return estadoRetornoFotoMovil(r, poses, opciones);
  const d = deltaTarjeta(opciones);
  const est = armarBase(poses, opciones, true, tituloDisponible(opciones));
  est.fase = 'retorno-foto';
  est.mensaje = { o: 0, x: d.x * 0.25, y: d.y * 0.25, s: 0.96 };
  const m = r - TIEMPOS.respiroFoto;
  const tRet = estadoTituloRetornoEn(m, opciones);
  est.tituloNuevo = tRet.tituloNuevo;
  est.titulo = tRet.titulo;
  if (!fotoDisponible(opciones)) {
    est.fotoNueva = false;
    return est;
  }
  if (m <= 0) return est;
  if (m >= VUELTA_DURACION) {
    const fin = estadoFinal(poses, opciones);
    fin.fase = 'retorno-foto';
    return fin;
  }

  const q = est.piezas.foto;
  const m2 = poses.fotoSuelta || { x: 22, y: -11, s: 0.85, r: 3 };
  const enContactoOriginal = m >= VUELTA_CONTACTO - 1e-6;
  est.fotoNueva = !enContactoOriginal;

  // Nueva foto (hace de "vieja"): se levanta recta, deriva a M2 y sale.
  // El corte de casa (nueva, abajo) queda opaco hasta que el suelto
  // (nuevaSuelta, arriba) está completo; recién ahí se apaga, sin hueco.
  const eLev = EASE_OUT(clamp01(m / VUELTA.levanta));
  const yLev = -4.2 * eLev;
  const eRampaNueva = suave(clamp01(m / 120));
  q.nueva = m <= 120 ? 1 : 1 - suave(clamp01((m - 120) / 120));
  const finDeriva = VUELTA.levanta + VUELTA.viajeDur; // 640
  if (m <= finDeriva) {
    const eViaje = m <= VUELTA.levanta ? 0 : EASE_IN_OUT(clamp01((m - VUELTA.levanta) / VUELTA.viajeDur));
    q.nx = m2.x * eViaje;
    q.ny = yLev + (m2.y - yLev) * eViaje;
    q.ns = 1 + (m2.s - 1) * eViaje;
    q.nr = m2.r * eViaje;
    q.nuevaSuelta = eRampaNueva;
    q.sombraNueva = eRampaNueva;
    q.sombraNuevaEscala = 1;
  } else {
    const u = EASE_OUT(clamp01((m - finDeriva) / VUELTA.saleDur));
    q.nuevaSuelta = 1 - u;
    q.sombraNueva = 1 - u;
    q.sombraNuevaEscala = 1;
    q.nx = m2.x + 2 * u;
    q.ny = m2.y - 2 * u;
    q.ns = m2.s * (1 - 0.08 * u);
    q.nr = m2.r + 1.5 * u;
  }

  // Original (hace de "nueva"): aparece con su corte suelto, se acerca,
  // cae con el muelle y cruza a su corte de casa en el contacto.
  const relOrig = m - VUELTA.apareceIni;
  if (relOrig <= 0) {
    q.casa = 0; q.suelta = 0; q.sombra = 0; q.sombraEscala = 1;
    q.sx = 0; q.sy = -9; q.ss = 1; q.sr = 0;
  } else {
    const eAparece = EASE_OUT(clamp01(relOrig / VUELTA.apareceDur));
    if (relOrig < VUELTA.acercaDur) {
      const e = EASE_OUT(relOrig / VUELTA.acercaDur);
      q.sx = 0; q.sy = -9 + (-HOVER_LIFT + 9) * e; q.ss = 1; q.sr = 0;
      q.casa = 0; q.suelta = eAparece;
      q.sombra = eAparece; q.sombraEscala = 1;
    } else if (relOrig < VUELTA.acercaDur + VUELTA.caidaDur) {
      const relC = relOrig - VUELTA.acercaDur;
      const pd = relC / VUELTA.caidaDur;
      const contactoLocal = MUELLE.pContacto * VUELTA.caidaDur;
      q.sx = 0; q.sy = caidaY(HOVER_LIFT, pd); q.ss = 1; q.sr = 0;
      if (relC < contactoLocal) {
        const cae = clamp01(relC / contactoLocal);
        q.casa = 0; q.suelta = eAparece;
        q.sombra = eAparece * (1 - suave(cae));
        q.sombraEscala = 1 - 0.12 * suave(cae);
      } else {
        q.casa = suave(clamp01((relC - contactoLocal) / 80));
        q.suelta = relC >= contactoLocal + 80
          ? 1 - suave(clamp01((relC - contactoLocal - 80) / 80))
          : 1;
        q.sombra = 0;
        q.sombraEscala = 1;
      }
    } else {
      q.sx = 0; q.sy = 0; q.ss = 1; q.sr = 0;
      q.casa = 1; q.suelta = 0; q.sombra = 0; q.sombraEscala = 1;
    }
  }

  est.planos.placa.y += dipEn(m - VUELTA_CONTACTO);
  return est;
}

// ---------- Estado puro en el tiempo t (ms) de la pasada única ----------

export function estadoEn(t, poses, opciones = {}) {
  const tp = tiemposDe(opciones);
  const tiempo = Number(t);
  if (!Number.isFinite(tiempo) || tiempo >= tp.finCiclo) return estadoFinal(poses, opciones);
  if (tiempo <= 0) return estadoEntrada(0, poses, opciones);
  if (tiempo < tp.armado) return estadoEntrada(tiempo, poses, opciones);
  if (tiempo < tp.titulo) return estadoArmado(tiempo - tp.armado, poses, opciones);
  if (tiempo < tp.cambio) return estadoTituloEdicion(tiempo - tp.titulo, poses, opciones);
  if (tiempo < tp.mensaje) return estadoCambio(tiempo - tp.cambio, poses, opciones);
  if (tiempo < tp.retornoFoto) return estadoMensaje(tiempo - tp.mensaje, poses, opciones);
  return estadoRetornoFoto(tiempo - tp.retornoFoto, poses, opciones);
}

// Nombre seleccionado por estado: el de la capa al frente, con la elección
// manual explícita en el instante en que se elige. Antes de que aparezca la
// caja de la capa frontal en la entrada no hay ninguna seleccionada. Fallback:
// diseno.
export function capaSeleccionadaDeEstado(estado) {
  if (!estado) return 'diseno';
  if (estado.fase === 'entrada') {
    const visibleDiseno = estado.nombres && estado.nombres.cajas
      ? Number(estado.nombres.cajas.diseno) || 0
      : (estado.capas && estado.capas.diseno ? Number(estado.capas.diseno.o) || 0 : 1);
    if (!(visibleDiseno > 0)) return null;
  }
  if (CAPAS.includes(estado.capa)) return estado.capa;
  if (estado.nombres && Array.isArray(estado.nombres.orden)) {
    const capaNom = estado.nombres.orden[0];
    if (CAPAS.includes(capaNom)) return capaNom;
  }
  if (Array.isArray(estado.orden)) {
    const capaOrden = PLANO_A_CAPA[estado.orden[0]];
    if (CAPAS.includes(capaOrden)) return capaOrden;
  }
  return 'diseno';
}

// ---------- Pila de capas (misma cuenta que stackPose de view.js) ----------

export function stackPose(original, from, to, progress, selected) {
  const separation = Math.sin(Math.PI * progress) ** 2;
  const arrive = progress * progress * (3 - 2 * progress);
  return {
    x: (selected ? 1 : -1) * EXTRACTION_X * separation,
    y: (from + (to - from) * arrive - original) * SLOT_STEP
      + EXTRACTION_Y * separation * (selected ? -1 : 0.5),
    scale: 1 - (1 - CLEARANCE_SCALE) * separation,
  };
}

// ---------- Selección de capa ----------

export function estadoObjetivoCapa(poses, destino, opciones = {}) {
  const fotoNueva = Boolean(opciones && opciones.fotoNueva);
  const tituloNuevoActual = Boolean(opciones && opciones.tituloNuevo);
  const est = armarBase(poses, opciones, fotoNueva, tituloNuevoActual);
  const plano = CAPA_A_PLANO[destino] || 'placa';
  const orden = [plano, ...ORDEN_BASE.filter((p) => p !== plano)];
  est.fase = 'capa';
  est.reposo = true;
  est.pila = true;
  est.capa = destino;
  est.orden = orden;
  est.z = zDeOrden(orden);
  est.original = 0;
  est.comp = 1;
  for (const p of PLANOS) {
    const q = est.planos[p];
    q.x = 0;
    q.y = (orden.indexOf(p) - INDICE_ORIGINAL[p]) * SLOT_STEP;
    q.s = 1;
    q.o = 1;
  }
  est.quieto = true;
  if (est.nombres) {
    est.nombres.orden = orden.map((p) => PLANO_A_CAPA[p]);
    for (const c of CAPAS) {
      est.nombres.cajas[c] = 1;
      est.nombres.guias[c] = 1;
    }
  }
  return est;
}

function mismoValor(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return cerca(a, b);
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) if (!mismoValor(a[i], b[i])) return false;
    return true;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (const k of ka) if (!mismoValor(a[k], b[k])) return false;
    return true;
  }
  return a === b;
}

function igualEstadoNumerico(a, b) {
  for (const p of PLANOS) {
    const x = a.planos[p];
    const y = b.planos[p];
    if (!cerca(x.x, y.x) || !cerca(x.y, y.y) || !cerca(x.s, y.s) || !cerca(x.o, y.o)) return false;
  }
  if (!cerca(a.original, b.original) || !cerca(a.comp, b.comp)) return false;
  for (const p of PIEZAS) {
    const x = a.piezas[p];
    const y = b.piezas[p];
    for (const k of CAMPOS_PIEZA) if (!cerca(x[k], y[k])) return false;
  }
  if (!cerca(a.quad, b.quad)) return false;
  if (!cerca(a.chip.o, b.chip.o) || !cerca(a.chip.s, b.chip.s)) return false;
  if (!cerca(a.mensaje.o, b.mensaje.o) || !cerca(a.mensaje.x, b.mensaje.x)
    || !cerca(a.mensaje.y, b.mensaje.y) || !cerca(a.mensaje.s, b.mensaje.s)) return false;
  if (!mismoValor(a.gestos, b.gestos)) return false;
  return true;
}

function opcionesFoto(inicio, opciones) {
  return {
    ...opciones,
    fotoNueva: inicio && inicio.fotoNueva === true,
    tituloNuevo: Boolean(inicio && inicio.tituloNuevo === true),
  };
}

function planosDesviados(inicio, objetivo) {
  for (const p of PLANOS) {
    const a = inicio.planos[p];
    const b = objetivo.planos[p];
    if (!cerca(a.x, b.x) || !cerca(a.y, b.y) || !cerca(a.s, b.s) || !cerca(a.o, b.o)) return true;
  }
  return false;
}

// Momento (relativo a la elección) en que empieza el gesto de la capa elegida:
// justo al asentarse el plano al frente (o tras la preparación si ya estaba).
export function tInicioGesto(inicio, poses, destino, opciones = {}) {
  const o = opcionesFoto(inicio, opciones);
  const objetivo = estadoObjetivoCapa(poses, destino, o);
  const cambiaOrden = inicio.orden.join('|') !== objetivo.orden.join('|');
  const retrasoPila = inicio.original > 0.001 ? CRUCE_PILA : 0;
  if (destino === 'diseno') return retrasoPila + (cambiaOrden ? 450 : 0);
  if (cambiaOrden) return retrasoPila + stackDuracionDe(o);
  const prepBase = Math.max(PREP_GESTO, planosDesviados(inicio, objetivo) ? PLANOS_RESOLVER : 0);
  return retrasoPila + prepBase;
}

// Duración total del gesto de una capa (desde su inicio hasta el fin del
// movimiento; el cruce de vuelta al original está incluido en el gesto).
export function duracionGesto(destino, opciones = {}) {
  const movil = Boolean(opciones.movil);
  if (destino === 'diseno') {
    let maxIdx = 0;
    for (const p of PIEZAS) {
      const i = indiceLevante(p, movil);
      if (i !== null && i > maxIdx) maxIdx = i;
    }
    if (movil) return maxIdx * LEVANTAR_PASO + LEVANTAR_DUR_MOVIL + LEVANTAR_PAUSA + LEVANTAR_CAIDA_MOVIL;
    return maxIdx * LEVANTAR_PASO + LEVANTAR_DUR + LEVANTAR_PAUSA + LEVANTAR_CAIDA;
  }
  if (destino === 'contenido') return movil ? GES_CONTENIDO_MOVIL.dur : GES_CONTENIDO.dur;
  return movil ? GES_ESTRUCTURA_MOVIL.dur : GES_ESTRUCTURA.dur;
}

export function duracionCapa(inicio, poses, destino, opciones = {}) {
  const o = opcionesFoto(inicio, opciones);
  const objetivo = estadoObjetivoCapa(poses, destino, o);
  const cambiaOrden = inicio.orden.join('|') !== objetivo.orden.join('|');
  const retrasoPila = inicio.original > 0.001 ? CRUCE_PILA : 0;
  const planesMueven = planosDesviados(inicio, objetivo);
  const stackDur = stackDuracionDe(o);
  const finPilaAbs = cambiaOrden ? retrasoPila + stackDur : (planesMueven ? PLANOS_RESOLVER : 0);
  const pilaFin = retrasoPila + (cambiaOrden ? stackDur : 0);
  const hayGesto = destino === 'diseno' ? true : (o.gestoDisponible !== false);
  if (!hayGesto) {
    if (!cambiaOrden && !planesMueven && igualEstadoNumerico(inicio, objetivo)) return 0;
    return Math.max(finPilaAbs, OTROS_DURACION, SALIDA_DURACION, CRUCE_PILA);
  }
  // La selección termina cuando termina el gesto: ya no hay espera de chip.
  const tGestoIni = tInicioGesto(inicio, poses, destino, o);
  const durG = duracionGesto(destino, o);
  const gestoEnd = tGestoIni + durG;
  return Math.max(gestoEnd, OTROS_DURACION, SALIDA_DURACION, CRUCE_PILA, pilaFin);
}

// Levante móvil: subida 390 ms ease-in-out, pausa, caída 494 ms con rebote
// suave y velocidad final cero. Cruces de corte por capas (cobertura 1).
function curvaLevanteMovil(t, inicio, poses, p, fotoNueva, caidaInicio) {
  const h = piezaHomeFoto(poses, p, fotoNueva);
  const res = {
    x: h.x, y: h.y, s: h.s, r: h.r, o: 1,
    casa: h.casa, suelta: 0, nueva: h.nueva, nuevaSuelta: 0,
    sombra: 0, sombraNueva: 0, sombraEscala: 1, sombraNuevaEscala: 1, tenue: 0,
    sx: 0, sy: 0, ss: 1, sr: 0,
    nx: 0, ny: 0, ns: 1, nr: 0,
  };
  const rel = t - inicio;
  if (rel <= 0) return res;
  const esFoto = p === 'foto';
  const tieneSuelta = SUELTAS.has(p);
  const inicioCaida = caidaInicio === undefined ? inicio + LEVANTAR_DUR_MOVIL + LEVANTAR_PAUSA : caidaInicio;
  const cruce = 90;
  if (rel < LEVANTAR_DUR_MOVIL) {
    const e = suave(rel / LEVANTAR_DUR_MOVIL);
    res.y = h.y - LEVANTAR * e;
    res.sombra = suave(clamp01(rel / (180 * 1.3)));
    const cruceIni = 160;
    if (esFoto) {
      if (fotoNueva) {
        res.casa = 0; res.suelta = 0; res.sombra = 0;
        res.nuevaSuelta = suave(clamp01(rel / cruceIni));
        res.nueva = rel <= cruceIni ? 1 : 1 - suave(clamp01((rel - cruceIni) / cruceIni));
        res.sombraNueva = suave(clamp01(rel / (180 * 1.3)));
        res.sombraNuevaEscala = 1;
      } else {
        res.suelta = suave(clamp01(rel / cruceIni));
        res.casa = rel <= cruceIni ? 1 : 1 - suave(clamp01((rel - cruceIni) / cruceIni));
        res.nueva = 0; res.nuevaSuelta = 0;
        res.sombraNueva = 0; res.sombraNuevaEscala = 1;
      }
    } else if (tieneSuelta) {
      res.suelta = suave(clamp01(rel / cruceIni));
      res.casa = rel <= cruceIni ? 1 : 1 - suave(clamp01((rel - cruceIni) / cruceIni));
    } else {
      res.casa = 1; res.suelta = 0;
    }
    return res;
  }
  if (t < inicioCaida) {
    res.y = h.y - LEVANTAR;
    res.sombra = 1;
    if (esFoto) {
      if (fotoNueva) {
        res.casa = 0; res.suelta = 0; res.sombra = 0;
        res.nueva = 0; res.nuevaSuelta = 1;
        res.sombraNueva = 1; res.sombraNuevaEscala = 1;
      } else {
        res.casa = 0; res.suelta = 1; res.nueva = 0; res.nuevaSuelta = 0;
        res.sombraNueva = 0; res.sombraNuevaEscala = 1;
      }
    } else if (tieneSuelta) {
      res.casa = 0; res.suelta = 1;
    } else {
      res.casa = 1; res.suelta = 0;
    }
    return res;
  }
  const relCaida = t - inicioCaida;
  if (relCaida < LEVANTAR_CAIDA_MOVIL) {
    const contacto = contactoCaidaMovil(LEVANTAR_CAIDA_MOVIL, CAIDA_PIEZA_MOVIL.fraccionCaida);
    res.y = h.y + caidaMovilY(LEVANTAR, LEVANTAR_CAIDA_MOVIL, relCaida, 0, CAIDA_PIEZA_MOVIL);
    const cae = clamp01(relCaida / contacto);
    res.sombra = 1 - suave(cae);
    res.sombraEscala = 1 - 0.12 * suave(cae);
    if (esFoto && fotoNueva) {
      res.casa = 0; res.suelta = 0; res.sombra = 0;
      res.nueva = relCaida < contacto ? 0 : suave(clamp01((relCaida - contacto) / cruce));
      res.nuevaSuelta = relCaida < contacto
        ? 1
        : (relCaida >= contacto + cruce ? 1 - suave(clamp01((relCaida - contacto - cruce) / cruce)) : 1);
      res.sombraNueva = 1 - suave(cae);
      res.sombraNuevaEscala = 1 - 0.12 * suave(cae);
      return res;
    }
    if (esFoto) {
      res.nueva = 0; res.nuevaSuelta = 0; res.sombraNueva = 0; res.sombraNuevaEscala = 1;
    }
    if (relCaida < contacto) {
      if (esFoto || tieneSuelta) { res.casa = 0; res.suelta = 1; } else { res.casa = 1; res.suelta = 0; }
    } else if (esFoto || tieneSuelta) {
      res.casa = suave(clamp01((relCaida - contacto) / cruce));
      res.suelta = relCaida >= contacto + cruce ? 1 - suave(clamp01((relCaida - contacto - cruce) / cruce)) : 1;
    } else {
      res.casa = 1; res.suelta = 0;
    }
    return res;
  }
  return res;
}

// Levante y reasiento de una pieza con el movimiento aprobado:
// levante 300 ms ease-out, pausa 120 ms y caída con muelle 380 ms. `caidaInicio`
// permite sostener la pieza arriba (tarjeta Lago en el mensaje) antes de soltarla.
// `fotoNueva`: la foto vigente es la nueva (se levanta y reasienta la nueva).
function curvaLevante(t, inicio, poses, p, fotoNueva, caidaInicio, movil = false) {
  if (movil) return curvaLevanteMovil(t, inicio, poses, p, fotoNueva, caidaInicio);
  const h = piezaHomeFoto(poses, p, fotoNueva);
  const res = {
    x: h.x, y: h.y, s: h.s, r: h.r, o: 1,
    casa: h.casa, suelta: 0, nueva: h.nueva, nuevaSuelta: 0,
    sombra: 0, sombraNueva: 0, sombraEscala: 1, sombraNuevaEscala: 1, tenue: 0,
    sx: 0, sy: 0, ss: 1, sr: 0,
    nx: 0, ny: 0, ns: 1, nr: 0,
  };
  const rel = t - inicio;
  if (rel <= 0) return res;
  const esFoto = p === 'foto';
  const tieneSuelta = SUELTAS.has(p);
  const inicioCaida = caidaInicio === undefined ? inicio + LEVANTAR_DUR + LEVANTAR_PAUSA : caidaInicio;
  if (rel < LEVANTAR_DUR) {
    const e = EASE_OUT(rel / LEVANTAR_DUR);
    res.y = h.y - LEVANTAR * e;
    res.sombra = EASE_OUT(clamp01(rel / 180));
    if (esFoto) {
      if (fotoNueva) {
        // La foto nueva flota con su corte suelto y su sombra propia. El corte
        // de casa (abajo) queda opaco hasta que el suelto (arriba) está
        // completo; recién ahí se apaga, sin hueco de cobertura.
        res.casa = 0; res.suelta = 0; res.sombra = 0;
        res.nuevaSuelta = suave(clamp01(rel / 160));
        res.nueva = rel <= 160 ? 1 : 1 - suave(clamp01((rel - 160) / 120));
        res.sombraNueva = EASE_OUT(clamp01(rel / 180));
        res.sombraNuevaEscala = 1;
      } else {
        res.suelta = suave(clamp01(rel / 120));
        res.casa = rel <= 120 ? 1 : 1 - suave(clamp01((rel - 120) / 120));
        res.nueva = 0; res.nuevaSuelta = 0;
        res.sombraNueva = 0; res.sombraNuevaEscala = 1;
      }
    } else if (tieneSuelta) {
      res.suelta = suave(clamp01(rel / 160));
      res.casa = rel <= 160 ? 1 : 1 - suave(clamp01((rel - 160) / 120));
    } else {
      res.casa = 1;
      res.suelta = 0;
    }
    return res;
  }
  if (t < inicioCaida) {
    res.y = h.y - LEVANTAR;
    res.sombra = 1;
    if (esFoto) {
      if (fotoNueva) {
        res.casa = 0; res.suelta = 0; res.sombra = 0;
        res.nueva = 0; res.nuevaSuelta = 1;
        res.sombraNueva = 1; res.sombraNuevaEscala = 1;
      } else {
        res.casa = 0; res.suelta = 1; res.nueva = 0; res.nuevaSuelta = 0;
        res.sombraNueva = 0; res.sombraNuevaEscala = 1;
      }
    } else if (tieneSuelta) {
      res.casa = 0; res.suelta = 1;
    } else {
      res.casa = 1; res.suelta = 0;
    }
    return res;
  }
  const relCaida = t - inicioCaida;
  if (relCaida < LEVANTAR_CAIDA) {
    const pd = relCaida / LEVANTAR_CAIDA;
    const contacto = MUELLE.pContacto * LEVANTAR_CAIDA;
    res.y = h.y - LEVANTAR * fMuelle(pd);
    const cae = clamp01(relCaida / contacto);
    res.sombra = 1 - suave(cae);
    res.sombraEscala = 1 - 0.12 * suave(cae);
    if (esFoto && fotoNueva) {
      // Sombra propia de la nueva; cruce suelta→casa en el contacto.
      res.casa = 0; res.suelta = 0; res.sombra = 0;
      res.sombraNueva = 1 - suave(cae);
      res.sombraNuevaEscala = relCaida >= contacto ? 1 : 1 - 0.12 * suave(cae);
      if (relCaida < contacto) {
        res.nueva = 0; res.nuevaSuelta = 1;
      } else {
        res.nueva = suave(clamp01((relCaida - contacto) / 80));
        res.nuevaSuelta = 1;
        if (relCaida >= contacto + 80) res.nuevaSuelta = 1 - suave(clamp01((relCaida - contacto - 80) / 80));
      }
      return res;
    }
    if (esFoto) {
      res.nueva = 0; res.nuevaSuelta = 0; res.sombraNueva = 0; res.sombraNuevaEscala = 1;
    }
    if (relCaida < contacto) {
      if (esFoto) {
        res.casa = 0; res.suelta = 1;
      } else if (tieneSuelta) {
        res.casa = 0; res.suelta = 1;
      } else {
        res.casa = 1; res.suelta = 0;
      }
    } else if (esFoto || tieneSuelta) {
      res.casa = suave(clamp01((relCaida - contacto) / 80));
      res.suelta = 1;
      if (relCaida >= contacto + 80) res.suelta = 1 - suave(clamp01((relCaida - contacto - 80) / 80));
      if (esFoto) res.nueva = 0;
    } else {
      res.casa = 1;
      res.suelta = 0;
    }
    return res;
  }
  return res;
}

// Estado puro de la transición de selección. `inicio` es una instantánea
// completa (del ciclo o de otra transición): se puede interrumpir en cualquier
// instante sin saltos porque el desvío muestreado se corrige y decae. La foto
// vigente (original antes del contacto, nueva desde el contacto) no retrocede.
export function estadoCapa(ms, inicio, poses, destino, opciones = {}) {
  const movil = Boolean(opciones.movil);
  const fotoNueva = inicio && inicio.fotoNueva === true;
  const tituloNuevoActual = Boolean(inicio && inicio.tituloNuevo === true);
  const o = { ...opciones, fotoNueva, tituloNuevo: tituloNuevoActual };
  const duracion = duracionCapa(inicio, poses, destino, o);
  const objetivo = estadoObjetivoCapa(poses, destino, o);
  const tiempo = Math.max(0, Number(ms) || 0);
  if (tiempo >= duracion) return { ...objetivo, reposo: true, quieto: true };

  const stackDur = stackDuracionDe(o);
  const cambiaOrden = inicio.orden.join('|') !== objetivo.orden.join('|');
  const retrasoPila = inicio.original > 0.001 ? CRUCE_PILA : 0;
  const pPila = cambiaOrden ? clamp01((tiempo - retrasoPila) / stackDur) : 1;
  const ordenActual = cambiaOrden ? (pPila >= 0.5 ? objetivo.orden : inicio.orden) : objetivo.orden;
  const planesMueven = planosDesviados(inicio, objetivo);

  const est = armarBase(poses, o, fotoNueva, tituloNuevoActual);
  est.fase = 'capa';
  est.reposo = false;
  est.pila = true;
  est.capa = destino;
  est.orden = ordenActual;
  est.z = zDeOrden(ordenActual);

  // La composición (abajo) queda siempre opaca; sólo se desvanece el arte
  // original (arriba) si venía visible, así nunca se suman dos translucideces.
  const kCruce = EASE_OUT(clamp01(tiempo / CRUCE_PILA));
  est.comp = 1;
  est.original = inicio.original > 0 ? clamp01(inicio.original * (1 - kCruce)) : 0;
  const easeM = easeTransicion(movil);
  const kCapas = easeM(clamp01(tiempo / PLANOS_OP_DURACION));
  const capasInicio = inicio.capas || capasBase();
  const tFinPila = cambiaOrden ? retrasoPila + stackDur : (planesMueven ? PLANOS_RESOLVER : 0);
  for (const c of CAPAS) {
    const from = capasInicio[c] || { o: 1, guia: 1 };
    // Escritorio: la línea nunca se retrae; siempre une caja y plano vivos.
    // Móvil conserva la retracción/crecimiento de sus nombres aprobados.
    let guia = 1;
    if (movil) {
      if (tFinPila > 0) {
        const retrae = 1 - EASE_OUT(clamp01(tiempo / GUIA_RIEL.retraccion));
        const creceIni = tFinPila - GUIA_RIEL.crecimiento;
        if (tiempo <= creceIni) guia = from.guia * retrae;
        else guia = EASE_OUT(clamp01((tiempo - creceIni) / GUIA_RIEL.crecimiento));
      } else {
        guia = lerp(from.guia, 1, kCapas);
      }
    }
    est.capas[c] = { o: lerp(from.o, 1, kCapas), guia: clamp01(guia) };
  }

  const corr = 1 - easeM(clamp01(tiempo / LEVANTAR_ALIVIO));
  for (const plano of PLANOS) {
    const from = inicio.planos[plano];
    const target = objetivo.planos[plano];
    const q = est.planos[plano];
    if (cambiaOrden) {
      const fromSlot = inicio.orden.indexOf(plano);
      const toSlot = objetivo.orden.indexOf(plano);
      const esSel = plano === CAPA_A_PLANO[destino];
      const orig = INDICE_ORIGINAL[plano];
      const enPila = stackPose(orig, fromSlot, toSlot, pPila, esSel);
      const base0 = stackPose(orig, fromSlot, toSlot, 0, esSel);
      q.x = enPila.x + (from.x - base0.x) * corr;
      q.y = enPila.y + (from.y - base0.y) * corr;
      q.s = enPila.scale + (from.s - base0.scale) * corr;
    } else {
      const kPl = easeM(clamp01(tiempo / PLANOS_RESOLVER));
      q.x = lerp(from.x, target.x, kPl);
      q.y = lerp(from.y, target.y, kPl);
      q.s = lerp(from.s, target.s, kPl);
    }
    q.o = from.o + (1 - from.o) * EASE_OUT(clamp01(tiempo / PLANOS_OP_DURACION));
  }

  // ---- Gestos de Estructura y Contenido ----
  const gestoAplica = destino === 'diseno' ? true : (o.gestoDisponible !== false);
  const planoDestino = CAPA_A_PLANO[destino];
  const tGestoIni = tInicioGesto(inicio, poses, destino, o);
  const finPilaAbs = cambiaOrden ? retrasoPila + stackDur : (planesMueven ? PLANOS_RESOLVER : 0);
  const durGesto = duracionGesto(destino, o);
  const gestoEnd = tGestoIni + durGesto;
  for (const plano of ['estructura', 'contenido']) {
    const fromG = (inicio.gestos && inicio.gestos[plano]) || gestosBase()[plano];
    if (plano === planoDestino && gestoAplica) {
      // Elegido: la capa de gesto (encima del original) se funde mientras el
      // plano viaja al frente (o en la preparación si ya estaba al frente) y
      // muestra la placa con el gesto en su estado inicial; al terminar, los
      // internos están completos y la capa de gesto se desvanece cuando los
      // píxeles coinciden con el original.
      let prepIni;
      let prepFin;
      if (cambiaOrden) {
        prepIni = retrasoPila;
        prepFin = retrasoPila + stackDur;
      } else {
        const prepBase = Math.max(PREP_GESTO, planesMueven ? PLANOS_RESOLVER : 0);
        prepIni = retrasoPila;
        prepFin = retrasoPila + prepBase;
      }
      const fromOrig = clamp01(fromG.original);
      let origOp;
      if (tiempo <= prepIni) origOp = fromOrig;
      else if (tiempo < prepFin) origOp = fromOrig * (1 - suave((tiempo - prepIni) / (prepFin - prepIni)));
      else origOp = 0;
      const gl = tiempo - prepFin;
      const fundido = plano === 'estructura'
        ? (movil ? GES_ESTRUCTURA_MOVIL.fundido : GES_ESTRUCTURA.fundido)
        : (movil ? GES_CONTENIDO_MOVIL.fundido : GES_CONTENIDO.fundido);
      if (gl > fundido[0]) origOp = suave(clamp01((gl - fundido[0]) / (fundido[1] - fundido[0])));
      est.gestos[plano].original = clamp01(origOp);
      const corrG = fromOrig <= 0.001 ? (1 - easeM(clamp01(tiempo / GES_ALIVIO))) : 0;
      if (plano === 'estructura') {
        const curve = curvaEstructura(gl, movil);
        est.gestos.estructura.progreso = (corrG > 0 ? corregirEstructura(curve, fromG, corrG, movil) : curve).progreso;
      } else {
        const curve = curvaContenido(gl, movil);
        const internos = corrG > 0 ? corregirContenido(curve, fromG, corrG, movil) : curve;
        est.gestos.contenido.piezas = internos.piezas;
        est.gestos.contenido.textos = internos.textos;
        est.gestos.contenido.placaY = internos.placaY;
      }
    } else {
      // No elegido, o elegido sin gesto disponible (imágenes aún no listas):
      // se resuelve rápido al completo y vuelve la imagen original.
      est.gestos[plano] = resolverGestoPlano(plano, fromG, tiempo, movil);
    }
  }
  // ---- Piezas globales (foto, tarjetas, botón, textos de la capa frontal) ----
  const base = retrasoPila + (cambiaOrden ? 450 : 0);
  for (const p of PIEZAS) {
    const from = inicio.piezas[p];
    const h = piezaHomeFoto(poses, p, fotoNueva);
    const q = est.piezas[p];
    const idx = indiceLevante(p, movil);
    const levanta = destino === 'diseno' && idx !== null;
    if (levanta) {
      const lev = curvaLevante(tiempo, base + idx * LEVANTAR_PASO, poses, p, fotoNueva, undefined, movil);
      q.x = h.x + (from.x - h.x) * corr;
      q.y = lev.y + (from.y - h.y) * corr;
      q.s = h.s + (from.s - h.s) * corr;
      q.r = h.r + (from.r - h.r) * corr;
      q.o = clamp01(1 + (from.o - 1) * corr);
      const kCruce = 1 - clamp01(corr);
      [q.casa, q.suelta] = cruzarCortes(from.casa, from.suelta, lev.casa, lev.suelta, kCruce);
      [q.nueva, q.nuevaSuelta] = cruzarCortes(from.nueva, from.nuevaSuelta, lev.nueva, lev.nuevaSuelta, kCruce);
      q.sombra = clamp01(lev.sombra + (from.sombra - h.sombra) * corr);
      q.sombraNueva = clamp01(lev.sombraNueva + (from.sombraNueva - h.sombraNueva) * corr);
      q.sombraEscala = lev.sombraEscala + (from.sombraEscala - h.sombraEscala) * corr;
      q.sombraNuevaEscala = lev.sombraNuevaEscala + (from.sombraNuevaEscala - h.sombraNuevaEscala) * corr;
      q.tenue = clamp01(lev.tenue + (from.tenue - h.tenue) * corr);
      q.sx = h.sx + (from.sx - h.sx) * corr;
      q.sy = h.sy + (from.sy - h.sy) * corr;
      q.ss = h.ss + (from.ss - h.ss) * corr;
      q.sr = h.sr + (from.sr - h.sr) * corr;
      q.nx = h.nx + (from.nx - h.nx) * corr;
      q.ny = h.ny + (from.ny - h.ny) * corr;
      q.ns = h.ns + (from.ns - h.ns) * corr;
      q.nr = h.nr + (from.nr - h.nr) * corr;
    } else {
      const e = easeM(clamp01(tiempo / OTROS_DURACION));
      const ev = easeM(clamp01(tiempo / 260));
      q.x = lerp(from.x, h.x, e);
      q.y = lerp(from.y, h.y, e);
      q.s = lerp(from.s, h.s, e);
      q.r = lerp(from.r, h.r, e);
      q.o = clamp01(lerp(from.o, 1, e));
      [q.casa, q.suelta] = cruzarCortes(from.casa, from.suelta, h.casa, h.suelta, ev);
      [q.nueva, q.nuevaSuelta] = cruzarCortes(from.nueva, from.nuevaSuelta, h.nueva, h.nuevaSuelta, ev);
      q.sombra = clamp01(lerp(from.sombra, h.sombra, ev));
      q.sombraNueva = clamp01(lerp(from.sombraNueva, h.sombraNueva, ev));
      q.sombraEscala = lerp(from.sombraEscala, h.sombraEscala, ev);
      q.sombraNuevaEscala = lerp(from.sombraNuevaEscala, h.sombraNuevaEscala, ev);
      q.tenue = clamp01(lerp(from.tenue, h.tenue, ev));
      q.sx = lerp(from.sx, h.sx, ev);
      q.sy = lerp(from.sy, h.sy, ev);
      q.ss = lerp(from.ss, h.ss, ev);
      q.sr = lerp(from.sr, h.sr, ev);
      q.nx = lerp(from.nx, h.nx, ev);
      q.ny = lerp(from.ny, h.ny, ev);
      q.ns = lerp(from.ns, h.ns, ev);
      q.nr = lerp(from.nr, h.nr, ev);
    }
  }

  // Todo lo que estaba abierto se resuelve: tarjeta y chip salen, contorno se apaga.
  const kSal = easeM(clamp01(tiempo / SALIDA_DURACION));
  const d = deltaTarjeta(o);
  est.quad = inicio.quad * (1 - kSal);
  const etiquetaEraTitulo = Boolean(inicio.chip && inicio.chip.modo === 'titulo');
  est.chip.modo = etiquetaEraTitulo ? 'foto' : ((inicio.chip && inicio.chip.modo) || 'foto');
  est.chip.o = etiquetaEraTitulo ? 0 : inicio.chip.o * (1 - kSal);
  est.chip.s = inicio.chip.s + (inicio.chip.s * 0.96 - inicio.chip.s) * kSal;
  est.mensaje.o = inicio.mensaje.o * (1 - kSal);
  est.mensaje.x = inicio.mensaje.x + d.x * 0.15 * kSal;
  est.mensaje.y = inicio.mensaje.y + d.y * 0.15 * kSal;
  est.mensaje.s = inicio.mensaje.s + (inicio.mensaje.s * 0.96 - inicio.mensaje.s) * kSal;

  if (est.nombres) {
    actualizarNombresMovil(est, inicio, objetivo, tiempo, cambiaOrden, retrasoPila, finPilaAbs);
  }

  // Cuadro quieto dentro de la selección: sin movimiento de pila/gesto ni
  // transiciones pendientes (se permite el levante por hover).
  const quietoDesde = Math.max(
    finPilaAbs,
    gestoAplica ? gestoEnd : 0,
    OTROS_DURACION,
    SALIDA_DURACION,
    CRUCE_PILA,
  );
  est.quieto = tiempo >= quietoDesde;
  return est;
}

// Reanudar: restaura el orden de la pila con suavidad y deja la composición
// armada con la foto vigente; el renderer salta después al compás que
// corresponde (descanso, mensaje o reposo final).
export function estadoRetorno(ms, inicio, poses, opciones = {}) {
  const tiempo = Math.max(0, Number(ms) || 0);
  const fotoNueva = inicio && inicio.fotoNueva === true;
  const tituloNuevoActual = Boolean(inicio && inicio.tituloNuevo === true);
  const objetivo = armarBase(poses, opciones, fotoNueva, tituloNuevoActual);
  objetivo.fase = 'retorno';
  objetivo.reposo = true;
  objetivo.pila = true;
  if (tiempo >= DURACION_RETORNO) {
    objetivo.pila = false;
    return objetivo;
  }
  const est = armarBase(poses, opciones, fotoNueva, tituloNuevoActual);
  est.fase = 'retorno';
  est.reposo = false;
  est.pila = true;

  const movil = Boolean(opciones && opciones.movil);
  const easeM = easeTransicion(movil);
  const guiaRet = movil ? GUIA_RIEL_MOVIL : GUIA_RIEL;
  const kCruce = easeM(clamp01(tiempo / 180));
  est.comp = 1;
  est.original = inicio.original > 0 ? clamp01(inicio.original * (1 - kCruce)) : 0;
  const capasInicio = inicio.capas || capasBase();
  const creceIniRetorno = DURACION_RETORNO - guiaRet.crecimiento;
  for (const c of CAPAS) {
    const from = capasInicio[c] || { o: 1, guia: 1 };
    let guia = 1;
    if (movil) {
      if (tiempo <= creceIniRetorno) {
        guia = from.guia * (1 - easeM(clamp01(tiempo / guiaRet.retraccion)));
      } else {
        guia = easeM(clamp01((tiempo - creceIniRetorno) / guiaRet.crecimiento));
      }
    }
    est.capas[c] = { o: lerp(from.o, 1, kCruce), guia: clamp01(guia) };
  }
  est.orden = tiempo >= 450 ? ORDEN_BASE.slice() : (inicio.orden ? inicio.orden.slice() : ORDEN_BASE.slice());
  est.z = zDeOrden(est.orden);

  const kPl = easeM(clamp01(tiempo / DURACION_RETORNO));
  for (const p of PLANOS) {
    const from = inicio.planos[p];
    const to = objetivo.planos[p];
    const q = est.planos[p];
    q.x = lerp(from.x, to.x, kPl);
    q.y = lerp(from.y, to.y, kPl);
    q.s = lerp(from.s, to.s, kPl);
    q.o = lerp(from.o, to.o, kPl);
  }

  const e = easeM(clamp01(tiempo / OTROS_DURACION));
  const ev = easeM(clamp01(tiempo / 260));
  for (const p of PIEZAS) {
    const from = inicio.piezas[p];
    const h = objetivo.piezas[p];
    const q = est.piezas[p];
    q.x = lerp(from.x, h.x, e);
    q.y = lerp(from.y, h.y, e);
    q.s = lerp(from.s, h.s, e);
    q.r = lerp(from.r, h.r, e);
    q.o = clamp01(lerp(from.o, 1, e));
    [q.casa, q.suelta] = cruzarCortes(from.casa, from.suelta, h.casa, h.suelta, ev);
    [q.nueva, q.nuevaSuelta] = cruzarCortes(from.nueva, from.nuevaSuelta, h.nueva, h.nuevaSuelta, ev);
    q.sombra = clamp01(lerp(from.sombra, h.sombra, ev));
    q.sombraNueva = clamp01(lerp(from.sombraNueva, h.sombraNueva, ev));
    q.sombraEscala = lerp(from.sombraEscala, h.sombraEscala, ev);
    q.sombraNuevaEscala = lerp(from.sombraNuevaEscala, h.sombraNuevaEscala, ev);
    q.tenue = clamp01(lerp(from.tenue, h.tenue, ev));
    q.sx = lerp(from.sx, h.sx, ev);
    q.sy = lerp(from.sy, h.sy, ev);
    q.ss = lerp(from.ss, h.ss, ev);
    q.sr = lerp(from.sr, h.sr, ev);
    q.nx = lerp(from.nx, h.nx, ev);
    q.ny = lerp(from.ny, h.ny, ev);
    q.ns = lerp(from.ns, h.ns, ev);
    q.nr = lerp(from.nr, h.nr, ev);
  }

  // Gestos: los internos se completan rápido y la capa de gesto (encima) se
  // desvanece cuando ya coinciden; nunca queda un plano a medio dibujar.
  const evG = easeM(clamp01(tiempo / GES_RESOLVER));
  const kOrigG = suave(clamp01((tiempo - GES_FUNDIDO_INI) / GES_FUNDIDO_DUR));
  const restGestos = gestosBase();
  for (const plano of ['estructura', 'contenido']) {
    const fromG = (inicio.gestos && inicio.gestos[plano]) || restGestos[plano];
    const destG = est.gestos[plano];
    destG.original = clamp01(fromG.original + (1 - fromG.original) * kOrigG);
    if (plano === 'estructura') {
      const cfgTrazos = movil ? GES_ESTRUCTURA_MOVIL : GES_ESTRUCTURA;
      const progreso = {};
      for (const tr of cfgTrazos.trazos) {
        progreso[tr.id] = clamp01(lerp(fromG.progreso[tr.id], 1, evG));
      }
      destG.progreso = progreso;
    } else {
      const piezas = {};
      for (const k of CONTENIDO_GEOM.piezasOrden) {
        const f = fromG.piezas[k];
        piezas[k] = {
          x: lerp(f.x, 0, evG),
          y: lerp(f.y, 0, evG),
          s: lerp(f.s, 1, evG),
          r: lerp(f.r, 0, evG),
          o: clamp01(lerp(f.o, 1, evG)),
          ...(() => {
            const [casa, suelta] = cruzarCortes(f.casa, f.suelta, 1, 0, evG);
            return { casa, suelta };
          })(),
          sombra: clamp01(lerp(f.sombra, 0, evG)),
          sombraEscala: lerp(f.sombraEscala, 1, evG),
        };
      }
      const textos = {};
      for (const k of CONTENIDO_GEOM.textosOrden) {
        textos[k] = { p: clamp01(lerp(fromG.textos[k].p, 1, evG)) };
      }
      destG.piezas = piezas;
      destG.textos = textos;
      destG.placaY = clamp01(lerp(fromG.placaY || 0, 0, evG));
    }
  }
  const kSal = easeM(clamp01(tiempo / SALIDA_DURACION));
  const d = deltaTarjeta(opciones);
  est.quad = inicio.quad * (1 - kSal);
  const etiquetaEraTitulo = Boolean(inicio.chip && inicio.chip.modo === 'titulo');
  est.chip.modo = etiquetaEraTitulo ? 'foto' : ((inicio.chip && inicio.chip.modo) || 'foto');
  est.chip.o = etiquetaEraTitulo ? 0 : inicio.chip.o * (1 - kSal);
  est.chip.s = inicio.chip.s + (inicio.chip.s * 0.96 - inicio.chip.s) * kSal;
  est.mensaje.o = inicio.mensaje.o * (1 - kSal);
  est.mensaje.x = inicio.mensaje.x + d.x * 0.15 * kSal;
  est.mensaje.y = inicio.mensaje.y + d.y * 0.15 * kSal;
  est.mensaje.s = inicio.mensaje.s + (inicio.mensaje.s * 0.96 - inicio.mensaje.s) * kSal;
  if (est.nombres) {
    const fromNom = nombresMovilesDe(inicio);
    const cambia = fromNom.orden.join('|') !== ORDEN_CAPAS_BASE.join('|');
    actualizarNombresMovil(est, inicio, objetivo, tiempo, cambia, 0, DURACION_RETORNO);
  }
  return est;
}

// Compás desde el que sigue la pasada al reanudar tras elegir una capa:
// - foto vigente original y mensaje aún no mostrado → descanso (antes del cambio;
//   el cambio de foto volverá a producir la nueva y el mensaje);
// - foto vigente nueva y mensaje aún no mostrado → mensaje;
// - mensaje mostrado y original todavía no devuelta → secuencia de vuelta;
// - original devuelta → reposo final (sin botón).
export function reanudarEn(fotoNueva, tiempoBase, opciones = {}) {
  const tp = tiemposDe(opciones);
  const nueva = Boolean(fotoNueva) && fotoDisponible(opciones);
  const tiempo = Number(tiempoBase) || 0;
  const cfg = timingsTituloEdit(opciones);
  const ret = timingsTituloRetorno(opciones);
  const tituloEditado = tituloDisponible(opciones)
    && tiempo >= tp.titulo + cfg.completo - 1e-6
    && tiempo < tp.vueltaFoto + ret.total - 1e-6;
  if (!nueva) {
    if (tituloEditado) {
      // Editado pero la foto todavía no cambió → directo al cambio de foto.
      if (tiempo < tp.mensaje) return { beat: tp.cambio, fin: false };
      return { beat: tp.finCiclo, fin: true };
    }
    if (tiempo < tp.mensaje) return { beat: tp.armado, fin: false };
    return { beat: tp.finCiclo, fin: true };
  }
  if (tiempo < tp.mensaje) return { beat: tp.mensaje, fin: false };
  return { beat: tp.retornoFoto, fin: false };
}

// Opacidad efectiva de cada plano: solo la placa (y las piezas, que llevan su
// propio factor) se ocultan al cruzar al arte original; Estructura y Contenido
// quedan siempre a plena opacidad desde el fin de la entrada.
export function opacidadVisiblePlano(estado, plano) {
  if (!estado || !estado.planos || !estado.planos[plano]) return 0;
  const q = estado.planos[plano];
  return clamp01(q.o * (plano === 'placa' ? estado.comp : 1));
}

// Cuadro quieto: todo en su caja, sin overlays y con el cruce original ↔
// composición ya resuelto (0/1). Es cuando se permite el levante por hover.
export function esEstadoQuieto(estado, poses, opciones = {}) {
  if (!estado) return false;
  // Durante la edición del título no se habilita el levante por hover: el
  // título puede estar a medio escribir/borrar.
  if (estado.fase === 'titulo') return false;
  const enCruce = (cerca(estado.comp, 1) && cerca(estado.original, 0))
    || (cerca(estado.comp, 0) && cerca(estado.original, 1));
  if (!enCruce) return false;
  for (const plano of PLANOS) {
    const q = estado.planos[plano];
    if (!cerca(q.x, 0) || !cerca(q.y, 0) || !cerca(q.s, 1)) return false;
  }
  for (const p of PIEZAS) {
    const q = estado.piezas[p];
    const h = poses && poses.home && poses.home[p] ? poses.home[p] : { x: 0, y: 0, s: 1, r: 0 };
    if (!cerca(q.x, h.x) || !cerca(q.y, h.y) || !cerca(q.s, h.s) || !cerca(q.r, h.r)) return false;
    if (p === 'foto') {
      const vieja = cerca(q.casa, 1) && cerca(q.nueva, 0);
      const nueva = cerca(q.casa, 0) && cerca(q.nueva, 1);
      if (!vieja && !nueva) return false;
    } else if (!cerca(q.casa, 1) || !cerca(q.nueva, 0)) {
      return false;
    }
    if (!cerca(q.o, 1) || !cerca(q.suelta, 0) || !cerca(q.sombra, 0)
      || !cerca(q.tenue, 0) || !cerca(q.sombraEscala, 1)) return false;
    if (!cerca(q.sx, 0) || !cerca(q.sy, 0) || !cerca(q.ss, 1) || !cerca(q.sr, 0)
      || !cerca(q.nx, 0) || !cerca(q.ny, 0) || !cerca(q.ns, 1) || !cerca(q.nr, 0)) return false;
  }
  if (!cerca(estado.quad, 0) || !cerca(estado.chip.o, 0) || !cerca(estado.mensaje.o, 0)) return false;
  return true;
}

// Transformación de un corte de pieza (cqw / escala / grados), pura para poder
// probarla sin DOM. Los cortes de casa y suelto de una misma foto/pieza
// comparten siempre exactamente esta transformación mientras ambos estén
// visibles: el corte de casa viaja con el suelto durante el cruce y no queda
// una copia quieta en la caja.
export function transformCorte(corte, valores = {}) {
  const v = valores || {};
  const num = (x, porDefecto) => (Number.isFinite(x) ? x : porDefecto);
  if (corte === 'casa' || corte === 'suelta') {
    return {
      x: num(v.sx, 0),
      y: num(v.sy, 0),
      s: num(v.ss, 1),
      r: num(v.sr, 0),
    };
  }
  if (corte === 'nueva' || corte === 'nuevaSuelta') {
    return {
      x: num(v.nx, 0),
      y: num(v.ny, 0),
      s: num(v.ns, 1),
      r: num(v.nr, 0),
    };
  }
  return { x: 0, y: 0, s: 1, r: 0 };
}

// ==========================================================================
// Navegador
// ==========================================================================

const CLASE_PIEZA = {
  encabezado: 'hero-capas-pieza--encabezado',
  titulo: 'hero-capas-pieza--titulo',
  texto: 'hero-capas-pieza--texto',
  foto: 'hero-capas-pieza--foto',
  boton: 'hero-capas-pieza--boton',
  'tarjeta-montana': 'hero-capas-pieza--tarjeta-montana',
  'tarjeta-lago': 'hero-capas-pieza--tarjeta-lago',
  'tarjeta-bosque': 'hero-capas-pieza--tarjeta-bosque',
};
const CLASE_CAPA = { diseno: 'hero-capas-capa--diseno', contenido: 'hero-capas-capa--contenido', estructura: 'hero-capas-capa--estructura' };
const GUIA_BASE = { placa: 69.8333, contenido: 72.3333, estructura: 75.3333 };

// Geometría medida de las líneas de nombres en escritorio (unidades: cqw del
// marco de 600 px; 1 cqw = 6 px). El ancla de cada caja es el centro de su
// borde izquierdo; la esquina del plano es el borde alfa medido sobre la fila
// de su caja (por eso en reposo la línea es horizontal). El plano se transforma
// con su x/y/s vivos alrededor del centro del lienzo (40.1667, 45 cqw).
export const CENTROS_ESCRITORIO = { diseno: 27.8333, contenido: 42.3333, estructura: 54.8333 };
export const ANCLAS_ESCRITORIO = {
  diseno: { x: 70.0917, y: 27.8333 },
  contenido: { x: 72.2854, y: 42.3333 },
  estructura: { x: 75.2667, y: 54.8333 },
};
export const CAJA_ANCLA_ESCRITORIO = { x: 77.6667 };
export function segmentoGuiaEscritorio(capa, planoEstado, opciones = {}) {
  const q = planoEstado || { x: 0, y: 0, s: 1 };
  const s = Number.isFinite(q.s) ? q.s : 1;
  const pila = Boolean(opciones && opciones.pila);
  const caja = {
    x: CAJA_ANCLA_ESCRITORIO.x,
    y: CENTROS_ESCRITORIO[capa] + (pila ? 0.9 * (Number(q.y) || 0) : 0),
  };
  const a = ANCLAS_ESCRITORIO[capa] || ANCLAS_ESCRITORIO.diseno;
  const esquina = {
    x: 40.1667 + 0.9 * (Number(q.x) || 0) + (a.x - 40.1667) * s,
    y: 45 + 0.9 * (Number(q.y) || 0) + (a.y - 45) * s,
  };
  return { caja, esquina, x1: caja.x, y1: caja.y, x2: esquina.x, y2: esquina.y };
}

// Escritura de líneas de nombres por el renderer (el mismo camino se prueba en
// fake DOM): escritorio escribe extremos SVG y dashoffset de entrada; móvil
// escribe el path y dashoffset de sus nombres. No hace escrituras de layout.
export function escribirGuiasEstado(estado, ctx) {
  const { esMovil, layoutMovil, guiasCapa, guiasMoviles, fijar, capaSel } = ctx || {};
  const quitar = ctx && typeof ctx.quitar === 'function' ? ctx.quitar : null;
  const seleccionada = capaSel !== undefined ? capaSel : capaSeleccionadaDeEstado(estado);
  if (esMovil && layoutMovil) {
    for (const capa of CAPAS) {
      const plano = CAPA_A_PLANO[capa];
      const path = guiasMoviles ? guiasMoviles[capa] : null;
      if (!path) continue;
      const orden = estado.nombres && estado.nombres.orden ? estado.nombres.orden : ORDEN_CAPAS_BASE;
      const slot = Math.max(0, orden.indexOf(capa));
      const completa = lineaNombreMovil(capa, slot, layoutMovil, estado.planos[plano]);
      const g = clamp01(estado.nombres && estado.nombres.guias ? estado.nombres.guias[capa] : 1);
      const pts = recortarPolilinea(completa, g);
      fijar(path, 'd', puntosAPath(pts));
      if (quitar) quitar(path, 'strokeDashoffset');
      const oculta = g <= 0 || pts.length < 2;
      fijar(path, 'opacity', oculta ? '0' : '1');
      fijar(path, 'visibility', oculta ? 'hidden' : 'visible');
      fijar(path, 'dataSeleccionada', seleccionada === capa ? 'true' : 'false');
    }
    return;
  }
  const marco = Number.isFinite(ctx && ctx.marco) ? ctx.marco : 600;
  const dpr = Number.isFinite(ctx && ctx.dpr) && ctx.dpr > 0 ? ctx.dpr : 1;
  const alinearY = (yCqw) => {
    const px = (yCqw * marco) / 100;
    const fisico = px * dpr;
    const ajustado = (Math.round(fisico - dpr / 2) + dpr / 2) / dpr;
    return (ajustado * 100) / marco;
  };
  for (const capa of CAPAS) {
    const guia = guiasCapa ? guiasCapa[capa] : null;
    if (!guia) continue;
    const plano = CAPA_A_PLANO[capa];
    const seg = segmentoGuiaEscritorio(capa, estado.planos[plano], { pila: Boolean(estado.pila) });
    const g = clamp01(estado.capas && estado.capas[capa] ? estado.capas[capa].guia : 1);
    const x1 = seg.x1;
    const y1base = seg.y1;
    const x2 = seg.x1 + (seg.x2 - seg.x1) * g;
    let y1 = y1base;
    let y2 = seg.y1 + (seg.y2 - seg.y1) * g;
    if (g >= 1 && Math.abs(y2 - y1base) <= 1e-4) {
      y1 = alinearY(y1base);
      y2 = y1;
    }
    fijar(guia, 'x1', String(redondear(x1, 4)));
    fijar(guia, 'y1', String(redondear(y1, 4)));
    fijar(guia, 'x2', String(redondear(x2, 4)));
    fijar(guia, 'y2', String(redondear(y2, 4)));
    if (quitar) quitar(guia, 'strokeDashoffset');
    fijar(guia, 'opacity', g <= 0 ? '0' : '1');
    if (typeof guia.setAttribute === 'function') {
      const pressed = String(capa === seleccionada);
      if (!guia.getAttribute || guia.getAttribute('data-presionada') !== pressed) {
        guia.setAttribute('data-presionada', pressed);
      }
    }
  }
}
const SOMBRA_DY = 1.852; // 10 px de 540 en cqw
// La sombra es una copia desenfocada y ennegrecida (brightness(0)): su silueta
// es negra plena, así que se multiplica por ~34 % (el drop-shadow original era
// rgb(0 0 0 / 28 %)) para que el borde quede suave y nunca una mancha negra.
const SOMBRA_ALFA = 0.34;
const HIT_GRID = 96;
const HIT_ALFA = 32;

function numeroCss(valor, porDefecto) {
  if (valor == null) return porDefecto;
  const n = Number.parseFloat(String(valor).trim());
  return Number.isFinite(n) ? n : porDefecto;
}

function redondear(n, decimales = 4) {
  const f = 10 ** decimales;
  const r = Math.round(n * f) / f;
  return Object.is(r, -0) ? 0 : r;
}

function opacidadCss(v) {
  const x = clamp01(Number.isFinite(v) ? v : 0);
  return String(redondear(x, 4));
}

function cqwCss(v) {
  return `${redondear(v, 4)}cqw`;
}

const CSS_PROP = { z: 'z-index', clipPath: 'clip-path', strokeDashoffset: 'stroke-dashoffset' };
function cssProp(prop) {
  return CSS_PROP[prop] || prop.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
}

// Escritor con caché por elemento (lo usa el renderer y también las pruebas con
// un DOM mínimo). `quitar` elimina la propiedad inline/atributo y borra la
// entrada de caché para que un cruce de breakpoint pueda volver a escribirla.
export function crearFijador({ alEscribir } = {}) {
  const caches = new WeakMap();
  function fijar(el, prop, valor) {
    if (!el) return;
    let c = caches.get(el);
    if (!c) {
      c = {};
      caches.set(el, c);
    }
    if (c[prop] === valor) return;
    c[prop] = valor;
    if (prop === 'transform' || prop === 'opacity' || prop === 'z' || prop === 'clipPath'
      || prop === 'strokeDashoffset' || prop === 'visibility'
      || prop === 'left' || prop === 'top' || prop === 'right' || prop === 'bottom'
      || prop === 'width' || prop === 'height') {
      el.style.setProperty(cssProp(prop), valor);
      if (alEscribir && (prop === 'transform' || prop === 'opacity' || prop === 'clipPath')) {
        alEscribir(el, prop);
      }
    } else if (prop === 'x1' || prop === 'y1' || prop === 'x2' || prop === 'y2'
      || prop === 'd' || prop === 'viewBox' || prop === 'points') {
      el.setAttribute(prop, valor);
    } else if (prop === 'dataSeleccionada') {
      el.setAttribute('data-seleccionada', valor);
    }
  }
  function quitar(el, prop) {
    if (!el) return false;
    const c = caches.get(el);
    if (!c || c[prop] === undefined) return false;
    delete c[prop];
    if (prop === 'x1' || prop === 'y1' || prop === 'x2' || prop === 'y2'
      || prop === 'd' || prop === 'viewBox' || prop === 'points') {
      el.removeAttribute(prop);
    } else if (prop === 'dataSeleccionada') {
      el.removeAttribute('data-seleccionada');
    } else {
      el.style.removeProperty(cssProp(prop));
    }
    return true;
  }
  function tiene(el, prop) {
    const c = el ? caches.get(el) : null;
    return Boolean(c && c[prop] !== undefined);
  }
  return { fijar, quitar, tiene };
}

// Estilos inline de una caja de nombre: en móvil escribe left/top en px; en
// escritorio los REMUEVE (nunca `auto`) y deja que el CSS del riel gobierne
// top/right. Transform/opacity/z se escriben en ambos modos con el valor que
// corresponde a cada layout.
export function aplicarEstiloBotonCapa(fijar, quitar, el, datos) {
  if (!el) return;
  const { movil, caja, transform, opacidad, z } = datos;
  if (movil) {
    fijar(el, 'left', `${redondear(caja.x, 2)}px`);
    fijar(el, 'top', `${redondear(caja.y, 2)}px`);
  } else {
    quitar(el, 'left');
    quitar(el, 'top');
  }
  fijar(el, 'transform', transform);
  fijar(el, 'opacity', opacidad);
  fijar(el, 'z', z);
}

function cssTransformCorte(corte, v) {
  const t = transformCorte(corte, v);
  return `translate(${cqwCss(t.x)}, ${cqwCss(t.y)}) scale(${redondear(t.s, 4)}) rotate(${redondear(t.r, 4)}deg)`;
}

function leerMascara(img, doc) {
  const canvas = doc.createElement('canvas');
  canvas.width = HIT_GRID;
  canvas.height = HIT_GRID;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const ratio = HIT_GRID / Math.max(img.naturalWidth, img.naturalHeight);
  const w = img.naturalWidth * ratio;
  const h = img.naturalHeight * ratio;
  try {
    ctx.drawImage(img, (HIT_GRID - w) / 2, (HIT_GRID - h) / 2, w, h);
    return ctx.getImageData(0, 0, HIT_GRID, HIT_GRID).data;
  } catch {
    // Una imagen bloqueada o fallida no debe volver clickeable toda su caja.
    return null;
  }
}

function golpeaImagen(img, mascara, ev) {
  if (!mascara) return false;
  const rect = img.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  if (ev.clientX < rect.left || ev.clientX >= rect.right || ev.clientY < rect.top || ev.clientY >= rect.bottom) return false;
  const x = Math.floor(((ev.clientX - rect.left) * HIT_GRID) / rect.width);
  const y = Math.floor(((ev.clientY - rect.top) * HIT_GRID) / rect.height);
  return mascara[(y * HIT_GRID + x) * 4 + 3] > HIT_ALFA;
}

function decodificar(imagenes, tiempoMax, api) {
  const prog = api && typeof api.programar === 'function'
    ? api.programar
    : (fn, ms) => setTimeout(fn, ms);
  const canc = api && typeof api.cancelar === 'function'
    ? api.cancelar
    : (id) => clearTimeout(id);
  const lista = imagenes.map((img) => (img && typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve()));
  return new Promise((resolver) => {
    let resuelto = false;
    let timer = 0;
    const terminar = () => {
      if (resuelto) return;
      resuelto = true;
      if (timer) {
        canc(timer);
        timer = 0;
      }
      resolver();
    };
    timer = prog(terminar, tiempoMax);
    Promise.all(lista).then(terminar, terminar);
  });
}

// ---------- Recuperación acotada de imágenes (red débil) ----------
export const REINTENTOS_IMAGEN = { max: 2, demoras: [600, 2000] };

export function demoraReintentoImagen(intento) {
  const i = Number(intento);
  if (!Number.isInteger(i) || i < 1 || i > REINTENTOS_IMAGEN.max) return null;
  return REINTENTOS_IMAGEN.demoras[i - 1];
}

// Un decode() rechazado con la imagen completa y naturalWidth > 0 no es error.
export function resultadoDecodeImagen({ completa = false, naturalWidth = 0, rechazo = false } = {}) {
  const ancho = Number(naturalWidth) || 0;
  if (ancho > 0 && (!rechazo || Boolean(completa))) return 'lista';
  return 'error';
}

export const AVIF_DETECCION = 'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAAGGbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAACxpbG9jAAAAAEQAAAIAAQAAAAEAAAHCAAAAIQACAAAAAQAAAa4AAAAUAAAAQmlpbmYAAAAAAAIAAAAaaW5mZQIAAAAAAQAAYXYwMUNvbG9yAAAAABppbmZlAgAAAAACAABhdjAxQWxwaGEAAAAAGmlyZWYAAAAAAAAADmF1eGwAAgABAAEAAADDaXBycAAAAJ1pcGNvAAAAFGlzcGUAAAAAAAAAAQAAAAEAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAAA5waXhpAAAAAAEIAAAADGF2MUOBABwAAAAAOGF1eEMAAAAAdXJuOm1wZWc6bXBlZ0I6Y2ljcDpzeXN0ZW1zOmF1eGlsaWFyeTphbHBoYQAAAAAeaXBtYQAAAAAAAAACAAEEAQKDBAACBAEFhgcAAAA9bWRhdBIACgQYAAYVMgoYACihAAIhHctgEgAKCBgABogIaDQgMhMZR4eGIYeeeeaCQACQQMkcYUK+';

// Detección de AVIF para imágenes perezosas (las <picture> usan type=image/avif
// y el navegador decide solo). Acepta una fábrica de imágenes para pruebas.
export function probarSoporteAvif(crearImagen) {
  return new Promise((resolver) => {
    let resuelto = false;
    const fin = (ok) => {
      if (resuelto) return;
      resuelto = true;
      resolver(Boolean(ok));
    };
    try {
      const img = typeof crearImagen === 'function' ? crearImagen() : new Image();
      img.onload = () => fin(true);
      img.onerror = () => fin(false);
      img.src = AVIF_DETECCION;
      if (img.complete) fin(Number(img.naturalWidth) > 0);
    } catch {
      fin(false);
    }
  });
}

// Plan de atributos para reintentar una imagen. En <picture> se conserva el
// srcset de todas las fuentes (AVIF/WebP y su media) y el src de respaldo; en
// gestos perezosos sin <picture> se elige data-src-m / data-src-avif según
// layout y soporte; en SVG se elige data-href-m / data-href-m-avif.
export function planReintentoImagen(descriptor = {}, esMovil = false, avif = false) {
  const d = descriptor || {};
  const sources = Array.isArray(d.sources)
    ? d.sources.map((s) => ({ srcset: s && s.srcset !== undefined ? s.srcset : null }))
    : [];
  if (d.href !== undefined || d.dataHref !== undefined) {
    let href = null;
    if (avif) {
      if (esMovil && d.dataHrefMAvif) href = d.dataHrefMAvif;
      else if (!esMovil && d.dataHrefAvif) href = d.dataHrefAvif;
    }
    if (href == null) {
      href = esMovil && d.dataHrefM
        ? d.dataHrefM
        : (d.dataHref != null ? d.dataHref : (d.href != null ? d.href : null));
    }
    return { tipo: 'svg', href, limpiar: ['href'] };
  }
  const hayPicture = sources.length > 0;
  let src = null;
  if (!hayPicture && avif) {
    if (esMovil && d.dataSrcMAvif) src = d.dataSrcMAvif;
    else if (!esMovil && d.dataSrcAvif) src = d.dataSrcAvif;
  }
  if (src == null) {
    if (d.dataSrc != null) {
      src = (!hayPicture && esMovil && d.dataSrcM) ? d.dataSrcM : d.dataSrc;
    } else if (esMovil && !hayPicture && d.dataSrcM) {
      src = d.dataSrcM;
    } else if (d.src != null) {
      src = d.src;
    }
  }
  return { tipo: 'img', src, srcset: d.srcset != null ? d.srcset : null, sources };
}

// Recuperador puro de una imagen: no toca DOM; el renderer inyecta reloj,
// reintento y callbacks. Máximo 2 reintentos (600 y 2000 ms), sin timers
// colgados tras éxito o fallo definitivo.
export function crearRecuperadorImagen({
  imagen,
  programar,
  cancelar,
  reintentar,
  alLista,
  alError,
  alFallo,
  max = REINTENTOS_IMAGEN.max,
} = {}) {
  const prog = typeof programar === 'function' ? programar : (fn, ms) => setTimeout(fn, ms);
  const canc = typeof cancelar === 'function' ? cancelar : (id) => clearTimeout(id);
  const maxReintentos = Number.isFinite(max) && max >= 0 ? Math.floor(max) : REINTENTOS_IMAGEN.max;
  let intentos = 0;
  let timer = null;
  let listo = false;
  let fallido = false;
  let iniciado = false;
  let anulado = false;
  let generacion = 0;
  const pendientes = [];
  const limpiarTimer = () => {
    if (timer !== null) {
      canc(timer);
      timer = null;
    }
  };
  const resolverTodos = (ok) => {
    const lista = pendientes.splice(0);
    for (const resolver of lista) resolver(ok);
  };
  const marcarListo = () => {
    if (anulado || listo) return;
    listo = true;
    fallido = false;
    limpiarTimer();
    generacion += 1;
    if (typeof alLista === 'function') alLista();
    resolverTodos(true);
  };
  const evaluar = (ok) => {
    const resultado = resultadoDecodeImagen({
      completa: Boolean(imagen && imagen.complete),
      naturalWidth: Number(imagen && imagen.naturalWidth) || 0,
      rechazo: !ok,
    });
    if (resultado === 'lista') marcarListo();
    else fallar();
  };
  const intentarDecode = () => {
    if (anulado || listo || fallido) return;
    if (!imagen || typeof imagen.decode !== 'function') {
      evaluar(true);
      return;
    }
    const g = ++generacion;
    let promesa;
    try {
      promesa = imagen.decode();
    } catch (error) {
      promesa = Promise.reject(error);
    }
    Promise.resolve(promesa).then(() => {
      if (anulado || g !== generacion || listo || fallido) return;
      evaluar(true);
    }, () => {
      if (anulado || g !== generacion || listo || fallido) return;
      evaluar(false);
    });
  };
  function fallar() {
    if (anulado || listo) return false;
    limpiarTimer();
    if (intentos >= maxReintentos) {
      if (!fallido) {
        fallido = true;
        generacion += 1;
        if (typeof alError === 'function') alError({ intento: intentos, definitivo: true });
        if (typeof alFallo === 'function') alFallo();
        resolverTodos(false);
      }
      return false;
    }
    intentos += 1;
    if (typeof alError === 'function') alError({ intento: intentos, definitivo: false });
    const demora = demoraReintentoImagen(intentos);
    if (demora === null) {
      fallido = true;
      if (typeof alFallo === 'function') alFallo();
      resolverTodos(false);
      return false;
    }
    timer = prog(() => {
      timer = null;
      if (listo || fallido) return;
      if (typeof reintentar === 'function') reintentar(intentos);
    }, demora);
    return true;
  }
  const onLoad = () => {
    if (anulado || listo || fallido) return;
    limpiarTimer();
    intentarDecode();
  };
  const onError = () => {
    if (anulado || listo || fallido) return;
    generacion += 1;
    fallar();
  };
  function iniciar() {
    if (anulado) return;
    if (!iniciado) {
      iniciado = true;
      if (imagen && typeof imagen.addEventListener === 'function') {
        imagen.addEventListener('load', onLoad);
        imagen.addEventListener('error', onError);
      }
    }
    if (!listo && !fallido && imagen && imagen.complete) {
      if (Number(imagen.naturalWidth) > 0) intentarDecode();
      else fallar();
    }
  }
  function cuandoTermine() {
    if (anulado) return Promise.resolve(false);
    if (listo) return Promise.resolve(true);
    if (fallido) return Promise.resolve(false);
    return new Promise((resolver) => pendientes.push(resolver));
  }
  function estado() {
    return { intentos, pendiente: timer !== null, listo, fallido };
  }
  function cancelarPendiente() {
    limpiarTimer();
  }
  function anular() {
    if (anulado) return;
    anulado = true;
    limpiarTimer();
    generacion += 1;
    if (imagen && typeof imagen.removeEventListener === 'function') {
      imagen.removeEventListener('load', onLoad);
      imagen.removeEventListener('error', onError);
    }
    resolverTodos(false);
  }
  return { iniciar, estado, cuandoTermine, cancelarPendiente, anular };
}

// Reparte la cobertura de un par casa/suelta: si uno no está disponible, el
// corte disponible recibe la opacidad combinada (nunca queda un hueco).
export function opacidadesParCortes(disponibleA, disponibleB, oA, oB) {
  const a = clamp01(Number.isFinite(Number(oA)) ? Number(oA) : 0);
  const b = clamp01(Number.isFinite(Number(oB)) ? Number(oB) : 0);
  if (disponibleA && disponibleB) return [a, b];
  const cobertura = 1 - (1 - a) * (1 - b);
  if (disponibleA) return [cobertura, 0];
  if (disponibleB) return [0, cobertura];
  // Ninguno disponible aún: conservar las opacidades pedidas. La CSS oculta
  // las imágenes sin data-lista; al llegar la primera se muestra con la
  // opacidad ya pedida y el siguiente render reparte la cobertura.
  return [a, b];
}

// Raíces iniciadas y IDs reservados por documento (multi-instancia y destruir).
const instanciasRaiz = new WeakMap();
const idsPorDocumento = new WeakMap();

function reservarIdsRaiz(raiz, doc) {
  let usados = idsPorDocumento.get(doc);
  if (!usados) {
    usados = new Set();
    idsPorDocumento.set(doc, usados);
  }
  const elementos = Array.from(raiz.querySelectorAll('[id]'));
  const mapa = new Map();
  const reservados = [];
  for (const el of elementos) {
    const viejo = el.getAttribute('id');
    if (!viejo) continue;
    let nuevo = viejo;
    if (usados.has(nuevo) || reservados.includes(nuevo)) {
      let i = 2;
      while (usados.has(`${viejo}-${i}`) || reservados.includes(`${viejo}-${i}`)) i += 1;
      nuevo = `${viejo}-${i}`;
    }
    if (nuevo !== viejo) {
      el.setAttribute('id', nuevo);
      mapa.set(viejo, nuevo);
    }
    usados.add(nuevo);
    reservados.push(nuevo);
  }
  if (mapa.size) {
    const reemplazarRef = (txt) => String(txt)
      .replace(/url\(#([^)]+)\)/g, (m, id) => `url(#${mapa.get(id) || id})`)
      .replace(/^#(.+)$/, (m, id) => `#${mapa.get(id) || id}`);
    const atributos = ['mask', 'clip-path', 'fill', 'stroke', 'href', 'xlink:href'];
    for (const el of [raiz, ...Array.from(raiz.querySelectorAll('*'))]) {
      const nombres = typeof el.getAttributeNames === 'function'
        ? el.getAttributeNames()
        : Object.keys(el.attrs || {});
      for (const nombre of nombres) {
        if (!atributos.includes(nombre)) continue;
        const valor = el.getAttribute(nombre);
        if (!valor || !valor.includes('#')) continue;
        const nuevo = reemplazarRef(valor);
        if (nuevo !== valor) el.setAttribute(nombre, nuevo);
      }
    }
  }
  const clave = (id) => mapa.get(id) || id;
  return {
    ids: {
      mascara: clave('hero-capas-mascara-estructura'),
      clipTitulo: {
        viejo: clave('hero-capas-clip-titulo-viejo'),
        nuevo: clave('hero-capas-clip-titulo-nuevo'),
      },
    },
    liberar() {
      for (const id of reservados) usados.delete(id);
    },
  };
}

// Arranca un componente sobre UNA raíz autocontenida. Devuelve { destruir }.
// Varias raíces pueden convivir; la segunda llamada sobre la misma raíz es
// ignorada (devuelve el mismo destructor). Si la marca inicial ya venció
// (data-portada="quieta"), mantiene la versión quieta sin tomar el escenario.
export function iniciarHeroCapas(raiz, opcionesInicio = {}) {
  const noop = { destruir() {} };
  if (!raiz || typeof raiz.querySelector !== 'function') return noop;
  const existente = instanciasRaiz.get(raiz);
  if (existente) return { destruir: existente.destruir };
  const doc = raiz.ownerDocument;
  if (!doc) return noop;
  if (raiz.getAttribute('data-portada') === 'quieta') {
    if (raiz.heroCapasTimer) {
      clearTimeout(raiz.heroCapasTimer);
      raiz.heroCapasTimer = 0;
    }
    const reservaQuieta = reservarIdsRaiz(raiz, doc);
    const quietaHandle = {
      destruir() {
        if (!instanciasRaiz.has(raiz)) return;
        instanciasRaiz.delete(raiz);
        reservaQuieta.liberar();
        raiz.removeAttribute('data-portada');
      },
    };
    instanciasRaiz.set(raiz, quietaHandle);
    return quietaHandle;
  }
  const vista = doc.defaultView;
  if (!vista) return noop;
  const marcaTimer = raiz.heroCapasTimer;
  if (marcaTimer) {
    clearTimeout(marcaTimer);
    raiz.heroCapasTimer = 0;
  }
  const escenario = raiz.matches && raiz.matches('.hero-capas')
    ? raiz
    : raiz.querySelector('.hero-capas');
  if (!escenario) return noop;
  const idsRaiz = reservarIdsRaiz(raiz, doc);
  const handle = { destruir() {} };
  instanciasRaiz.set(raiz, handle);
  let destruido = false;
  const limpiezas = [];
  const observers = [];
  const timersActivos = new Set();
  function programar(fn, ms) {
    let id = 0;
    id = setTimeout(() => {
      timersActivos.delete(id);
      if (!destruido) fn();
    }, ms);
    timersActivos.add(id);
    return id;
  }
  function cancelar(id) {
    if (!id) return;
    timersActivos.delete(id);
    clearTimeout(id);
  }
  function escuchar(target, tipo, fn, opcionesEvento) {
    if (!target || typeof target.addEventListener !== 'function') return;
    target.addEventListener(tipo, fn, opcionesEvento);
    limpiezas.push(() => {
      if (typeof target.removeEventListener === 'function') target.removeEventListener(tipo, fn, opcionesEvento);
    });
  }
  function dejarQuieta() {
    if (destruido) return noop;
    destruido = true;
    instanciasRaiz.delete(raiz);
    idsRaiz.liberar();
    raiz.removeAttribute('data-portada');
    return noop;
  }
  function tomarControlRaiz() {
    if (!destruido) raiz.setAttribute('data-portada', 'activo');
  }
  const marco = raiz.matches && raiz.matches('.hero-capas-marco')
    ? raiz
    : (escenario.closest('.hero-capas-marco') || raiz);
  const zonaEl = escenario.parentElement;
  const capasWrap = raiz.querySelector('.hero-capas-capas');
  const guiasEscritorio = raiz.querySelector('.hero-capas-guias-escritorio');
  const botonControl = raiz.querySelector('.hero-capas-control');
  const guiaMovilSvg = escenario.querySelector('.hero-capas-guia-movil');
  const guiasMoviles = {};
  if (guiaMovilSvg) {
    for (const c of CAPAS) {
      guiasMoviles[c] = guiaMovilSvg.querySelector('path[data-guia-capa="' + c + '"]');
    }
  }
  const anuncio = raiz.querySelector('[data-anuncio]');
  const originalEl = escenario.querySelector('.hero-capas-original');
  const originalSombraEl = escenario.querySelector('.hero-capas-original__sombra');
  const quadEl = escenario.querySelector('.hero-capas-quad');
  const quadGuiaLine = quadEl ? quadEl.querySelector('.hero-capas-quad__guia') : null;
  const chipFotoEl = escenario.querySelector('.hero-capas-chip--foto-nueva');
  const tituloViejoEl = escenario.querySelector('.hero-capas-titulo-imagen--vieja');
  const tituloNuevoEl = escenario.querySelector('.hero-capas-titulo-imagen--nueva');
  const tituloClipPolys = { viejo: [], nuevo: [] };
  for (const grupo of ['viejo', 'nuevo']) {
    for (let li = 0; li < 2; li += 1) {
      tituloClipPolys[grupo][li] = escenario.querySelector(`.hero-capas-titulo-clip[data-grupo="${grupo}"][data-linea="${li}"]`);
    }
  }
  const caretaEl = escenario.querySelector('.hero-capas-careta');
  const caretaLinea = caretaEl ? caretaEl.querySelector('.hero-capas-careta__linea') : null;
  const etiquetaGuiaEl = escenario.querySelector('.hero-capas-etiqueta-linea');
  const etiquetaGuiaLinea = etiquetaGuiaEl ? etiquetaGuiaEl.querySelector('.hero-capas-etiqueta-linea__trazo') : null;
  const msgEl = escenario.querySelector('.hero-capas-mensaje');
  const piezasWrap = escenario.querySelector('.hero-capas-piezas');
  const planosEl = {};
  for (const plano of PLANOS) {
    const el = escenario.querySelector('.hero-capas-plano--' + plano);
    if (!el) return dejarQuieta();
    planosEl[plano] = {
      el,
      original: el.querySelector('.hero-capas-plano__original'),
    };
  }
  const gestoEstEl = escenario.querySelector('.hero-capas-gesto--estructura');
  const placaEstEl = escenario.querySelector('.hero-capas-gesto--estructura .hero-capas-gesto__placa');
  const trazosSvgEl = escenario.querySelector('.hero-capas-gesto__trazos');
  const imgLineasEl = gestoEstEl ? gestoEstEl.querySelector('svg image') : null;
  const caminosEst = Array.from(escenario.querySelectorAll('.hero-capas-gesto__trazos path[data-trazo]')).map((el) => ({ id: el.getAttribute('data-trazo'), el }));
  const gestoContEl = escenario.querySelector('.hero-capas-gesto--contenido');
  const placaContEl = escenario.querySelector('.hero-capas-gesto--contenido .hero-capas-gesto__placa');
  const gestoEls = { estructura: gestoEstEl, contenido: gestoContEl };
  const gpiezas = {};
  for (const k of CONTENIDO_GEOM.piezasOrden) {
    const el = escenario.querySelector('.hero-capas-gpieza--' + k);
    if (!el) return dejarQuieta();
    const g = CONTENIDO_GEOM.piezas[k];
    el.style.left = g.x + '%';
    el.style.top = g.y + '%';
    el.style.width = g.w + '%';
    el.style.height = g.h + '%';
    gpiezas[k] = {
      el,
      sombra: el.querySelector('.hero-capas-pieza__sombra'),
      casa: el.querySelector('.hero-capas-pieza__casa'),
      suelta: el.querySelector('.hero-capas-pieza__suelta'),
    };
  }
  const gtextos = {};
  for (const k of CONTENIDO_GEOM.textosOrden) {
    const el = escenario.querySelector('.hero-capas-gtexto--' + k);
    if (!el) return dejarQuieta();
    const g = CONTENIDO_GEOM.textos[k];
    el.style.left = g.x + '%';
    el.style.top = g.y + '%';
    el.style.width = g.w + '%';
    el.style.height = g.h + '%';
    gtextos[k] = el;
  }
  const piezasEl = {};
  const imgs = {};
  for (const p of PIEZAS) {
    const el = escenario.querySelector('.' + CLASE_PIEZA[p]);
    if (!el) return dejarQuieta();
    piezasEl[p] = el;
    if (p === 'foto') {
      imgs[p] = {
        casa: el.querySelector('.hero-capas-foto--casa'),
        suelta: el.querySelector('.hero-capas-foto--suelta'),
        nueva: el.querySelector('.hero-capas-foto--nueva'),
        nuevaSuelta: el.querySelector('.hero-capas-foto--nueva-suelta'),
        sombra: el.querySelector('.hero-capas-pieza__sombra'),
        sombraNueva: el.querySelector('.hero-capas-pieza__sombra--nueva'),
        tenue: null,
      };
    } else {
      imgs[p] = {
        casa: el.querySelector('.hero-capas-pieza__casa'),
        suelta: el.querySelector('.hero-capas-pieza__suelta'),
        nueva: null,
        nuevaSuelta: null,
        sombra: el.querySelector('.hero-capas-pieza__sombra'),
        sombraNueva: null,
        tenue: el.querySelector('.hero-capas-pieza__tenue'),
      };
    }
  }
  const botonesCapa = {};
  const guiasCapa = {};
  for (const capa of CAPAS) {
    const btn = capasWrap ? capasWrap.querySelector('.' + CLASE_CAPA[capa]) : null;
    botonesCapa[capa] = btn;
    guiasCapa[capa] = guiasEscritorio
      ? guiasEscritorio.querySelector('.hero-capas-guia--' + capa)
      : (btn ? btn.querySelector('.hero-capas-capa__guia') : null);
  }

  function textoSegunRaiz(attr, el) {
    const valor = raiz.getAttribute(attr);
    if (valor !== null) return valor;
    return el && el.textContent !== null && el.textContent !== undefined
      ? String(el.textContent).trim()
      : '';
  }
  const nombresCapa = {};
  for (const capa of CAPAS) {
    const btn = botonesCapa[capa];
    const nombre = textoSegunRaiz('data-nombre-' + capa, btn);
    const textoBtn = btn ? (btn.querySelector('.hero-capas-capa__texto') || btn) : null;
    if (textoBtn) textoBtn.textContent = nombre;
    nombresCapa[capa] = nombre;
  }
  const textoChip = chipFotoEl ? textoSegunRaiz('data-texto-chip', chipFotoEl) : '';
  if (chipFotoEl) chipFotoEl.textContent = textoChip;
  const msgChipEl = msgEl ? msgEl.querySelector('.hero-capas-mensaje__chip') : null;
  const msgTituloEl = msgEl ? msgEl.querySelector('.hero-capas-mensaje__titulo') : null;
  const msgTextoEl = msgEl ? msgEl.querySelector('.hero-capas-mensaje__texto') : null;
  const textosMensaje = {
    etiqueta: textoSegunRaiz('data-mensaje-etiqueta', msgChipEl),
    titulo: textoSegunRaiz('data-mensaje-titulo', msgTituloEl),
    texto: textoSegunRaiz('data-mensaje-texto', msgTextoEl),
  };
  if (msgChipEl && raiz.getAttribute('data-mensaje-etiqueta') !== null) msgChipEl.textContent = textosMensaje.etiqueta;
  if (msgTituloEl && raiz.getAttribute('data-mensaje-titulo') !== null) msgTituloEl.textContent = textosMensaje.titulo;
  if (msgTextoEl && raiz.getAttribute('data-mensaje-texto') !== null) msgTextoEl.textContent = textosMensaje.texto;
  const etiquetasControl = {
    pausar: raiz.getAttribute('data-control-pausar') || '',
    reanudar: raiz.getAttribute('data-control-reanudar') || '',
    repetir: raiz.getAttribute('data-control-repetir') || '',
  };
  const plantillaAnuncioCapa = raiz.getAttribute('data-anuncio-capa') || '';

  let esMovil = false;
  const registrosImagen = new WeakMap();
  const registrosSvg = new WeakMap();
  const descriptoresImagen = new WeakMap();
  let tarjetaDelta = { x: 0, y: 0 };
  let layoutEscritorio = { W: 540, left: -29, top: 0, marco: 600 };
  let tituloNuevoListo = false;
  let tituloNuevoFallido = false;
  let tituloSaltado = false;
  let tituloNuevoCargando = false;
  let modoTiempoUrl = false;
  let retencionUrlTitulo = false;
  let esperaTituloMs = 0;
  let timerCargaTitulo = 0;
  const opciones = () => ({
    movil: esMovil,
    tarjeta: tarjetaDelta,
    tituloNuevoDisponible: tituloNuevoListo && !tituloSaltado,
    fotoNuevaDisponible: fotoNuevaDisponibleAhora(),
  });

  // ---------- Lectura de poses desde la CSS ----------
  function leerPoses() {
    const anterior = escenario.getAttribute('data-pose');
    const resultado = { home: {}, scattered: {} };
    for (const nombre of ['home', 'scattered']) {
      escenario.setAttribute('data-pose', nombre);
      for (const p of PIEZAS) {
        const cs = vista.getComputedStyle(piezasEl[p]);
        resultado[nombre][p] = {
          x: numeroCss(cs.getPropertyValue('--x'), 0),
          y: numeroCss(cs.getPropertyValue('--y'), 0),
          s: numeroCss(cs.getPropertyValue('--s'), 1),
          r: numeroCss(cs.getPropertyValue('--r'), 0),
        };
      }
    }
    escenario.setAttribute('data-pose', 'foto-suelta');
    const csFoto = vista.getComputedStyle(piezasEl.foto);
    resultado.fotoSuelta = {
      x: numeroCss(csFoto.getPropertyValue('--sx'), 0),
      y: numeroCss(csFoto.getPropertyValue('--sy'), 0),
      s: numeroCss(csFoto.getPropertyValue('--ss'), 1),
      r: numeroCss(csFoto.getPropertyValue('--sr'), 0),
    };
    if (anterior === null) escenario.removeAttribute('data-pose');
    else escenario.setAttribute('data-pose', anterior);
    return resultado;
  }

  // Centro de la tarjeta menos centro de la tarjeta Lago levantada, en cqw. Se mide una
  // vez por layout con offsetLeft/Top (ignoran los transform inline) y se
  // recalcula solo si cambia el marco o la propia tarjeta (p. ej. al cargar la
  // tipografía). Nunca dentro del bucle de animación.
  function medirTarjeta() {
    if (!msgEl || !piezasEl['tarjeta-lago'] || !escenario) return false;
    const ancho = escenario.clientWidth;
    if (!ancho) return false;
    const u = ancho / 100;
    const lago = piezasEl['tarjeta-lago'];
    if (!lago) return false;
    const cx = msgEl.offsetLeft + msgEl.offsetWidth / 2;
    const cy = msgEl.offsetTop + msgEl.offsetHeight / 2;
    // La tarjeta de mensaje sale de la tarjeta Lago mientras está levantada
    // LEVANTAR cqw (3.8 % del lienzo) por encima de su caja.
    const bx = (piezasWrap ? piezasWrap.offsetLeft : 0)
      + lago.offsetLeft + lago.offsetWidth / 2;
    const by = (piezasWrap ? piezasWrap.offsetTop : 0)
      + lago.offsetTop + lago.offsetHeight / 2 - LEVANTAR * u;
    const dx = redondear((bx - cx) / u, 3);
    const dy = redondear((by - cy) / u, 3);
    if (Math.abs(dx - tarjetaDelta.x) < 0.005 && Math.abs(dy - tarjetaDelta.y) < 0.005) return false;
    tarjetaDelta = { x: dx, y: dy };
    return true;
  }

  function esCelular(ancho) {
    return ancho < 560;
  }

  let layoutMovil = null;
  function medirLayoutMovil() {
    if (!esMovil || !zonaEl) {
      layoutMovil = null;
      return false;
    }
    const v = zonaEl.getBoundingClientRect().width;
    const geo = geometriaMovil(v);
    const clave = `${redondear(geo.V, 2)}|${redondear(geo.W, 3)}|${redondear(geo.H, 3)}`;
    if (layoutMovil && layoutMovil.clave === clave) return false;
    layoutMovil = { ...geo, clave };
    return true;
  }

  function medirLayoutEscritorio() {
    if (esMovil || !escenario) return false;
    const W = escenario.clientWidth || 540;
    if (layoutEscritorio && Math.abs(layoutEscritorio.W - W) < 0.02) return false;
    layoutEscritorio = {
      W,
      left: -W * (4.8333 / 90),
      top: 0,
      marco: W / 0.9,
    };
    return true;
  }

  let chipMedidasMovil = { w: 96.8, h: 18.4 };
  function medirChipMovil() {
    if (!chipFotoEl) return false;
    const r = chipFotoEl.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const w = redondear(r.width, 2);
    const h = redondear(r.height, 2);
    if (Math.abs(w - chipMedidasMovil.w) < 0.02 && Math.abs(h - chipMedidasMovil.h) < 0.02) return false;
    chipMedidasMovil = { w, h };
    return true;
  }

  // El prototipo toma el escenario recién aquí (sin JS queda el arte original).
  escenario.removeAttribute('data-moment');
  escenario.setAttribute('data-prototipo', '');
  if (capasWrap) capasWrap.hidden = false;
  if (guiasEscritorio) guiasEscritorio.hidden = false;
  esMovil = esCelular(marco ? marco.getBoundingClientRect().width : Infinity);
  medirLayoutMovil();
  medirLayoutEscritorio();
  medirChipMovil();
  let poses = leerPoses();
  medirTarjeta();

  function visibleAhora() {
    const rect = escenario.getBoundingClientRect();
    const alto = Number(vista.innerHeight) || 0;
    if (rect.height <= 0 || alto <= 0) return true;
    const visible = Math.max(0, Math.min(rect.bottom, alto) - Math.max(rect.top, 0));
    return visible / rect.height >= 0.25;
  }

  const app = {
    modo: 'cargando',
    tiempo: 0,
    tiempoBase: 0,
    pausado: false,
    seleccion: null,
    retorno: null,
    terminado: false,
    capaActual: null,
    capaReducida: null,
    congelado: false,
    gestosListos: { estructura: false, contenido: false, diseno: true },
    oculto: 'IntersectionObserver' in window ? !visibleAhora() : false,
    atrasoReloj: 0,
    reinicio: null,
    restauracion: null,
  };

  let ultimoEstado = null;
  let hoverCapa = null;
  const mascaras = {};

  // ---------- Escritura DOM (solo lo que cambió) ----------
  const animando = new Map();
  let ahora = 0;
  let corriendo = false;
  let silenciarAnimado = false;

  function marcarAnimado(el, tipo) {
    if (!corriendo || esMovil) return;
    if (silenciarAnimado) return;
    animando.set(el, ahora + 280);
    const actual = el.style.willChange;
    let destino = actual;
    if (tipo === 'transform') destino = actual === 'opacity' ? 'transform, opacity' : 'transform';
    else destino = actual === 'transform' ? 'transform, opacity' : 'opacity';
    if (destino !== actual) el.style.willChange = destino;
  }

  const fijador = crearFijador({
    alEscribir: (el, prop) => marcarAnimado(el, prop === 'opacity' ? 'opacity' : 'transform'),
  });
  const { fijar, quitar, tiene: tieneFijado } = fijador;

  function limpiarWillChange() {
    for (const el of animando.keys()) el.style.willChange = '';
    animando.clear();
  }

  // Deja los nodos transitorios (textos de gesto, trazos, clip del título,
  // caret y guía de etiqueta) como en el HTML inicial antes de repetir.
  function limpiarResiduosVisuales() {
    for (const k of CONTENIDO_GEOM.textosOrden) {
      const el = gtextos[k];
      if (!el) continue;
      quitar(el, 'clipPath');
      quitar(el, 'visibility');
      quitar(el, 'opacity');
    }
    for (const camino of caminosEst) {
      quitar(camino.el, 'strokeDashoffset');
      quitar(camino.el, 'visibility');
    }
    for (const grupo of ['viejo', 'nuevo']) {
      for (let li = 0; li < 2; li += 1) {
        const poly = tituloClipPolys[grupo][li];
        if (poly) quitar(poly, 'points');
      }
    }
    const reiniciarLinea = (linea) => {
      if (!linea) return;
      for (const k of ['x1', 'y1', 'x2', 'y2']) {
        quitar(linea, k);
        if (typeof linea.setAttribute === 'function') linea.setAttribute(k, '0');
      }
    };
    reiniciarLinea(caretaLinea);
    reiniciarLinea(etiquetaGuiaLinea);
  }

  let promocionActual = '';
  let promocionIdle = null;
  let promocionTimer = 0;
  function cancelarLiberacionPromocion() {
    if (promocionIdle !== null && typeof vista.cancelIdleCallback === 'function') {
      vista.cancelIdleCallback(promocionIdle);
    }
    promocionIdle = null;
    if (promocionTimer) {
      cancelar(promocionTimer);
      promocionTimer = 0;
    }
  }
  function liberarPromocionSiCorresponde() {
    promocionIdle = null;
    promocionTimer = 0;
    const deseada = promocionMovil(app.modo, Boolean(app.seleccion && app.seleccion.reposo), esMovil);
    if (deseada) return;
    if (promocionActual) {
      escenario.removeAttribute('data-promocion');
      promocionActual = '';
    }
  }
  function programarLiberacionPromocion() {
    if (promocionIdle !== null || promocionTimer) return;
    if (typeof vista.requestIdleCallback === 'function') {
      promocionIdle = vista.requestIdleCallback(() => liberarPromocionSiCorresponde(), { timeout: 250 });
    } else {
      promocionTimer = programar(() => liberarPromocionSiCorresponde(), 0);
    }
  }
  function actualizarPromocionMovil() {
    const deseada = promocionMovil(app.modo, Boolean(app.seleccion && app.seleccion.reposo), esMovil);
    if (deseada) {
      cancelarLiberacionPromocion();
      if (promocionActual !== deseada) {
        promocionActual = deseada;
        escenario.setAttribute('data-promocion', deseada);
      }
      return;
    }
    if (promocionActual) programarLiberacionPromocion();
  }

  function depurarWillChange() {
    for (const [el, expira] of Array.from(animando.entries())) {
      if (expira <= ahora) {
        el.style.willChange = '';
        animando.delete(el);
      }
    }
  }

  function aplicarEstado(estado) {
    ahora = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const zPiezas = zPiezasDe(estado, poses);
    const zGesto = zPiezasGestoDe(estado);
    const zEstado = estado.z || {};
    const zPlaca = zEstado.placa !== undefined ? zEstado.placa : Z_BASE.placa;
    const zDe = (clave, fallback) => String(zEstado[clave] !== undefined ? zEstado[clave] : fallback);
    fijar(originalEl, 'opacity', opacidadCss(estado.original));
    fijar(originalEl, 'z', zDe('original', zPlaca));
    if (originalSombraEl) fijar(originalSombraEl, 'z', zDe('originalSombra', zPlaca));
    if (piezasWrap) fijar(piezasWrap, 'z', zDe('piezas', zPlaca));
    if (quadEl) fijar(quadEl, 'z', zDe('quad', zPlaca));
    if (guiaMovilSvg) fijar(guiaMovilSvg, 'z', zDe('guia', Z_LINEAS));
    if (guiasEscritorio) fijar(guiasEscritorio, 'z', zDe('guia', Z_LINEAS));
    if (capasWrap) fijar(capasWrap, 'z', zDe('capas', Z_CAPAS));
    if (chipFotoEl) fijar(chipFotoEl, 'z', zDe('chip', Z_CHIP));
    if (msgEl) fijar(msgEl, 'z', zDe('mensaje', Z_MENSAJE));
    for (const plano of PLANOS) {
      const ref = planosEl[plano];
      const v = estado.planos[plano];
      if (!ref) continue;
      const el = ref.el;
      fijar(el, 'transform', `translate(${cqwCss(v.x)}, ${cqwCss(v.y)}) scale(${redondear(v.s, 4)})`);
      fijar(el, 'opacity', opacidadCss(opacidadVisiblePlano(estado, plano)));
      fijar(el, 'z', String(estado.z[plano] || Z_BASE[plano]));
      // La imagen original del plano queda siempre opaca como base y como
      // fuente única de la sombra de plano; la capa de gesto (encima) es la
      // que se funde con opacidad 1 - original.
      if (ref.original) fijar(ref.original, 'opacity', '1');
      if (plano === 'estructura' || plano === 'contenido') {
        const gestoEl = gestoEls[plano];
        if (gestoEl) {
          const g = estado.gestos[plano];
          const capaOp = clamp01(1 - (g ? g.original : 1));
          const mostrar = capaOp > 0.0005 && app.gestosListos[plano] === true;
          fijar(gestoEl, 'opacity', opacidadCss(capaOp));
          fijar(gestoEl, 'visibility', mostrar ? 'visible' : 'hidden');
        }
      }
    }
    // Capas de gesto (viven dentro de su plano): sólo visibles mientras el
    // gesto de esa capa está en curso y sus imágenes están decodificadas.
    const gE = estado.gestos.estructura;
    fijar(placaEstEl, 'opacity', '1');
    fijar(trazosSvgEl, 'opacity', '1');
    const trazosActivos = (1 - clamp01(gE.original)) > 0.0005
      || GES_ESTRUCTURA.trazos.some((tr) => (gE.progreso[tr.id] === undefined ? 1 : gE.progreso[tr.id]) < 0.999);
    if (trazosActivos) {
      for (const camino of caminosEst) {
        const pTrazo = clamp01(gE.progreso[camino.id] === undefined ? 1 : gE.progreso[camino.id]);
        fijar(camino.el, 'strokeDashoffset', pTrazo <= 0 ? '1.001' : String(redondear(1 - pTrazo, 4)));
        fijar(camino.el, 'visibility', pTrazo <= 0 ? 'hidden' : 'visible');
      }
    }
    const gC = estado.gestos.contenido;
    fijar(gestoContEl, 'transform', `translateY(${cqwCss(gC.placaY)})`);
    fijar(placaContEl, 'opacity', '1');
    for (const k of CONTENIDO_GEOM.piezasOrden) {
      const q = gC.piezas[k];
      const pe = gpiezas[k];
      if (!q || !pe) continue;
      fijar(pe.el, 'transform', `translate(${cqwCss(q.x)}, ${cqwCss(q.y)}) scale(${redondear(q.s, 4)}) rotate(${redondear(q.r, 4)}deg)`);
      fijar(pe.el, 'z', String(zGesto[k] !== undefined ? zGesto[k] : 1));
      fijar(pe.el, 'opacity', opacidadCss(q.o));
      const [opGCasa, opGSuelta] = pe.casa && pe.suelta
        ? opacidadesParCortes(imagenListaPara(pe.casa), imagenListaPara(pe.suelta), q.casa, q.suelta)
        : [q.casa, q.suelta];
      fijar(pe.casa, 'opacity', opacidadCss(opGCasa));
      fijar(pe.casa, 'transform', cssTransformCorte('casa', q));
      fijar(pe.suelta, 'opacity', opacidadCss(opGSuelta));
      fijar(pe.suelta, 'transform', cssTransformCorte('suelta', q));
      fijar(pe.sombra, 'opacity', opacidadCss(q.sombra * SOMBRA_ALFA));
      fijar(pe.sombra, 'transform', `translate(0cqw, ${cqwCss(SOMBRA_DY)}) scale(${redondear(q.sombraEscala, 4)})`);
    }
    const textosActivos = (1 - clamp01(gC.original)) > 0.0005
      || CONTENIDO_GEOM.textosOrden.some((k) => (gC.textos[k] ? gC.textos[k].p : 1) < 0.999);
    if (textosActivos) {
      for (const k of CONTENIDO_GEOM.textosOrden) {
        const pTexto = clamp01(gC.textos[k] ? gC.textos[k].p : 1);
        const el = gtextos[k];
        if (!el) continue;
        fijar(el, 'opacity', '1');
        const poly = clipContenido(k, pTexto);
        if (!poly) {
          fijar(el, 'clipPath', 'none');
          fijar(el, 'visibility', 'visible');
        } else if (poly.length === 0) {
          fijar(el, 'clipPath', 'polygon(0% 0%)');
          fijar(el, 'visibility', 'hidden');
        } else {
          fijar(el, 'clipPath', 'polygon(' + poly.map(([x, y]) => `${x}% ${y}%`).join(', ') + ')');
          fijar(el, 'visibility', 'visible');
        }
      }
    }
    const placa = estado.planos.placa;
    fijar(piezasWrap, 'transform', `translate(${cqwCss(placa.x)}, ${cqwCss(placa.y)}) scale(${redondear(placa.s, 4)})`);
    fijar(piezasWrap, 'opacity', opacidadCss(placa.o));
    for (const p of PIEZAS) {
      const el = piezasEl[p];
      const v = estado.piezas[p];
      const e = imgs[p];
      fijar(el, 'transform', `translate(${cqwCss(v.x)}, ${cqwCss(v.y)}) scale(${redondear(v.s, 4)}) rotate(${redondear(v.r, 4)}deg)`);
      fijar(el, 'z', String(zPiezas[p] !== undefined ? zPiezas[p] : 1));
      fijar(el, 'opacity', opacidadCss(v.o * estado.comp));
      // Los cortes de casa y suelto de la misma foto/pieza usan la misma
      // transformación (transformCorte): viajan juntos durante el cruce y no
      // queda ninguna copia quieta en la caja.
      const [opCasa, opSuelta] = e.casa && e.suelta
        ? opacidadesParCortes(imagenListaPara(e.casa), imagenListaPara(e.suelta), v.casa, v.suelta)
        : [v.casa, v.suelta];
      const [opNueva, opNuevaSuelta] = e.nueva && e.nuevaSuelta
        ? opacidadesParCortes(imagenListaPara(e.nueva), imagenListaPara(e.nuevaSuelta), v.nueva, v.nuevaSuelta)
        : [v.nueva, v.nuevaSuelta];
      if (e.casa) {
        fijar(e.casa, 'opacity', opacidadCss(opCasa));
        fijar(e.casa, 'transform', cssTransformCorte('casa', v));
      }
      if (e.suelta) {
        fijar(e.suelta, 'opacity', opacidadCss(opSuelta));
        fijar(e.suelta, 'transform', cssTransformCorte('suelta', v));
      }
      if (e.nueva) {
        fijar(e.nueva, 'opacity', opacidadCss(opNueva));
        fijar(e.nueva, 'transform', cssTransformCorte('nueva', v));
      }
      if (e.nuevaSuelta) {
        fijar(e.nuevaSuelta, 'opacity', opacidadCss(opNuevaSuelta));
        fijar(e.nuevaSuelta, 'transform', cssTransformCorte('nuevaSuelta', v));
      }
      // Sombras: siempre debajo de todos los cortes (DOM + z-index). La de la
      // original sigue su corte suelto (sx/sy/ss/sr) y la de la nueva el suyo
      // (nx/ny/ns/nr).
      if (e.sombra) {
        fijar(e.sombra, 'opacity', opacidadCss(v.sombra * SOMBRA_ALFA));
        fijar(e.sombra, 'transform', `translate(${cqwCss(v.sx)}, ${cqwCss(v.sy + SOMBRA_DY)}) scale(${redondear(v.ss * v.sombraEscala, 4)}) rotate(${redondear(v.sr, 4)}deg)`);
      }
      if (e.sombraNueva) {
        fijar(e.sombraNueva, 'opacity', opacidadCss(v.sombraNueva * SOMBRA_ALFA));
        fijar(e.sombraNueva, 'transform', `translate(${cqwCss(v.nx)}, ${cqwCss(v.ny + SOMBRA_DY)}) scale(${redondear(v.ns * v.sombraNuevaEscala, 4)}) rotate(${redondear(v.nr, 4)}deg)`);
      }
      if (e.tenue) fijar(e.tenue, 'opacity', opacidadCss(v.tenue));
    }
    // Título editable: un arte viejo y uno nuevo, nunca visibles a la vez.
    // Se recortan por letras (polígonos de prefijo por línea) sólo mientras se
    // editan; completos vuelven a clip-path:none. El caret vive en la pieza.
    const tituloVisual = estado.titulo || tituloCompletoVisual(estado.tituloNuevo === true);
    const gruposTitulo = [['viejo', tituloViejoEl], ['nuevo', tituloNuevoEl]];
    for (const [grupo, img] of gruposTitulo) {
      if (!img) continue;
      const g = tituloVisual[grupo] || { o: 0, letras: [0, 0] };
      const letras = g.letras || [0, 0];
      const total = letras[0] + letras[1];
      const visible = g.o > 0.0005 && total > 0;
      fijar(img, 'opacity', opacidadCss(visible ? g.o : 0));
      if (!visible) {
        fijar(img, 'clipPath', 'none');
        continue;
      }
      const n = letrasTitulo(grupo);
      const completo = letras[0] >= n[0] && letras[1] >= n[1];
      if (completo) {
        fijar(img, 'clipPath', 'none');
        continue;
      }
      fijar(img, 'clipPath', `url(#${idsRaiz.ids.clipTitulo[grupo]})`);
      for (let li = 0; li < 2; li += 1) {
        const poly = clipTituloLinea(grupo, li, letras[li]);
        const target = tituloClipPolys[grupo][li];
        if (!target) continue;
        if (!poly.length) {
          fijar(target, 'points', '');
        } else {
          fijar(target, 'points', poly.map(([x, y]) => `${redondear(x / 100, 5)},${redondear(y / 100, 5)}`).join(' '));
        }
      }
    }
    const caret = tituloVisual.caret || { o: 0 };
    if (caretaEl) fijar(caretaEl, 'opacity', opacidadCss(caret.o || 0));
    if (caretaLinea && caret.o > 0.0005) {
      const c = caretaTitulo(caret.fuente || 'viejo', caret.linea || 0, caret.indice || 0);
      fijar(caretaLinea, 'x1', String(c.x1));
      fijar(caretaLinea, 'y1', String(c.y1));
      fijar(caretaLinea, 'x2', String(c.x2));
      fijar(caretaLinea, 'y2', String(c.y2));
    }

    fijar(quadEl, 'opacity', opacidadCss(estado.quad * estado.comp));
    const modoEtiqueta = estado.chip && estado.chip.modo === 'titulo' ? 'titulo' : 'foto';
    if (escenario.dataset.etiqueta !== modoEtiqueta) escenario.dataset.etiqueta = modoEtiqueta;
    fijar(chipFotoEl, 'opacity', opacidadCss(estado.chip.o * estado.comp));
    fijar(chipFotoEl, 'transform', esMovil
      ? `scale(${redondear(estado.chip.s, 4)})`
      : (modoEtiqueta === 'titulo'
        ? `scale(${redondear(estado.chip.s, 4)})`
        : `translateY(-50%) scale(${redondear(estado.chip.s, 4)})`));
    if (etiquetaGuiaEl) {
      if (modoEtiqueta === 'titulo' && estado.chip.o > 0.0005) {
        const datos = esMovil
          ? { geo: layoutMovil || geometriaMovil(390), ancho: chipMedidasMovil.w, alto: chipMedidasMovil.h }
          : { marco: layoutEscritorio.marco, ancho: chipMedidasMovil.w, alto: chipMedidasMovil.h };
        const ge = geometriaEtiquetaTitulo(esMovil ? 'movil' : 'escritorio', datos);
        if (etiquetaGuiaLinea) {
          fijar(etiquetaGuiaLinea, 'x1', String(ge.guia.x1));
          fijar(etiquetaGuiaLinea, 'y1', String(ge.guia.y1));
          fijar(etiquetaGuiaLinea, 'x2', String(ge.guia.x2));
          fijar(etiquetaGuiaLinea, 'y2', String(ge.guia.y2));
        }
        fijar(etiquetaGuiaEl, 'opacity', opacidadCss(estado.chip.o * estado.comp));
      } else {
        fijar(etiquetaGuiaEl, 'opacity', '0');
      }
    }
    fijar(msgEl, 'opacity', opacidadCss(estado.mensaje.o * estado.comp));
    fijar(msgEl, 'transform', `translate(${cqwCss(estado.mensaje.x)}, ${cqwCss(estado.mensaje.y)}) scale(${redondear(estado.mensaje.s, 4)})`);

    if (esMovil && originalSombraEl) {
      fijar(originalSombraEl, 'opacity', opacidadCss(estado.original));
    } else if (originalSombraEl) {
      quitar(originalSombraEl, 'opacity');
    }
    if (esMovil && layoutMovil && estado.nombres) {
      aplicarMovil(estado);
    } else {
      // Escritorio: limpiar TODO lo que la rama móvil pudo escribir inline/attr.
      if (guiaMovilSvg) quitar(guiaMovilSvg, 'viewBox');
      for (const c of CAPAS) {
        const path = guiasMoviles[c];
        if (!path) continue;
        quitar(path, 'd');
        quitar(path, 'strokeDashoffset');
        quitar(path, 'dataSeleccionada');
      }
      // La guía del chip vuelve a los extremos estáticos de escritorio; si no
      // hubo paso por móvil no se toca (el HTML ya los trae).
      if (quadGuiaLine && tieneFijado(quadGuiaLine, 'x1')) {
        fijar(quadGuiaLine, 'x1', '69.307');
        fijar(quadGuiaLine, 'y1', '23.319');
        fijar(quadGuiaLine, 'x2', '79.2');
        fijar(quadGuiaLine, 'y2', '24');
      }
    }

    // Riel de capas: cada botón sigue el plano en escritorio o su slot en
    // celular. Las líneas se escriben aparte con el helper puro (caja ↔ plano
    // vivos) para que nunca queden retraídas ni despegadas.
    for (const capa of CAPAS) {
      const plano = CAPA_A_PLANO[capa];
      const btn = botonesCapa[capa];
      const uiCapa = estado.capas && estado.capas[capa] ? estado.capas[capa] : { o: 1, guia: 1 };
      const movil = Boolean(esMovil && layoutMovil && estado.nombres);
      const oCaja = movil ? estado.nombres.cajas[capa] : uiCapa.o;
      if (!btn) continue;
      const slot = movil ? Math.max(0, estado.nombres.orden.indexOf(capa)) : 0;
      const caja = movil ? cajaNombreMovil(slot, layoutMovil) : null;
      const s = estado.planos[plano];
      const transformBtn = !movil && estado.pila
        ? `translateY(${cqwCss(s.y * 0.9)})`
        : 'translateY(0cqw)';
      const zBtn = estado.pila && estado.capa === capa ? '2' : '1';
      aplicarEstiloBotonCapa(fijar, quitar, btn, {
        movil,
        caja,
        transform: transformBtn,
        opacidad: opacidadCss(oCaja),
        z: zBtn,
      });
    }
    escribirGuiasEstado(estado, {
      esMovil,
      layoutMovil,
      guiasCapa,
      guiasMoviles,
      fijar,
      quitar,
      marco: layoutEscritorio ? layoutEscritorio.marco : 600,
      dpr: vista.devicePixelRatio ? vista.devicePixelRatio : 1,
      capaSel: capaSeleccionadaDeEstado(estado),
    });
  }

  function aplicarMovil(estado) {
    if (!layoutMovil) return;
    if (guiaMovilSvg) fijar(guiaMovilSvg, 'viewBox', `0 0 ${redondear(layoutMovil.V, 2)} ${redondear(layoutMovil.H, 2)}`);
    if (quadGuiaLine) {
      const chip = chipMovil(layoutMovil, chipMedidasMovil.w, chipMedidasMovil.h);
      fijar(quadGuiaLine, 'x1', String(redondear(chip.leader.x, 2)));
      fijar(quadGuiaLine, 'y1', String(redondear(chip.leader.y1, 2)));
      fijar(quadGuiaLine, 'x2', String(redondear(chip.leader.x, 2)));
      fijar(quadGuiaLine, 'y2', String(redondear(chip.leader.y2, 2)));
    }
  }

  // ---------- Estado actual y reloj ----------
  function estadoActual() {
    const o = opciones();
    switch (app.modo) {
      case 'reducido':
        return app.capaReducida ? estadoObjetivoCapa(poses, app.capaReducida, o) : estadoReposo(poses, o);
      case 'cargando':
        return estadoEn(0, poses, o);
      case 'reinicio':
        return app.reinicio && app.reinicio.estado ? app.reinicio.estado : estadoFinal(poses, o);
      case 'capas': {
        const s = app.seleccion;
        if (!s) return estadoReposo(poses, o);
        return estadoCapa(s.ms, s.inicio, poses, s.destino, { ...o, gestoDisponible: s.gestoDisponible !== false });
      }
      case 'retorno':
        return estadoRetorno(app.retorno ? app.retorno.ms : DURACION_RETORNO, app.retorno.inicio, poses, o);
      case 'fin':
        return estadoEn(tiemposDe(o).finCiclo, poses, o);
      default:
        return estadoEn(app.tiempo, poses, o);
    }
  }

  const ui = { quieto: null, controlEstado: null, controlEtiqueta: null, controlOculto: null };

  function actualizarUI(estado) {
    const capaSel = capaSeleccionadaDeEstado(estado);
    for (const capa of CAPAS) {
      const btn = botonesCapa[capa];
      if (!btn) continue;
      const pressed = String(capa === capaSel);
      if (btn.getAttribute('aria-pressed') !== pressed) btn.setAttribute('aria-pressed', pressed);
      const guia = guiasCapa[capa];
      if (guia && guia.getAttribute('data-presionada') !== pressed) guia.setAttribute('data-presionada', pressed);
    }
    if (botonControl) {
      const b = estadoControl({ modo: app.modo, pausado: app.pausado, terminado: app.terminado }, etiquetasControl);
      const oculto = Boolean(b.oculto);
      if (ui.controlOculto !== oculto) {
        ui.controlOculto = oculto;
        botonControl.hidden = oculto;
      }
      if (!oculto) {
        if (ui.controlEstado !== b.estado) {
          ui.controlEstado = b.estado;
          botonControl.dataset.estado = b.estado;
        }
        if (ui.controlEtiqueta !== b.etiqueta) {
          ui.controlEtiqueta = b.etiqueta;
          botonControl.setAttribute('aria-label', b.etiqueta);
        }
      }
    }
  }

  function esQuieto(estado) {
    if (app.modo === 'fin' || app.modo === 'reinicio') return true;
    if (app.modo === 'capas') {
      if (app.seleccion && app.seleccion.reposo) return true;
      if (estado && estado.quieto === true) return true;
    }
    if (app.modo === 'auto' && app.pausado) return esEstadoQuieto(estado, poses, opciones());
    return false;
  }

  function opacidadArte() {
    if (app.modo === 'reinicio' && app.reinicio) {
      return opacidadReinicio(app.reinicio.ms, app.reinicio.duracion, app.reinicio.opacidadInicial);
    }
    if (app.restauracion) {
      return opacidadRestauracion(app.restauracion.desde, app.restauracion.ms, app.restauracion.duracion);
    }
    return 1;
  }

  function aplicarOpacidadArte() {
    const v = opacidadArte();
    if (v >= 1) escenario.style.removeProperty('opacity');
    else escenario.style.setProperty('opacity', opacidadCss(v));
  }

  function render() {
    if (destruido) return;
    const estado = estadoActual();
    ultimoEstado = estado;
    actualizarPromocionMovil();
    aplicarEstado(estado);
    aplicarOpacidadArte();
    actualizarUI(estado);
    const quieto = esQuieto(estado);
    if (ui.quieto !== quieto) {
      ui.quieto = quieto;
      if (quieto) escenario.setAttribute('data-quieto', '');
      else escenario.removeAttribute('data-quieto');
    }
    if (!quieto) aplicarHover(null);
    depurarWillChange();
  }

  function debeCorrer() {
    if (destruido || app.congelado) return false;
    if (app.modo === 'reducido' || app.modo === 'fin' || app.modo === 'cargando') return false;
    if ((app.modo === 'auto' || app.modo === 'reinicio') && app.pausado) return false;
    if (app.oculto || doc.hidden || doc.visibilityState === 'hidden') return false;
    if (app.restauracion) return true;
    if (app.modo === 'capas' && app.seleccion && app.seleccion.reposo) return false;
    if (modoTiempoUrl && retencionUrlTitulo && !tituloNuevoListo && !tituloNuevoFallido) return false;
    return true;
  }

  let rafId = null;
  let ultimoTs = null;

  function iniciarReloj() {
    if (rafId !== null || !debeCorrer()) return;
    corriendo = true;
    ultimoTs = null;
    app.atrasoReloj = 0;
    rafId = vista.requestAnimationFrame(tic);
  }

  function detenerReloj() {
    if (rafId !== null) {
      vista.cancelAnimationFrame(rafId);
      rafId = null;
    }
    ultimoTs = null;
    app.atrasoReloj = 0;
    corriendo = false;
    limpiarWillChange();
  }

  function sincronizarReloj() {
    if (debeCorrer()) iniciarReloj();
    else detenerReloj();
  }

  // Reset completo para la repetición: vuelve a t = 0 desde la entrada y limpia
  // selección, orden/z, mensaje, título, foto, chip, gestos, hover, promoción de
  // will-change y banderas de retención de URL/título. No toca el foco.
  function reiniciarPasada() {
    limpiarWillChange();
    cancelarLiberacionPromocion();
    if (promocionActual) {
      escenario.removeAttribute('data-promocion');
      promocionActual = '';
    }
    aplicarHover(null);
    modoTiempoUrl = false;
    retencionUrlTitulo = false;
    esperaTituloMs = 0;
    tituloSaltado = false;
    if (timerCargaTitulo) {
      cancelar(timerCargaTitulo);
      timerCargaTitulo = 0;
    }
    if (!tituloNuevoListo && !tituloNuevoCargando && !tituloNuevoFallido) programarCargaTitulo();
    app.modo = 'auto';
    app.tiempo = 0;
    app.tiempoBase = 0;
    app.pausado = false;
    app.seleccion = null;
    app.retorno = null;
    app.terminado = false;
    app.capaActual = null;
    app.capaReducida = null;
    app.congelado = false;
    app.reinicio = null;
    app.restauracion = null;
    app.atrasoReloj = 0;
    limpiarResiduosVisuales();
    escenario.style.removeProperty('opacity');
  }

  // Repetir: congela el estado final como instantánea y lo desvanece 320 ms;
  // el reset y el reordenamiento ocurren recién al terminar el velo.
  function iniciarRepeticion() {
    const estado = ultimoEstado || estadoActual();
    const opacidad = opacidadArte();
    const tp = tiemposDe(opciones());
    detenerReloj();
    cancelarLiberacionPromocion();
    if (promocionActual) {
      escenario.removeAttribute('data-promocion');
      promocionActual = '';
    }
    limpiarWillChange();
    aplicarHover(null);
    app.modo = 'reinicio';
    app.reinicio = { ms: 0, duracion: DURACION_REINICIO, estado, opacidadInicial: opacidad };
    app.restauracion = null;
    app.pausado = false;
    app.seleccion = null;
    app.retorno = null;
    app.congelado = false;
    app.terminado = false;
    app.tiempoBase = tp.finCiclo;
    app.tiempo = tp.finCiclo;
    render();
    sincronizarReloj();
  }

  function tic(ts) {
    rafId = null;
    if (!debeCorrer()) {
      corriendo = false;
      limpiarWillChange();
      ultimoTs = null;
      return;
    }
    const dtCrudo = ultimoTs === null ? 0 : ts - ultimoTs;
    ultimoTs = ts;
    const avanceReloj = pasoRelojSuave(dtCrudo, app.atrasoReloj);
    app.atrasoReloj = avanceReloj.atraso;
    const dt = avanceReloj.paso;
    if (app.restauracion) {
      app.restauracion.ms = Math.min(app.restauracion.duracion, app.restauracion.ms + dt);
      if (app.restauracion.ms >= app.restauracion.duracion) app.restauracion = null;
    }
    let silenciarRender = false;
    if (app.modo === 'reinicio' && app.reinicio) {
      app.reinicio.ms = Math.min(app.reinicio.duracion, app.reinicio.ms + dt);
      if (app.reinicio.ms >= app.reinicio.duracion) {
        reiniciarPasada();
        ultimoTs = null;
        silenciarRender = true;
      }
    } else if (app.modo === 'auto') {
      const tp = tiemposDe(opciones());
      const finCiclo = tp.finCiclo;
      let paso = dt;
      if (!tituloNuevoListo && !tituloSaltado) {
        if (app.tiempo < tp.titulo) {
          const falta = tp.titulo - app.tiempo;
          if (paso >= falta) {
            app.tiempo = tp.titulo;
            paso -= falta;
            const r = resolverEsperaTitulo(false, esperaTituloMs, paso);
            esperaTituloMs = r.espera;
            if (r.fase === 'saltar') {
              tituloSaltado = true;
              esperaTituloMs = 0;
              paso = r.avance;
            } else {
              paso = 0;
            }
          }
        } else if (Math.abs(app.tiempo - tp.titulo) < 1e-6) {
          const r = resolverEsperaTitulo(false, esperaTituloMs, paso);
          esperaTituloMs = r.espera;
          if (r.fase === 'saltar') {
            tituloSaltado = true;
            esperaTituloMs = 0;
            paso = r.avance;
          } else {
            paso = 0;
          }
        }
      } else if (tituloNuevoListo) {
        esperaTituloMs = 0;
      }
      app.tiempo = Math.min(finCiclo, app.tiempo + paso);
      if (app.tiempo >= finCiclo) {
        app.modo = 'fin';
        app.terminado = true;
      }
    } else if (app.modo === 'capas' && app.seleccion) {
      app.seleccion.ms = Math.min(app.seleccion.duracion, app.seleccion.ms + dt);
      if (app.seleccion.ms >= app.seleccion.duracion) app.seleccion.reposo = true;
    } else if (app.modo === 'retorno' && app.retorno) {
      app.retorno.ms = Math.min(DURACION_RETORNO, app.retorno.ms + dt);
      if (app.retorno.ms >= DURACION_RETORNO) {
        const r = app.retorno;
        app.retorno = null;
        if (r.fin) {
          app.modo = 'fin';
          app.tiempo = tiemposDe(opciones()).finCiclo;
          app.terminado = true;
        } else {
          app.modo = 'auto';
          app.tiempo = r.beat;
        }
      }
    }
    if (silenciarRender) silenciarAnimado = true;
    render();
    if (silenciarRender) silenciarAnimado = false;
    if (debeCorrer()) rafId = vista.requestAnimationFrame(tic);
    else {
      corriendo = false;
      limpiarWillChange();
      ultimoTs = null;
    }
  }

  // ---------- Anuncio solo en selección manual ----------
  let anuncioTimer = 0;
  function anunciarCapa(destino) {
    if (!anuncio) return;
    cancelar(anuncioTimer);
    anuncio.textContent = '';
    const btn = botonesCapa[destino];
    const textoBtn = btn ? btn.querySelector('.hero-capas-capa__texto') : null;
    const nombre = textoBtn
      ? String(textoBtn.textContent || '').trim()
      : (btn ? String(btn.textContent || '').trim() : '');
    const frase = plantillaAnuncioCapa.replace(/\{capa\}/g, nombre);
    anuncioTimer = programar(() => { anuncio.textContent = frase; }, 40);
  }

  // Toda imagen del escenario queda oculta por CSS hasta que exista, cargue y
  // se decodifique (data-lista). Un error de red reintenta acotado (600 ms y
  // 2000 ms) y un decode rechazado con imagen completa no es error. No quedan
  // timers colgados después del éxito ni del fallo definitivo.
  function descriptorFuentesImagen(img) {
    const picture = img && typeof img.closest === 'function' ? img.closest('picture') : null;
    const sources = picture
      ? Array.from(picture.children || []).filter((n) => n.tagName && n.tagName.toLowerCase() === 'source')
      : [];
    return {
      src: img.getAttribute('src'),
      srcset: img.getAttribute('srcset'),
      dataSrc: img.getAttribute('data-src'),
      dataSrcM: img.getAttribute('data-src-m'),
      dataSrcAvif: img.getAttribute('data-src-avif'),
      dataSrcMAvif: img.getAttribute('data-src-m-avif'),
      sources: sources.map((el) => ({ el, srcset: el.getAttribute('srcset') })),
    };
  }

  let soporteAvifActual = false;
  let soporteAvifPromesa = null;
  function soporteAvif() {
    if (!soporteAvifPromesa) soporteAvifPromesa = probarSoporteAvif();
    return soporteAvifPromesa;
  }

  function reintentarFuentesImagen(img) {
    const descriptor = descriptoresImagen.get(img);
    if (!descriptor) return;
    const plan = planReintentoImagen(descriptor, esMovil, soporteAvifActual);
    img.removeAttribute('src');
    img.removeAttribute('srcset');
    for (const s of descriptor.sources) {
      if (s.el) s.el.removeAttribute('srcset');
    }
    for (let i = 0; i < descriptor.sources.length; i += 1) {
      const s = descriptor.sources[i];
      const srcset = plan.sources && plan.sources[i] ? plan.sources[i].srcset : null;
      if (s.el && srcset !== null && srcset !== undefined) s.el.setAttribute('srcset', srcset);
    }
    if (plan.srcset !== null && plan.srcset !== undefined) img.setAttribute('srcset', plan.srcset);
    if (plan.src !== null && plan.src !== undefined) img.setAttribute('src', plan.src);
  }

  function imagenListaPara(el) {
    if (!el) return false;
    const rec = registrosImagen.get(el);
    if (rec) return rec.estado().listo;
    return Boolean(el.dataset && el.dataset.lista !== undefined && el.dataset.error === undefined);
  }

  function fotoNuevaDisponibleAhora() {
    const a = imgs.foto ? imgs.foto.nueva : null;
    const b = imgs.foto ? imgs.foto.nuevaSuelta : null;
    const ra = a ? registrosImagen.get(a) : null;
    const rb = b ? registrosImagen.get(b) : null;
    if (!ra && !rb) return true;
    const ea = ra ? ra.estado() : null;
    const eb = rb ? rb.estado() : null;
    if ((ea && ea.listo) || (eb && eb.listo)) return true;
    const fa = ra ? Boolean(ea.fallido) : true;
    const fb = rb ? Boolean(eb.fallido) : true;
    return !(fa && fb);
  }

  function avisarCambioImagen() {
    if (destruido) return;
    // Cualquier cambio de imagen debe reflejarse también en los estados
    // estáticos (reducido, pausa, fin, ?t/?capa congelado, fuera de pantalla
    // y transición desde cargando). sincronizarReloj() no inicia bucle si el
    // estado no debe correr.
    render();
    sincronizarReloj();
  }

  function marcarCuandoLista(img) {
    if (!img) return null;
    if (registrosImagen.has(img)) return registrosImagen.get(img);
    if (!imagenesRegistradas.includes(img)) imagenesRegistradas.push(img);
    const descriptor = descriptorFuentesImagen(img);
    descriptoresImagen.set(img, descriptor);
    const rec = crearRecuperadorImagen({
      imagen: img,
      programar: (fn, ms) => programar(fn, ms),
      cancelar: (id) => cancelar(id),
      reintentar: () => reintentarFuentesImagen(img),
      alError: () => {
        delete img.dataset.lista;
        img.dataset.error = '';
        recalcularGestosListos();
        avisarCambioImagen();
      },
      alFallo: () => {
        img.dataset.error = '';
        recalcularGestosListos();
        avisarCambioImagen();
      },
      alLista: () => {
        img.dataset.lista = '';
        delete img.dataset.error;
        recalcularGestosListos();
        avisarCambioImagen();
      },
    });
    registrosImagen.set(img, rec);
    rec.iniciar();
    return rec;
  }

  // Carga diferida de las imágenes de los gestos (después del primer pintado).
  let gestosCargados = false;
  let lineasSvgEl = null;
  const imagenesRegistradas = [];
  const imagenesSvgRegistradas = [];

  function registrarImagenSvg(im, forzar = false) {
    if (!im) return null;
    if (registrosSvg.has(im) && !forzar) return registrosSvg.get(im);
    if (forzar) {
      const old = registrosSvg.get(im);
      if (old && typeof old.anular === 'function') old.anular();
      im.removeAttribute('href');
      delete im.dataset.lista;
      delete im.dataset.error;
    } else if (!imagenesSvgRegistradas.includes(im)) {
      imagenesSvgRegistradas.push(im);
    }
    const descriptor = {
      href: im.getAttribute('href'),
      dataHref: im.getAttribute('data-href'),
      dataHrefM: im.getAttribute('data-href-m'),
      dataHrefAvif: im.getAttribute('data-href-avif'),
      dataHrefMAvif: im.getAttribute('data-href-m-avif'),
    };
    const probe = new Image();
    let urlCargada = null;
    const cargarProbe = () => {
      const plan = planReintentoImagen(descriptor, esMovil, soporteAvifActual);
      urlCargada = plan.href;
      probe.removeAttribute('src');
      if (urlCargada !== null && urlCargada !== undefined) probe.src = urlCargada;
    };
    const rec = crearRecuperadorImagen({
      imagen: probe,
      programar: (fn, ms) => programar(fn, ms),
      cancelar: (id) => cancelar(id),
      reintentar: () => {
        im.removeAttribute('href');
        delete im.dataset.lista;
        cargarProbe();
      },
      alError: () => {
        im.removeAttribute('href');
        delete im.dataset.lista;
        im.dataset.error = '';
        recalcularGestosListos();
        avisarCambioImagen();
      },
      alFallo: () => {
        im.removeAttribute('href');
        im.dataset.error = '';
        recalcularGestosListos();
        avisarCambioImagen();
      },
      alLista: () => {
        if (urlCargada !== null && urlCargada !== undefined) im.setAttribute('href', urlCargada);
        delete im.dataset.error;
        im.dataset.lista = '';
        recalcularGestosListos();
        avisarCambioImagen();
      },
    });
    registrosSvg.set(im, rec);
    cargarProbe();
    rec.iniciar();
    return rec;
  }

  function rearmarImagenesPorLayout() {
    for (const img of imagenesRegistradas) {
      if (!descriptoresImagen.has(img)) continue;
      const old = registrosImagen.get(img);
      if (old && typeof old.anular === 'function') old.anular();
      delete img.dataset.lista;
      delete img.dataset.error;
      reintentarFuentesImagen(img);
      registrosImagen.delete(img);
      marcarCuandoLista(img);
    }
    for (const im of imagenesSvgRegistradas) {
      if (registrosSvg.has(im)) registrarImagenSvg(im, true);
    }
  }

  function recalcularGestosListos() {
    if (!gestosCargados) return;
    const listoSvg = (el) => {
      const rec = el ? registrosSvg.get(el) : null;
      return rec ? rec.estado().listo : false;
    };
    const okLineas = lineasSvgEl ? listoSvg(lineasSvgEl) : false;
    const okEst = Boolean(placaEstEl && imagenListaPara(placaEstEl));
    const okCont = Boolean(placaContEl && imagenListaPara(placaContEl))
      && Object.values(gpiezas).every((p) => imagenListaPara(p.casa) || imagenListaPara(p.suelta))
      && Object.values(gtextos).every((el) => imagenListaPara(el));
    app.gestosListos.estructura = Boolean(okLineas && okEst);
    app.gestosListos.contenido = Boolean(okCont);
  }

  function asignarFuentesGesto() {
    for (const el of escenario.querySelectorAll('.hero-capas-gesto img[data-src]')) {
      let fuente = esMovil && el.dataset.srcM ? el.dataset.srcM : el.dataset.src;
      if (soporteAvifActual) {
        if (esMovil && el.dataset.srcMAvif) fuente = el.dataset.srcMAvif;
        else if (!esMovil && el.dataset.srcAvif) fuente = el.dataset.srcAvif;
      }
      if (!el.getAttribute('src')) el.src = fuente;
      marcarCuandoLista(el);
    }
    for (const im of escenario.querySelectorAll('.hero-capas-gesto image[data-href]')) {
      if (!lineasSvgEl) lineasSvgEl = im;
      registrarImagenSvg(im);
    }
  }

  function decodificarLista(lista) {
    const items = lista.filter(Boolean);
    if (!items.length) return Promise.resolve(false);
    return Promise.all(items.map((img) => {
      const rec = registrosImagen.get(img) || marcarCuandoLista(img);
      return rec ? rec.cuandoTermine() : Promise.resolve(false);
    })).then((oks) => oks.every(Boolean));
  }

  function cargarImagenesGesto() {
    if (gestosCargados) return;
    gestosCargados = true;
    soporteAvif().then((ok) => {
      if (destruido) return;
      soporteAvifActual = Boolean(ok);
      asignarFuentesGesto();
      recalcularGestosListos();
    });
  }

  let gestosProgramados = false;
  function programarCargaGestos() {
    if (gestosCargados || gestosProgramados) return;
    gestosProgramados = true;
    // Primer grupo: todas las imágenes eager del escenario (las del pasillo
    // automático). Recién cuando cada una queda lista o falla definitivamente
    // arrancan las imágenes perezosas de los gestos.
    const esperas = [];
    for (const img of escenario.querySelectorAll('img[src]')) {
      const rec = registrosImagen.get(img);
      if (rec) esperas.push(rec.cuandoTermine());
    }
    Promise.all(esperas).then(() => {
      if (!destruido) cargarImagenesGesto();
    });
  }

  // Carga perezosa y priorizada del título nuevo: debe estar decodificado antes
  // de su beat; si no lo está al llegar, se espera hasta 600 ms en el descanso
  // y recién entonces se saltea limpio. En ?t se carga al instante y, al estar
  // listo, se vuelve a pintar el mismo t congelado antes de reanudar el reloj.
  function cargarTituloNuevoAhora() {
    if (tituloNuevoListo || tituloNuevoCargando) return;
    const img = tituloNuevoEl;
    if (!img || !img.dataset.src) {
      tituloNuevoFallido = true;
      retencionUrlTitulo = false;
      render();
      sincronizarReloj();
      return;
    }
    tituloNuevoCargando = true;
    const fuente = img.dataset.src;
    if (fuente && !img.getAttribute('src')) img.src = fuente;
    marcarCuandoLista(img);
    decodificarLista([img]).then((ok) => {
      if (destruido) return;
      tituloNuevoListo = Boolean(ok && img.naturalWidth > 0);
      tituloNuevoFallido = !tituloNuevoListo;
      retencionUrlTitulo = false;
      if (tituloNuevoListo) {
        img.dataset.lista = '';
        delete img.dataset.error;
      } else {
        delete img.dataset.lista;
        img.dataset.error = '';
      }
      render();
      sincronizarReloj();
    });
  }
  function programarCargaTitulo(retraso = 180) {
    if (tituloNuevoListo || tituloNuevoCargando || timerCargaTitulo || !tituloNuevoEl) return;
    if (!(retraso > 0)) {
      cargarTituloNuevoAhora();
      return;
    }
    timerCargaTitulo = programar(() => {
      timerCargaTitulo = 0;
      cargarTituloNuevoAhora();
    }, retraso);
  }

  // ---------- Selección de capa (botón o plano) ----------
  function aplicarHover(capa) {
    if (capa === hoverCapa) return;
    hoverCapa = capa || null;
    if (hoverCapa) escenario.dataset.hover = CAPA_A_PLANO[hoverCapa];
    else delete escenario.dataset.hover;
    escenario.style.cursor = hoverCapa ? 'pointer' : '';
  }

  function cargarGestosPorIntencion() {
    if (mqlReduccion.matches) return;
    cargarImagenesGesto();
  }

  function elegirCapa(destino, manual = true) {
    if (!CAPAS.includes(destino)) return;
    if (manual) cargarGestosPorIntencion();
    aplicarHover(null);
    if (app.modo === 'reducido') {
      app.capaReducida = destino;
      app.capaActual = destino;
      render();
      if (manual) anunciarCapa(destino);
      return;
    }
    if (app.modo === 'cargando') return;
    let actual;
    if (app.modo === 'reinicio' && app.reinicio) {
      // Elegir capa durante el velo de repetición: se cancela el reinicio, la
      // instantánea vuelve suavemente a opacidad 1 y el gesto arranca de ella.
      const opacidad = opacidadReinicio(app.reinicio.ms, app.reinicio.duracion, app.reinicio.opacidadInicial);
      actual = app.reinicio.estado;
      app.reinicio = null;
      app.restauracion = { ms: 0, duracion: DURACION_REINICIO, desde: opacidad };
      app.tiempoBase = tiemposDe(opciones()).finCiclo;
      app.tiempo = app.tiempoBase;
      app.terminado = true; // era el final: al elegir capa el control sigue en «Repetir»
    } else {
      actual = estadoActual();
      if (app.modo !== 'capas' && app.modo !== 'retorno') {
        app.tiempoBase = app.modo === 'fin' ? tiemposDe(opciones()).finCiclo : app.tiempo;
      }
    }
    const disponible = destino === 'diseno' ? true : app.gestosListos[destino] === true;
    const o = { ...opciones(), gestoDisponible: disponible };
    const duracion = duracionCapa(actual, poses, destino, o);
    app.capaActual = destino;
    app.pausado = false;
    app.retorno = null;
    app.congelado = false;
    if (duracion <= 0) {
      app.modo = 'capas';
      app.seleccion = { inicio: actual, destino, ms: 0, duracion: 0, reposo: true, gestoDisponible: disponible };
      render();
      if (manual) anunciarCapa(destino);
      sincronizarReloj();
      return;
    }
    app.modo = 'capas';
    app.seleccion = { inicio: actual, destino, ms: 0, duracion, reposo: false, gestoDisponible: disponible };
    render();
    if (manual) anunciarCapa(destino);
    sincronizarReloj();
  }

  function reanudarCiclo() {
    if (app.terminado) return; // el final se repite; no se reanuda
    const actual = estadoActual();
    const paso = reanudarEn(actual.fotoNueva === true, app.tiempoBase, opciones());
    app.modo = 'retorno';
    app.seleccion = null;
    app.capaActual = null;
    app.congelado = false;
    app.retorno = { inicio: actual, ms: 0, beat: paso.beat, fin: paso.fin };
    app.pausado = false;
    render();
    sincronizarReloj();
  }

  // ---------- Controles ----------
  for (const capa of CAPAS) {
    const btn = botonesCapa[capa];
    if (btn) escuchar(btn, 'click', () => elegirCapa(capa, true));
  }

  // Primer intento de puntero o foco sobre una capa: adelanta la carga de los
  // gestos sin esperar a que termine el primer grupo.
  if (capasWrap) {
    escuchar(capasWrap, 'pointerover', cargarGestosPorIntencion, { passive: true });
    escuchar(capasWrap, 'focusin', cargarGestosPorIntencion);
  }
  if (escenario) {
    escuchar(escenario, 'pointerover', cargarGestosPorIntencion, { passive: true });
    escuchar(escenario, 'pointerdown', cargarGestosPorIntencion, { passive: true });
  }

  if (botonControl) {
    escuchar(botonControl, 'click', () => {
      if (app.modo === 'reducido') return;
      if (app.terminado || app.modo === 'fin') {
        iniciarRepeticion();
        return;
      }
      if (app.modo === 'reinicio') {
        app.pausado = !app.pausado;
        render();
        sincronizarReloj();
        return;
      }
      if (app.modo === 'capas' || app.modo === 'retorno') {
        reanudarCiclo();
        return;
      }
      if (app.modo === 'auto') {
        app.pausado = !app.pausado;
        render();
        sincronizarReloj();
      }
    });
  }

  // ---------- Puntero: hover y clic sobre los planos (prueba de alfa) ----------
  function mascaraPlano(plano) {
    const img = planosEl[plano] ? planosEl[plano].original : null;
    if (!img || !img.naturalWidth) return null;
    if (!mascaras[plano]) mascaras[plano] = leerMascara(img, doc);
    return mascaras[plano];
  }

  function capaBajoPuntero(ev) {
    if (!ultimoEstado) return null;
    const estado = ultimoEstado;
    const ordenZ = PLANOS.slice().sort((a, b) => (estado.z[b] || 0) - (estado.z[a] || 0));
    for (const plano of ordenZ) {
      const img = planosEl[plano] ? planosEl[plano].original : null;
      const mask = mascaraPlano(plano);
      if (img && golpeaImagen(img, mask, ev)) return PLANO_A_CAPA[plano];
    }
    return null;
  }

  const sobreRiel = (ev) => Boolean(ev.target && ev.target.closest && ev.target.closest('.hero-capas-capas'));
  const mqlHover = vista.matchMedia('(hover: hover) and (pointer: fine)');
  if (mqlHover.matches) {
    escuchar(escenario, 'pointermove', (ev) => {
      if (sobreRiel(ev)) { aplicarHover(null); return; }
      aplicarHover(capaBajoPuntero(ev));
    });
    escuchar(escenario, 'pointerleave', () => aplicarHover(null));
  }
  escuchar(escenario, 'click', (ev) => {
    if (sobreRiel(ev)) return;
    const capa = capaBajoPuntero(ev);
    if (capa) elegirCapa(capa, true);
  });

  // ---------- Visibilidad, pestaña y breakpoint ----------
  const ConstructorIO = vista.IntersectionObserver
    || (typeof IntersectionObserver !== 'undefined' ? IntersectionObserver : null);
  if (ConstructorIO) {
    const observador = new ConstructorIO(
      (entradas) => {
        const entrada = entradas[entradas.length - 1];
        app.oculto = entrada.intersectionRatio < 0.25;
        sincronizarReloj();
      },
      { threshold: [0, 0.25, 0.5, 1] },
    );
    observers.push(observador);
    observador.observe(escenario);
  }

  escuchar(doc, 'visibilitychange', () => sincronizarReloj());

  let eraCelular = esMovil;
  const ConstructorRO = vista.ResizeObserver
    || (typeof ResizeObserver !== 'undefined' ? ResizeObserver : null);
  if (ConstructorRO && marco) {
    const observadorTamano = new ConstructorRO((entradas) => {
      const ancho = entradas[entradas.length - 1].contentRect.width;
      const ahoraCelular = esCelular(ancho);
      if (ahoraCelular === eraCelular) return;
      eraCelular = ahoraCelular;
      const capturado = ultimoEstado;
      esMovil = ahoraCelular;
      medirLayoutMovil();
      medirLayoutEscritorio();
      medirChipMovil();
      poses = leerPoses();
      medirTarjeta();
      rearmarImagenesPorLayout();
      if (app.modo === 'capas' && app.seleccion && !app.seleccion.reposo) {
        const destino = app.seleccion.destino;
        app.seleccion = {
          inicio: capturado || estadoActual(),
          destino,
          ms: 0,
          duracion: duracionCapa(capturado || estadoActual(), poses, destino, opciones()),
          reposo: false,
        };
      } else if (app.modo === 'capas' && app.seleccion) {
        const destino = app.seleccion.destino;
        const fotoNueva = capturado ? capturado.fotoNueva === true : false;
        app.seleccion = {
          inicio: estadoObjetivoCapa(poses, destino, { ...opciones(), fotoNueva }),
          destino,
          ms: 0,
          duracion: 0,
          reposo: true,
        };
      }
      render();
    });
    observers.push(observadorTamano);
    observadorTamano.observe(marco);
    // Cualquier cambio de ancho del marco mueve el centro de la tarjeta en cqw.
    const observadorAncho = new ConstructorRO(() => {
      const cambioLayout = medirLayoutMovil() || medirLayoutEscritorio();
      const cambioChip = medirChipMovil();
      const cambio = medirTarjeta();
      if ((cambio || cambioLayout || cambioChip) && !corriendo) render();
    });
    observers.push(observadorAncho);
    observadorAncho.observe(marco);
    if (zonaEl) observadorAncho.observe(zonaEl);
    if (msgEl) observadorAncho.observe(msgEl);
    if (chipFotoEl) observadorAncho.observe(chipFotoEl);
  }

  // ---------- Movimiento reducido ----------
  const mqlReduccion = vista.matchMedia('(prefers-reduced-motion: reduce)');

  function aplicarReduccion() {
    if (mqlReduccion.matches) {
      const capa = app.modo === 'capas' && app.seleccion
        ? app.seleccion.destino
        : (app.modo === 'reducido' ? app.capaReducida : null);
      detenerReloj();
      app.modo = 'reducido';
      app.capaReducida = capa;
      app.capaActual = capa;
      app.pausado = false;
      app.congelado = false;
      app.seleccion = null;
      app.retorno = null;
      app.reinicio = null;
      app.restauracion = null;
      render();
      tomarControlRaiz();
      return;
    }
    if (app.modo === 'reducido') {
      app.capaReducida = null;
      app.capaActual = null;
      app.modo = 'auto';
      app.tiempo = 0;
      app.tiempoBase = 0;
      app.pausado = false;
      app.seleccion = null;
      app.retorno = null;
      app.terminado = false;
      app.congelado = false;
      app.reinicio = null;
      app.restauracion = null;
      render();
      tomarControlRaiz();
      sincronizarReloj();
      programarCargaGestos();
      programarCargaTitulo();
    }
  }

  // Las imágenes eager se registran acá (con app, render y reloj ya definidos)
  // para que cualquier recuperación pueda quedar visible en el próximo render.
  const todasLasImagenes = Array.from(escenario.querySelectorAll('img'));
  for (const img of todasLasImagenes) {
    if (img.getAttribute('src')) marcarCuandoLista(img);
  }

  // ---------- Inicio y parámetros de URL ----------
  const parametros = new URLSearchParams(opcionesInicio && opcionesInicio.search ? String(opcionesInicio.search) : '');
  const valorT = parametros.get('t');
  const tiempoPedido = valorT !== null && valorT.trim() !== '' ? Number(valorT) : NaN;
  const capaParam = parametros.get('capa');
  const capaInicial = capaParam && CAPAS.includes(capaParam) ? capaParam : null;
  const valorG = parametros.get('g');
  const gPedido = valorG !== null && valorG.trim() !== '' ? Number(valorG) : NaN;
  const congelarGesto = Boolean(capaInicial) && Number.isFinite(gPedido);

  if (mqlReduccion.matches) {
    app.modo = 'reducido';
    app.capaReducida = capaInicial;
    app.capaActual = capaInicial;
    render();
    tomarControlRaiz();
  } else if (capaInicial) {
    const o = opciones();
    app.modo = 'capas';
    app.capaActual = capaInicial;
    app.tiempoBase = 0;
    if (congelarGesto) {
      asignarFuentesGesto();
      gestosCargados = true;
      app.gestosListos.estructura = true;
      app.gestosListos.contenido = true;
      const oG = { ...o, gestoDisponible: true };
      const base = estadoFinal(poses, oG);
      const durG = duracionGesto(capaInicial, oG);
      const tGesto = tInicioGesto(base, poses, capaInicial, oG) + Math.min(Math.max(gPedido, 0), durG);
      const durTotal = duracionCapa(base, poses, capaInicial, oG);
      app.seleccion = { inicio: base, destino: capaInicial, ms: tGesto, duracion: durTotal, reposo: false, gestoDisponible: true };
      app.congelado = true;
    } else {
      app.seleccion = {
        inicio: estadoObjetivoCapa(poses, capaInicial, o),
        destino: capaInicial,
        ms: 0,
        duracion: 0,
        reposo: true,
        gestoDisponible: true,
      };
    }
    render();
    tomarControlRaiz();
    if (!congelarGesto) programarCargaGestos();
    programarCargaTitulo();
  } else if (Number.isFinite(tiempoPedido)) {
    modoTiempoUrl = true;
    const finUrl = tiemposDe(opciones()).finCiclo;
    app.tiempo = Math.min(Math.max(tiempoPedido, 0), finUrl);
    retencionUrlTitulo = !tituloNuevoListo && tituloNuevoEnCurso(app.tiempo, opciones());
    if (app.tiempo >= finUrl) {
      app.modo = 'fin';
      app.tiempo = finUrl;
      app.terminado = true;
      app.pausado = false;
    } else {
      app.modo = 'auto';
      app.pausado = true;
    }
    render();
    tomarControlRaiz();
    programarCargaGestos();
    programarCargaTitulo(0);
  } else {
    app.modo = 'cargando';
    // La marca de <head> sigue ocultando el arte mientras se decodifican las
    // imágenes; recién cuando están listas se escribe t = 0 y se retira la
    // marca en el mismo cuadro, arrancando la entrada directo en t = 0.
    decodificar(todasLasImagenes, 1200, { programar, cancelar }).then(() => {
      try {
        if (destruido || app.modo !== 'cargando') return;
        if (mqlReduccion.matches) {
          aplicarReduccion();
          return;
        }
        app.modo = 'auto';
        app.tiempo = 0;
        app.tiempoBase = 0;
        app.pausado = false;
        render();
        tomarControlRaiz();
        sincronizarReloj();
        programarCargaGestos();
        programarCargaTitulo();
      } catch {
        destruirInstancia();
      }
    });
  }

  if (typeof mqlReduccion.addEventListener === 'function') {
    escuchar(mqlReduccion, 'change', aplicarReduccion);
  } else if (typeof mqlReduccion.addListener === 'function') {
    mqlReduccion.addListener(aplicarReduccion);
    limpiezas.push(() => {
      if (typeof mqlReduccion.removeListener === 'function') mqlReduccion.removeListener(aplicarReduccion);
    });
  }

  function destruirInstancia() {
    if (destruido) return;
    destruido = true;
    cancelar(timerCargaTitulo);
    timerCargaTitulo = 0;
    cancelar(anuncioTimer);
    anuncioTimer = 0;
    cancelar(promocionTimer);
    promocionTimer = 0;
    if (promocionIdle !== null && typeof vista.cancelIdleCallback === 'function') {
      vista.cancelIdleCallback(promocionIdle);
    }
    promocionIdle = null;
    for (const id of Array.from(timersActivos)) cancelar(id);
    if (rafId !== null) {
      if (typeof vista.cancelAnimationFrame === 'function') vista.cancelAnimationFrame(rafId);
      rafId = null;
    }
    for (const off of limpiezas.splice(0)) {
      try { off(); } catch { /* sin ruido al destruir */ }
    }
    for (const obs of observers.splice(0)) {
      try { if (obs && typeof obs.disconnect === 'function') obs.disconnect(); } catch { /* sin ruido */ }
    }
    for (const img of imagenesRegistradas) {
      const rec = registrosImagen.get(img);
      if (rec && typeof rec.anular === 'function') rec.anular();
    }
    for (const im of imagenesSvgRegistradas) {
      const rec = registrosSvg.get(im);
      if (rec && typeof rec.anular === 'function') rec.anular();
    }
    for (const el of [raiz, ...Array.from(raiz.querySelectorAll('[style]'))]) {
      if (el && typeof el.removeAttribute === 'function') el.removeAttribute('style');
    }
    for (const img of raiz.querySelectorAll('img')) {
      delete img.dataset.lista;
      delete img.dataset.error;
      if (typeof img.hasAttribute === 'function' && img.hasAttribute('data-src')) img.removeAttribute('src');
    }
    for (const im of raiz.querySelectorAll('image[data-href]')) {
      delete im.dataset.lista;
      delete im.dataset.error;
      im.removeAttribute('href');
    }
    if (escenario) {
      escenario.removeAttribute('data-prototipo');
      escenario.removeAttribute('data-pose');
      escenario.removeAttribute('data-hover');
      escenario.removeAttribute('data-etiqueta');
      escenario.removeAttribute('data-promocion');
      escenario.removeAttribute('data-quieto');
      escenario.setAttribute('data-moment', 'rest');
    }
    if (capasWrap) capasWrap.hidden = true;
    if (guiasEscritorio) guiasEscritorio.hidden = true;
    if (botonControl) botonControl.hidden = true;
    instanciasRaiz.delete(raiz);
    idsRaiz.liberar();
    raiz.removeAttribute('data-portada');
    handle.destruir = () => {};
  }

  handle.destruir = destruirInstancia;
  return { destruir: destruirInstancia };
}

