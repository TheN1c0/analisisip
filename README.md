# analisisip

Se pega una columna o tabla copiada desde Excel con ruts e IPs y muestra los ruts con IP extranjera y los que tienen más de una IP, sea de donde sea. Al presionar un rut, se copia.

El rut puede venir en la misma fila que la IP o más arriba. Si hay varias IPs seguidas, una debajo de otra, todas son del último rut.

Es una página estática, sin servidor. El navegador descarga una base que dice a qué país corresponde cada rango de IPs y busca ahí. Lo que se pega no se envía ni se guarda: se pierde al cerrar o recargar la página.

- `frontend/`: la página.
- `descargar-base.js`: descarga la base de países. Se ejecuta en cada publicación.

## Desarrollo

Requiere Node 22 o superior. No hay dependencias que instalar.

```powershell
npm run build
python -m http.server 5500 --bind 127.0.0.1 --directory frontend
```

Abrir http://localhost:5500. Pruebas: `npm test`.

## Publicar en Cloudflare Pages

1. En Workers & Pages, crear un proyecto de Pages conectado a este repositorio: rama `main`, comando `npm run build`, carpeta de salida `frontend`.
2. En el proyecto, Custom domains, agregar `ips.bravo-bytes.com`. Cloudflare crea el registro DNS.

Las cabeceras de seguridad están en `frontend/_headers`. No activar Web Analytics ni otras funciones que agreguen scripts a la página.

La base se renueva al volver a publicar: en Deployments, reintentar la última publicación. Basta una vez al mes; la página muestra la fecha de la base y avisa si tiene más de 60 días.

Datos de países: [DB-IP](https://db-ip.com), licencia CC BY 4.0. La ubicación es aproximada.
