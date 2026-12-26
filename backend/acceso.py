"""Clave, sesiones e intentos fallidos. Todo en memoria: al reiniciar se cierra la sesión."""

import hashlib
import hmac
import secrets
import threading
import time

DURACION_SESION = 8 * 3600
MAX_FALLOS = 5
VENTANA_FALLOS = 15 * 60


def crear_hash(clave):
    sal = secrets.token_bytes(16)
    return {"sal": sal.hex(), "hash": _scrypt(clave, sal).hex()}


def _scrypt(clave, sal):
    return hashlib.scrypt(clave.encode(), salt=sal, n=2**14, r=8, p=1)


class Acceso:
    def __init__(self, correo, clave, reloj=time.monotonic):
        self._correo = correo.strip().lower()
        self._sal = bytes.fromhex(clave["sal"])
        self._hash = bytes.fromhex(clave["hash"])
        self._reloj = reloj
        self._sesiones = {}
        self._fallos = {}
        self._candado = threading.Lock()

    def bloqueado(self, cliente):
        with self._candado:
            self._limpiar()
            return len(self._fallos.get(cliente, [])) >= MAX_FALLOS

    def entrar(self, correo, clave, cliente):
        """Devuelve un token, o None. Siempre calcula el hash para no delatar el correo."""
        clave_ok = hmac.compare_digest(_scrypt(clave, self._sal), self._hash)
        correo_ok = hmac.compare_digest(correo.strip().lower().encode(), self._correo.encode())
        with self._candado:
            if not (clave_ok and correo_ok):
                self._fallos.setdefault(cliente, []).append(self._reloj())
                return None
            self._fallos.pop(cliente, None)
            token = secrets.token_urlsafe(32)
            self._sesiones[self._huella(token)] = self._reloj() + DURACION_SESION
            return token

    def valido(self, token):
        with self._candado:
            self._limpiar()
            return self._huella(token) in self._sesiones

    def salir(self, token):
        with self._candado:
            self._sesiones.pop(self._huella(token), None)

    @staticmethod
    def _huella(token):
        return hashlib.sha256(token.encode()).digest()

    def _limpiar(self):
        ahora = self._reloj()
        self._sesiones = {h: vence for h, vence in self._sesiones.items() if vence > ahora}
        recientes = {c: [t for t in ts if t > ahora - VENTANA_FALLOS] for c, ts in self._fallos.items()}
        self._fallos = {c: ts for c, ts in recientes.items() if ts}
