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
  assert.deepEqual(ver("Rut\tIP\n111\t200.1.1.1\n8.8.8.8\t222"), [
    ["111", "200.1.1.1", "chile", "CL"],
    ["222", "8.8.8.8", "fuera", "US"],
  ]);
});

test("un rut sin IP no se queda con la del siguiente", () => {
  assert.deepEqual(ver("111\n222\n8.8.8.8\n333"), [
    ["111", "", "invalida", null],
    ["222", "8.8.8.8", "fuera", "US"],
    ["333", "", "invalida", null],
  ]);
});

test("una IP mal escrita conserva su rut", () => {
  assert.deepEqual(ver("111\n160.230.333.43"), [["111", "160.230.333.43", "invalida", null]]);
});

test("varias IPs, puertos e IPv6", () => {
  assert.deepEqual(estados("1\t8.8.8.8, 200.1.1.1\n2\t8.8.8.8:443\n3\t2800:300::1\n4\t::ffff:8.8.8.8"),
    ["fuera", "chile", "fuera", "chile", "fuera"]);
});

test("privadas, desconocidas y rangos que cruzan países", () => {
  assert.deepEqual(estados("1\t192.168.0.1\n2\t10.0.0.0/8\n3\tfe80::1\n4\t9.9.9.9\n5\t200.2.0.0/24"),
    ["privada", "privada", "privada", "sin_datos", "sin_datos"]);
});

test("varias IPs apiladas son del último rut, venga solo o con la primera IP", () => {
  const esperado = [["111", "200.1.1.1"], ["111", "8.8.8.8"], ["111", "10.0.0.1"], ["222", "200.1.1.1"]];
  const apiladas = "111\n200.1.1.1\n8.8.8.8\n10.0.0.1\n222\n200.1.1.1";
  const combinadas = "111\t200.1.1.1\n\t8.8.8.8\n\t10.0.0.1\n222\t200.1.1.1";
  const enUnaCelda = '111\t"200.1.1.1\n8.8.8.8\n10.0.0.1"\n222\t200.1.1.1';
  for (const texto of [apiladas, combinadas, enUnaCelda]) {
    assert.deepEqual(ver(texto).map(r => r.slice(0, 2)), esperado);
  }
});

test("se anotan los ruts con más de una IP distinta o con alguna extranjera", () => {
  const grupos = agrupar(analizar(
    "1\n200.1.1.1\n200.2.0.0\n2\n8.8.8.8\n10.0.0.1\n3\n8.8.8.8\n4\n200.1.1.1\n200.1.1.1\n5\n10.0.0.1\n1\n10.0.0.1", buscar));
  assert.deepEqual(grupos.map(g => [g.rut, g.cantidad, g.extranjeras, g.varias, g.anotar]), [
    ["1", 3, 0, true, true],
    ["2", 2, 1, true, true],
    ["3", 1, 1, false, true],
    ["4", 1, 0, false, false],
    ["5", 1, 0, false, false],
  ]);
});

test("las IPs sin rut no cuentan como un rut con varias", () => {
  const [grupo] = agrupar(analizar("200.1.1.1\n10.0.0.1", buscar));
  assert.deepEqual([grupo.rut, grupo.varias, grupo.anotar], ["", false, false]);
});
