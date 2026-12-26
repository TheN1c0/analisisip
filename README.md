# analisisip

Se pega una tabla copiada desde Excel (root e IP) y muestra qué IPs no son de Chile.

- `frontend/`: página estática, para Netlify.
- `backend/`: API en Python. Busca el país en una base local; la lista no se envía a servicios de geolocalización.

No se guarda nada: ni tablas, ni IPs, ni visitas. Sesiones y papelera viven en memoria.

## Desarrollo (Windows, desde `backend/`)

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python actualizar_base.py
.\.venv\Scripts\python crear_usuario.py --desarrollo CORREO
.\.venv\Scripts\python app.py
```

La contraseña de prueba queda en `backend/clave-desarrollo.txt`. En otra terminal, desde la raíz:

```powershell
python -m http.server 5500 --bind 127.0.0.1 --directory frontend
```

Abrir http://localhost:5500. Pruebas, desde `backend/`: `.\.venv\Scripts\python -m unittest discover -s tests -t .`

## Producción

1. En el servidor, desde `backend/`: crear un `.venv` nuevo (`python3 -m venv .venv`), instalar `requirements.txt` y ejecutar `actualizar_base.py`. No copiar `config.json` ni `clave-desarrollo.txt` desde el PC.
2. Ejecutar `.venv/bin/python crear_usuario.py`: pide correo, dirección exacta de la página y contraseña.
3. Ejecutar `app.py` como servicio, con un usuario sin privilegios. Escucha solo en `127.0.0.1:8000`: el proxy o túnel debe correr en el mismo equipo, usar HTTPS y enviar `X-Forwarded-For` (para bloquear intentos por visitante).
4. Cambiar `https://api.tudominio.cl` en `frontend/config.js` y en `netlify.toml`.
5. Programar `actualizar_base.py` una vez al mes. No hace falta reiniciar.

Datos de países: [DB-IP](https://db-ip.com), licencia CC BY 4.0. La ubicación es aproximada.
