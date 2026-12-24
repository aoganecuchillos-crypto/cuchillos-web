// Cupón de bienvenida (10% en la primera compra)
//   GET  /api/cupon?a=estado        → { activo }
//   GET  /api/cupon?codigo=XXXX     → { ok, porcentaje } o { ok:false, error }
//   POST /api/cupon { email, nombre } → { ok, enviado, codigo? }

const db = require("./_lib/db");
const cupones = require("./_lib/cupones");
const { limpiarEmail } = require("./_lib/carritos");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (req.method === "GET") {
      if ((req.query || {}).a === "estado") return res.status(200).json({ activo: cupones.ACTIVO && db.dbListo(), porcentaje: cupones.PORCENTAJE });
      const r = await cupones.validar((req.query || {}).codigo);
      return res.status(r.ok ? 200 : 400).json(r);
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ error: "Método no permitido" });
    }
    if (!cupones.ACTIVO || !db.dbListo()) return res.status(503).json({ error: "Los cupones aún no están disponibles" });

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const email = limpiarEmail(body.email);
    if (!email) return res.status(400).json({ error: "Revisa tu correo: parece que tiene un error" });

    const r = await cupones.pedirCupon(email, String(body.nombre || "").slice(0, 100));
    if (r.error) return res.status(400).json({ error: r.error });
    // Si el correo no se pudo enviar, el código se muestra en pantalla para no perder la venta
    return res.status(200).json(r.enviado ? { ok: true, enviado: true } : { ok: true, enviado: false, codigo: r.codigo });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "No pudimos crear tu cupón. Intenta de nuevo." });
  }
};
