"""Descarga la base gratuita de países de DB-IP (se publica una vez al mes)."""

import gzip
import os
import urllib.error
import urllib.request
from datetime import date, timedelta
from pathlib import Path

URL = "https://download.db-ip.com/free/dbip-country-lite-{:%Y-%m}.mmdb.gz"
DESTINO = Path(__file__).resolve().parent / "datos" / "paises.mmdb"


def descargar():
    hoy = date.today()
    mes_anterior = hoy.replace(day=1) - timedelta(days=1)
    for mes in (hoy, mes_anterior):
        try:
            pedido = urllib.request.Request(URL.format(mes), headers={"User-Agent": "actualizador-mensual/1.0"})
            with urllib.request.urlopen(pedido, timeout=60) as respuesta:
                return mes, gzip.decompress(respuesta.read())
        except urllib.error.HTTPError as error:
            if error.code != 404:
                raise
    raise SystemExit("No se encontró la base de este mes ni la del anterior.")


if __name__ == "__main__":
    mes, contenido = descargar()
    DESTINO.parent.mkdir(exist_ok=True)
    temporal = DESTINO.with_suffix(".tmp")
    temporal.write_bytes(contenido)
    os.replace(temporal, DESTINO)
    print(f"Base de {mes:%m-%Y} guardada en {DESTINO}")
