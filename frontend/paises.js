// Lector mínimo del formato MaxMind DB: https://maxmind.github.io/MaxMind-DB/
const MARCA = [0xab, 0xcd, 0xef, ...new TextEncoder().encode("MaxMind.com")];
const utf8 = new TextDecoder();

export class Paises {
  constructor(bytes) {
    this.bytes = bytes;
    let inicio = bytes.length - MARCA.length;
    while (inicio >= 0 && !MARCA.every((b, i) => bytes[inicio + i] === b)) inicio--;
    if (inicio < 0) throw new Error("La base de países no es válida.");
    inicio += MARCA.length;
    const datos = this.#leer(inicio, inicio)[0];
    this.nodos = datos.node_count;
    this.bits = datos.record_size;
    this.version = datos.ip_version;
    this.fecha = new Date(datos.build_epoch * 1000);
    this.datos = this.nodos * this.bits / 4 + 16;
    if (![24, 28, 32].includes(this.bits)) throw new Error("La base de países no es válida.");
  }

  /** Código ISO del país, o null. `numero` es la IP como BigInt. */
  buscar(numero, version) {
    if (version === 6 && this.version === 4) return null;
    // En una base IPv6, las IPv4 están bajo ::/96: basta con anteponer ceros.
    let nodo = 0;
    for (let i = (this.version === 6 ? 128 : 32) - 1; i >= 0 && nodo < this.nodos; i--) {
      nodo = this.#hijo(nodo, Number((numero >> BigInt(i)) & 1n));
    }
    if (nodo <= this.nodos) return null;
    const codigo = this.#leer(this.datos + nodo - this.nodos - 16, this.datos)[0].country?.iso_code;
    return !codigo || codigo === "ZZ" ? null : codigo;
  }

  #numero(desde, largo) {
    let n = 0;
    for (let i = 0; i < largo; i++) n = n * 256 + this.bytes[desde + i];
    return n;
  }

  #hijo(nodo, lado) {
    const p = nodo * this.bits / 4;
    if (this.bits !== 28) return this.#numero(p + lado * this.bits / 8, this.bits / 8);
    const medio = this.bytes[p + 3];
    return (lado ? medio & 15 : medio >> 4) * 2 ** 24 + this.#numero(p + lado * 4, 3);
  }

  /** Devuelve [valor, posición siguiente]. Los punteros se cuentan desde `base`. */
  #leer(p, base) {
    const control = this.bytes[p++];
    let tipo = control >> 5;
    if (tipo === 1) {
      const clase = (control >> 3) & 3;
      const alto = clase === 3 ? 0 : (control & 7) * 256 ** (clase + 1);
      const destino = alto + this.#numero(p, clase + 1) + [0, 2048, 526336, 0][clase];
      return [this.#leer(base + destino, base)[0], p + clase + 1];
    }
    if (tipo === 0) tipo = 7 + this.bytes[p++];
    let largo = control & 31;
    if (largo > 28) {
      const extra = largo - 28;
      largo = [29, 285, 65821][extra - 1] + this.#numero(p, extra);
      p += extra;
    }
    if (tipo === 7) {
      const mapa = {};
      for (let i = 0; i < largo; i++) {
        let clave;
        [clave, p] = this.#leer(p, base);
        [mapa[clave], p] = this.#leer(p, base);
      }
      return [mapa, p];
    }
    if (tipo === 11) {
      const lista = [];
      for (let i = 0; i < largo; i++) [lista[i], p] = this.#leer(p, base);
      return [lista, p];
    }
    if (tipo === 14) return [!!largo, p];
    if (tipo === 2) return [utf8.decode(this.bytes.subarray(p, p + largo)), p + largo];
    if ([5, 6, 9, 10].includes(tipo)) return [this.#numero(p, largo), p + largo];
    return [null, p + largo]; // otros tipos que esta página no usa
  }
}
