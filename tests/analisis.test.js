import assert from "node:assert/strict";
import { test } from "node:test";
import { agrupar, analizar } from "../frontend/analisis.js";

const PAISES = { "4:3355508993": "CL", "4:134744072": "US", "4:3355574272": "CL", "4:3355574527": "AR" };
// 200.1.1.1 CL · 8.8.8.8 US · 200.2.0.0 CL · 200.2.0.255 AR
const buscar = (numero, version) =>
  version === 6 ? (numero >> 96n === 0x28000300n ? "CL" : null) : PAISES[`4:${numero}`] ?? null;
const ver = texto => analizar(texto, buscar).map(r => [r.rut, r.ip, r.estado, r.pais]);
const estados = texto => ver(texto).map(r => r[2]);

test("rut arriba e IP abajo, como se copia desde Excel", () => {
  assert.deepEqual(ver("ruts\r\n111111111\r\n8.8.8.8\r\n22.222.222-2\r\n200.1.1.1\r\n8.8.8.8\r\n"), [
    ["111111111", "8.8.8.8", "fuera", "US"],
    ["22.222.222-2", "200.1.1.1", "chile", "CL"],
    ["22.222.222-2", "8.8.8.8", "fuera", "US"],
  ]);
});

test("rut e IP en la misma fila, en cualquier orden", () => {
  assert.deepEqual(ver("Rut\tIP\n111111111\t200.1.1.1\n8.8.8.8\t222222222"), [
    ["111111111", "200.1.1.1", "chile", "CL"],
    ["222222222", "8.8.8.8", "fuera", "US"],
  ]);
});

test("un rut sin IP no se queda con la del siguiente", () => {
  assert.deepEqual(ver("111111111\n222222222\n8.8.8.8\n333333333"), [
    ["111111111", "", "invalida", null],
    ["222222222", "8.8.8.8", "fuera", "US"],
    ["333333333", "", "invalida", null],
  ]);
});

test("una IP mal escrita conserva su rut", () => {
  assert.deepEqual(ver("111111111\n160.230.333.43"), [["111111111", "160.230.333.43", "invalida", null]]);
});

test("varias IPs, puertos e IPv6", () => {
  assert.deepEqual(estados("8.8.8.8, 200.1.1.1\n8.8.8.8:443\n2800:300::1\n::ffff:8.8.8.8"),
    ["fuera", "chile", "fuera", "chile", "fuera"]);
});

test("privadas, desconocidas y rangos que cruzan países", () => {
  assert.deepEqual(estados("192.168.0.1\n10.0.0.0/8\nfe80::1\n9.9.9.9\n200.2.0.0/24"),
    ["privada", "privada", "privada", "sin_datos", "sin_datos"]);
});

test("varias IPs apiladas son del último rut, venga solo o con la primera IP", () => {
  const esperado = [["111111111", "200.1.1.1"], ["111111111", "8.8.8.8"], ["111111111", "10.0.0.1"], ["222222222", "200.1.1.1"]];
  const apiladas = "111111111\n200.1.1.1\n8.8.8.8\n10.0.0.1\n222222222\n200.1.1.1";
  const combinadas = "111111111\t200.1.1.1\n\t8.8.8.8\n\t10.0.0.1\n222222222\t200.1.1.1";
  const enUnaCelda = '111111111\t"200.1.1.1\n8.8.8.8\n10.0.0.1"\n222222222\t200.1.1.1';
  for (const texto of [apiladas, combinadas, enUnaCelda]) {
    assert.deepEqual(ver(texto).map(r => r.slice(0, 2)), esperado);
  }
});

test("se anotan los ruts con más de una IP distinta o con alguna extranjera", () => {
  const grupos = agrupar(analizar(
    "111111111\n200.1.1.1\n200.2.0.0\n222222222\n8.8.8.8\n10.0.0.1\n333333333\n8.8.8.8\n444444444\n200.1.1.1\n200.1.1.1\n555555555\n10.0.0.1\n111111111\n10.0.0.1", buscar));
  assert.deepEqual(grupos.map(g => [g.rut, g.cantidad, g.extranjeras, g.varias, g.anotar]), [
    ["111111111", 3, 0, true, true],
    ["222222222", 2, 1, true, true],
    ["333333333", 1, 1, false, true],
    ["444444444", 1, 0, false, false],
    ["555555555", 1, 0, false, false],
  ]);
});

test("las IPs sin rut no cuentan como un rut con varias", () => {
  const [grupo] = agrupar(analizar("200.1.1.1\n10.0.0.1", buscar));
  assert.deepEqual([grupo.rut, grupo.varias, grupo.anotar], ["", false, false]);
});

test("tabla dinámica con cantidades y totales", () => {
  const tabla = "ruts\tCantidad\r\n111111111\t2\r\n8.8.8.8\t1\r\n200.1.1.1\t1\r\n22.222.222-K\t1\r\n10.0.0.1\t1\r\nTotal general\t3";
  const esperado = [["111111111", "8.8.8.8"], ["111111111", "200.1.1.1"], ["22.222.222-K", "10.0.0.1"]];
  assert.deepEqual(ver(tabla).map(r => r.slice(0, 2)), esperado);
  const conSubtotales = "111111111\t8.8.8.8\n\t200.1.1.1\nTotal 111111111\t\t2\n22.222.222-K\t10.0.0.1\nTotal general";
  assert.deepEqual(ver(conSubtotales).map(r => r.slice(0, 2)), esperado);
});

test("si la fila trae un nombre, se usa solo el rut", () => {
  assert.deepEqual(ver("Persona Ficticia\t111111111\t8.8.8.8").map(r => r[0]), ["111111111"]);
});
