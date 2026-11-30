// Sección "Cómo funciona": enseña el recorrido real de la imagen por la red.
// Todo se calcula con el modelo de verdad (predecirDetallado), no son ilustraciones.

import { TAM } from "./modelo.js";

const $ = (id) => document.getElementById(id);
const NS = "http://www.w3.org/2000/svg";

// ----------------------------------------------------------------- color
// Magnitud (activaciones ≥ 0): un solo tono, de claro a oscuro.
const SEQ = [[244, 246, 248], [198, 219, 236], [124, 170, 211], [43, 108, 158], [17, 52, 84]];
// Signo (pesos, valores antes de ReLU, logits): naranja ← gris → azul.
const NEG = [200, 100, 42], MID = [236, 232, 224], POS = [43, 108, 158];
const AZUL = "#2b6c9e", NARANJA = "#c8642a";

function rampa(t) {
  t = Math.min(Math.max(t, 0), 1) * (SEQ.length - 1);
  const i = Math.min(Math.floor(t), SEQ.length - 2), f = t - i;
  return SEQ[i].map((a, k) => a + (SEQ[i + 1][k] - a) * f);
}
function divergente(t) {
  t = Math.min(Math.max(t, -1), 1);
  const fin = t < 0 ? NEG : POS, f = Math.abs(t);
  return MID.map((a, k) => a + (fin[k] - a) * f);
}
const rgb = (c) => `rgb(${c.map(Math.round).join(",")})`;

// ----------------------------------------------------------------- utilidades
const nombresValor = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "Joker"];
const nombresPalo = ["♣", "♦", "♥", "♠"];
const ETQ = [...nombresValor, ...nombresPalo];
const RF = [8, 14, 26, 50, 98];                    // lado del campo receptivo tras cada bloque
const CENTRO0 = [1, 2, 4, 8, 16], SALTO = [2, 4, 8, 16, 32];
const fmt = (v, d = 2) => v.toFixed(d).replace(".", ",").replace("-", "−");
const mil = (n) => n.toLocaleString("es-ES");
const pct = (p) => { const v = 100 * p; return v >= 99.95 ? ">99,9 %" : v < 0.05 ? "<0,1 %" : `${fmt(v, 1)} %`; };
const ancho = (id, def) => Math.max(300, Math.round($(id).clientWidth || def));

function canvasMapa(datos, off, h, w, max, modo = "seq") {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  pintar(c, datos, off, h, w, max, modo);
  return c;
}
function pintar(c, datos, off, h, w, max, modo = "seq") {
  const ctx = c.getContext("2d");
  const im = ctx.createImageData(w, h);
  for (let i = 0; i < h * w; i++) {
    const v = datos[off + i];
    const col = modo === "seq" ? rampa(max > 0 ? v / max : 0) : divergente(max > 0 ? v / max : 0);
    im.data[4 * i] = col[0]; im.data[4 * i + 1] = col[1]; im.data[4 * i + 2] = col[2]; im.data[4 * i + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
}
function maxDe(datos, off, n) {
  let m = 0;
  for (let i = 0; i < n; i++) if (datos[off + i] > m) m = datos[off + i];
  return m;
}
function maxAbs(datos, off, n) {
  let m = 0;
  for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(datos[off + i]));
  return m;
}
function el(tag, attrs = {}, hijos = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v; else if (k === "texto") e.textContent = v; else e.setAttribute(k, v);
  }
  for (const h of hijos) e.append(h);
  return e;
}
function svg(tag, attrs = {}, texto) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (texto !== undefined) e.textContent = texto;
  return e;
}

// Tooltip compartido
const tip = el("div", { class: "tip", role: "tooltip" });
document.body.append(tip);
function mostrarTip(e, html) {
  tip.innerHTML = html;
  tip.style.opacity = 1;
  const r = tip.getBoundingClientRect();
  let x = e.clientX + 14, y = e.clientY + 14;
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
  if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14;
  tip.style.transform = `translate(${x}px, ${y}px)`;
}
const ocultarTip = () => { tip.style.opacity = 0; };
window.addEventListener("scroll", ocultarTip, { passive: true });

/** Posición del ratón sobre un canvas, en píxeles del mapa (no de pantalla). */
function celda(e, canvas, h, w) {
  const r = canvas.getBoundingClientRect();
  const x = Math.floor(((e.clientX - r.left) / r.width) * w);
  const y = Math.floor(((e.clientY - r.top) / r.height) * h);
  return [Math.min(Math.max(y, 0), h - 1), Math.min(Math.max(x, 0), w - 1)];
}

/** Dibuja la imagen de entrada y, encima, un recuadro (campo receptivo). */
function entradaConRecuadro(canvas, vista, caja) {
  const ctx = canvas.getContext("2d");
  ctx.putImageData(new ImageData(vista, TAM, TAM), 0, 0);
  if (!caja) return;
  const [x0, y0, lado] = caja;
  ctx.save();
  ctx.fillStyle = "rgba(20, 20, 18, .5)";
  ctx.beginPath();
  ctx.rect(0, 0, TAM, TAM);
  ctx.rect(x0, y0, lado, lado);
  ctx.fill("evenodd");
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x0 + .5, y0 + .5, lado - 1, lado - 1);
  ctx.restore();
}

// ----------------------------------------------------------------- estado
let D = null, M = null, VISTA = null;
let bloqueSel = 1;
let barrido = { activo: true, i: 0, pausa: false };

/** Punto de entrada: recibe el modelo, el recorrido (predecirDetallado) y la imagen 224×224 RGBA. */
export function explicar(modelo, detalle, vista, fuente) {
  M = modelo; D = detalle; VISTA = vista;
  $("como-fuente").textContent = fuente;
  pasoEntrada();
  pasoFiltros();
  pasoReluPool();
  pasoBloques();
  pasoCampoReceptivo();
  pasoLogits();
  pasoDecision();
}

// ----------------------------------------------------------------- arquitectura (estática)
export function dibujarArquitectura() {
  const capas = [
    { n: "Entrada", s: 224, c: 3, op: null, paso: "paso-entrada" },
    { n: "Bloque 1", s: 112, c: 6, op: "Conv 7×7", paso: "paso-filtros" },
    { n: "Bloque 2", s: 56, c: 12, op: "Conv 3×3", paso: "paso-bloques", b: 2 },
    { n: "Bloque 3", s: 28, c: 24, op: "Conv 3×3", paso: "paso-bloques", b: 3 },
    { n: "Bloque 4", s: 14, c: 48, op: "Conv 3×3", paso: "paso-bloques", b: 4 },
    { n: "Bloque 5", s: 7, c: 96, op: "Conv 3×3", paso: "paso-bloques", b: 5 },
  ];
  const W = 980, H = 250, base = 175;
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "arq-svg", role: "img",
    "aria-label": "Arquitectura: la imagen 224×224×3 pasa por 5 bloques convolucionales que reducen el tamaño a la mitad y duplican los canales, hasta 7×7×96; se aplana a 4.704 números y una capa lineal da 18 salidas." });
  let x = 16;
  capas.forEach((c, i) => {
    const h = 22 + 118 * Math.pow(c.s / 224, 0.55);
    const prof = 6 + 9 * Math.log2(c.c);
    const g = svg("g", { class: "arq-capa", tabindex: 0, role: "link", "aria-label": `${c.n}: ${c.s}×${c.s}×${c.c}` });
    const y = base - h, dx = prof * 0.55, dy = prof * 0.45;
    g.append(svg("polygon", { points: `${x},${y} ${x + dx},${y - dy} ${x + dx + h * .62},${y - dy} ${x + h * .62},${y}`, class: "cara-sup" }));
    g.append(svg("polygon", { points: `${x + h * .62},${y} ${x + dx + h * .62},${y - dy} ${x + dx + h * .62},${base - dy} ${x + h * .62},${base}`, class: "cara-lat" }));
    g.append(svg("rect", { x, y, width: h * .62, height: h, class: "cara-fr" }));
    const cx = x + (h * .62 + dx) / 2;
    g.append(svg("text", { x: cx, y: base + 24, class: "arq-nombre" }, c.n));
    g.append(svg("text", { x: cx, y: base + 42, class: "arq-forma" }, `${c.s}×${c.s}×${c.c}`));
    g.addEventListener("click", () => {
      if (c.b) { bloqueSel = c.b; pasoBloques(); }
      $(c.paso).scrollIntoView({ behavior: "smooth", block: "start" });
    });
    s.append(g);
    const xf = x + h * .62 + dx;
    if (i < capas.length - 1) {
      const sig = capas[i + 1];
      s.append(svg("text", { x: xf + 52, y: base - 66, class: "arq-op" }, sig.op));
      s.append(svg("text", { x: xf + 52, y: base - 52, class: "arq-op tenue" }, "BN · ReLU · Pool"));
      s.append(svg("path", { d: `M${xf + 14} ${base - 40} H${xf + 90}`, class: "arq-flecha" }));
    }
    x = xf + 104;
  });
  // Flatten y lineal
  const xf = x - 90;
  s.append(svg("text", { x: xf + 52, y: base - 66, class: "arq-op" }, "Aplanar"));
  s.append(svg("path", { d: `M${xf + 14} ${base - 40} H${xf + 90}`, class: "arq-flecha" }));
  const xv = xf + 100;
  const g = svg("g", { class: "arq-capa", tabindex: 0, role: "link", "aria-label": "Vector de 4.704 y salida de 18" });
  g.append(svg("rect", { x: xv, y: 20, width: 10, height: base - 20, class: "cara-fr" }));
  g.append(svg("text", { x: xv + 5, y: base + 24, class: "arq-nombre" }, "4.704"));
  g.append(svg("path", { d: `M${xv + 22} ${base - 40} H${xv + 82}`, class: "arq-flecha" }));
  g.append(svg("text", { x: xv + 52, y: base - 66, class: "arq-op" }, "Lineal"));
  g.append(svg("text", { x: xv + 52, y: base - 52, class: "arq-op tenue" }, "+ sigmoide"));
  g.append(svg("rect", { x: xv + 90, y: base - 70, width: 10, height: 70, class: "cara-sal" }));
  g.append(svg("text", { x: xv + 95, y: base + 24, class: "arq-nombre" }, "18"));
  g.append(svg("text", { x: xv + 95, y: base + 42, class: "arq-forma" }, "salidas"));
  g.addEventListener("click", () => $("paso-logits").scrollIntoView({ behavior: "smooth", block: "start" }));
  s.append(g);
  s.setAttribute("viewBox", `0 0 ${xv + 130} ${H}`);
  $("arq").replaceChildren(s);
  dibujarParametros();
}

function dibujarParametros() {
  const datos = [["Bloque 1", 894], ["Bloque 2", 672], ["Bloque 3", 2640], ["Bloque 4", 10464], ["Bloque 5", 41664], ["Lineal", 84690]];
  const total = datos.reduce((a, d) => a + d[1], 0);
  const W = ancho("parametros", 560), fila = 30, izq = 78, der = 130, H = datos.length * fila + 8;
  const max = Math.max(...datos.map((d) => d[1]));
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "grafico", role: "img",
    "aria-label": "Parámetros por capa: la capa lineal tiene el 60 % del total." });
  datos.forEach(([n, v], i) => {
    const y = i * fila + 6, largo = Math.max(2, (v / max) * (W - izq - der));
    s.append(svg("text", { x: izq - 10, y: y + 15, class: "eje-etq", "text-anchor": "end" }, n));
    const b = svg("path", { d: barraH(izq, y + 4, largo, 16), fill: AZUL, class: "marca" });
    b.addEventListener("mousemove", (e) => mostrarTip(e, `<b>${n}</b><br>${mil(v)} parámetros (${fmt(100 * v / total, 1)} %)`));
    b.addEventListener("mouseleave", ocultarTip);
    s.append(b);
    s.append(svg("text", { x: izq + largo + 8, y: y + 16, class: "valor" }, `${mil(v)} · ${fmt(100 * v / total, 0)} %`));
  });
  $("parametros").replaceChildren(s);
}

/** Barra horizontal con el extremo de datos redondeado (4 px) y la base recta. */
function barraH(x, y, w, h, haciaIzq = false) {
  const r = Math.min(4, w / 2, h / 2);
  if (!haciaIzq) {
    return `M${x} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x} Z`;
  }
  return `M${x} ${y} H${x - w + r} Q${x - w} ${y} ${x - w} ${y + r} V${y + h - r} Q${x - w} ${y + h} ${x - w + r} ${y + h} H${x} Z`;
}

// ----------------------------------------------------------------- 1 · entrada
function pasoEntrada() {
  $("p1-entrada").getContext("2d").putImageData(new ImageData(VISTA, TAM, TAM), 0, 0);
  const nombres = ["p1-r", "p1-g", "p1-b"];
  const area = TAM * TAM;
  nombres.forEach((id, c) => {
    // Cada canal en su color: la intensidad del canal modula ese color
    const cv = $(id), ctx = cv.getContext("2d"), im = ctx.createImageData(TAM, TAM);
    for (let i = 0; i < area; i++) {
      const v = VISTA[4 * i + c];
      im.data[4 * i] = c === 0 ? v : 0; im.data[4 * i + 1] = c === 1 ? v : 0;
      im.data[4 * i + 2] = c === 2 ? v : 0; im.data[4 * i + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
    cv.onmousemove = (e) => {
      const [y, x] = celda(e, cv, TAM, TAM);
      const v = VISTA[4 * (y * TAM + x) + c];
      const n = D.entrada[c * area + y * TAM + x];
      mostrarTip(e, `Canal ${["rojo", "verde", "azul"][c]}, píxel (${x}, ${y})<br>Valor: ${v} / 255 → normalizado <b>${fmt(n)}</b>`);
    };
    cv.onmouseleave = ocultarTip;
  });
  $("p1-mu").textContent = M.mu.map((v) => fmt(v, 3)).join(" · ");
  $("p1-sigma").textContent = M.sigma.map((v) => fmt(v, 3)).join(" · ");
}

// ----------------------------------------------------------------- 2 · filtros de la primera capa
function pasoFiltros() {
  const capa = M.capas[0], w = capa.w.datos, [O, C, k] = capa.w.forma;
  const b1 = D.bloques[0], area = TAM * TAM;
  const filtros = $("p2-filtros"), mapas = $("p2-mapas");
  filtros.replaceChildren(); mapas.replaceChildren();

  for (let o = 0; o < O; o++) {
    // Filtro 7×7×3 visto como una imagen en color (gris = 0)
    const off = o * C * k * k, m = maxAbs(w, off, C * k * k);
    const cf = document.createElement("canvas");
    cf.width = k; cf.height = k;
    const ctx = cf.getContext("2d"), im = ctx.createImageData(k, k);
    for (let i = 0; i < k * k; i++) {
      for (let c = 0; c < 3; c++) im.data[4 * i + c] = 128 + 127 * (w[off + c * k * k + i] / m);
      im.data[4 * i + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);

    // Su mapa de activación (tras BatchNorm y ReLU, antes del pooling)
    const offM = o * area;
    let mx = 0;
    for (let i = 0; i < area; i++) mx = Math.max(mx, b1.conv[offM + i]);
    const cm = document.createElement("canvas");
    cm.width = TAM; cm.height = TAM;
    const relu = new Float32Array(area);
    for (let i = 0; i < area; i++) relu[i] = Math.max(0, b1.conv[offM + i]);
    pintar(cm, relu, 0, TAM, TAM, mx);
    cm.className = "mapa";
    cm.onmousemove = (e) => {
      barrido.pausa = true;
      const [y, x] = celda(e, cm, TAM, TAM);
      entradaConRecuadro($("p2-entrada"), VISTA, [x - 3, y - 3, 7]);
      marcarMapa(cm, relu, mx, y, x);
      mostrarTip(e, `Filtro ${o + 1}, posición (${x}, ${y})<br>Activación: <b>${fmt(relu[y * TAM + x])}</b><br>Mira solo el recuadro de 7×7 píxeles`);
    };
    cm.onmouseleave = () => { barrido.pausa = false; ocultarTip(); pintar(cm, relu, 0, TAM, TAM, mx); };
    cm._datos = { relu, mx };

    filtros.append(el("figure", { class: "filtro" }, [cf, el("figcaption", { texto: `${o + 1}` })]));
    mapas.append(el("figure", { class: "mapa-fig" }, [cm, el("figcaption", { texto: `Filtro ${o + 1}` })]));
  }
  entradaConRecuadro($("p2-entrada"), VISTA, null);
  iniciarBarrido();
}

function marcarMapa(cv, datos, mx, y, x) {
  pintar(cv, datos, 0, TAM, TAM, mx);
  const ctx = cv.getContext("2d");
  ctx.strokeStyle = NARANJA;
  ctx.lineWidth = 3;
  ctx.strokeRect(x - 4, y - 4, 9, 9);
}

/** Animación: el filtro 1 recorre la imagen mientras no se pasa el ratón por encima. */
let rafBarrido = 0;
function iniciarBarrido() {
  cancelAnimationFrame(rafBarrido);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;
  let ultimo = 0;
  const visible = { si: false };
  new IntersectionObserver(([en]) => { visible.si = en.isIntersecting; }).observe($("paso-filtros"));
  const paso = (t) => {
    rafBarrido = requestAnimationFrame(paso);
    if (!visible.si || barrido.pausa || t - ultimo < 70) return;
    ultimo = t;
    const cm = $("p2-mapas").querySelector("canvas");
    if (!cm) return;
    const S = 14, n = TAM / S;
    barrido.i = (barrido.i + 1) % (n * n);
    const y = Math.floor(barrido.i / n) * S + S / 2, x = (barrido.i % n) * S + S / 2;
    entradaConRecuadro($("p2-entrada"), VISTA, [x - 3, y - 3, 7]);
    marcarMapa(cm, cm._datos.relu, cm._datos.mx, y, x);
  };
  rafBarrido = requestAnimationFrame(paso);
}

// ----------------------------------------------------------------- 3 · ReLU y max pooling
function pasoReluPool() {
  const b1 = D.bloques[0], area = TAM * TAM;
  // Canal y zona donde ReLU y el pooling se ven mejor: alrededor de la activación máxima
  let mejor = { v: -Infinity };
  for (let c = 0; c < b1.C; c++) {
    for (let i = 0; i < area; i++) {
      if (b1.conv[c * area + i] > mejor.v) mejor = { v: b1.conv[c * area + i], c, i };
    }
  }
  const c = mejor.c, yM = Math.floor(mejor.i / TAM), xM = mejor.i % TAM;
  const y0 = Math.min(Math.max(2 * Math.floor((yM - 3) / 2), 0), TAM - 8);
  const x0 = Math.min(Math.max(2 * Math.floor((xM - 3) / 2), 0), TAM - 8);
  const val = (y, x) => b1.conv[c * area + (y0 + y) * TAM + (x0 + x)];
  let m = 0;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) m = Math.max(m, Math.abs(val(y, x)));

  const rejilla = (id, n, f, modo) => {
    const g = $(id);
    g.style.setProperty("--n", n);
    g.replaceChildren(...Array.from({ length: n * n }, (_, i) => {
      const v = f(Math.floor(i / n), i % n);
      const col = modo === "seq" ? rampa(v / m) : divergente(v / m);
      const claro = (col[0] * 299 + col[1] * 587 + col[2] * 114) / 1000 > 150;
      return el("span", { class: "celda" + (claro ? "" : " oscura"), style: `background:${rgb(col)}`, texto: fmt(v, 1) });
    }));
  };
  rejilla("p3-antes", 8, val, "div");
  rejilla("p3-relu", 8, (y, x) => Math.max(0, val(y, x)), "seq");
  rejilla("p3-pool", 4, (y, x) => Math.max(0, val(2 * y, 2 * x), val(2 * y, 2 * x + 1), val(2 * y + 1, 2 * x), val(2 * y + 1, 2 * x + 1)), "seq");

  // Recorte de la imagen de entrada correspondiente
  const cv = $("p3-recorte"), ctx = cv.getContext("2d");
  const tmp = document.createElement("canvas");
  tmp.width = TAM; tmp.height = TAM;
  tmp.getContext("2d").putImageData(new ImageData(VISTA, TAM, TAM), 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.drawImage(tmp, x0, y0, 8, 8, 0, 0, cv.width, cv.height);
  let neg = 0;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (val(y, x) < 0) neg++;
  $("p3-texto").textContent =
    `Zona de 8×8 píxeles del filtro ${c + 1}, en (${x0}, ${y0}). ReLU ha anulado ${neg} de los 64 valores; ` +
    `el pooling se queda con el máximo de cada grupo de 2×2.`;
}

// ----------------------------------------------------------------- 4 · bloques más profundos
function pasoBloques() {
  if (!D) return;
  const tabs = $("p4-tabs");
  tabs.replaceChildren(...[1, 2, 3, 4, 5].map((b) => {
    const t = el("button", { type: "button", role: "tab", class: "pestana", "aria-selected": String(b === bloqueSel), texto: `Bloque ${b}` });
    t.onclick = () => { bloqueSel = b; pasoBloques(); };
    return t;
  }));
  const l = bloqueSel - 1, bl = D.bloques[l];
  const h = bl.H >> 1, w = bl.W >> 1, n = h * w;
  // Ordenados de más a menos activo, para ver primero los canales que más responden
  const canales = Array.from({ length: bl.C }, (_, c) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += bl.salida[c * n + i];
    return { c, media: s / n, max: maxDe(bl.salida, c * n, n) };
  }).sort((a, b) => b.media - a.media);

  const inactivos = canales.filter((x) => x.max === 0).length;

  $("p4-resumen").textContent =
    `${bl.C} mapas de ${h}×${w}. Cada píxel de esta capa ve una zona de ${RF[l]}×${RF[l]} píxeles de la imagen ` +
    `(${fmt(100 * (RF[l] * RF[l]) / (TAM * TAM), 1)} % de la carta).` +
    (inactivos ? ` ${inactivos} ${inactivos === 1 ? "canal no se activa" : "canales no se activan"} con esta imagen.` : "");

  const grid = $("p4-mapas");
  grid.style.setProperty("--tam", `${Math.max(58, Math.min(150, 520 / Math.sqrt(bl.C)))}px`);
  grid.replaceChildren(...canales.map(({ c, max }) => {
    // Cada mapa en su escala, para ver su forma aunque la activación sea pequeña
    const cv = canvasMapa(bl.salida, c * n, h, w, max);
    cv.className = "mapa" + (h <= 28 ? " pixelado" : "");
    cv.onmousemove = (e) => {
      const [y, x] = celda(e, cv, h, w);
      const cy = CENTRO0[l] + y * SALTO[l], cx = CENTRO0[l] + x * SALTO[l];
      entradaConRecuadro($("p4-entrada"), VISTA, [cx - RF[l] / 2, cy - RF[l] / 2, RF[l]]);
      mostrarTip(e, `Bloque ${bloqueSel}, canal ${c + 1}, posición (${x}, ${y})<br>Activación: <b>${fmt(bl.salida[c * n + y * w + x])}</b><br>Ve ${RF[l]}×${RF[l]} píxeles de la imagen`);
    };
    cv.onmouseleave = () => { ocultarTip(); entradaConRecuadro($("p4-entrada"), VISTA, null); };
    return el("figure", { class: "mapa-fig" + (max === 0 ? " apagado" : "") }, [cv, el("figcaption", { texto: `${c + 1}` })]);
  }));
  entradaConRecuadro($("p4-entrada"), VISTA, null);
}

// ----------------------------------------------------------------- campo receptivo
function pasoCampoReceptivo() {
  const cv = $("p4-rf"), ctx = cv.getContext("2d");
  ctx.putImageData(new ImageData(VISTA, TAM, TAM), 0, 0);
  ctx.fillStyle = "rgba(255,255,255,.35)";
  ctx.fillRect(0, 0, TAM, TAM);
  const c = 112;
  RF.forEach((r, i) => {
    ctx.strokeStyle = rgb(rampa(0.35 + 0.65 * (i / 4)));
    ctx.lineWidth = 2;
    ctx.strokeRect(c - r / 2, c - r / 2, r, r);
  });
  // Gráfico: lado del campo receptivo por bloque (una sola serie)
  const W = ancho("p4-rf-grafico", 420), fila = 26, izq = 70, H = 6 * fila + 6;
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "grafico", role: "img", "aria-label": "El campo receptivo crece de 8 a 98 píxeles; la capa lineal ve la imagen entera." });
  const datos = [...RF.map((r, i) => [`Bloque ${i + 1}`, r]), ["Lineal", 224]];
  datos.forEach(([n, r], i) => {
    const y = i * fila + 4, largo = (r / 224) * (W - izq - 60);
    s.append(svg("text", { x: izq - 10, y: y + 14, class: "eje-etq", "text-anchor": "end" }, n));
    s.append(svg("path", { d: barraH(izq, y + 3, largo, 14), fill: rgb(rampa(0.35 + 0.65 * Math.min(i, 4) / 4)), class: "marca" }));
    s.append(svg("text", { x: izq + largo + 8, y: y + 15, class: "valor" }, i === 5 ? "toda" : `${r} px`));
  });
  $("p4-rf-grafico").replaceChildren(s);
}

// ----------------------------------------------------------------- 5 · de 4.704 números a 18 salidas
function pasoLogits() {
  const z = D.logits, p = D.probs;
  const W = ancho("p5-logits", 360), fila = 22, izq = 46, H = 19 * fila + 18;
  const mNeg = Math.max(0, ...Array.from(z, (v) => -v)), mPos = Math.max(0, ...z);
  const util = W - izq - 50;
  const escala = util / (mNeg + mPos);
  const cero = izq + 8 + mNeg * escala;
  const ganV = argmax(p, 0, 14), ganP = argmax(p, 14, 18);
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "grafico", role: "img", "aria-label": "Logits de las 18 salidas" });
  s.append(svg("line", { x1: cero, x2: cero, y1: 0, y2: H - 14, class: "eje" }));
  s.append(svg("text", { x: cero, y: H - 2, class: "eje-etq", "text-anchor": "middle" }, "0"));
  for (let o = 0; o < 18; o++) {
    const y = o * fila + (o >= 14 ? fila : 0) + 4;
    const gana = o === ganV || o === ganP;
    s.append(svg("text", { x: izq - 10, y: y + 13, class: "eje-etq" + (gana ? " fuerte" : ""), "text-anchor": "end" }, ETQ[o]));
    const largo = Math.max(1.5, Math.abs(z[o]) * escala);
    const b = svg("path", { d: barraH(cero, y + 3, largo, 13, z[o] < 0), fill: z[o] < 0 ? NARANJA : AZUL, opacity: gana ? 1 : 0.55, class: "marca" });
    b.addEventListener("mousemove", (e) => mostrarTip(e, `<b>${ETQ[o]}</b><br>Logit: ${fmt(z[o])}<br>σ(logit) = ${pct(p[o])}`));
    b.addEventListener("mouseleave", ocultarTip);
    s.append(b);
    if (gana) s.append(svg("text", { x: z[o] < 0 ? cero - largo - 6 : cero + largo + 6, y: y + 14, class: "valor fuerte", "text-anchor": z[o] < 0 ? "end" : "start" }, fmt(z[o], 1)));
  }
  s.append(svg("text", { x: 4, y: 14 * fila + 18, class: "grupo" }, "PALO"));
  $("p5-logits").replaceChildren(s);
  pasoSigmoide(z, p, ganV, ganP);
}

function pasoSigmoide(z, p, ganV, ganP) {
  const W = ancho("p5-sigmoide", 360), H = 280, izq = 40, der = 16, arr = 40, ab = 34;
  const lim = 16;
  const X = (v) => izq + ((Math.min(Math.max(v, -lim), lim) + lim) / (2 * lim)) * (W - izq - der);
  const Y = (v) => arr + (1 - v) * (H - arr - ab);
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "grafico", role: "img", "aria-label": "Función sigmoide con las 18 salidas" });
  [0, 0.5, 1].forEach((v) => {
    s.append(svg("line", { x1: izq, x2: W - der, y1: Y(v), y2: Y(v), class: "rejilla" }));
    s.append(svg("text", { x: izq - 8, y: Y(v) + 4, class: "eje-etq", "text-anchor": "end" }, v === 0.5 ? "0,5" : String(v)));
  });
  [-lim, -8, 0, 8, lim].forEach((v) => s.append(svg("text", { x: X(v), y: H - 12, class: "eje-etq", "text-anchor": "middle" }, String(v).replace("-", "−"))));
  let d = "";
  for (let i = 0; i <= 120; i++) {
    const v = -lim + (2 * lim * i) / 120;
    d += `${i ? "L" : "M"}${X(v).toFixed(1)} ${Y(1 / (1 + Math.exp(-v))).toFixed(1)}`;
  }
  s.append(svg("path", { d, class: "curva" }));
  const orden = [...Array(18).keys()].sort((a, b) => (a === ganV || a === ganP) - (b === ganV || b === ganP));
  for (const o of orden) {
    const gana = o === ganV || o === ganP;
    const cx = X(z[o]), cy = Y(1 / (1 + Math.exp(-Math.min(Math.max(z[o], -lim), lim))));
    const pt = svg("circle", { cx, cy, r: gana ? 6 : 4.5, fill: o < 14 ? AZUL : NARANJA, class: "punto" + (gana ? "" : " tenue") });
    pt.addEventListener("mousemove", (e) => mostrarTip(e, `<b>${ETQ[o]}</b> (${o < 14 ? "valor" : "palo"})<br>Logit ${fmt(z[o])} → ${pct(p[o])}${Math.abs(z[o]) > lim ? "<br><i>fuera de escala</i>" : ""}`));
    pt.addEventListener("mouseleave", ocultarTip);
    s.append(pt);
    if (gana) {
      // Etiquetas de los ganadores en la esquina superior izquierda (zona libre de la curva)
      const fila = o === ganV ? 0 : 1, ly = arr + 4 + fila * 18;
      s.append(svg("circle", { cx: izq + 12, cy: ly - 4, r: 4, fill: o < 14 ? AZUL : NARANJA }));
      s.append(svg("text", { x: izq + 22, y: ly, class: "valor fuerte" }, `${ETQ[o]} · ${pct(p[o])}`));
    }
  }
  $("p5-sigmoide").replaceChildren(s);
}

function argmax(a, i0, i1) {
  let b = i0;
  for (let i = i0 + 1; i < i1; i++) if (a[i] > a[b]) b = i;
  return b;
}

// ----------------------------------------------------------------- 6 · por qué ha decidido eso
function pasoDecision() {
  const p = D.probs, ganV = argmax(p, 0, 14), ganP = argmax(p, 14, 18);
  const joker = ganV === 13;
  $("p6-texto").innerHTML = joker
    ? `Entre los 14 valores gana <b>Joker</b> (${pct(p[ganV])}), así que la carta no lleva palo.`
    : `Entre los 14 valores gana <b>${ETQ[ganV]}</b> (${pct(p[ganV])}) y entre los 4 palos, <b>${ETQ[ganP]}</b> (${pct(p[ganP])}).`;
  contribuciones("p6-valor", ganV);
  if (joker) {
    $("p6-palo").replaceChildren(el("p", { class: "nota-chica", texto: "El joker no tiene palo: la decodificación ignora las salidas de palo." }));
    $("p6-palo-titulo").textContent = "Palo";
  } else {
    contribuciones("p6-palo", ganP);
    $("p6-palo-titulo").textContent = `Palo: ${ETQ[ganP]}`;
  }
  $("p6-valor-titulo").textContent = `Valor: ${ETQ[ganV]}`;
}

/** Cuánto empuja cada uno de los 96 mapas finales hacia la salida `o` (Σ peso × activación). */
function contribuciones(id, o) {
  const fc = M.capas[5], w = fc.w.datos, I = fc.w.forma[1];
  const x = D.bloques[4].salida, n = 49;
  const aporte = Array.from({ length: 96 }, (_, c) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += w[o * I + c * n + i] * x[c * n + i];
    return { c, s };
  }).sort((a, b) => b.s - a.s);
  const top = aporte.slice(0, 6);
  const resto = aporte.slice(6).reduce((a, b) => a + b.s, 0) + fc.b.datos[o];
  const max = Math.max(...top.map((t) => Math.abs(t.s)), Math.abs(resto));
  const cont = $(id);
  cont.replaceChildren(...top.map(({ c, s }) => {
    const cv = canvasMapa(x, c * n, 7, 7, maxDe(x, c * n, n));
    cv.className = "mini pixelado";
    const barra = el("span", { class: "barra-contrib" });
    barra.append(el("span", { style: `width:${(Math.abs(s) / max) * 100}%;background:${s < 0 ? NARANJA : AZUL}` }));
    const fila = el("div", { class: "fila-contrib" }, [cv, el("span", { class: "etq-contrib", texto: `Canal ${c + 1}` }), barra, el("span", { class: "num", texto: (s >= 0 ? "+" : "") + fmt(s, 1) })]);
    fila.onmousemove = (e) => mostrarTip(e, `Canal ${c + 1} del bloque 5 (7×7)<br>Aporta <b>${fmt(s)}</b> al logit`);
    fila.onmouseleave = ocultarTip;
    return fila;
  }), (() => {
    const barra = el("span", { class: "barra-contrib" });
    barra.append(el("span", { style: `width:${(Math.abs(resto) / max) * 100}%;background:${resto < 0 ? NARANJA : AZUL};opacity:.45` }));
    return el("div", { class: "fila-contrib resto" }, [el("span", { class: "mini" }), el("span", { class: "etq-contrib", texto: "Resto + sesgo" }), barra, el("span", { class: "num", texto: (resto >= 0 ? "+" : "") + fmt(resto, 1) })]);
  })());
}

// Los gráficos se dibujan al ancho real de su contenedor: se rehacen al cambiar el tamaño.
let tRes = 0;
window.addEventListener("resize", () => {
  clearTimeout(tRes);
  tRes = setTimeout(() => { dibujarParametros(); if (D) { pasoCampoReceptivo(); pasoLogits(); } }, 150);
});
