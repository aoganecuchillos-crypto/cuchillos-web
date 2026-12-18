// Devuelve un carrito guardado para que el cliente lo retome desde el correo de recordatorio.
// Solo entrega los productos y cantidades (nada de datos personales).

const db = require("./_lib/db");

module.exports = async function handler(req, res) {
  const id = String((req.query && req.query.id) || "");
  if (!db.dbListo() || !/^[0-9a-f-]{36}$/.test(id)) return res.status(404).json({ error: "No encontrado" });
  try {
    const c = await db.leer("carritos", id);
    if (!c) return res.status(404).json({ error: "No encontrado" });
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      estado: c.estado,
      items: c.items.map((i) => ({ id: i.id, qty: i.qty }))
    });
  } catch (e) {
    return res.status(500).json({ error: "Error" });
  }
};
