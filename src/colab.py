"""Utilidades para preparar una sesión de Colab y subir resultados al repo.

Uso, en la primera celda de cada notebook (después de clonar el repo):

    from src.colab import preparar, subir
    DATA = preparar()        # monta Drive y deja los datos en /content/data/cards

Y al final, para guardar resultados en GitHub:

    subir("results/eda", "EDA palo: figuras")

Todas las funciones se pueden volver a ejecutar: se saltan lo que ya está hecho.
"""

import os
import shutil
import subprocess

REPO_DIR = "/content/repo"
ZIP_DRIVE = "/content/drive/MyDrive/CNNs/cards.zip"
DATA_DIR = "/content/data"

GIT_NAME = "Nicolás Graullera"
GIT_EMAIL = "246850760+NicolasGraulleraVillen@users.noreply.github.com"


def _git(*args):
    """Ejecuta git en el repo sin mostrar nunca el token."""
    r = subprocess.run(["git", "-C", REPO_DIR, *args], capture_output=True, text=True)
    salida = r.stdout + r.stderr
    token = os.environ.get("GITHUB_TOKEN")
    if token:
        salida = salida.replace(token, "***")
    if r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} ha fallado:\n{salida}")
    return salida


def preparar(zip_drive=ZIP_DRIVE, destino=DATA_DIR):
    """Configura Git, monta Drive y descomprime el dataset (solo si hace falta).

    Devuelve la ruta de la carpeta del dataset (con train/, valid/ y test/).
    """
    from google.colab import drive

    # Identidad de Git (idempotente)
    _git("config", "user.name", GIT_NAME)
    _git("config", "user.email", GIT_EMAIL)

    # Drive
    if not os.path.exists("/content/drive/MyDrive"):
        drive.mount("/content/drive")

    # Datos: copiar a disco local (más rápido que leer de Drive) y descomprimir
    carpeta = os.path.join(destino, "cards")
    if not os.path.exists(carpeta):
        zip_local = "/content/cards.zip"
        print("Copiando y descomprimiendo el dataset...")
        shutil.copy(zip_drive, zip_local)
        subprocess.run(["unzip", "-q", zip_local, "-d", destino], check=True)

    print("Dataset en", carpeta, "→", sorted(os.listdir(carpeta)))
    return carpeta


def subir(ruta, mensaje):
    """add + commit (solo si hay cambios) + pull --rebase + push.

    `ruta` es relativa al repo, por ejemplo "results/eda".
    """
    _git("add", ruta)
    sin_cambios = subprocess.run(
        ["git", "-C", REPO_DIR, "diff", "--cached", "--quiet"]
    ).returncode == 0
    if not sin_cambios:
        _git("commit", "-q", "-m", mensaje)
    _git("pull", "--rebase", "-q")
    _git("push", "-q")
    print("Sin cambios: repo sincronizado." if sin_cambios else f"Subido: {ruta}")