// Todo vive en memoria: al recargar o cerrar la pestaña se pierden sesión, tabla y papelera.
const $ = id => document.getElementById(id);
const nombres = new Intl.DisplayNames(["es"], { type: "region" });
const orden = ["fuera", "sin_datos", "invalida", "privada", "chile"];
const textos = { sin_datos: "Desconocido", invalida: "Sin IP válida", privada: "IP interna o reservada" };
let token = null;
let resultados = [];

const decir = texto => { $("mensaje").textContent = texto; };
const pais = r => r.pais ? nombres.of(r.pais) : textos[r.estado];
const visibles = () => resultados.filter(r => !r.botada && ($("chilenas").checked || r.estado !== "chile"));

async function pedir(ruta, datos) {
  let respuesta;
  try {
    respuesta = await fetch(API + ruta, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
      body: JSON.stringify(datos),
      cache: "no-store",
    });
  } catch {
    throw new Error("No hay conexión con el servidor.");
  }
  if (respuesta.status === 204) return null;
  const cuerpo = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    if (respuesta.status === 401 && token) cerrar();
    throw new Error(cuerpo.detail || "El servidor no pudo responder.");
  }
  return cuerpo;
}

function cerrar() {
  token = null;
  resultados = [];
  $("texto").value = "";
  $("principal").hidden = $("salir").hidden = true;
  $("entrada").hidden = false;
  dibujar();
}

function crearFila(r, accion, alApretar) {
  const tr = document.createElement("tr");
  tr.className = r.estado;
  for (const [clase, valor] of [["root", r.root], ["ip", r.ip], ["pais", pais(r)]]) {
    const td = tr.insertCell();
    td.className = clase;
    td.textContent = valor;
  }
  const boton = document.createElement("button");
  boton.textContent = accion;
  boton.setAttribute("aria-label", `${accion} ${r.root} ${r.ip}`);
  boton.onclick = () => { alApretar(); dibujar(); };
  tr.insertCell().append(boton);
  return tr;
}

function botar(r) {
  r.botada = true;
  r.marcada = false;
}

function dibujar() {
  $("filas").replaceChildren(...visibles().map(r => {
    const tr = crearFila(r, "🗑", () => botar(r));
    tr.lastChild.firstChild.setAttribute("aria-label", `Mover a la papelera ${r.root} ${r.ip}`);
    const casilla = document.createElement("input");
    casilla.type = "checkbox";
    casilla.checked = !!r.marcada;
    casilla.setAttribute("aria-label", `Seleccionar ${r.root} ${r.ip}`);
    casilla.onchange = () => { r.marcada = casilla.checked; actualizarBarra(); };
    tr.insertCell(0).append(casilla);
    return tr;
  }));
  const botadas = resultados.filter(r => r.botada);
  $("botadas").replaceChildren(...botadas.map(r => crearFila(r, "Restaurar", () => { r.botada = false; })));
  $("cantidad").textContent = botadas.length;
  $("papelera").hidden = !botadas.length;
  $("salida").hidden = !resultados.some(r => !r.botada);
  actualizarBarra();
}

function actualizarBarra() {
  const filas = visibles();
  const marcadas = filas.filter(r => r.marcada).length;
  $("botar").disabled = !marcadas;
  $("botar").textContent = marcadas ? `Mover a la papelera (${marcadas})` : "Mover a la papelera";
  $("todas").checked = marcadas > 0 && marcadas === filas.length;
}

$("entrada").onsubmit = async evento => {
  evento.preventDefault();
  const boton = $("entrada").querySelector("button");
  boton.disabled = true;
  decir("");
  try {
    ({ token } = await pedir("/api/entrar", { correo: $("correo").value, clave: $("clave").value }));
    $("entrada").hidden = true;
    $("principal").hidden = $("salir").hidden = false;
    $("texto").focus();
  } catch (error) {
    decir(error.message);
  } finally {
    $("clave").value = "";
    boton.disabled = false;
  }
};

$("salir").onclick = async () => {
  try {
    await pedir("/api/salir", {});
    decir("Sesión cerrada.");
  } catch (error) {
    decir(error.message);
  }
  cerrar();
};

$("analizar").onclick = async () => {
  $("analizar").disabled = true;
  decir("Analizando…");
  try {
    const datos = await pedir("/api/analizar", { texto: $("texto").value });
    resultados = datos.resultados.sort((a, b) => orden.indexOf(a.estado) - orden.indexOf(b.estado) || a.fila - b.fila);
    const contar = estado => resultados.filter(r => r.estado === estado).length;
    const revisar = contar("sin_datos") + contar("invalida") + contar("privada");
    decir(resultados.length
      ? `${contar("fuera")} fuera de Chile, ${contar("chile")} de Chile, ${revisar} por revisar.`
      : "No hay nada que analizar.");
    dibujar();
  } catch (error) {
    decir(error.message);
  } finally {
    $("analizar").disabled = false;
  }
};

$("chilenas").onchange = dibujar;
$("todas").onchange = () => { visibles().forEach(r => { r.marcada = $("todas").checked; }); dibujar(); };
$("botar").onclick = () => { visibles().filter(r => r.marcada).forEach(botar); dibujar(); };
$("vaciar").onclick = () => { resultados = resultados.filter(r => !r.botada); dibujar(); };

$("copiar").onclick = async () => {
  const lineas = visibles().map(r => [r.root, r.ip, pais(r)].join("\t"));
  try {
    await navigator.clipboard.writeText(["Root\tIP\tPaís", ...lineas].join("\n"));
    decir("Copiado.");
  } catch {
    decir("El navegador no permitió copiar.");
  }
};
