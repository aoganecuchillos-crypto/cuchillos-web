// Tarea diaria de Vercel (ver vercel.json): envía el lote automático de correos a restaurantes.
// Si existe la variable CRON_SECRET, solo Vercel puede llamarla. Además, nunca envía dos veces el mismo día.

const db = require("./_lib/db");
const { campanaAutomatica } = require("./admin");

module.exports = async function handler(req, res) {
  const secreto = process.env.CRON_SECRET;
  if (secreto && req.headers.authorization !== `Bearer ${secreto}`) return res.status(401).json({ error: "No autorizado" });
  if (!db.dbListo()) return res.status(200).json({ enviados: 0, motivo: "Base de datos no conectada" });
  try {
    const r = await campanaAutomatica();
    console.log("Campaña restaurantes:", JSON.stringify(r));
    return res.status(200).json(r);
  } catch (e) {
    console.error("Campaña restaurantes:", e.message);
    return res.status(500).json({ error: e.message });
  }
};
