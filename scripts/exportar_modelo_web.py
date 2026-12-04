"""Exporta el modelo final a un formato que la web puede ejecutar sin dependencias.

- Une cada convolución con su BatchNorm (modo evaluación) en una sola convolución con sesgo.
- Guarda todos los pesos en float32 little-endian en `docs/modelo/pesos.bin`.
- Guarda las formas, desplazamientos, normalización y etiquetas en `docs/modelo/modelo.json`.

No necesita PyTorch: lee el .pt directamente (ver `leer_pt.py`).

Uso, desde la raíz del repo:
    python scripts/exportar_modelo_web.py
"""

import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from leer_pt import cargar  # noqa: E402

PESOS = "results/oversampling_aug/pesos_s42.pt"   # modelo entregado (semilla 42)
SALIDA = "docs/modelo"
EPS = 1e-5                                         # eps por defecto de nn.BatchNorm2d

# Media y desviación típica por canal del conjunto de entrenamiento (notebooks/05)
MU = [0.77854933, 0.73099903, 0.70493712]
SIGMA = [0.30614122, 0.33595354, 0.34227732]

ETIQUETAS = ["ace", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
             "jack", "queen", "king", "joker", "clubs", "diamonds", "hearts", "spades"]


def main():
    sd = cargar(PESOS)
    capas, tensores = [], []
    offset = 0

    def anadir(nombre, arr):
        nonlocal offset
        arr = np.ascontiguousarray(arr, dtype="<f4")
        tensores.append(arr)
        info = {"nombre": nombre, "forma": list(arr.shape), "offset": offset}
        offset += arr.size
        return info

    for i in range(5):
        w = sd[f"convs.{i}.weight"].astype(np.float64)
        esc = sd[f"bns.{i}.weight"] / np.sqrt(sd[f"bns.{i}.running_var"].astype(np.float64) + EPS)
        b = sd[f"bns.{i}.bias"] - sd[f"bns.{i}.running_mean"] * esc
        capas.append({"tipo": "conv_bn_relu_pool",
                      "w": anadir(f"conv{i}.w", w * esc[:, None, None, None]),
                      "b": anadir(f"conv{i}.b", b)})
    # Parámetros originales de BatchNorm, para explicar el plegado en la web
    bn = [{"gamma": sd[f"bns.{i}.weight"].round(6).tolist(),
           "beta": sd[f"bns.{i}.bias"].round(6).tolist(),
           "media": sd[f"bns.{i}.running_mean"].round(6).tolist(),
           "var": sd[f"bns.{i}.running_var"].round(6).tolist()} for i in range(5)]

    capas.append({"tipo": "linear",
                  "w": anadir("fc.w", sd["fc1.weight"]),
                  "b": anadir("fc.b", sd["fc1.bias"])})

    os.makedirs(SALIDA, exist_ok=True)
    with open(os.path.join(SALIDA, "pesos.bin"), "wb") as f:
        for t in tensores:
            f.write(t.tobytes())
    with open(os.path.join(SALIDA, "modelo.json"), "w", encoding="utf-8") as f:
        json.dump({"entrada": [3, 224, 224], "mu": MU, "sigma": SIGMA,
                   "etiquetas": ETIQUETAS, "n_pesos": offset, "capas": capas,
                   "batchnorm": bn, "eps": EPS},
                  f, indent=1, ensure_ascii=False)
    print(f"{offset} pesos ({offset * 4 / 1024:.0f} KB) → {SALIDA}/")


if __name__ == "__main__":
    main()
