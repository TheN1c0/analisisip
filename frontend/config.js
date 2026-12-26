// En producción, cambiar por la dirección del backend (también en netlify.toml).
const API = ["localhost", "127.0.0.1"].includes(location.hostname)
  ? "http://127.0.0.1:8000"
  : "https://api.tudominio.cl";
