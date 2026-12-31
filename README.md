# analisisip

Se pega una columna o tabla copiada desde Excel con ruts e IPs y muestra los ruts con IP extranjera y los que tienen más de una IP, sea de donde sea. Al presionar un rut, se copia.

El rut puede venir en la misma fila que la IP o más arriba. Si hay varias IPs seguidas, una debajo de otra, todas son del último rut.

Es una página estática, sin servidor. El navegador descarga una base que dice a qué país corresponde cada rango de IPs y busca ahí. Lo que se pega no se envía ni se guarda: se pierde al cerrar o recargar la página.

- `frontend/`: la página.
- `descargar-base.js`: descarga la base de países. Netlify lo ejecuta en cada publicación.

## Desarrollo

Requiere Node 22 o superior. No hay dependencias que instalar.

```powershell
npm run build
python -m http.server 5500 --bind 127.0.0.1 --directory frontend
```

Abrir http://localhost:5500. Pruebas: `npm test`.

## Publicar

1. En Netlify, importar el repositorio. La configuración está en `netlify.toml`.
2. Agregar el dominio `ips.bravo-bytes.com` en Netlify.
3. En el DNS de Cloudflare, crear un CNAME `ips` hacia la dirección `.netlify.app` del sitio, en modo "Solo DNS".

La base se renueva al volver a publicar (Deploys → Trigger deploy). Basta una vez al mes; la página muestra la fecha de la base y avisa si tiene más de 60 días.

Datos de países: [DB-IP](https://db-ip.com), licencia CC BY 4.0. La ubicación es aproximada.
