"""Lee un state_dict de PyTorch (.pt, formato zip) sin necesitar torch."""
import pickle, zipfile, sys
import numpy as np

DT = {"FloatStorage": np.float32, "LongStorage": np.int64, "HalfStorage": np.float16,
      "DoubleStorage": np.float64, "IntStorage": np.int32}

def cargar(ruta):
    z = zipfile.ZipFile(ruta)
    prefijo = z.namelist()[0].split("/")[0]
    class Storage:
        def __init__(self, tipo, clave): self.tipo, self.clave = tipo, clave
    def rebuild(storage, offset, size, stride, *args):
        datos = np.frombuffer(z.read(f"{prefijo}/data/{storage.clave}"), dtype=DT[storage.tipo])
        if len(size) == 0:
            return datos[offset].copy()
        n = 1
        for s in size: n *= s
        return np.lib.stride_tricks.as_strided(datos[offset:], shape=size,
               strides=[s * datos.itemsize for s in stride]).copy()
    class U(pickle.Unpickler):
        def find_class(self, mod, name):
            if name == "_rebuild_tensor_v2": return rebuild
            if name.endswith("Storage"): return name
            if mod == "collections" and name == "OrderedDict":
                import collections; return collections.OrderedDict
            raise pickle.UnpicklingError(f"{mod}.{name}")
        def persistent_load(self, pid):
            _, tipo, clave, _, _ = pid
            return Storage(tipo, clave)
    return U(z.open(f"{prefijo}/data.pkl")).load()

if __name__ == "__main__":
    sd = cargar(sys.argv[1])
    for k, v in sd.items(): print(k, getattr(v, "shape", v), getattr(v, "dtype", ""))
