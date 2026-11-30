// Dibuja una carta de ejemplo (siete de corazones) para la sección "Cómo funciona",
// así la explicación tiene algo que enseñar antes de que el usuario suba una foto.
// Se dibuja a mano para no incluir imágenes del dataset.

import { TAM } from "./modelo.js";

const ROJO = "#c8102e";

function corazon(ctx, x, y, s, invertido = false) {
  ctx.save();
  ctx.translate(x, y);
  if (invertido) ctx.rotate(Math.PI);
  ctx.scale(s / 20, s / 20);
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-2, 4, -10, 0, -10, -5);
  ctx.bezierCurveTo(-10, -10, -3, -12, 0, -6);
  ctx.bezierCurveTo(3, -12, 10, -10, 10, -5);
  ctx.bezierCurveTo(10, 0, 2, 4, 0, 7);
  ctx.closePath();
  ctx.fillStyle = ROJO;
  ctx.fill();
  ctx.restore();
}

/** Devuelve un canvas 224 × 224 con un siete de corazones, estirado como en el dataset. */
export function cartaEjemplo() {
  const c = document.createElement("canvas");
  c.width = TAM; c.height = TAM;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fbfbf8";
  ctx.fillRect(0, 0, TAM, TAM);

  // Índices de las esquinas
  ctx.fillStyle = ROJO;
  ctx.font = "bold 34px Georgia, 'Times New Roman', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("7", 18, 36);
  corazon(ctx, 18, 50, 18);
  ctx.save();
  ctx.translate(TAM - 18, TAM - 36);
  ctx.rotate(Math.PI);
  ctx.fillText("7", 0, 0);
  ctx.restore();
  corazon(ctx, TAM - 18, TAM - 50, 18, true);

  // Siete corazones en la disposición clásica
  const pips = [[78, 52], [146, 52], [112, 82], [78, 112], [146, 112], [78, 172], [146, 172]];
  pips.forEach(([x, y]) => corazon(ctx, x, y, 38, y > 150));
  return c;
}
