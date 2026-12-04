# CNNs from zero · ¿Qué carta es?

Clasificación de cartas de póker con una red convolucional pequeña entrenada desde cero en PyTorch.
En lugar de tratar el problema como 53 clases, la red predice un vector **multietiqueta** de 18
dimensiones: el valor (A–K), el palo (♣ ♦ ♥ ♠) y si la carta es un *joker*.

**[Pruébalo en el navegador →](https://nicolasgraulleravillen.github.io/CNNs_from_zero/)** · **[Lee la memoria (PDF) →](docs/memoria.pdf)**

El modelo se ejecuta entero en tu navegador, en JavaScript y sin dependencias: la foto no sale de tu dispositivo.

Práctica 2 de Visión por Computador (2026). Autores: Nicolás Graullera Villén, Eduardo Yánez,
Qunjie Ye y Diego Herranz.

## Resultados

Cada configuración se entrena con tres semillas (42, 43 y 44). Un cambio se acepta si la media del
F1 *samples* en validación supera la del modelo de referencia en más de una desviación típica.

| Modelo | Cambio | Parámetros | F1 validación |
|---|---|---:|---:|
| Base | Umbral 0,5 | 140.838 | 0,9350 ± 0,0120 |
| + argmax | Decodificación argmax por grupos (valor / palo) | 140.838 | 0,9516 ± 0,0071 |
| + BN + Dropout | BatchNorm en los bloques conv. y Dropout (p = 0,5) antes de la capa final | 141.024 | 0,9799 ± 0,0039 |
| **+ Aug. + Oversampling** | Aumento de datos y sobremuestreo del *joker*, 40 épocas | 141.024 | **0,9925 ± 0,0000** |

En **test**, el modelo final obtiene un F1 *samples* de **0,9799 ± 0,0044** (tres semillas). El modelo
entregado, la semilla 42, elegida solo con validación, obtiene **0,9774**. El error más frecuente es la
confusión entre palos del mismo color, sobre todo entre tréboles y picas.

Todo el proceso, con las decisiones y su justificación, está en la [memoria](docs/memoria.pdf).

## Arquitectura

```
Entrada 224×224×3
→ 5 × [Conv (7×7 la primera, 3×3 el resto) → BatchNorm → ReLU → MaxPool 2×2]   canales: 6, 12, 24, 48, 96
→ Flatten (7·7·96 = 4704) → Dropout (p = 0,5) → Linear (4704 → 18)
```

Se entrena con `BCEWithLogitsLoss` y Adam (lr = 0,001, *batch* de 32). La salida se decodifica eligiendo
el valor más probable entre los 14 valores (incluido el *joker*) y el palo más probable entre los 4.
Si gana el *joker*, la carta no lleva palo.

## Estructura del repositorio

```
notebooks/   EDA (00, 01) y un notebook por experimento (02–05), con sus salidas
results/     Figuras, estadísticas por época y semilla, y registro de experimentos
             oversampling_aug/pesos_s42.pt  →  pesos del modelo entregado (state_dict)
memoria/     Fuentes de la memoria en Quarto (memoria.qmd, referencias.bib)
docs/        Página web (GitHub Pages) y memoria en PDF
scripts/     Exportación del modelo al formato de la web (no necesita PyTorch)
src/colab.py Utilidades para preparar Colab y subir resultados al repo
```

## Reproducir los experimentos

1. Descarga el dataset [Cards Image Dataset-Classification](https://www.kaggle.com/datasets/gpiosenka/cards-image-datasetclassification)
   (Kaggle) y sube el zip a tu Google Drive.
2. En `src/colab.py`, ajusta `ZIP_DRIVE` (ruta del zip en Drive) y, si vas a subir resultados,
   `GIT_NAME` y `GIT_EMAIL`.
3. Abre un notebook de `notebooks/` en Google Colab con GPU. La primera celda clona el repo y prepara los datos.
   Para subir resultados, guarda un token de GitHub con permiso de escritura en *Colab Secrets* como `GITHUB_TOKEN`.

Los notebooks se ejecutaron en Colab con una GPU T4. El entrenamiento en GPU no es determinista, así que
al repetirlos los números pueden variar ligeramente aunque se usen las mismas semillas.

## Usar el modelo en Python

```python
import torch
# CNNModel: la clase definida en notebooks/05_modelo_oversampling_aug_v2.ipynb
model = CNNModel(neurons=6, k_size=3, batchnorm=True, dropout=0.5)
model.load_state_dict(torch.load("results/oversampling_aug/pesos_s42.pt", map_location="cpu", weights_only=True))
model.eval()
```

La entrada se normaliza con la media y la desviación típica por canal del conjunto de entrenamiento:
`MU = (0.7785, 0.7310, 0.7049)` y `SIGMA = (0.3061, 0.3360, 0.3423)`.

## La página web

`docs/` es una página estática, sin dependencias ni servidor:

- `modelo.js` implementa la red en JavaScript (convoluciones, ReLU, *max pooling* y la capa lineal).
  BatchNorm va plegado en las convoluciones. Reproduce las probabilidades de PyTorch con una diferencia
  máxima de ~10⁻⁶ y el mismo F1 en test.
- Permite marcar las cuatro esquinas de la carta en una foto. La carta se endereza (homografía) y se estira
  a 224 × 224, como las imágenes del dataset.
- Incluye una explicación en doce pasos (inferencia y entrenamiento). Cada paso pone frente a frente la fórmula de los apuntes y el mismo cálculo hecho con los números reales del modelo y de la imagen: normalización, convolución, BatchNorm y su plegado, ReLU y *max pooling*, campo receptivo, Dropout, capa lineal y sigmoide, decodificación, pérdida BCE (interactiva), F1 *samples*, experimentos y parámetros. Las fórmulas se dibujan con [KaTeX](https://katex.org) (MIT), incluido en `docs/vendor/`.
- `docs/modelo/` contiene los pesos (550 KB). Se regeneran con `python scripts/exportar_modelo_web.py`.

## Licencia

Código bajo licencia [MIT](LICENSE). El dataset no se incluye en el repositorio; consulta sus condiciones en Kaggle.
