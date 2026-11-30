// Inferencia del modelo final (semilla 42) en JavaScript puro, sin dependencias.
// Arquitectura: 5 × [Conv → BatchNorm → ReLU → MaxPool 2×2] → Flatten → Linear(4704, 18).
// BatchNorm ya viene plegado en las convoluciones (ver scripts/exportar_modelo_web.py)
// y Dropout no hace nada en evaluación, así que aquí solo hay conv, ReLU, pool y lineal.

export const TAM = 224;

/** Carga modelo.json y pesos.bin desde `base` (URL de la carpeta). */
export async function cargarModelo(base) {
  const [meta, buf] = await Promise.all([
    fetch(`${base}/modelo.json`).then((r) => r.json()),
    fetch(`${base}/pesos.bin`).then((r) => r.arrayBuffer()),
  ]);
  return crearModelo(meta, buf);
}

/** Crea el modelo a partir de los metadatos y el buffer de pesos ya leídos. */
export function crearModelo(meta, buf) {
  const pesos = new Float32Array(buf);
  if (pesos.length !== meta.n_pesos) {
    throw new Error(`pesos.bin tiene ${pesos.length} valores; se esperaban ${meta.n_pesos}`);
  }
  const trozo = (t) => {
    const n = t.forma.reduce((a, b) => a * b, 1);
    return { datos: pesos.subarray(t.offset, t.offset + n), forma: t.forma };
  };
  const capas = meta.capas.map((c) => ({ tipo: c.tipo, w: trozo(c.w), b: trozo(c.b) }));
  return { ...meta, capas };
}

/**
 * Convierte una región de la imagen en la entrada de la red.
 * `rgba`: píxeles (Uint8ClampedArray) de una imagen de `ancho` × `alto`.
 * `esquinas`: [[x, y] × 4] en orden arriba-izq., arriba-der., abajo-der., abajo-izq.
 * La región se endereza y se estira a 224 × 224, como las cartas del dataset.
 * Devuelve { x: Float32Array (3·224·224, normalizada), vista: Uint8ClampedArray RGBA 224×224 }.
 */
export function preprocesar(rgba, ancho, alto, esquinas, mu, sigma) {
  const H = homografia(
    [[0, 0], [TAM, 0], [TAM, TAM], [0, TAM]],
    esquinas,
  );
  // Si la región es mucho mayor que 224 px, se promedian varias muestras por píxel
  // para no perder detalle (antialiasing). Para imágenes del tamaño del dataset, 1 muestra.
  const lado = Math.max(
    dist(esquinas[0], esquinas[1]), dist(esquinas[3], esquinas[2]),
    dist(esquinas[0], esquinas[3]), dist(esquinas[1], esquinas[2]),
  );
  const s = Math.min(4, Math.max(1, Math.round(lado / TAM)));

  const vista = new Uint8ClampedArray(TAM * TAM * 4);
  const x = new Float32Array(3 * TAM * TAM);
  const area = TAM * TAM;
  for (let v = 0; v < TAM; v++) {
    for (let u = 0; u < TAM; u++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < s; sy++) {
        for (let sx = 0; sx < s; sx++) {
          const du = u + (sx + 0.5) / s, dv = v + (sy + 0.5) / s;
          const w = H[6] * du + H[7] * dv + H[8];
          const px = (H[0] * du + H[1] * dv + H[2]) / w - 0.5;
          const py = (H[3] * du + H[4] * dv + H[5]) / w - 0.5;
          const m = bilineal(rgba, ancho, alto, px, py);
          r += m[0]; g += m[1]; b += m[2];
        }
      }
      const n = s * s;
      r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
      const i = v * TAM + u;
      vista[4 * i] = r; vista[4 * i + 1] = g; vista[4 * i + 2] = b; vista[4 * i + 3] = 255;
      x[i] = (r / 255 - mu[0]) / sigma[0];
      x[area + i] = (g / 255 - mu[1]) / sigma[1];
      x[2 * area + i] = (b / 255 - mu[2]) / sigma[2];
    }
  }
  return { x, vista };
}

/** Normaliza una imagen RGB(A) que ya es 224 × 224, sin remuestrear. */
export function normalizar(pixeles, canales, mu, sigma) {
  const area = TAM * TAM;
  const x = new Float32Array(3 * area);
  for (let i = 0; i < area; i++) {
    for (let c = 0; c < 3; c++) {
      x[c * area + i] = (pixeles[canales * i + c] / 255 - mu[c]) / sigma[c];
    }
  }
  return x;
}

/** Ejecuta la red y devuelve las 18 probabilidades (sigmoide de cada logit). */
export function predecir(modelo, entrada) {
  return ejecutar(modelo, entrada, null).probs;
}

/**
 * Igual que `predecir`, pero guarda todo el recorrido de la imagen para poder enseñarlo:
 * - bloques[i].conv: salida de Conv+BatchNorm (antes de ReLU), C × H × W
 * - bloques[i].salida: salida tras ReLU y MaxPool, C × H/2 × W/2
 * - logits y probs: las 18 salidas antes y después de la sigmoide
 */
export function predecirDetallado(modelo, entrada) {
  const reg = { entrada, bloques: [] };
  const r = ejecutar(modelo, entrada, reg);
  return { ...reg, logits: r.logits, probs: r.probs };
}

function ejecutar(modelo, entrada, reg) {
  let x = entrada, C = 3, H = TAM, W = TAM;
  let logits = null;
  for (const capa of modelo.capas) {
    if (capa.tipo === "conv_bn_relu_pool") {
      const [O, , k] = capa.w.forma;
      const conv = convolucion(x, C, H, W, capa.w.datos, capa.b.datos, O, k);
      x = reluPool(conv, O, H, W);
      if (reg) reg.bloques.push({ conv, salida: x, C: O, H, W, k });
      C = O; H >>= 1; W >>= 1;
    } else {
      const [O, I] = capa.w.forma;
      const w = capa.w.datos, b = capa.b.datos;
      logits = new Float32Array(O);
      for (let o = 0; o < O; o++) {
        let acc = b[o];
        const fila = o * I;
        for (let i = 0; i < I; i++) acc += w[fila + i] * x[i];
        logits[o] = acc;
      }
    }
  }
  const probs = logits.map((z) => 1 / (1 + Math.exp(-z)));
  return { logits, probs };
}

/** Decodificación argmax por grupos, igual que en la memoria. */
export function decodificar(probs, etiquetas) {
  const VALORES = 14; // 13 valores + joker
  let v = 0;
  for (let i = 1; i < VALORES; i++) if (probs[i] > probs[v]) v = i;
  let p = VALORES;
  for (let i = VALORES + 1; i < probs.length; i++) if (probs[i] > probs[p]) p = i;
  const joker = etiquetas[v] === "joker";
  return { valor: etiquetas[v], palo: joker ? null : etiquetas[p], iValor: v, iPalo: joker ? null : p };
}

// ---------------------------------------------------------------------------

function convolucion(x, C, H, W, w, b, O, k) {
  const p = (k - 1) >> 1;
  const Hp = H + 2 * p, Wp = W + 2 * p;
  // Entrada con relleno de ceros, para no comprobar bordes en el bucle interno
  const xp = new Float32Array(C * Hp * Wp);
  for (let c = 0; c < C; c++) {
    for (let y = 0; y < H; y++) {
      xp.set(x.subarray((c * H + y) * W, (c * H + y + 1) * W), (c * Hp + y + p) * Wp + p);
    }
  }
  const out = new Float32Array(O * H * W);
  for (let o = 0; o < O; o++) {
    const base = o * H * W;
    out.fill(b[o], base, base + H * W);
    for (let c = 0; c < C; c++) {
      for (let ky = 0; ky < k; ky++) {
        for (let kx = 0; kx < k; kx++) {
          const peso = w[((o * C + c) * k + ky) * k + kx];
          for (let y = 0; y < H; y++) {
            const fi = (c * Hp + y + ky) * Wp + kx;
            const fo = base + y * W;
            for (let xx = 0; xx < W; xx++) out[fo + xx] += peso * xp[fi + xx];
          }
        }
      }
    }
  }
  return out;
}

function reluPool(x, C, H, W) {
  const h = H >> 1, w = W >> 1;
  const out = new Float32Array(C * h * w);
  for (let c = 0; c < C; c++) {
    for (let y = 0; y < h; y++) {
      const f0 = (c * H + 2 * y) * W, f1 = f0 + W;
      for (let xx = 0; xx < w; xx++) {
        const m = Math.max(x[f0 + 2 * xx], x[f0 + 2 * xx + 1], x[f1 + 2 * xx], x[f1 + 2 * xx + 1]);
        out[(c * h + y) * w + xx] = m > 0 ? m : 0; // ReLU y max conmutan
      }
    }
  }
  return out;
}

function bilineal(rgba, ancho, alto, x, y) {
  x = Math.min(Math.max(x, 0), ancho - 1);
  y = Math.min(Math.max(y, 0), alto - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, ancho - 1), y1 = Math.min(y0 + 1, alto - 1);
  const fx = x - x0, fy = y - y0;
  const res = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const a = rgba[4 * (y0 * ancho + x0) + c], b = rgba[4 * (y0 * ancho + x1) + c];
    const d = rgba[4 * (y1 * ancho + x0) + c], e = rgba[4 * (y1 * ancho + x1) + c];
    res[c] = (a * (1 - fx) + b * fx) * (1 - fy) + (d * (1 - fx) + e * fx) * fy;
  }
  return res;
}

function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Homografía 3×3 que lleva los 4 puntos `de` a los 4 puntos `a`. */
function homografia(de, a) {
  const M = [], v = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = de[i], [X, Y] = a[i];
    M.push([x, y, 1, 0, 0, 0, -x * X, -y * X]); v.push(X);
    M.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]); v.push(Y);
  }
  const h = resolver(M, v);
  return [...h, 1];
}

function resolver(A, b) {
  const n = b.length;
  const M = A.map((fila, i) => [...fila, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let f = c + 1; f < n; f++) if (Math.abs(M[f][c]) > Math.abs(M[piv][c])) piv = f;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let f = 0; f < n; f++) {
      if (f === c) continue;
      const k = M[f][c] / M[c][c];
      for (let j = c; j <= n; j++) M[f][j] -= k * M[c][j];
    }
  }
  return M.map((fila, i) => fila[n] / fila[i]);
}
