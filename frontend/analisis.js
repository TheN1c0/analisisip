// Saca los ruts y las IPs de lo pegado desde Excel y dice cuáles no son de Chile.
const PAIS_LOCAL = "CL";

const v4 = texto => texto.split(".").reduce((n, parte) => n * 256n + BigInt(parte), 0n);

// Redes privadas o reservadas: [primera IP, bits de prefijo]
const RESERVADAS_V4 = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
].map(([ip, bits]) => [v4(ip), BigInt(32 - bits)]);
// De IPv6 solo 2000::/3 es pública, salvo estas.
const RESERVADAS_V6 = [["2001:0000", 23], ["2001:0db8", 32], ["2002:0000", 16], ["3fff:0000", 20]]
  .map(([inicio, bits]) => [BigInt("0x" + inicio.replace(":", "")) << 96n, BigInt(128 - bits)]);

function leerIp(texto) {
  if (/^\d+(\.\d+){3}$/.test(texto)) {
    const valida = texto.split(".").every(parte => /^(0|[1-9]\d{0,2})$/.test(parte) && Number(parte) <= 255);
    return valida ? { version: 4, numero: v4(texto) } : null;
  }
  if (!/^[\da-f:.]+$/i.test(texto) || !texto.includes(":")) return null;
  let normal;
  try {
    normal = new URL(`http://[${texto}]/`).hostname.slice(1, -1); // el navegador valida y normaliza
  } catch {
    return null;
  }
  const [antes, despues] = normal.split("::").map(lado => lado ? lado.split(":") : []);
  const grupos = despues ? [...antes, ...Array(8 - antes.length - despues.length).fill("0"), ...despues] : antes;
  const numero = grupos.reduce((n, grupo) => n * 65536n + BigInt("0x" + grupo), 0n);
  // ::ffff:a.b.c.d es una IPv4 escrita como IPv6.
  return numero >> 32n === 0xffffn ? { version: 4, numero: numero & 0xffffffffn, mapeada: true } : { version: 6, numero };
}

/** Una IP suelta se trata como un rango de una sola dirección. */
function leerRango(texto) {
  const [, ipTexto, prefijo] = /^([^/]*)(?:\/(\d{1,3}))?$/.exec(texto) ?? [];
  const ip = ipTexto && leerIp(ipTexto);
  if (!ip) return null;
  const total = ip.version === 4 ? 32 : 128;
  const bits = prefijo === undefined ? total : Number(prefijo) - (ip.mapeada ? 96 : 0);
  if (bits < 0 || bits > total) return null;
  const libres = BigInt(total - bits);
  const primera = (ip.numero >> libres) << libres;
  return { version: ip.version, primera, ultima: primera + (1n << libres) - 1n };
}

function esReservada({ version, primera, ultima }) {
  const dentro = ([red, libres]) => primera >> libres === red >> libres && ultima >> libres === red >> libres;
  if (version === 4) return RESERVADAS_V4.some(dentro);
  return (primera >> 125n !== 1n && ultima >> 125n !== 1n) || RESERVADAS_V6.some(dentro);
}

function clasificar(rango, buscarPais) {
  if (esReservada(rango)) return ["privada", null];
  // Un rango puede cruzar países: si los extremos difieren, no se afirma nada.
  const pais = buscarPais(rango.primera, rango.version);
  if (!pais || pais !== buscarPais(rango.ultima, rango.version)) return ["sin_datos", null];
  return [pais === PAIS_LOCAL ? "chile" : "fuera", pais];
}

// 7 a 9 dígitos, con o sin puntos, guion y dígito verificador.
const ES_RUT = /^\d{1,3}\.?\d{3}\.?\d{3}-?[\dk]?$/i;
// Filas que agregan las tablas dinámicas: "Total general", "Total 11111111", "11111111 Total".
const ES_TOTAL = /^\s*(total\b|grand total\b|\S+ total\s*(\t|$))/i;
// Una celda con un número corto es una cantidad, no un rut.
const ES_CANTIDAD = /^\d{1,6}$/;

function limpiar(texto) {
  const limpio = texto.replace(/^["'()<>[\]]+|["'()<>[\]]+$/g, "").replace(/\.+$/, "");
  return /^(\d+(?:\.\d+){3}):\d+$/.exec(limpio)?.[1] ?? limpio;
}

/**
 * Devuelve una entrada por IP. `buscarPais(numero, version)` da el código ISO o null.
 *
 * El rut puede venir en la misma fila que la IP o en una anterior: las IPs sin rut
 * pertenecen al último rut que apareció más arriba.
 * Toda fila con contenido aparece en el resultado, salvo el encabezado, los totales y las cantidades.
 */
export function analizar(texto, buscarPais) {
  const resultados = [];
  let primera = true;
  let actual = ""; // último rut que apareció
  let pendiente = null; // rut que todavía no tiene ninguna IP
  const agregar = (rut, ip, estado, pais) => resultados.push({ rut, ip, estado, pais });
  const cerrarPendiente = () => {
    if (pendiente !== null) agregar(pendiente, "", "invalida", null);
    pendiente = null;
  };

  for (const linea of texto.split(/\r\n|\r|\n/)) {
    if (!linea.trim() || ES_TOTAL.test(linea)) continue;
    const esEncabezado = primera && !/\d/.test(linea);
    primera = false;

    const ips = [];
    const nombres = [];
    for (const celda of linea.split("\t")) {
      const resto = [];
      for (const parte of celda.split(/[\s,;|]+/)) {
        const limpio = limpiar(parte);
        const rango = leerRango(limpio);
        if (rango) ips.push([limpio, ...clasificar(rango, buscarPais)]);
        else if (/^\d+(\.\d+){3}(\/\d+)?$/.test(limpio)) ips.push([limpio, "invalida", null]);
        else if (parte) resto.push(parte);
      }
      const nombre = resto.join(" ");
      if (nombre && !ES_CANTIDAD.test(nombre)) nombres.push(nombre);
    }

    const rut = nombres.find(nombre => ES_RUT.test(nombre)) ?? nombres.join(" · ");
    if (!ips.length) {
      if (rut && !esEncabezado) {
        cerrarPendiente();
        actual = pendiente = rut;
      }
      continue;
    }
    if (rut) {
      cerrarPendiente();
      actual = rut;
    }
    pendiente = null;
    for (const ip of ips) agregar(actual, ...ip);
  }
  cerrarPendiente();
  return resultados;
}

/**
 * Junta los resultados por rut, con sus IPs sin repetir. `anotar` marca los que hay que
 * mostrar siempre: con alguna IP extranjera o con más de una IP, sea de donde sea.
 */
export function agrupar(resultados) {
  const grupos = new Map();
  for (const r of resultados) {
    if (!grupos.has(r.rut)) grupos.set(r.rut, new Map());
    grupos.get(r.rut).set(r.ip, r);
  }
  return [...grupos].map(([rut, porIp]) => {
    const ips = [...porIp.values()];
    const extranjeras = ips.filter(r => r.estado === "fuera").length;
    const cantidad = ips.filter(r => r.ip).length;
    const varias = rut !== "" && cantidad > 1;
    return { rut, ips, cantidad, extranjeras, varias, anotar: varias || extranjeras > 0 };
  });
}
