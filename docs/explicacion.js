// Explicación paso a paso: cada fórmula de los apuntes se calcula con los números reales del
// modelo y de la imagen actual (predecirDetallado). Nada de lo que se muestra es ilustrativo.

import { TAM } from "./modelo.js";

const $ = (id) => document.getElementById(id);
const NS = "http://www.w3.org/2000/svg";

// ----------------------------------------------------------------- color
// Magnitud (≥ 0): un solo tono. Signo (pesos, preactivaciones, logits): naranja ← gris → azul.
const SEQ = [[244, 246, 248], [198, 219, 236], [124, 170, 211], [43, 108, 158], [17, 52, 84]];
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

// ----------------------------------------------------------------- formato
const ETQ = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "Joker", "♣", "♦", "♥", "♠"];
const ETQ_TEX = [...ETQ.slice(0, 13), "\\text{Joker}", "\\clubsuit", "\\diamondsuit", "\\heartsuit", "\\spadesuit"];
const fmt = (v, d = 2) => v.toFixed(d).replace(".", ",").replace("-", "−");
const pct = (p) => { const v = 100 * p; return v >= 99.95 ? ">99,9 %" : v < 0.05 ? "<0,1 %" : `${fmt(v, 1)} %`; };
const mil = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
/** Número para KaTeX: coma decimal sin espacio y signo menos. */
const t = (v, d = 2) => {
  const s = Math.abs(v).toFixed(d).replace(".", "{,}");
  return v < 0 && Number(s.replace("{,}", ".")) !== 0 ? `-${s}` : s;
};
const tp = (v, d = 2) => (v < 0 ? `(${t(v, d)})` : t(v, d));
const ancho = (id, def) => Math.max(300, Math.round($(id).clientWidth || def));

// ----------------------------------------------------------------- KaTeX
export function renderizarFormulas(raiz = document) {
  if (!window.katex) return;
  raiz.querySelectorAll("[data-tex]").forEach((e) => {
    const opciones = { throwOnError: false, strict: false };
    if (e.classList.contains("ecuacion")) {
      // Cuerpo desplazable y número de ecuación al lado, para que nunca se monten
      const cuerpo = el("span", { class: "eq-cuerpo" });
      window.katex.render(e.dataset.tex, cuerpo, { ...opciones, displayMode: true });
      e.replaceChildren(cuerpo);
      if (e.dataset.num) e.append(el("span", { class: "eq-num", texto: `(${e.dataset.num})` }));
    } else {
      window.katex.render(e.dataset.tex, e, { ...opciones, displayMode: e.classList.contains("calculo") });
    }
  });
}
function tex(el, s) {
  if (!window.katex) { el.textContent = s; return; }
  window.katex.render(s, el, { displayMode: true, throwOnError: false, strict: false });
}

// ----------------------------------------------------------------- utilidades de dibujo
function pintar(c, datos, off, h, w, max, modo = "seq") {
  const ctx = c.getContext("2d"), im = ctx.createImageData(w, h);
  for (let i = 0; i < h * w; i++) {
    const v = datos[off + i];
    const col = modo === "seq" ? rampa(max > 0 ? v / max : 0) : divergente(max > 0 ? v / max : 0);
    im.data[4 * i] = col[0]; im.data[4 * i + 1] = col[1]; im.data[4 * i + 2] = col[2]; im.data[4 * i + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
}
function canvasMapa(datos, off, h, w, max, modo = "seq") {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  pintar(c, datos, off, h, w, max, modo);
  return c;
}
const maxDe = (d, off, n) => { let m = 0; for (let i = 0; i < n; i++) if (d[off + i] > m) m = d[off + i]; return m; };
const maxAbs = (d, off, n) => { let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[off + i])); return m; };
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
function barraH(x, y, w, h, haciaIzq = false) {
  const r = Math.min(3, w / 2, h / 2);
  if (!haciaIzq) return `M${x} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x} Z`;
  return `M${x} ${y} H${x - w + r} Q${x - w} ${y} ${x - w} ${y + r} V${y + h - r} Q${x - w} ${y + h} ${x - w + r} ${y + h} H${x} Z`;
}
function barraV(x, y0, w, h) {
  const r = Math.min(3, w / 2, h);
  return `M${x} ${y0} V${y0 - h + r} Q${x} ${y0 - h} ${x + r} ${y0 - h} H${x + w - r} Q${x + w} ${y0 - h} ${x + w} ${y0 - h + r} V${y0} Z`;
}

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

function celda(e, canvas, h, w) {
  const r = canvas.getBoundingClientRect();
  const x = Math.floor(((e.clientX - r.left) / r.width) * w);
  const y = Math.floor(((e.clientY - r.top) / r.height) * h);
  return [Math.min(Math.max(y, 0), h - 1), Math.min(Math.max(x, 0), w - 1)];
}
function entradaConRecuadro(canvas, vista, caja) {
  const ctx = canvas.getContext("2d");
  ctx.putImageData(new ImageData(vista, TAM, TAM), 0, 0);
  if (!caja) return;
  const [x0, y0, lado] = caja;
  ctx.save();
  ctx.fillStyle = "rgba(20, 24, 30, .5)";
  ctx.beginPath();
  ctx.rect(0, 0, TAM, TAM);
  ctx.rect(x0, y0, lado, lado);
  ctx.fill("evenodd");
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x0 + .5, y0 + .5, lado - 1, lado - 1);
  ctx.restore();
}
function argmax(a, i0, i1) {
  let b = i0;
  for (let i = i0 + 1; i < i1; i++) if (a[i] > a[b]) b = i;
  return b;
}

// ----------------------------------------------------------------- estado
let D = null, M = null, VISTA = null;
const sel = { o: 0, y: 112, x: 112 };   // filtro y píxel elegidos en los pasos 2 y 3
let px1 = { c: 0, y: 112, x: 112 };     // píxel del paso 1
let bloqueSel = 1;
let semillaMascara = 1;
const AREA = TAM * TAM;

/** Punto de entrada: modelo, recorrido (predecirDetallado), imagen 224×224 RGBA y de dónde viene. */
export function explicar(modelo, detalle, vista, fuente) {
  M = modelo; D = detalle; VISTA = vista;
  elegirPixelInicial();
  paso1();
  paso2();
  paso4();
  paso5();
  paso6();
  paso7();
  paso8();
  paso9(true);
}

/** Filtro y píxel de partida: donde la primera capa responde con más fuerza. */
function elegirPixelInicial() {
  const b1 = D.bloques[0];
  let mejor = { v: -Infinity };
  for (let c = 0; c < b1.C; c++) {
    for (let i = 0; i < AREA; i++) if (b1.conv[c * AREA + i] > mejor.v) mejor = { v: b1.conv[c * AREA + i], c, i };
  }
  sel.o = mejor.c; sel.y = Math.floor(mejor.i / TAM); sel.x = mejor.i % TAM;
  // Paso 1: el píxel más saturado, para que los tres canales den valores distintos
  let ps = { s: -1, i: 112 * TAM + 112 };
  for (let i = 0; i < AREA; i++) {
    const r = VISTA[4 * i], g = VISTA[4 * i + 1], b = VISTA[4 * i + 2];
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    if (sat > ps.s) ps = { s: sat, i };
  }
  px1 = { c: 0, y: Math.floor(ps.i / TAM), x: ps.i % TAM };
}

// ----------------------------------------------------------------- arquitectura
export function dibujarArquitectura() {
  const capas = [
    { n: "Entrada", s: 224, c: 3, op: null, paso: "paso-1" },
    { n: "Bloque 1", s: 112, c: 6, op: "Conv 7×7", paso: "paso-2" },
    { n: "Bloque 2", s: 56, c: 12, op: "Conv 3×3", paso: "paso-5", b: 2 },
    { n: "Bloque 3", s: 28, c: 24, op: "Conv 3×3", paso: "paso-5", b: 3 },
    { n: "Bloque 4", s: 14, c: 48, op: "Conv 3×3", paso: "paso-5", b: 4 },
    { n: "Bloque 5", s: 7, c: 96, op: "Conv 3×3", paso: "paso-5", b: 5 },
  ];
  const H = 250, base = 175;
  const s = svg("svg", { class: "arq-svg", role: "img",
    "aria-label": "Arquitectura: 224×224×3, cinco bloques Conv-BN-ReLU-MaxPool hasta 7×7×96, aplanado a 4.704, Dropout y capa lineal a 18 salidas." });
  let x = 12;
  capas.forEach((c, i) => {
    const h = 22 + 118 * Math.pow(c.s / 224, 0.55), prof = 6 + 9 * Math.log2(c.c);
    const y = base - h, dx = prof * 0.55, dy = prof * 0.45, a = h * .62;
    const g = svg("g", { class: "arq-capa", tabindex: 0, role: "link", "aria-label": `${c.n}: ${c.s}×${c.s}×${c.c}` });
    g.append(svg("polygon", { points: `${x},${y} ${x + dx},${y - dy} ${x + dx + a},${y - dy} ${x + a},${y}`, class: "cara-sup" }));
    g.append(svg("polygon", { points: `${x + a},${y} ${x + dx + a},${y - dy} ${x + dx + a},${base - dy} ${x + a},${base}`, class: "cara-lat" }));
    g.append(svg("rect", { x, y, width: a, height: h, class: "cara-fr" }));
    const cx = x + (a + dx) / 2;
    g.append(svg("text", { x: cx, y: base + 24, class: "arq-nombre" }, c.n));
    g.append(svg("text", { x: cx, y: base + 42, class: "arq-forma" }, `${c.s}×${c.s}×${c.c}`));
    g.addEventListener("click", () => { if (c.b) { bloqueSel = c.b; paso5(); } $(c.paso).scrollIntoView({ block: "start" }); });
    s.append(g);
    const xf = x + a + dx;
    if (i < capas.length - 1) {
      s.append(svg("text", { x: xf + 52, y: base - 66, class: "arq-op" }, capas[i + 1].op));
      s.append(svg("text", { x: xf + 52, y: base - 52, class: "arq-op tenue" }, "BN · ReLU · Pool"));
      s.append(svg("path", { d: `M${xf + 14} ${base - 40} H${xf + 90}`, class: "arq-flecha" }));
      x = xf + 104;
    } else {
      x = xf;
    }
  });
  s.append(svg("text", { x: x + 52, y: base - 66, class: "arq-op" }, "Aplanar"));
  s.append(svg("text", { x: x + 52, y: base - 52, class: "arq-op tenue" }, "Dropout 0,5"));
  s.append(svg("path", { d: `M${x + 14} ${base - 40} H${x + 90}`, class: "arq-flecha" }));
  const xv = x + 100;
  const g = svg("g", { class: "arq-capa", tabindex: 0, role: "link", "aria-label": "Vector de 4.704 y 18 salidas" });
  g.append(svg("rect", { x: xv, y: 20, width: 10, height: base - 20, class: "cara-fr" }));
  g.append(svg("text", { x: xv + 5, y: base + 24, class: "arq-nombre" }, "4.704"));
  g.append(svg("path", { d: `M${xv + 22} ${base - 40} H${xv + 82}`, class: "arq-flecha" }));
  g.append(svg("text", { x: xv + 52, y: base - 66, class: "arq-op" }, "Lineal"));
  g.append(svg("text", { x: xv + 52, y: base - 52, class: "arq-op tenue" }, "σ"));
  g.append(svg("rect", { x: xv + 90, y: base - 70, width: 10, height: 70, class: "cara-sal" }));
  g.append(svg("text", { x: xv + 95, y: base + 24, class: "arq-nombre" }, "18"));
  g.append(svg("text", { x: xv + 95, y: base + 42, class: "arq-forma" }, "salidas"));
  g.addEventListener("click", () => $("paso-7").scrollIntoView({ block: "start" }));
  s.append(g);
  s.setAttribute("viewBox", `0 0 ${xv + 130} ${H}`);
  $("arq").replaceChildren(s);
  dibujarParametros();
}

function dibujarParametros() {
  const datos = [["Bloque 1", 882, 12], ["Bloque 2", 648, 24], ["Bloque 3", 2592, 48], ["Bloque 4", 10368, 96], ["Bloque 5", 41472, 192], ["Lineal", 84690, 0]];
  const total = datos.reduce((a, d) => a + d[1] + d[2], 0);
  const W = ancho("parametros", 640), fila = 30, izq = 76, der = 190, H = datos.length * fila + 8;
  const max = Math.max(...datos.map((d) => d[1] + d[2]));
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "grafico", role: "img", "aria-label": "Parámetros por capa; la lineal tiene el 60 %." });
  datos.forEach(([n, a, bn], i) => {
    const v = a + bn, y = i * fila + 6, largo = Math.max(2, (v / max) * (W - izq - der));
    s.append(svg("text", { x: izq - 10, y: y + 15, class: "eje-etq", "text-anchor": "end" }, n));
    const b = svg("path", { d: barraH(izq, y + 4, largo, 15), fill: AZUL, class: "marca" });
    const det = n === "Lineal" ? "4.704 · 18 + 18" : `conv ${mil(a)} + BN ${bn}`;
    b.addEventListener("mousemove", (e) => mostrarTip(e, `<b>${n}</b><br>${det} = ${mil(v)}<br>${fmt(100 * v / total, 1)} % del total`));
    b.addEventListener("mouseleave", ocultarTip);
    s.append(b);
    s.append(svg("text", { x: izq + largo + 8, y: y + 16, class: "valor" }, `${mil(v)} · ${fmt(100 * v / total, 1)} %`));
  });
  $("parametros").replaceChildren(s);
}

// ----------------------------------------------------------------- 1 · entrada
function paso1() {
  $("p1-entrada").getContext("2d").putImageData(new ImageData(VISTA, TAM, TAM), 0, 0);
  for (let c = 0; c < 3; c++) {
    $(`p1-mu-${c}`).textContent = fmt(M.mu[c], 3);
    $(`p1-s-${c}`).textContent = fmt(M.sigma[c], 3);
  }
  ["p1-r", "p1-g", "p1-b"].forEach((id, c) => {
    const cv = $(id), ctx = cv.getContext("2d"), im = ctx.createImageData(TAM, TAM);
    for (let i = 0; i < AREA; i++) {
      const v = VISTA[4 * i + c];
      im.data[4 * i] = im.data[4 * i + 1] = im.data[4 * i + 2] = v; im.data[4 * i + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
    cv.onmousemove = (e) => {
      const [y, x] = celda(e, cv, TAM, TAM);
      px1 = { c, y, x };
      calc1();
    };
  });
  calc1();
}
function calc1() {
  const { y, x } = px1, i = y * TAM + x;
  $("p1-pos").textContent = `(${x}, ${y})`;
  const fil = ["R", "G", "B"].map((n, c) => {
    const v = VISTA[4 * i + c], z = D.entrada[c * AREA + i];
    return `x'_{${n}} &= \\dfrac{${v}/255 - ${t(M.mu[c], 3)}}{${t(M.sigma[c], 3)}} = ${t(z)}`;
  });
  tex($("p1-calc"), `\\begin{aligned} ${fil.join(" \\\\[2pt] ")} \\end{aligned}`);
}

// ----------------------------------------------------------------- 2 · convolución y 3 · BatchNorm
function paso2() {
  const capa = M.capas[0], w = capa.w.datos, [O, C, k] = capa.w.forma;
  const b1 = D.bloques[0];
  const filtros = $("p2-filtros"), mapas = $("p2-mapas");
  filtros.replaceChildren(); mapas.replaceChildren();
  for (let o = 0; o < O; o++) {
    const off = o * C * k * k, m = maxAbs(w, off, C * k * k);
    const cf = document.createElement("canvas");
    cf.width = k; cf.height = k;
    const ctx = cf.getContext("2d"), im = ctx.createImageData(k, k);
    for (let i = 0; i < k * k; i++) {
      for (let c = 0; c < 3; c++) im.data[4 * i + c] = 128 + 127 * (w[off + c * k * k + i] / m);
      im.data[4 * i + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
    const fig = el("figure", { class: "filtro", "data-o": o }, [cf, el("figcaption", { texto: `${o + 1}` })]);
    fig.onclick = () => { sel.o = o; actualizarSel(); };
    filtros.append(fig);

    const relu = new Float32Array(AREA);
    let mx = 0;
    for (let i = 0; i < AREA; i++) { relu[i] = Math.max(0, b1.conv[o * AREA + i]); mx = Math.max(mx, relu[i]); }
    const cm = document.createElement("canvas");
    cm.width = TAM; cm.height = TAM; cm.className = "mapa";
    cm._d = { relu, mx };
    pintar(cm, relu, 0, TAM, TAM, mx);
    cm.onmousemove = (e) => {
      const [y, x] = celda(e, cm, TAM, TAM);
      sel.o = o; sel.y = y; sel.x = x;
      actualizarSel();
    };
    mapas.append(el("figure", { class: "mapa-fig" }, [cm, el("figcaption", { texto: `Filtro ${o + 1}` })]));
  }
  actualizarSel();
}

/** Recalcula los pasos 2 y 3 para el filtro y el píxel elegidos. */
function actualizarSel() {
  const { o, y, x } = sel;
  const capa = M.capas[0], w = capa.w.datos, b = capa.b.datos, [, C, k] = capa.w.forma, p = (k - 1) >> 1;
  // Suma (2) con los pesos plegados (5) y la entrada normalizada (1), con relleno de ceros
  const terminos = [];
  let suma = b[o];
  for (let c = 0; c < C; c++) {
    for (let u = 0; u < k; u++) {
      for (let v = 0; v < k; v++) {
        const yy = y + u - p, xx = x + v - p;
        const xi = yy < 0 || xx < 0 || yy >= TAM || xx >= TAM ? 0 : D.entrada[c * AREA + yy * TAM + xx];
        const wi = w[((o * C + c) * k + u) * k + v];
        suma += wi * xi;
        terminos.push([wi, xi]);
      }
    }
  }
  const red = D.bloques[0].conv[o * AREA + y * TAM + x];   // lo que calculó la red
  $("p2-f").textContent = o + 1;
  $("p2-pos").textContent = `(${x}, ${y})`;
  const primeros = terminos.slice(0, 2).map(([wi, xi]) => `${tp(wi)}\\cdot${tp(xi)}`).join(" + ");
  tex($("p2-calc"),
    `\\begin{aligned} y_{${o + 1},${y},${x}} &= \\underbrace{${t(b[o])}}_{b'} + ${primeros} + \\cdots \\\\[2pt]` +
    ` &= ${t(suma)} \\quad (147 \\text{ productos}) \\\\[2pt]` +
    ` \\mathrm{ReLU}(y) &= ${t(Math.max(0, suma))} \\end{aligned}`);
  if (Math.abs(suma - red) > 1e-3) console.warn("La suma del paso 2 no coincide con la red", suma, red);

  // Filtros y mapas: marca de la selección
  document.querySelectorAll("#p2-filtros .filtro").forEach((f) => f.classList.toggle("activo", Number(f.dataset.o) === o));
  document.querySelectorAll("#p2-mapas canvas").forEach((cm, i) => {
    pintar(cm, cm._d.relu, 0, TAM, TAM, cm._d.mx);
    if (i === o) {
      const ctx = cm.getContext("2d");
      ctx.strokeStyle = NARANJA; ctx.lineWidth = 3; ctx.strokeRect(x - 5, y - 5, 11, 11);
    }
  });
  entradaConRecuadro($("p2-entrada"), VISTA, [x - p, y - p, k]);
  paso3(suma);
}

function paso3(yPlegado) {
  const o = sel.o, bn = M.batchnorm[0], eps = M.eps;
  const g = bn.gamma[o], be = bn.beta[o], mu = bn.media[o], va = bn.var[o];
  const esc = g / Math.sqrt(va + eps), bp = be - g * mu / Math.sqrt(va + eps);
  const bruto = (yPlegado - bp) / esc;                         // Σ w x con los pesos sin plegar
  const bnRes = g * (bruto - mu) / Math.sqrt(va + eps) + be;   // (4) en evaluación
  $("p3-c").textContent = o + 1;
  $("p3-gamma").textContent = fmt(g, 4); $("p3-beta").textContent = fmt(be, 4);
  $("p3-mu").textContent = fmt(mu, 4); $("p3-var").textContent = fmt(va, 4);
  tex($("p3-calc"),
    `\\begin{aligned}` +
    `\\textstyle\\sum w\\,x &= ${t(bruto, 3)} \\\\[4pt]` +
    `\\mathrm{BN} &= ${t(g, 3)}\\cdot\\dfrac{${t(bruto, 3)} - ${tp(mu, 3)}}{\\sqrt{${t(va, 3)} + 10^{-5}}} + ${tp(be, 3)} = ${t(bnRes, 3)} \\\\[4pt]` +
    `y &= \\underbrace{${t(esc, 3)}}_{w'/w}\\textstyle\\sum w\\,x + \\underbrace{${tp(bp, 3)}}_{b'} = ${t(yPlegado, 3)}` +
    `\\end{aligned}`);
}

// ----------------------------------------------------------------- 4 · ReLU y max pooling
function paso4() {
  const b1 = D.bloques[0], c = sel.o, yM = sel.y, xM = sel.x;
  const y0 = Math.min(Math.max(2 * Math.floor((yM - 3) / 2), 0), TAM - 8);
  const x0 = Math.min(Math.max(2 * Math.floor((xM - 3) / 2), 0), TAM - 8);
  const val = (y, x) => b1.conv[c * AREA + (y0 + y) * TAM + (x0 + x)];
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
  rejilla("p4-antes", 8, val, "div");
  rejilla("p4-relu", 8, (y, x) => Math.max(0, val(y, x)), "seq");
  rejilla("p4-pool", 4, (y, x) => Math.max(0, val(2 * y, 2 * x), val(2 * y, 2 * x + 1), val(2 * y + 1, 2 * x), val(2 * y + 1, 2 * x + 1)), "seq");
  const cv = $("p4-recorte"), ctx = cv.getContext("2d");
  const tmp = document.createElement("canvas");
  tmp.width = TAM; tmp.height = TAM;
  tmp.getContext("2d").putImageData(new ImageData(VISTA, TAM, TAM), 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.drawImage(tmp, x0, y0, 8, 8, 0, 0, cv.width, cv.height);
  let neg = 0;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (val(y, x) < 0) neg++;
  $("p4-texto").textContent = `Filtro ${c + 1}, zona de 8 × 8 en (${x0}, ${y0}): ReLU anula ${neg} de 64 valores.`;
}

// ----------------------------------------------------------------- 5 · profundidad y campo receptivo
const RF = [8, 14, 26, 50, 98], CENTRO0 = [1, 2, 4, 8, 16], SALTO = [2, 4, 8, 16, 32];
const CANALES = [6, 12, 24, 48, 96];
const FILAS_RF = [
  ["Entrada", "–", "–", 1, 1, 0],
  ["Conv 1", 7, 1, 1, 7, 1], ["Pool 1", 2, 2, 2, 8, 1],
  ["Conv 2", 3, 1, 2, 12, 2], ["Pool 2", 2, 2, 4, 14, 2],
  ["Conv 3", 3, 1, 4, 22, 3], ["Pool 3", 2, 2, 8, 26, 3],
  ["Conv 4", 3, 1, 8, 42, 4], ["Pool 4", 2, 2, 16, 50, 4],
  ["Conv 5", 3, 1, 16, 82, 5], ["Pool 5", 2, 2, 32, 98, 5],
];

function paso5() {
  if (!D) return;
  const l = bloqueSel - 1, bl = D.bloques[l];
  const h = bl.H >> 1, w = bl.W >> 1, n = h * w;
  const cin = l === 0 ? 3 : CANALES[l - 1], k = l === 0 ? 7 : 3;
  $("p5-estado").replaceChildren(
    el("span", { texto: `${cin} × ${bl.H} × ${bl.W} → ${bl.C} × ${h} × ${w}` }),
    el("span", { texto: `${mil(k * k * cin * bl.C + 2 * bl.C)} parámetros` }),
    el("span", { texto: `Campo receptivo ${RF[l]} px` }));
  $("p5-tabla").replaceChildren(...FILAS_RF.map((f) => el("tr", { class: f[5] === bloqueSel ? "activa" : "" },
    f.slice(0, 5).map((v) => el("td", { texto: String(v) })))));
  $("p5-tabs").replaceChildren(...[1, 2, 3, 4, 5].map((b) => {
    const tb = el("button", { type: "button", role: "tab", class: "pestana", "aria-selected": String(b === bloqueSel), texto: `Bloque ${b}` });
    tb.onclick = () => { bloqueSel = b; paso5(); };
    return tb;
  }));
  const canales = Array.from({ length: bl.C }, (_, c) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += bl.salida[c * n + i];
    return { c, media: s / n, max: maxDe(bl.salida, c * n, n) };
  }).sort((a, b) => b.media - a.media);
  const grid = $("p5-mapas");
  grid.style.setProperty("--tam", `${Math.max(56, Math.min(140, 480 / Math.sqrt(bl.C)))}px`);
  grid.replaceChildren(...canales.map(({ c, max }) => {
    const cv = canvasMapa(bl.salida, c * n, h, w, max);
    cv.className = "mapa" + (h <= 28 ? " pixelado" : "");
    cv.onmousemove = (e) => {
      const [y, x] = celda(e, cv, h, w);
      const cy = CENTRO0[l] + y * SALTO[l], cx = CENTRO0[l] + x * SALTO[l];
      entradaConRecuadro($("p5-entrada"), VISTA, [cx - RF[l] / 2, cy - RF[l] / 2, RF[l]]);
      mostrarTip(e, `Bloque ${bloqueSel}, canal ${c + 1}, (${x}, ${y})<br>Activación ${fmt(bl.salida[c * n + y * w + x])}<br>Ve ${RF[l]} × ${RF[l]} px`);
    };
    cv.onmouseleave = () => { ocultarTip(); entradaConRecuadro($("p5-entrada"), VISTA, null); };
    return el("figure", { class: "mapa-fig" + (max === 0 ? " apagado" : "") }, [cv, el("figcaption", { texto: `${c + 1}` })]);
  }));
  entradaConRecuadro($("p5-entrada"), VISTA, null);
}

// ----------------------------------------------------------------- 6 · Dropout
function paso6() {
  const x = D.bloques[4].salida, N = x.length, p = 0.5;
  // Generador pseudoaleatorio sencillo, para que "Otra máscara" sea reproducible
  let s = semillaMascara * 2654435761 >>> 0;
  const azar = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const tr = new Float32Array(N);
  let anuladas = 0, sumaE = 0, sumaT = 0;
  for (let i = 0; i < N; i++) {
    const keep = azar() >= p;
    tr[i] = keep ? x[i] / (1 - p) : 0;
    if (!keep) anuladas++;
    sumaE += x[i]; sumaT += tr[i];
  }
  // Orden de PyTorch al aplanar: canal, fila, columna. Se dibuja como 28 filas de 168.
  const max = Math.max(maxDe(tr, 0, N), 1e-6);
  for (const [id, datos] of [["p6-eval", x], ["p6-train", tr]]) {
    const cv = $(id); cv.width = 168; cv.height = 28;
    pintar(cv, datos, 0, 28, 168, max);
  }
  $("p6-texto").textContent = `${mil(anuladas)} de 4.704 activaciones a 0. Media: ${fmt(sumaE / N, 3)} → ${fmt(sumaT / N, 3)}.`;
}

// ----------------------------------------------------------------- 7 · capa lineal y sigmoide
function paso7() {
  const z = D.logits, p = D.probs, v = argmax(p, 0, 14), s = argmax(p, 14, 18);
  const fc = M.capas[5], b = fc.b.datos;
  const fila = (k) => `z_{${ETQ_TEX[k]}} &= ${t(b[k])} + \\textstyle\\sum_{i=1}^{4704} W_{k,i}\\,x_i = ${t(z[k])} \\\\[2pt]` +
    ` \\sigma(z_{${ETQ_TEX[k]}}) &= \\dfrac{1}{1+e^{${t(-z[k])}}} = ${p[k] > 0.99995 ? "1{,}0000" : t(p[k], 4)}`;
  const filas = [fila(v)];
  if (v !== 13) filas.push(fila(s));
  tex($("p7-calc"), `\\begin{aligned} ${filas.join(" \\\\[4pt] ")} \\end{aligned}`);
  dibujarLogits();
}

function dibujarLogits() {
  const z = D.logits, p = D.probs;
  const W = ancho("p7-logits", 420), fila = 21, izq = 46, H = 19 * fila + 18;
  const mNeg = Math.max(0, ...Array.from(z, (v) => -v)), mPos = Math.max(0, ...z);
  const escala = (W - izq - 56) / (mNeg + mPos), cero = izq + 8 + mNeg * escala;
  const ganV = argmax(p, 0, 14), ganP = argmax(p, 14, 18);
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "grafico", role: "img", "aria-label": "Logits de las 18 salidas" });
  s.append(svg("line", { x1: cero, x2: cero, y1: 0, y2: H - 14, class: "eje" }));
  s.append(svg("text", { x: cero, y: H - 2, class: "eje-etq", "text-anchor": "middle" }, "0"));
  for (let o = 0; o < 18; o++) {
    const y = o * fila + (o >= 14 ? fila : 0) + 4, gana = o === ganV || (o === ganP && ganV !== 13);
    s.append(svg("text", { x: izq - 10, y: y + 13, class: "eje-etq" + (gana ? " fuerte" : ""), "text-anchor": "end" }, ETQ[o]));
    const largo = Math.max(1.5, Math.abs(z[o]) * escala);
    const bar = svg("path", { d: barraH(cero, y + 3, largo, 12, z[o] < 0), fill: z[o] < 0 ? NARANJA : AZUL, opacity: gana ? 1 : 0.5, class: "marca" });
    bar.addEventListener("mousemove", (e) => mostrarTip(e, `<b>${ETQ[o]}</b><br>z = ${fmt(z[o])}<br>σ(z) = ${pct(p[o])}`));
    bar.addEventListener("mouseleave", ocultarTip);
    s.append(bar);
    if (gana) s.append(svg("text", { x: z[o] < 0 ? cero - largo - 6 : cero + largo + 6, y: y + 13, class: "valor fuerte", "text-anchor": z[o] < 0 ? "end" : "start" }, fmt(z[o], 1)));
  }
  s.append(svg("text", { x: 4, y: 14 * fila + 18, class: "grupo" }, "PALO"));
  $("p7-logits").replaceChildren(s);

  // Sigmoide
  const W2 = ancho("p7-sigmoide", 420), H2 = 280, iz = 40, de = 16, ar = 44, ab = 34, lim = 16;
  const X = (v) => iz + ((Math.min(Math.max(v, -lim), lim) + lim) / (2 * lim)) * (W2 - iz - de);
  const Y = (v) => ar + (1 - v) * (H2 - ar - ab);
  const s2 = svg("svg", { viewBox: `0 0 ${W2} ${H2}`, class: "grafico", role: "img", "aria-label": "Sigmoide con las 18 salidas" });
  [0, 0.5, 1].forEach((v) => {
    s2.append(svg("line", { x1: iz, x2: W2 - de, y1: Y(v), y2: Y(v), class: "rejilla-g" }));
    s2.append(svg("text", { x: iz - 8, y: Y(v) + 4, class: "eje-etq", "text-anchor": "end" }, v === 0.5 ? "0,5" : String(v)));
  });
  [-lim, -8, 0, 8, lim].forEach((v) => s2.append(svg("text", { x: X(v), y: H2 - 12, class: "eje-etq", "text-anchor": "middle" }, String(v).replace("-", "−"))));
  let d = "";
  for (let i = 0; i <= 120; i++) { const v = -lim + (2 * lim * i) / 120; d += `${i ? "L" : "M"}${X(v).toFixed(1)} ${Y(1 / (1 + Math.exp(-v))).toFixed(1)}`; }
  s2.append(svg("path", { d, class: "curva" }));
  const orden = [...Array(18).keys()].sort((a, b) => ((a === ganV || a === ganP) ? 1 : 0) - ((b === ganV || b === ganP) ? 1 : 0));
  let fl = 0;
  for (const o of orden) {
    const gana = o === ganV || (o === ganP && ganV !== 13);
    const cx = X(z[o]), cy = Y(1 / (1 + Math.exp(-Math.min(Math.max(z[o], -lim), lim))));
    const pt = svg("circle", { cx, cy, r: gana ? 5.5 : 4, fill: o < 14 ? AZUL : NARANJA, class: "punto" + (gana ? "" : " tenue") });
    pt.addEventListener("mousemove", (e) => mostrarTip(e, `<b>${ETQ[o]}</b> (${o < 14 ? "valor" : "palo"})<br>z = ${fmt(z[o])} → ${pct(p[o])}`));
    pt.addEventListener("mouseleave", ocultarTip);
    s2.append(pt);
    if (gana) {
      const ly = 14 + fl++ * 16;
      s2.append(svg("circle", { cx: iz + 10, cy: ly - 4, r: 4, fill: o < 14 ? AZUL : NARANJA }));
      s2.append(svg("text", { x: iz + 20, y: ly, class: "valor fuerte" }, `${ETQ[o]} · ${pct(p[o])}`));
    }
  }
  s2.append(svg("text", { x: W2 - de, y: 14, class: "eje-etq", "text-anchor": "end" }, "azul: valor · naranja: palo"));
  $("p7-sigmoide").replaceChildren(s2);
}

// ----------------------------------------------------------------- 8 · decodificación
function paso8() {
  const p = D.probs, v = argmax(p, 0, 14), s = argmax(p, 14, 18), joker = v === 13;
  $("p8-texto").innerHTML = joker
    ? `Gana <b>Joker</b> entre los 14 valores (${pct(p[v])}), así que la carta no lleva palo.`
    : `Valor: gana <b>${ETQ[v]}</b> (${pct(p[v])}). Palo: gana <b>${ETQ[s]}</b> (${pct(p[s])}).`;
  contribuciones("p8-valor", v);
  $("p8-valor-titulo").textContent = `Valor: ${ETQ[v]}`;
  if (joker) {
    $("p8-palo").replaceChildren(el("p", { class: "nota", texto: "El joker no lleva palo: (12) ignora las salidas 14–17." }));
    $("p8-palo-titulo").textContent = "Palo";
  } else {
    contribuciones("p8-palo", s);
    $("p8-palo-titulo").textContent = `Palo: ${ETQ[s]}`;
  }
}
function contribuciones(id, o) {
  const fc = M.capas[5], w = fc.w.datos, I = fc.w.forma[1];
  const x = D.bloques[4].salida, n = 49;
  const aporte = Array.from({ length: 96 }, (_, c) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += w[o * I + c * n + i] * x[c * n + i];
    return { c, s };
  }).sort((a, b) => b.s - a.s);
  const top = aporte.slice(0, 6), resto = aporte.slice(6).reduce((a, b) => a + b.s, 0) + fc.b.datos[o];
  const max = Math.max(...top.map((t) => Math.abs(t.s)), Math.abs(resto));
  const fila = (cv, etq, s, tenue = false) => {
    const barra = el("span", { class: "barra-contrib" });
    barra.append(el("span", { style: `width:${(Math.abs(s) / max) * 100}%;background:${s < 0 ? NARANJA : AZUL}${tenue ? ";opacity:.45" : ""}` }));
    return el("div", { class: "fila-contrib" + (tenue ? " resto" : "") }, [cv, el("span", { class: "etq-contrib", texto: etq }), barra, el("span", { class: "num", texto: (s >= 0 ? "+" : "−") + fmt(Math.abs(s), 1) })]);
  };
  $(id).replaceChildren(...top.map(({ c, s }) => {
    const cv = canvasMapa(x, c * n, 7, 7, maxDe(x, c * n, n));
    cv.className = "mini pixelado";
    const f = fila(cv, `Canal ${c + 1}`, s);
    f.onmousemove = (e) => mostrarTip(e, `Canal ${c + 1} del bloque 5 (7 × 7)<br>Aporta ${fmt(s)} al logit`);
    f.onmouseleave = ocultarTip;
    return f;
  }), fila(el("span", { class: "mini" }), "Resto + sesgo", resto, true));
}

// ----------------------------------------------------------------- 9 · función de pérdida
function paso9(reiniciar) {
  const p = D.probs, z = D.logits;
  const sv = $("p9-valor"), sp = $("p9-palo");
  if (!sv.options.length) {
    ETQ.slice(0, 14).forEach((e, i) => sv.append(el("option", { value: i, texto: e })));
    ETQ.slice(14).forEach((e, i) => sp.append(el("option", { value: 14 + i, texto: e })));
    sv.onchange = sp.onchange = () => paso9(false);
  }
  if (reiniciar) { sv.value = argmax(p, 0, 14); sp.value = argmax(p, 14, 18); }
  const v = Number(sv.value), s = Number(sp.value);
  sp.disabled = v === 13;
  const y = new Array(18).fill(0);
  y[v] = 1;
  if (v !== 13) y[s] = 1;
  const l = z.map((zk, k) => Math.max(zk, 0) - zk * y[k] + Math.log1p(Math.exp(-Math.abs(zk))));
  const total = l.reduce((a, b) => a + b, 0) / 18;
  const kMax = l.indexOf(Math.max(...l));
  tex($("p9-total"),
    `\\begin{aligned} \\ell_{${ETQ_TEX[kMax]}} &= \\max(${t(z[kMax])}, 0) - ${tp(z[kMax])}\\cdot ${y[kMax]} + \\log\\!\\left(1 + e^{-${t(Math.abs(z[kMax]))}}\\right) = ${t(l[kMax], 3)} \\\\[4pt]` +
    ` \\mathcal{L} &= \\tfrac{1}{18}\\textstyle\\sum_k \\ell_k = ${t(total, 4)} \\end{aligned}`);

  // Gráfico de barras: un término por salida
  const W = ancho("p9-grafico", 900), H = 190, iz = 46, ab = 40, ar = 14;
  const maxL = Math.max(...l, 0.05);
  const paso = (W - iz - 10) / 18, anchoB = Math.min(28, paso - 6);
  const Y = (v) => ar + (1 - v / maxL) * (H - ar - ab);
  const g = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "grafico", role: "img", "aria-label": "Pérdida de cada salida" });
  [0, maxL / 2, maxL].forEach((v) => {
    g.append(svg("line", { x1: iz, x2: W - 10, y1: Y(v), y2: Y(v), class: "rejilla-g" }));
    g.append(svg("text", { x: iz - 8, y: Y(v) + 4, class: "eje-etq", "text-anchor": "end" }, fmt(v, maxL < 1 ? 3 : 1)));
  });
  for (let k = 0; k < 18; k++) {
    const x = iz + k * paso + (paso - anchoB) / 2, h = Math.max(1, (l[k] / maxL) * (H - ar - ab));
    const b = svg("path", { d: barraV(x, H - ab, anchoB, h), fill: y[k] ? AZUL : "#9aa1ab", class: "marca" });
    b.addEventListener("mousemove", (e) => mostrarTip(e, `<b>${ETQ[k]}</b>: y = ${y[k]}, z = ${fmt(z[k])}<br>ℓ = ${fmt(l[k], 4)}`));
    b.addEventListener("mouseleave", ocultarTip);
    g.append(b);
    g.append(svg("text", { x: x + anchoB / 2, y: H - ab + 16, class: "eje-etq" + (y[k] ? " fuerte" : ""), "text-anchor": "middle" }, ETQ[k]));
  }
  g.append(svg("text", { x: iz, y: H - 4, class: "eje-etq" }, "azul: etiquetas con y = 1 · gris: y = 0"));
  $("p9-grafico").replaceChildren(g);
}

// ----------------------------------------------------------------- botones y tamaño
$("p6-otra").addEventListener("click", () => { semillaMascara++; if (D) paso6(); });
let tRes = 0;
window.addEventListener("resize", () => {
  clearTimeout(tRes);
  tRes = setTimeout(() => { dibujarParametros(); if (D) { dibujarLogits(); paso9(false); } }, 150);
});
