"""Saca las IPs de una tabla pegada desde Excel y dice cuáles no son de Chile."""

import ipaddress
import re

PAIS_LOCAL = "CL"

SEPARADORES = re.compile(r"[\s,;|]+")
IPV4_CON_PUERTO = re.compile(r"^(\d+\.\d+\.\d+\.\d+):\d+$")
PARECE_IPV4 = re.compile(r"^\d+(\.\d+){3}(/\d+)?$")


def _limpiar(token):
    token = token.strip("\"'()<>[]").rstrip(".")
    con_puerto = IPV4_CON_PUERTO.match(token)
    return con_puerto.group(1) if con_puerto else token


def _leer_red(token):
    """Una IP suelta se trata como una red de una sola dirección."""
    if "." not in token and ":" not in token:
        return None
    try:
        return ipaddress.ip_network(token, strict=False)
    except ValueError:
        return None


def _clasificar(red, buscar_pais):
    if not red.is_global or red.is_multicast:
        return "privada", None
    # Un rango puede cruzar países: si los extremos difieren, no se afirma nada.
    paises = {buscar_pais(str(red[0])), buscar_pais(str(red[-1]))}
    pais = paises.pop() if len(paises) == 1 else None
    if pais is None:
        return "sin_datos", None
    return ("chile" if pais == PAIS_LOCAL else "fuera"), pais


def analizar(texto, buscar_pais):
    """Devuelve una entrada por IP. `buscar_pais(ip)` da el código ISO o None.

    Toda fila con contenido aparece en el resultado, salvo el encabezado.
    """
    resultados = []
    primera = True
    for numero, linea in enumerate(texto.splitlines(), start=1):
        if not linea.strip():
            continue
        es_encabezado = primera and not re.search(r"\d", linea)
        primera = False

        entradas, nombres = [], []
        for celda in linea.split("\t"):
            resto = []
            for token in SEPARADORES.split(celda.strip()):
                limpio = _limpiar(token)
                red = _leer_red(limpio)
                if red is not None:
                    entradas.append((limpio, *_clasificar(red, buscar_pais)))
                elif PARECE_IPV4.match(limpio):
                    entradas.append((limpio, "invalida", None))
                elif token:
                    resto.append(token)
            if resto:
                nombres.append(" ".join(resto))

        if not entradas:
            if es_encabezado:
                continue
            entradas.append(("", "invalida", None))
        for ip, estado, pais in entradas:
            resultados.append({
                "fila": numero,
                "root": " · ".join(nombres),
                "ip": ip,
                "estado": estado,
                "pais": pais,
            })
    return resultados
