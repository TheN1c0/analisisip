"""Crea config.json con el correo, el hash de la contraseña y la dirección de la página.

Producción:  python crear_usuario.py
Desarrollo:  python crear_usuario.py --desarrollo CORREO   (inventa una contraseña)
"""

import getpass
import json
import os
import secrets
import sys
from pathlib import Path

from acceso import crear_hash

RAIZ = Path(__file__).resolve().parent
LARGO_MINIMO = 12


def escribir_privado(ruta, texto):
    ruta.unlink(missing_ok=True)
    descriptor = os.open(ruta, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with open(descriptor, "w", encoding="utf-8") as archivo:
        archivo.write(texto)


def main():
    if len(sys.argv) == 3 and sys.argv[1] == "--desarrollo":
        correo, clave = sys.argv[2], secrets.token_urlsafe(12)
        origenes = ["http://localhost:5500", "http://127.0.0.1:5500"]
        escribir_privado(RAIZ / "clave-desarrollo.txt", clave + "\n")
        print("Contraseña de prueba guardada en clave-desarrollo.txt")
    elif len(sys.argv) == 1:
        correo = input("Correo: ").strip()
        origenes = [input("Dirección de la página (https://...): ").strip().rstrip("/")]
        clave = getpass.getpass("Contraseña: ")
        if len(clave) < LARGO_MINIMO:
            raise SystemExit(f"Usa al menos {LARGO_MINIMO} caracteres.")
        if clave != getpass.getpass("Repite la contraseña: "):
            raise SystemExit("Las contraseñas no coinciden.")
    else:
        raise SystemExit(__doc__)
    config = {"correo": correo, "clave": crear_hash(clave), "origenes": origenes}
    escribir_privado(RAIZ / "config.json", json.dumps(config, indent=2))
    print("config.json listo. Reinicia el backend para aplicarlo.")


if __name__ == "__main__":
    main()
