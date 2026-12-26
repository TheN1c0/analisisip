import json
from pathlib import Path

import maxminddb
import uvicorn
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from acceso import Acceso
from analisis import analizar

RAIZ = Path(__file__).resolve().parent
CONFIG = RAIZ / "config.json"
BASE = RAIZ / "datos" / "paises.mmdb"
MAX_BYTES = 2_000_000


class Credenciales(BaseModel):
    correo: str = Field(max_length=254)
    clave: str = Field(max_length=256)


class Consulta(BaseModel):
    texto: str


class Limites:
    """Rechaza cuerpos grandes antes de leerlos y prohíbe guardar respuestas en caché."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def enviar(mensaje):
            if mensaje["type"] == "http.response.start":
                mensaje["headers"] = [*mensaje.get("headers", []),
                                      (b"cache-control", b"no-store"),
                                      (b"x-content-type-options", b"nosniff")]
            await send(mensaje)

        cabeceras = dict(scope["headers"])
        largo = cabeceras.get(b"content-length", b"0")
        if b"transfer-encoding" in cabeceras or not largo.isdigit() or int(largo) > MAX_BYTES:
            respuesta = JSONResponse({"detail": "La tabla es demasiado grande."}, 413)
            return await respuesta(scope, receive, enviar)
        await self.app(scope, receive, enviar)


def crear_app(config, base=BASE):
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    acceso = Acceso(config["correo"], config["clave"])
    portador = HTTPBearer(auto_error=False)

    app.add_middleware(Limites)
    app.add_middleware(CORSMiddleware, allow_origins=config["origenes"],
                       allow_methods=["POST"], allow_headers=["Authorization", "Content-Type"])

    @app.exception_handler(RequestValidationError)
    def datos_invalidos(_, __):
        # El mensaje normal de FastAPI devuelve lo recibido, incluida la clave.
        return JSONResponse({"detail": "Datos no válidos."}, 422)

    def sesion(cred: HTTPAuthorizationCredentials | None = Depends(portador)):
        if cred is None or not acceso.valido(cred.credentials):
            raise HTTPException(401, "La sesión terminó. Vuelve a entrar.")
        return cred.credentials

    @app.post("/api/entrar")
    def entrar(datos: Credenciales, request: Request):
        cliente = request.client.host if request.client else ""
        if acceso.bloqueado(cliente):
            raise HTTPException(429, "Demasiados intentos. Espera 15 minutos.")
        token = acceso.entrar(datos.correo, datos.clave, cliente)
        if token is None:
            raise HTTPException(401, "Correo o contraseña incorrectos.")
        return {"token": token}

    @app.post("/api/salir", status_code=204)
    def salir(token: str = Depends(sesion)):
        acceso.salir(token)

    @app.post("/api/analizar")
    def analizar_tabla(consulta: Consulta, _: str = Depends(sesion)):
        if not base.exists():
            raise HTTPException(503, "Falta la base de países en el servidor.")
        # Se abre en cada consulta para usar la base nueva sin reiniciar.
        with maxminddb.open_database(base) as lector:
            def buscar_pais(ip):
                codigo = ((lector.get(ip) or {}).get("country") or {}).get("iso_code")
                return None if codigo in (None, "", "ZZ") else codigo

            return {"resultados": analizar(consulta.texto, buscar_pais)}

    return app


if __name__ == "__main__":
    if not CONFIG.exists():
        raise SystemExit("Falta config.json. Ejecuta: python crear_usuario.py")
    # Un solo proceso: las sesiones viven en memoria. Sin registro de visitas.
    uvicorn.run(crear_app(json.loads(CONFIG.read_text("utf-8"))),
                host="127.0.0.1", port=8000, access_log=False, server_header=False)
