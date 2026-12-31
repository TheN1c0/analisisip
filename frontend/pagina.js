// Todo ocurre en el navegador: lo pegado no se envía ni se guarda, y se pierde al cerrar o recargar.
import { agrupar, analizar } from "./analisis.js";
import { Paises } from "./paises.js";

const $ = id => document.getElementById(id);
const nombres = new Intl.DisplayNames(["es"], { type: "region" });
const textos = { sin_datos: "Desconocido", invalida: "Sin IP válida", privada: "IP interna o reservada" };
const DIAS_VIGENCIA = 60;
let paises = null;
let grupos = [];
const copiados = new Set();

const decir = texto => { $("mensaje").textContent = texto; };
const pais = r => r.pais ? nombres.of(r.pais) : textos[r.estado];

async function cargarPaises() {
  decir("Cargando la base de países…");
  try {
    const respuesta = await fetch("paises.mmdb.gz");
    if (!respuesta.ok) throw new Error();
    const datos = respuesta.body.pipeThrough(new DecompressionStream("gzip"));
    paises = new Paises(new Uint8Array(await new Response(datos).arrayBuffer()));
  } catch {
    return decir("No se pudo cargar la base de países. Recarga la página.");
  }
  const vieja = Date.now() - paises.fecha > DIAS_VIGENCIA * 24 * 3600 * 1000;
  $("fecha").textContent = `Base del ${paises.fecha.toLocaleDateString("es-CL")}` +
    (vieja ? ": está desactualizada, vuelve a publicar el sitio en Netlify." : ".");
  $("analizar").disabled = false;
  decir("");
}

function observacion(g) {
  if (g.varias) return `Tiene más de 1 IP: ${g.cantidad}. Extranjeras: ${g.extranjeras}.`;
  return g.extranjeras ? "IP extranjera" : "";
}

// Una fila por rut.
function dibujar() {
  $("filas").replaceChildren(...grupos.filter(g => g.anotar || $("resto").checked).map(g => {
    const { rut, ips } = g;
    const tr = document.createElement("tr");
    const celda = tr.insertCell();
    if (rut) {
      const boton = document.createElement("button");
      boton.className = "rut";
      boton.textContent = rut;
      boton.classList.toggle("copiado", copiados.has(rut));
      boton.onclick = () => copiar(rut, boton);
      celda.append(boton);
    } else {
      celda.textContent = "Sin rut";
    }
    tr.insertCell().textContent = observacion(g);
    const lista = tr.insertCell();
    for (const r of ips) {
      const linea = document.createElement("div");
      linea.className = r.estado;
      const ip = document.createElement("span");
      ip.className = "ip";
      ip.textContent = r.ip;
      const detalle = document.createElement("span");
      detalle.className = "pais";
      detalle.textContent = pais(r);
      linea.append(ip, " ", detalle);
      lista.append(linea);
    }
    return tr;
  }));
  $("salida").hidden = !grupos.length;
}

async function copiar(rut, boton) {
  try {
    await navigator.clipboard.writeText(rut);
  } catch {
    // Respaldo para navegadores que bloquean el portapapeles moderno.
    getSelection().selectAllChildren(boton);
    const listo = document.execCommand("copy");
    getSelection().removeAllRanges();
    if (!listo) return decir("El navegador no permitió copiar.");
  }
  copiados.add(rut);
  boton.classList.add("copiado");
  decir(`Copiado: ${rut}`);
}

$("analizar").onclick = () => {
  grupos = agrupar(analizar($("texto").value, (numero, version) => paises.buscar(numero, version)));
  copiados.clear();
  const anotar = grupos.filter(g => g.rut && g.anotar);
  const ocultas = grupos.filter(g => !g.anotar).flatMap(g => g.ips);
  const contar = estado => ocultas.filter(r => r.estado === estado).length;
  decir(grupos.length
    ? `Ruts para anotar: ${anotar.length} (${anotar.filter(g => g.extranjeras).length} con IP extranjera, ` +
      `${anotar.filter(g => g.varias).length} con más de 1 IP). Los demás: ${contar("chile")} de Chile, ` +
      `${contar("privada")} privadas, ${contar("sin_datos")} desconocidas, ${contar("invalida")} sin IP válida.`
    : "No hay nada que analizar.");
  dibujar();
};

$("borrar").onclick = () => {
  $("texto").value = "";
  grupos = [];
  copiados.clear();
  decir("");
  dibujar();
};

$("resto").onchange = dibujar;
cargarPaises();
