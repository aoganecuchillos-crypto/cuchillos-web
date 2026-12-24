// Cupón de bienvenida: 10% de descuento en la primera compra.
// Cada correo recibe su propio código, que se puede usar una sola vez.

const crypto = require("crypto");
const db = require("./db");
const mail = require("./email");

const PORCENTAJE = 10;
const ACTIVO = false; // cupón apagado. Para volver a usarlo: true (la ventana y el campo del carrito aparecen solos)

function limpiarCodigo(c) {
  return String(c || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 30);
}

function nuevoCodigo() {
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin letras que se confunden (O/0, I/1)
  let s = "";
  const bytes = crypto.randomBytes(5);
  for (const b of bytes) s += letras[b % letras.length];
  return "AOGANE10-" + s;
}

async function esComprador(email) {
  if (!email) return false;
  const c = await db.leer("clientes", email);
  return Boolean(c && c.compras > 0);
}

function correoCupon(codigo) {
  return mail.plantilla({
    titulo: "Tu 10% de descuento está activo 🔪",
    cuerpoHtml:
      `<p style="font-size:15px;line-height:1.6;margin:0 0 14px">¡Gracias por sumarte a Aogane! Este es tu cupón para tu primera compra:</p>
<div style="text-align:center;margin:18px 0"><span style="display:inline-block;border:2px dashed #e2531b;border-radius:12px;padding:14px 22px;font-size:24px;font-weight:bold;letter-spacing:.08em;color:#192340">${mail.esc(codigo)}</span></div>
<p style="font-size:15px;line-height:1.6;margin:0 0 6px">Escríbelo en el carrito, en <strong>“Cupón de descuento”</strong>, y se descuenta el ${PORCENTAJE}% del total.</p>
<p style="font-size:13px;color:#7a8094;margin:0">Válido para una compra. Cuchillos forjados a mano y afilados en nuestro taller.</p>`,
    boton: { texto: "Ver cuchillos", url: `${mail.SITIO}/?cupon=${encodeURIComponent(codigo)}#tienda` },
    pie: "Recibiste este correo porque pediste tu cupón en aogane.cl."
  });
}

// Crea (o reutiliza) el cupón de un correo y se lo envía
async function pedirCupon(email, nombre) {
  if (await esComprador(email)) return { error: "Este cupón es para la primera compra, y ya compraste con nosotros. ¡Gracias! 🙌" };

  let codigo = await db.redis("HGET", "cupon-por-email", email);
  let cupon = codigo ? await db.leer("cupones", codigo) : null;
  if (cupon && cupon.usado) return { error: "Este correo ya usó su cupón de bienvenida." };
  if (!cupon) {
    codigo = nuevoCodigo();
    cupon = { codigo, email, creado: Date.now(), porcentaje: PORCENTAJE, usado: null };
    await db.guardar("cupones", codigo, cupon);
    await db.redis("HSET", "cupon-por-email", email, codigo);
  }

  // Queda como cliente en el panel (aunque todavía no compre)
  const ahora = Date.now();
  const previo = (await db.leer("clientes", email)) || { email, creado: ahora, compras: 0, gastado: 0, carritos: 0 };
  await db.guardar("clientes", email, Object.assign(previo, {
    nombre: nombre || previo.nombre, cupon: codigo, actualizado: ahora, fuente: previo.fuente || "cupón 10%"
  }));

  let enviado = false;
  if (mail.resendListo()) {
    try {
      await mail.enviar({ to: email, subject: "Tu cupón de 10% en Aogane: " + codigo, html: correoCupon(codigo),
        idempotencyKey: "cupon-" + codigo });
      enviado = true;
    } catch (e) { console.error(e.message); }
  }
  return { codigo, enviado };
}

// Revisa si un cupón se puede usar. email es opcional (en el checkout sí se revisa)
async function validar(codigo, email) {
  if (!ACTIVO) return { ok: false, error: "Los cupones no están disponibles por ahora" };
  codigo = limpiarCodigo(codigo);
  if (!codigo) return { ok: false, error: "Escribe tu cupón" };
  if (!db.dbListo()) return { ok: false, error: "Los cupones aún no están disponibles" };
  const cupon = await db.leer("cupones", codigo);
  if (!cupon) return { ok: false, error: "Cupón no válido" };
  if (cupon.usado) return { ok: false, error: "Este cupón ya fue usado" };
  if (email && await esComprador(email)) return { ok: false, error: "El cupón es solo para la primera compra" };
  return { ok: true, codigo, porcentaje: cupon.porcentaje || PORCENTAJE };
}

async function marcarUsado(codigo, carritoId) {
  codigo = limpiarCodigo(codigo);
  if (!codigo || !db.dbListo()) return;
  const cupon = await db.leer("cupones", codigo);
  if (!cupon || cupon.usado) return;
  cupon.usado = Date.now();
  cupon.carrito = carritoId;
  await db.guardar("cupones", codigo, cupon);
}

module.exports = { PORCENTAJE, ACTIVO, pedirCupon, validar, marcarUsado, limpiarCodigo };
