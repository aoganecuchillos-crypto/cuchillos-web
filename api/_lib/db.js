// Base de datos (Upstash Redis, conectada desde Vercel → Storage).
// Vercel crea solas las variables KV_REST_API_URL y KV_REST_API_TOKEN al conectarla.

const DB_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const DB_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

function dbListo() {
  return Boolean(DB_URL && DB_TOKEN);
}

async function redis(...cmd) {
  const r = await fetch(DB_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${DB_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd)
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(`Base de datos: ${j.error || r.status}`);
  return j.result;
}

// Tablas simples: cada una es un "hash" de Redis con valores JSON
async function guardar(tabla, id, valor) {
  await redis("HSET", tabla, id, JSON.stringify(valor));
  return valor;
}

async function leer(tabla, id) {
  const v = await redis("HGET", tabla, id);
  return v ? JSON.parse(v) : null;
}

async function todos(tabla) {
  const arr = (await redis("HGETALL", tabla)) || [];
  const out = [];
  for (let i = 0; i < arr.length; i += 2) {
    try { out.push(JSON.parse(arr[i + 1])); } catch (e) { /* valor dañado: se ignora */ }
  }
  return out;
}

async function borrar(tabla, id) {
  return redis("HDEL", tabla, id);
}

module.exports = { dbListo, redis, guardar, leer, todos, borrar };
