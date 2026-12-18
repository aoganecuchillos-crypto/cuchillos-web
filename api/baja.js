// Enlace "dejar de recibir correos". Lo exige la ley chilena en todo correo comercial.
//   ?c=<carrito>&t=<firma>  → detiene los recordatorios de ese carrito
//   ?r=<correo>&t=<firma>   → el restaurante no vuelve a recibir correos

const db = require("./_lib/db");
const { firmar, igual } = require("./_lib/auth");
const { detenerRecordatorios } = require("./_lib/carritos");

function pagina(res, titulo, texto) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(`<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${titulo} · Aogane</title></head>
<body style="font-family:Arial,sans-serif;background:#f4efe6;color:#192340;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px">
<div style="background:#fffdf8;border-radius:14px;padding:32px;max-width:420px;text-align:center">
<h1 style="font-family:Georgia,serif">${titulo}</h1><p>${texto}</p>
<p><a href="https://www.aogane.cl" style="color:#e2531b">Volver a aogane.cl</a></p></div></body></html>`);
}

module.exports = async function handler(req, res) {
  const q = req.query || {};
  const t = String(q.t || "");
  try {
    if (q.c && igual(t, firmar("c:" + q.c))) {
      await detenerRecordatorios(String(q.c));
      return pagina(res, "Listo", "No te enviaremos más recordatorios de este carrito.");
    }
    if (q.r && igual(t, firmar("r:" + String(q.r).toLowerCase()))) {
      const email = String(q.r).toLowerCase();
      if (db.dbListo()) {
        await db.redis("SADD", "bajas", email);
        const lista = await db.todos("restaurantes");
        for (const r of lista.filter((x) => (x.email || "").toLowerCase() === email)) {
          r.estado = "no contactar";
          await db.guardar("restaurantes", r.id, r);
        }
      }
      return pagina(res, "Listo", "No volverás a recibir correos de Aogane. Disculpa las molestias.");
    }
  } catch (e) {
    console.error(e.message);
  }
  return pagina(res, "Enlace no válido", "Este enlace no es válido o ya expiró. Escríbenos y lo resolvemos.");
};
