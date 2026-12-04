import { cargarModelo, preprocesar, predecirDetallado, decodificar, normalizar, TAM } from "./modelo.js";
import { explicar, dibujarArquitectura, renderizarFormulas } from "./explicacion.js";
import { cartaEjemplo } from "./ejemplo.js";

const VALORES = {
  ace: ["A", "As"], two: ["2", "Dos"], three: ["3", "Tres"], four: ["4", "Cuatro"],
  five: ["5", "Cinco"], six: ["6", "Seis"], seven: ["7", "Siete"], eight: ["8", "Ocho"],
  nine: ["9", "Nueve"], ten: ["10", "Diez"], jack: ["J", "Jota"], queen: ["Q", "Reina"],
  king: ["K", "Rey"], joker: ["★", "Joker"],
};
const PALOS = {
  clubs: ["♣", "tréboles", false], diamonds: ["♦", "diamantes", true],
  hearts: ["♥", "corazones", true], spades: ["♠", "picas", false],
};
const LADO_MAX = 1600;   // las fotos grandes se reducen a este lado máximo
const RADIO_PUNTO = 13;  // px CSS
const MARGEN = 18;       // px CSS alrededor de la imagen, para que los puntos no se corten
const COLORES = ["#1f4e79", "#1c2430", "#1c2430", "#1c2430"];

const $ = (id) => document.getElementById(id);
const estado = { modelo: null, img: null, esquinas: null, arrastrando: -1, escala: 1, pendiente: false };

// ---------------------------------------------------------------- modelo
cargarModelo("modelo")
  .then((m) => {
    estado.modelo = m;
    $("estado-modelo").textContent = "Modelo listo · 550 KB";
    if (estado.img) clasificar(); else explicarEjemplo();
  })
  .catch((e) => {
    console.error(e);
    $("estado-modelo").textContent = "No se ha podido cargar el modelo.";
    $("estado-modelo").classList.add("error");
  });

// ---------------------------------------------------------------- entrada de imágenes
for (const id of ["archivo", "camara"]) {
  $(id).addEventListener("change", (e) => {
    const f = e.target.files[0];
    if (f) abrir(f);
    e.target.value = "";
  });
}

const zona = $("inicio");
zona.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("archivo").click(); }
});
for (const ev of ["dragenter", "dragover"]) {
  document.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.add("encima"); });
}
for (const ev of ["dragleave", "drop"]) {
  document.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.remove("encima"); });
}
document.addEventListener("drop", (e) => {
  const f = [...(e.dataTransfer?.files || [])].find((x) => x.type.startsWith("image/"));
  if (f) abrir(f);
});
document.addEventListener("paste", (e) => {
  const item = [...(e.clipboardData?.items || [])].find((x) => x.type.startsWith("image/"));
  if (item) abrir(item.getAsFile());
});

async function abrir(archivo) {
  // <img> aplica la orientación EXIF de las fotos del móvil en todos los navegadores actuales
  const url = URL.createObjectURL(archivo);
  const im = new Image();
  try {
    im.src = url;
    await im.decode();
  } catch {
    alert("No se ha podido abrir la imagen.");
    return;
  } finally {
    URL.revokeObjectURL(url);
  }
  const f = Math.min(1, LADO_MAX / Math.max(im.naturalWidth, im.naturalHeight));
  const w = Math.round(im.naturalWidth * f), h = Math.round(im.naturalHeight * f);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(im, 0, 0, w, h);
  estado.img = { bmp: c, rgba: ctx.getImageData(0, 0, w, h).data, w, h };
  estado.esquinas = esquinasIniciales(w, h);

  $("inicio").hidden = true;
  $("trabajo").hidden = false;
  ajustarLienzo();
  clasificar();
}

/** Imagen casi cuadrada (como las del dataset) → la imagen entera.
 *  Foto normal → un rectángulo con proporción de carta, centrado, para ajustarlo. */
function esquinasIniciales(w, h) {
  const r = w / h;
  if (r > 0.97 && r < 1.03) return [[0, 0], [w, 0], [w, h], [0, h]];
  let ch = h * 0.8, cw = ch * 5 / 7;
  if (cw > w * 0.8) { cw = w * 0.8; ch = cw * 7 / 5; }
  const x0 = (w - cw) / 2, y0 = (h - ch) / 2;
  return [[x0, y0], [x0 + cw, y0], [x0 + cw, y0 + ch], [x0, y0 + ch]];
}

// ---------------------------------------------------------------- editor
const lienzo = $("lienzo");

function ajustarLienzo() {
  if (!estado.img) return;
  const cont = $("lienzo-contenedor");
  const maxW = cont.clientWidth - 2 * MARGEN, maxH = Math.min(window.innerHeight * 0.68, 640);
  const e = Math.min(maxW / estado.img.w, maxH / estado.img.h);
  estado.escala = e;
  const dpr = window.devicePixelRatio || 1;
  lienzo.style.width = `${estado.img.w * e + 2 * MARGEN}px`;
  lienzo.style.height = `${estado.img.h * e + 2 * MARGEN}px`;
  lienzo.width = Math.round((estado.img.w * e + 2 * MARGEN) * dpr);
  lienzo.height = Math.round((estado.img.h * e + 2 * MARGEN) * dpr);
  dibujar();
}
window.addEventListener("resize", ajustarLienzo);

function dibujar() {
  const { img, esquinas, escala } = estado;
  const ctx = lienzo.getContext("2d");
  const dprx = window.devicePixelRatio || 1;
  const k = escala * dprx, m = MARGEN * dprx;
  const p = esquinas.map(([x, y]) => [x * k + m, y * k + m]);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(img.bmp, m, m, img.w * k, img.h * k);

  // Oscurece lo que queda fuera de la carta
  ctx.save();
  ctx.fillStyle = "rgba(20, 20, 18, .45)";
  ctx.beginPath();
  ctx.rect(m, m, img.w * k, img.h * k);
  ctx.moveTo(...p[0]); for (const q of p.slice(1)) ctx.lineTo(...q); ctx.closePath();
  ctx.fill("evenodd");
  ctx.restore();

  const dpr = window.devicePixelRatio || 1;
  ctx.lineWidth = 2 * dpr;
  ctx.strokeStyle = "#fff";
  ctx.beginPath();
  ctx.moveTo(...p[0]); for (const q of p.slice(1)) ctx.lineTo(...q); ctx.closePath();
  ctx.stroke();

  p.forEach(([x, y], i) => {
    ctx.beginPath();
    ctx.arc(x, y, RADIO_PUNTO * dpr, 0, Math.PI * 2);
    ctx.fillStyle = COLORES[i];
    ctx.fill();
    ctx.lineWidth = 2.5 * dpr;
    ctx.strokeStyle = "#fff";
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = `700 ${12 * dpr}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), x, y + 0.5 * dpr);
  });
}

function aImagen(e) {
  const r = lienzo.getBoundingClientRect();
  return [(e.clientX - r.left - MARGEN) / estado.escala, (e.clientY - r.top - MARGEN) / estado.escala];
}

lienzo.addEventListener("pointerdown", (e) => {
  const [x, y] = aImagen(e);
  const umbral = (RADIO_PUNTO * 2.2) / estado.escala;
  let mejor = -1, dMin = Infinity;
  estado.esquinas.forEach(([ex, ey], i) => {
    const d = Math.hypot(ex - x, ey - y);
    if (d < dMin) { dMin = d; mejor = i; }
  });
  if (dMin > umbral) return;
  estado.arrastrando = mejor;
  lienzo.setPointerCapture(e.pointerId);
  e.preventDefault();
});

lienzo.addEventListener("pointermove", (e) => {
  if (estado.arrastrando < 0) return;
  const [x, y] = aImagen(e);
  estado.esquinas[estado.arrastrando] = [
    Math.min(Math.max(x, 0), estado.img.w),
    Math.min(Math.max(y, 0), estado.img.h),
  ];
  if (!estado.pendiente) {
    estado.pendiente = true;
    requestAnimationFrame(() => { estado.pendiente = false; dibujar(); actualizarVista(); });
  }
});

for (const ev of ["pointerup", "pointercancel"]) {
  lienzo.addEventListener(ev, () => {
    if (estado.arrastrando < 0) return;
    estado.arrastrando = -1;
    clasificar();
  });
}

$("girar").addEventListener("click", () => {
  const e = estado.esquinas;
  estado.esquinas = [e[3], e[0], e[1], e[2]];
  dibujar();
  clasificar();
});
$("completa").addEventListener("click", () => {
  const { w, h } = estado.img;
  estado.esquinas = [[0, 0], [w, 0], [w, h], [0, h]];
  dibujar();
  clasificar();
});
$("otra").addEventListener("click", () => {
  estado.img = null;
  $("trabajo").hidden = true;
  $("inicio").hidden = false;
  $("archivo").click();
});

// ---------------------------------------------------------------- clasificación
const MU_POR_DEFECTO = [0, 0, 0], SIGMA_POR_DEFECTO = [1, 1, 1];

function entrada() {
  const m = estado.modelo;
  return preprocesar(estado.img.rgba, estado.img.w, estado.img.h, estado.esquinas,
    m ? m.mu : MU_POR_DEFECTO, m ? m.sigma : SIGMA_POR_DEFECTO);
}

function actualizarVista(vista) {
  vista ??= entrada().vista;
  $("vista").getContext("2d").putImageData(new ImageData(vista, TAM, TAM), 0, 0);
}

function clasificar() {
  if (!estado.img) return;
  const { x, vista } = entrada();
  actualizarVista(vista);
  if (!estado.modelo) return;
  $("naipe").classList.add("cargando");
  // Deja que el navegador pinte antes de ejecutar la red (~0,2 s)
  setTimeout(() => {
    const det = predecirDetallado(estado.modelo, x);
    mostrar(det.probs);
    explicar(estado.modelo, det, vista, "tu foto");
    $("naipe").classList.remove("cargando");
  }, 30);
}

function mostrar(probs) {
  const etq = estado.modelo.etiquetas;
  const d = decodificar(probs, etq);
  const [indice, nombreValor] = VALORES[d.valor];
  const naipe = $("naipe");
  naipe.classList.toggle("joker", d.valor === "joker");

  if (d.valor === "joker") {
    naipe.classList.remove("rojo");
    $("naipe-valor").textContent = $("naipe-valor2").textContent = "★";
    $("naipe-palo").textContent = $("naipe-palo2").textContent = "";
    $("naipe-centro").textContent = "JOKER";
    $("nombre").textContent = "Joker";
    $("detalle").textContent = `Probabilidad de joker: ${pct(probs[d.iValor])}`;
  } else {
    const [simbolo, nombrePalo, rojo] = PALOS[d.palo];
    naipe.classList.toggle("rojo", rojo);
    $("naipe-valor").textContent = $("naipe-valor2").textContent = indice;
    $("naipe-palo").textContent = $("naipe-palo2").textContent = simbolo;
    $("naipe-centro").textContent = simbolo;
    $("nombre").textContent = `${nombreValor} de ${nombrePalo}`;
    $("detalle").textContent =
      `Valor: ${pct(probs[d.iValor])} · Palo: ${pct(probs[d.iPalo])}`;
  }

  barras($("barras-valor"), etq.slice(0, 14).map((e, i) => ({
    etq: VALORES[e][0], p: probs[i], i, rojo: false,
  })), d.iValor, 4);
  barras($("barras-palo"), etq.slice(14).map((e, i) => ({
    etq: PALOS[e][0], p: probs[14 + i], i: 14 + i, rojo: PALOS[e][2],
  })), d.iPalo, 4);
}

function barras(lista, items, ganador, n) {
  items.sort((a, b) => b.p - a.p);
  lista.replaceChildren(...items.slice(0, n).map((it) => {
    const li = document.createElement("li");
    if (it.i === ganador) li.className = "ganador";
    li.innerHTML = `<span class="etq${it.rojo ? " rojo" : ""}">${it.etq}</span>
      <span class="pista"><span class="relleno" style="width:${(it.p * 100).toFixed(1)}%"></span></span>
      <span class="num">${pct(it.p)}</span>`;
    return li;
  }));
}

function pct(p) {
  const v = p * 100;
  return v >= 99.95 ? ">99,9 %" : v < 0.05 ? "<0,1 %" : `${v.toFixed(1).replace(".", ",")} %`;
}

// ---------------------------------------------------------------- explicación
renderizarFormulas();
dibujarArquitectura();

function explicarEjemplo() {
  const c = cartaEjemplo();
  const vista = c.getContext("2d").getImageData(0, 0, TAM, TAM).data;
  const m = estado.modelo;
  const det = predecirDetallado(m, normalizar(vista, 4, m.mu, m.sigma));
  explicar(m, det, new Uint8ClampedArray(vista), "una carta de ejemplo dibujada por la página (sube una foto para usar la tuya)");
}
