// Carritos y clientes: se guardan al iniciar el pago y se programan 3 recordatorios.
// Si el cliente paga, el aviso de Mercado Pago (mp-webhook) cancela los que falten.

const crypto = require("crypto");
const db = require("./db");
const mail = require("./email");
const { firmar } = require("./auth");

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;

// 2 horas después, al día siguiente y 2 días después de ese
const RECORDATORIOS = [
  {
    espera: 2 * HORA,
    asunto: "¿Se te quedó algo? Tu carrito te espera 🔪",
    titulo: "Tu carrito sigue guardado",
    texto: "Vimos que empezaste una compra en Aogane y no alcanzaste a terminarla. Te dejamos tu carrito listo para que la completes en un par de clics."
  },
  {
    espera: DIA,
    asunto: "Tu cuchillo sigue disponible (quedan pocas unidades)",
    titulo: "Todavía lo tenemos para ti",
    texto: "Nuestro stock es pequeño y algunos modelos tienen solo 1 o 2 unidades. Tu carrito sigue guardado, pero no podemos reservarlo por mucho tiempo."
  },
  {
    espera: 3 * DIA,
    asunto: "Último aviso: tu carrito en Aogane",
    titulo: "Último recordatorio",
    texto: "Este es nuestro último aviso sobre tu carrito. Si tienes dudas sobre el cuchillo, la entrega o el pago, respóndenos este correo o escríbenos por WhatsApp y te ayudamos."
  }
];

function limpiarEmail(e) {
  const v = String(e || "").trim().toLowerCase().slice(0, 120);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? v : "";
}

function linkCarrito(id) {
  return `${mail.SITIO}/?carrito=${encodeURIComponent(id)}`;
}

function linkBaja(id) {
  return `${mail.SITIO}/api/baja?c=${encodeURIComponent(id)}&t=${firmar("c:" + id)}`;
}

function correoRecordatorio(carrito, r, cuando) {
  const nombre = (carrito.cliente.nombre || "").split(" ")[0];
  const items = carrito.items.map((i) =>
    `<tr><td style="padding:6px 0">${i.qty} × <strong>${mail.esc(i.nombre)}</strong></td></tr>`).join("");
  const cuerpoHtml =
    `<p style="font-size:15px;line-height:1.6">Hola${nombre ? " " + mail.esc(nombre) : ""},</p>
<p style="font-size:15px;line-height:1.6">${r.texto}</p>
<table role="presentation" style="font-size:15px;margin:8px 0 16px">${items}</table>
<p style="font-size:13px;color:#7a8094">El precio final se muestra al abrir tu carrito en la tienda.</p>`;
  return {
    to: carrito.cliente.email,
    subject: r.asunto,
    scheduledAt: new Date(cuando).toISOString(),
    html: mail.plantilla({
      titulo: r.titulo,
      cuerpoHtml,
      boton: { texto: "Completar mi compra", url: linkCarrito(carrito.id) },
      pie: `¿No quieres más recordatorios de este carrito? <a href="${linkBaja(carrito.id)}" style="color:#7a8094">Detenerlos aquí</a>.`
    }),
    text: `Hola${nombre ? " " + nombre : ""}. ${r.texto}\n\n` +
      carrito.items.map((i) => `- ${i.qty} x ${i.nombre}`).join("\n") +
      `\n\nCompleta tu compra: ${linkCarrito(carrito.id)}\nDetener recordatorios: ${linkBaja(carrito.id)}`,
    headers: { "List-Unsubscribe": `<${linkBaja(carrito.id)}>` }
  };
}

async function cancelarRecordatorios(carrito) {
  const ids = carrito.correos || [];
  await Promise.all(ids.map((id) => mail.cancelar(id)));
  carrito.correos = [];
}

// Se llama al iniciar el pago. Nunca debe impedir que el cliente pague.
async function registrarInicioDeCompra({ cliente, items, total, cupon }) {
  const id = crypto.randomUUID();
  if (!db.dbListo()) return { id };
  const email = limpiarEmail(cliente.email);
  const ahora = Date.now();

  try {
    // Cliente
    if (email) {
      const previo = (await db.leer("clientes", email)) || { email, creado: ahora, compras: 0, gastado: 0, carritos: 0 };
      await db.guardar("clientes", email, Object.assign(previo, {
        nombre: cliente.nombre || previo.nombre,
        telefono: cliente.telefono || previo.telefono,
        entrega: cliente.entrega || previo.entrega,
        actualizado: ahora,
        carritos: (previo.carritos || 0) + 1
      }));

      // Si tenía otro carrito pendiente, ese se reemplaza (no se duplican correos)
      const anteriorId = await db.redis("HGET", "carrito-activo", email);
      if (anteriorId) {
        const anterior = await db.leer("carritos", anteriorId);
        if (anterior && anterior.estado === "pendiente") {
          await cancelarRecordatorios(anterior);
          anterior.estado = "reemplazado";
          await db.guardar("carritos", anterior.id, anterior);
        }
      }
    }

    const carrito = {
      id, creado: ahora, estado: "pendiente", total, items, cupon: cupon || null,
      cliente: { nombre: cliente.nombre || "", email, telefono: cliente.telefono || "", entrega: cliente.entrega || "" },
      correos: [], recordatorios: []
    };

    if (email && mail.resendListo()) {
      for (const r of RECORDATORIOS) {
        try {
          const cuando = ahora + r.espera;
          const correoId = await mail.enviar(Object.assign(correoRecordatorio(carrito, r, cuando),
            { idempotencyKey: `carrito-${id}-${r.espera}` }));
          carrito.correos.push(correoId);
          carrito.recordatorios.push(cuando);
        } catch (e) { console.error(e.message); }
      }
    }

    await db.guardar("carritos", id, carrito);
    if (email) await db.redis("HSET", "carrito-activo", email, id);
  } catch (e) {
    console.error("No se pudo guardar el carrito:", e.message);
  }
  return { id };
}

async function detenerRecordatorios(id) {
  if (!db.dbListo()) return false;
  const carrito = await db.leer("carritos", id);
  if (!carrito) return false;
  await cancelarRecordatorios(carrito);
  if (carrito.estado === "pendiente") carrito.estado = "sin recordatorios";
  await db.guardar("carritos", id, carrito);
  return true;
}

// Se llama cuando Mercado Pago confirma un pago aprobado
async function marcarPagado(id, pago) {
  if (!db.dbListo() || !id) return;
  const carrito = await db.leer("carritos", id);
  if (!carrito || carrito.estado === "pagado") return;
  await cancelarRecordatorios(carrito);
  const recuperado = Date.now() - carrito.creado > 2 * HORA;
  Object.assign(carrito, { estado: "pagado", pagado: Date.now(), pagoId: pago.id, recuperado });
  await db.guardar("carritos", id, carrito);
  if (carrito.cupon) await require("./cupones").marcarUsado(carrito.cupon, id);

  const email = carrito.cliente.email;
  if (email) {
    const c = (await db.leer("clientes", email)) || { email, creado: Date.now(), compras: 0, gastado: 0 };
    c.compras = (c.compras || 0) + 1;
    c.gastado = (c.gastado || 0) + (Number(pago.transaction_amount) || carrito.total || 0);
    c.ultimaCompra = Date.now();
    await db.guardar("clientes", email, c);
    const activo = await db.redis("HGET", "carrito-activo", email);
    if (activo === id) await db.redis("HDEL", "carrito-activo", email);
  }
}

module.exports = { registrarInicioDeCompra, detenerRecordatorios, marcarPagado, limpiarEmail, RECORDATORIOS };
