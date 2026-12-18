// Mercado Pago avisa aquí cada vez que cambia un pago.
// No se confía en lo que llega: el pago se vuelve a consultar con nuestra clave.

const { marcarPagado } = require("./_lib/carritos");
const db = require("./_lib/db");

module.exports = async function handler(req, res) {
  const token = process.env.MP_ACCESS_TOKEN;
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const q = req.query || {};
  const tipo = body.type || q.type || q.topic;
  const pagoId = (body.data && body.data.id) || q["data.id"] || q.id;

  if (!token || tipo !== "payment" || !/^\d+$/.test(String(pagoId || ""))) {
    return res.status(200).json({ ok: true });
  }

  try {
    const r = await fetch(`https://api.mercadopago.com/v1/payments/${pagoId}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!r.ok) return res.status(200).json({ ok: true });
    const pago = await r.json();

    if (pago.status === "approved") {
      await marcarPagado(pago.external_reference, pago);
      if (db.dbListo()) {
        await db.guardar("ventas", String(pago.id), {
          id: pago.id,
          fecha: pago.date_approved || pago.date_created,
          monto: pago.transaction_amount,
          carrito: pago.external_reference || null,
          email: (pago.metadata && pago.metadata.email) || (pago.payer && pago.payer.email) || ""
        });
      }
    }
  } catch (e) {
    console.error("Webhook Mercado Pago:", e.message);
  }
  return res.status(200).json({ ok: true });
};
