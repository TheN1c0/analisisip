import json
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

import uvicorn

from acceso import DURACION_SESION, VENTANA_FALLOS, Acceso, crear_hash
from app import MAX_BYTES, crear_app

ORIGEN = "https://ips.ejemplo.cl"
CORREO, CLAVE = "yo@ejemplo.cl", "clave-solo-de-prueba"


class ApiTest(unittest.TestCase):
    def setUp(self):
        config = {"correo": CORREO, "clave": crear_hash(CLAVE), "origenes": [ORIGEN]}
        app = crear_app(config, Path("no-existe.mmdb"))
        self.servidor = uvicorn.Server(uvicorn.Config(app, port=0, log_level="critical"))
        self.hilo = threading.Thread(target=self.servidor.run)
        self.hilo.start()
        while not self.servidor.started:
            time.sleep(0.01)
        self.url = "http://127.0.0.1:%d" % self.servidor.servers[0].sockets[0].getsockname()[1]

    def tearDown(self):
        self.servidor.should_exit = True
        self.hilo.join()

    def pedir(self, ruta, datos=None, token=None, metodo="POST", **cabeceras):
        cabeceras = {k.replace("_", "-"): v for k, v in cabeceras.items()}
        cabeceras["Content-Type"] = "application/json"
        if token:
            cabeceras["Authorization"] = "Bearer " + token
        pedido = urllib.request.Request(self.url + ruta, json.dumps(datos or {}).encode(),
                                        cabeceras, method=metodo)
        try:
            with urllib.request.urlopen(pedido) as r:
                return r.status, r.read().decode(), r.headers
        except urllib.error.HTTPError as r:
            with r:
                return r.code, r.read().decode(), r.headers

    def entrar(self, clave=CLAVE, correo=CORREO):
        return self.pedir("/api/entrar", {"correo": correo, "clave": clave})

    def test_analizar_exige_sesion(self):
        self.assertEqual(self.pedir("/api/analizar", {"texto": "8.8.8.8"})[0], 401)
        self.assertEqual(self.pedir("/api/analizar", {"texto": "8.8.8.8"}, "falso")[0], 401)

    def test_entrar_y_salir(self):
        estado, cuerpo, cabeceras = self.entrar()
        self.assertEqual((estado, cabeceras["Cache-Control"]), (200, "no-store"))
        token = json.loads(cuerpo)["token"]
        self.assertEqual(self.pedir("/api/analizar", {"texto": "x"}, token)[0], 503)  # sin base
        self.assertEqual(self.pedir("/api/salir", token=token)[0], 204)
        self.assertEqual(self.pedir("/api/analizar", {"texto": "x"}, token)[0], 401)

    def test_mismo_error_para_correo_o_clave(self):
        self.assertEqual(self.entrar(clave="mala")[:2], self.entrar(correo="otro@ejemplo.cl")[:2])

    def test_bloquea_tras_cinco_fallos(self):
        self.assertEqual([self.entrar(clave="mala")[0] for _ in range(5)], [401] * 5)
        self.assertEqual(self.entrar()[0], 429)

    def test_el_error_no_repite_lo_enviado(self):
        estado, cuerpo, _ = self.pedir("/api/entrar", {"clave": "secreta"})
        self.assertEqual(estado, 422)
        self.assertNotIn("secreta", cuerpo)

    def test_rechaza_tablas_enormes(self):
        self.assertEqual(self.pedir("/api/analizar", metodo="POST", Content_Length=str(MAX_BYTES + 1))[0], 413)

    def test_solo_acepta_el_origen_configurado(self):
        def permitido(origen):
            return self.pedir("/api/entrar", metodo="OPTIONS", Origin=origen,
                              Access_Control_Request_Method="POST")[2]["Access-Control-Allow-Origin"]
        self.assertEqual(permitido(ORIGEN), ORIGEN)
        self.assertIsNone(permitido("https://otro.cl"))

    def test_sin_documentacion_publica(self):
        self.assertEqual(self.pedir("/openapi.json", metodo="GET")[0], 404)


class VencimientoTest(unittest.TestCase):
    def test_sesion_y_bloqueo_vencen(self):
        ahora = [1000.0]
        acceso = Acceso(CORREO, crear_hash(CLAVE), lambda: ahora[0])
        token = acceso.entrar(CORREO, CLAVE, "a")
        for _ in range(5):
            acceso.entrar(CORREO, "mala", "a")
        self.assertTrue(acceso.valido(token) and acceso.bloqueado("a"))
        self.assertFalse(acceso.bloqueado("b"))
        ahora[0] += VENTANA_FALLOS + 1
        self.assertFalse(acceso.bloqueado("a"))
        ahora[0] += DURACION_SESION
        self.assertFalse(acceso.valido(token))
