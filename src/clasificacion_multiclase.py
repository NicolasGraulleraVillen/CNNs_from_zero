import os
import shutil

def reorganizar_dataset():
  splits = ["train", "valid", "test"]

  for split in splits:
    ruta_split = f"data/cards/{split}"

    for clase in os.listdir(ruta_split):
      ruta_clase = os.path.join(ruta_split, clase)

      palo = clase.split()[-1]

      ruta_destino = f"reorganized_data/cards/{split}/{palo}"
      os.makedirs(ruta_destino, exist_ok=True)

      for foto in os.listdir(ruta_clase):
        ruta_foto = os.path.join(ruta_clase, foto)

        nuevo_nombre = f"{clase.replace(' ', '_')}_{foto}" # ace_of_spades_001.jpg
        destino = os.path.join(ruta_destino, nuevo_nombre)

        shutil.move(ruta_foto, destino)

  print("Dataset reorganizado correctamente.")