// Función de Vercel: crea un pago en Mercado Pago y devuelve el link de pago.
// Requiere la variable de entorno MP_ACCESS_TOKEN (configúrala en Vercel, nunca en el código).

const { PRODUCTS, precioActual } = require("../products.js");
const { registrarInicioDeCompra, limpiarEmail } = require("./_lib/carritos");
const cupones = require("./_lib/cupones");

module.exports = async function handler(req, res) {
  const token = process.env.MP_ACCESS_TOKEN;

  // La página consulta esto para saber si mostrar "Pagar" o "Pedir por WhatsApp"
  if (req.method === "GET") {
    return res.status(200).json({ online: Boolean(token) });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Método no permitido" });
  }

  if (!token) {
    return res.status(503).json({ error: "Pago online no configurado" });
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const cliente = body.cliente || {};

  // El precio siempre se toma del catálogo, nunca de lo que envía el navegador
  const items = [];
  for (const line of Array.isArray(body.items) ? body.items : []) {
    const p = PRODUCTS.find((x) => x.id === line.id);
    const qty = Math.floor(Number(line.qty));
    const max = typeof p?.stock === "number" ? Math.min(p.stock, 10) : 10;
    if (!p || typeof p.precio !== "number" || p.agotado || !(qty >= 1 && qty <= max)) {
      return res.status(400).json({ error: "Producto inválido" });
    }
    items.push({
      id: p.id,
      title: `${p.marca} ${p.nombre}`,
      quantity: qty,
      unit_price: precioActual(p),
      currency_id: "CLP"
    });
  }
  if (!items.length) return res.status(400).json({ error: "Carrito vacío" });

  const email = limpiarEmail(cliente.email);
  if (cliente.email && !email) return res.status(400).json({ error: "Revisa tu correo: parece que tiene un error" });

  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const origin = `https://${host}`;
  const entrega = cliente.entrega === "regiones"
    ? `Envío a regiones (por pagar): ${String(cliente.direccion || "").slice(0, 200)}`
    : "Retiro en Metro Grecia";
  // Cupón de bienvenida: se valida en el servidor y se descuenta del precio de cada cuchillo
  let cupon = null;
  if (body.cupon) {
    const v = await cupones.validar(body.cupon, email);
    if (!v.ok) return res.status(400).json({ error: v.error, cupon: true });
    cupon = v.codigo;
    for (const i of items) i.unit_price = Math.round(i.unit_price * (100 - v.porcentaje) / 1000) * 10;
  }
  const total = items.reduce((s, i) => s + i.unit_price * i.quantity, 0);

  // Guarda el carrito y programa los recordatorios (si la base de datos está conectada)
  const { id: carritoId } = await registrarInicioDeCompra({
    cliente: {
      nombre: String(cliente.nombre || "").slice(0, 100),
      email,
      telefono: String(cliente.telefono || "").slice(0, 30),
      entrega
    },
    items: items.map((i) => ({ id: i.id, nombre: i.title, qty: i.quantity, precio: i.unit_price })),
    total,
    cupon
  });

  const preference = {
    items,
    payer: email ? { name: String(cliente.nombre || "").slice(0, 100), email } : { name: String(cliente.nombre || "").slice(0, 100) },
    back_urls: {
      success: `${origin}/?pago=ok`,
      pending: `${origin}/?pago=pendiente`,
      failure: `${origin}/?pago=error`
    },
    auto_return: "approved",
    statement_descriptor: "AOGANE",
    external_reference: carritoId,
    metadata: {
      entrega,
      telefono: String(cliente.telefono || "").slice(0, 30),
      nombre: String(cliente.nombre || "").slice(0, 100),
      email,
      cupon
    }
  };
  // Mercado Pago avisa a la página cuando un pago se aprueba (solo en el sitio publicado)
  if (!/^(localhost|127\.)/.test(String(host))) preference.notification_url = `${origin}/api/mp-webhook`;

  try {
    const r = await fetch("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(preference)
    });
    const data = await r.json();
    if (!r.ok) {
      console.error("Mercado Pago:", data);
      return res.status(502).json({ error: "No se pudo crear el pago" });
    }
    return res.status(200).json({ url: data.init_point });
  } catch (err) {
    console.error(err);
    return res.status(502).json({ error: "No se pudo conectar con Mercado Pago" });
  }
};
