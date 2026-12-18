// Servidor del panel de Aogane (aogane.cl/panel). Todo requiere iniciar sesión,
// salvo "estado", que solo dice si el panel ya tiene clave configurada.

const crypto = require("crypto");
const db = require("./_lib/db");
const mail = require("./_lib/email");
const auth = require("./_lib/auth");
const { PRODUCTS, precioActual } = require("../products.js");

const DIA = 24 * 60 * 60 * 1000;
const ESTADOS_RESTAURANTE = ["nuevo", "contactado", "respondió", "cliente", "no contactar"];
const MAX_ENVIO = 50; // por envío (el plan gratis de Resend permite 100 correos al día)

function cuerpo(req) {
  return typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
}

// ---------- Ventas (directo desde Mercado Pago) ----------
async function ventasMercadoPago(dias) {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) return [];
  const url = "https://api.mercadopago.com/v1/payments/search?sort=date_created&criteria=desc" +
    `&range=date_created&begin_date=NOW-${dias}DAYS&end_date=NOW&limit=100`;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Mercado Pago respondió ${r.status}`);
  const j = await r.json();
  return (j.results || []).map((p) => {
    const m = p.metadata || {};
    const items = (p.additional_info && p.additional_info.items) || [];
    return {
      id: p.id,
      fecha: p.date_approved || p.date_created,
      estado: p.status,
      monto: p.transaction_amount,
      neto: p.transaction_details ? p.transaction_details.net_received_amount : null,
      cuotas: p.installments,
      medio: p.payment_method_id,
      nombre: m.nombre || (p.payer && p.payer.first_name) || "",
      email: m.email || (p.payer && p.payer.email) || "",
      telefono: m.telefono || "",
      entrega: m.entrega || "",
      productos: items.map((i) => `${i.quantity} × ${i.title}`).join(", ") || p.description || "",
      carrito: p.external_reference || null
    };
  });
}

// ---------- Resumen ----------
function inicioMesChile() {
  const ahora = new Date(Date.now() - 3 * 60 * 60 * 1000); // hora de Chile (verano)
  return Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), 1) + 3 * 60 * 60 * 1000;
}

async function resumen() {
  const [ventas, carritos, clientes, restaurantes] = await Promise.all([
    ventasMercadoPago(90).catch(() => null),
    db.dbListo() ? db.todos("carritos") : [],
    db.dbListo() ? db.todos("clientes") : [],
    db.dbListo() ? db.todos("restaurantes") : []
  ]);
  const mes = inicioMesChile();
  const aprobadas = (ventas || []).filter((v) => v.estado === "approved");
  const delMes = aprobadas.filter((v) => new Date(v.fecha).getTime() >= mes);
  const semana = aprobadas.filter((v) => new Date(v.fecha).getTime() >= Date.now() - 7 * DIA);
  const suma = (arr) => arr.reduce((s, v) => s + (Number(v.monto) || 0), 0);

  const conStock = PRODUCTS.filter((p) => typeof p.stock === "number");
  return {
    conexiones: {
      mercadoPago: Boolean(process.env.MP_ACCESS_TOKEN),
      baseDeDatos: db.dbListo(),
      correos: mail.resendListo()
    },
    ventas: ventas ? {
      mes: { cantidad: delMes.length, monto: suma(delMes) },
      semana: { cantidad: semana.length, monto: suma(semana) },
      noventaDias: { cantidad: aprobadas.length, monto: suma(aprobadas) },
      ticketPromedio: aprobadas.length ? Math.round(suma(aprobadas) / aprobadas.length) : 0,
      pendientes: (ventas || []).filter((v) => v.estado === "pending" || v.estado === "in_process").length
    } : null,
    carritos: {
      pendientes: carritos.filter((c) => c.estado === "pendiente").length,
      pagados: carritos.filter((c) => c.estado === "pagado").length,
      recuperados: carritos.filter((c) => c.recuperado).length,
      total: carritos.length
    },
    clientes: {
      total: clientes.length,
      nuevosMes: clientes.filter((c) => c.creado >= mes).length,
      compradores: clientes.filter((c) => c.compras > 0).length
    },
    restaurantes: {
      total: restaurantes.length,
      conCorreo: restaurantes.filter((r) => r.email).length,
      soloWhatsapp: restaurantes.filter((r) => !r.email && (r.whatsapp || r.telefono)).length,
      contactados: restaurantes.filter((r) => r.estado && r.estado !== "nuevo").length,
      clientes: restaurantes.filter((r) => r.estado === "cliente").length
    },
    stock: {
      unidades: conStock.reduce((s, p) => s + p.stock, 0),
      valor: conStock.reduce((s, p) => s + p.stock * (precioActual(p) || 0), 0),
      alertas: PRODUCTS
        .filter((p) => typeof p.stock === "number" && p.stock <= 1)
        .map((p) => ({ nombre: `${p.marca} ${p.nombre}`, stock: p.stock }))
    }
  };
}

// ---------- Restaurantes ----------
function idRestaurante(r) {
  const base = `${r.nombre || ""}-${r.comuna || ""}`.toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return base || crypto.randomUUID();
}

const CAMPOS = { nombre: 120, comuna: 60, tipo: 80, direccion: 200, email: 120, telefono: 40,
  whatsapp: 40, web: 200, instagram: 120, fuente: 200, notas: 1000 };

// Solo cambia los campos que vienen; el resto se mantiene como estaba
function limpiarRestaurante(r, previo) {
  const out = Object.assign({ creado: Date.now(), envios: 0, estado: "nuevo" }, previo || {});
  for (const [campo, largo] of Object.entries(CAMPOS)) {
    if (r[campo] === undefined) continue;
    out[campo] = String(r[campo] == null ? "" : r[campo]).trim().slice(0, largo);
  }
  out.nombre = out.nombre || "";
  if (out.email) {
    out.email = out.email.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(out.email)) out.email = "";
  }
  if (ESTADOS_RESTAURANTE.includes(r.estado)) out.estado = r.estado;
  out.id = (previo && previo.id) || String(r.id || "").slice(0, 120) || idRestaurante(out);
  return out;
}

function linkBajaRestaurante(email) {
  return `${mail.SITIO}/api/baja?r=${encodeURIComponent(email)}&t=${auth.firmar("r:" + email)}`;
}

function textoAHtml(texto) {
  return String(texto).split(/\n{2,}/).map((p) =>
    `<p style="font-size:15px;line-height:1.6">${mail.esc(p).replace(/\n/g, "<br>")}</p>`).join("");
}

// Hoja con los precios para restaurantes (img/propuesta-restaurantes.jpg), va debajo del texto.
const IMAGEN_PROPUESTA = `<p style="margin:18px 0 6px;text-align:center"><img src="${mail.SITIO}/img/propuesta-restaurantes.jpg" width="500" alt="Plan de mantención y afilado Aogane para restaurantes: cuchillos grandes $10.000, medianos $8.000, pequeños $6.000" style="max-width:100%;height:auto;border:0"></p>`;

async function enviarRestaurantes({ ids, asunto, mensaje }) {
  if (!mail.resendListo()) throw new Error("Los correos aún no están activados (falta RESEND_API_KEY).");
  if (!asunto || !mensaje) throw new Error("Falta el asunto o el mensaje.");
  const bajas = new Set((await db.redis("SMEMBERS", "bajas")) || []);
  const lista = await db.todos("restaurantes");
  const elegidos = lista.filter((r) => (ids || []).includes(r.id));
  const validos = elegidos.filter((r) => r.email && !bajas.has(r.email) && r.estado !== "no contactar")
    .slice(0, MAX_ENVIO);

  const personalizar = (s, r) => String(s).replace(/\{nombre\}/g, r.nombre || "");
  const correos = validos.map((r) => {
    const baja = linkBajaRestaurante(r.email);
    return {
      to: r.email,
      subject: personalizar(asunto, r).slice(0, 150),
      html: mail.plantilla({
        titulo: mail.esc(personalizar(asunto, r)),
        cuerpoHtml: textoAHtml(personalizar(mensaje, r)) + IMAGEN_PROPUESTA,
        boton: { texto: "Conoce Aogane", url: mail.SITIO + "/#afilado" },
        pie: `Recibes este correo porque tu restaurante publica este contacto. ` +
          `<a href="${baja}" style="color:#7a8094">No quiero recibir más correos</a>.`
      }),
      text: `${personalizar(mensaje, r)}\n\nAogane · aogane.cl\nNo quiero recibir más correos: ${baja}`,
      headers: { "List-Unsubscribe": `<${baja}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
    };
  });
  if (correos.length) await mail.enviarLote(correos);

  const ahora = Date.now();
  for (const r of validos) {
    r.envios = (r.envios || 0) + 1;
    r.ultimoEnvio = ahora;
    if (r.estado === "nuevo") r.estado = "contactado";
    await db.guardar("restaurantes", r.id, r);
  }
  return { enviados: validos.length, omitidos: elegidos.length - validos.length };
}

// ---------- Envío automático (campaña) ----------
// Cada día hábil, el cron de Vercel envía el mensaje guardado a los restaurantes "nuevos" con correo.
function hoyChile() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" }); // AAAA-MM-DD
}

async function porContactar() {
  const bajas = new Set((await db.redis("SMEMBERS", "bajas")) || []);
  return (await db.todos("restaurantes"))
    .filter((r) => r.email && r.estado === "nuevo" && !bajas.has(r.email))
    .sort((x, y) => (x.creado || 0) - (y.creado || 0));
}

async function leerCampana() {
  return Object.assign({ activa: false, porDia: 15, asunto: "", mensaje: "", ultimoDia: null, historial: [] },
    (await db.leer("config", "campana")) || {});
}

async function campanaAutomatica() {
  const cfg = await leerCampana();
  if (!cfg.activa) return { enviados: 0, motivo: "El envío automático está apagado." };
  if (!cfg.asunto || !cfg.mensaje) return { enviados: 0, motivo: "Falta guardar el asunto y el mensaje." };
  const hoy = hoyChile();
  if (cfg.ultimoDia === hoy) return { enviados: 0, motivo: "El lote de hoy ya se envió." };
  const lote = (await porContactar()).slice(0, Math.min(Math.max(Number(cfg.porDia) || 15, 1), MAX_ENVIO));
  if (!lote.length) return { enviados: 0, motivo: "No quedan restaurantes nuevos con correo." };
  const r = await enviarRestaurantes({ ids: lote.map((x) => x.id), asunto: cfg.asunto, mensaje: cfg.mensaje });
  cfg.ultimoDia = hoy;
  cfg.historial = [{ fecha: Date.now(), enviados: r.enviados }].concat(cfg.historial || []).slice(0, 30);
  await db.guardar("config", "campana", cfg);
  return r;
}

// ---------- Rutas ----------
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const a = String((req.query && req.query.a) || "");

  try {
    if (a === "estado") {
      return res.status(200).json({ claveConfigurada: Boolean(process.env.ADMIN_PASSWORD), sesion: auth.esAdmin(req) });
    }
    if (a === "login" && req.method === "POST") {
      if (!auth.claveCorrecta(cuerpo(req).clave)) {
        await new Promise((r) => setTimeout(r, 800)); // frena a quien intente adivinar
        return res.status(401).json({ error: "Clave incorrecta" });
      }
      auth.abrirSesion(res);
      return res.status(200).json({ ok: true });
    }
    if (a === "logout") {
      auth.cerrarSesion(res);
      return res.status(200).json({ ok: true });
    }

    if (!auth.esAdmin(req)) return res.status(401).json({ error: "Inicia sesión" });

    if (a === "resumen") return res.status(200).json(await resumen());
    if (a === "ventas") return res.status(200).json({ ventas: await ventasMercadoPago(Number(req.query.dias) || 90) });

    if (!db.dbListo()) return res.status(503).json({ error: "La base de datos aún no está conectada." });

    if (a === "clientes") {
      const c = await db.todos("clientes");
      return res.status(200).json({ clientes: c.sort((x, y) => (y.actualizado || y.creado) - (x.actualizado || x.creado)) });
    }
    if (a === "carritos") {
      const c = await db.todos("carritos");
      return res.status(200).json({ carritos: c.sort((x, y) => y.creado - x.creado) });
    }
    if (a === "restaurantes" && req.method === "GET") {
      const r = await db.todos("restaurantes");
      const bajas = (await db.redis("SMEMBERS", "bajas")) || [];
      return res.status(200).json({ restaurantes: r.sort((x, y) => x.nombre.localeCompare(y.nombre)), bajas });
    }
    if (a === "restaurante" && req.method === "POST") {
      const r = cuerpo(req).restaurante || {};
      const previo = r.id ? await db.leer("restaurantes", r.id) : null;
      const limpio = limpiarRestaurante(r, previo);
      if (!limpio.nombre) return res.status(400).json({ error: "Falta el nombre" });
      return res.status(200).json({ restaurante: await db.guardar("restaurantes", limpio.id, limpio) });
    }
    if (a === "importar" && req.method === "POST") {
      const filas = (cuerpo(req).restaurantes || []).slice(0, 1000);
      let nuevos = 0, actualizados = 0;
      for (const f of filas) {
        if (!f || !f.nombre) continue;
        const id = f.id || idRestaurante(f);
        const previo = await db.leer("restaurantes", id);
        const limpio = limpiarRestaurante(Object.assign({}, f, { id }), previo);
        await db.guardar("restaurantes", limpio.id, limpio);
        if (previo) actualizados++; else nuevos++;
      }
      return res.status(200).json({ nuevos, actualizados });
    }
    if (a === "borrar-restaurante" && req.method === "POST") {
      await db.borrar("restaurantes", String(cuerpo(req).id || ""));
      return res.status(200).json({ ok: true });
    }
    if (a === "campana" && req.method === "GET") {
      const pendientes = await porContactar();
      return res.status(200).json({ campana: await leerCampana(), pendientes: pendientes.length, correosListos: mail.resendListo() });
    }
    if (a === "campana" && req.method === "POST") {
      const b = cuerpo(req);
      const cfg = await leerCampana();
      cfg.activa = Boolean(b.activa);
      cfg.porDia = Math.min(Math.max(Math.floor(Number(b.porDia)) || 15, 1), MAX_ENVIO);
      if (typeof b.asunto === "string") cfg.asunto = b.asunto.trim().slice(0, 150);
      if (typeof b.mensaje === "string") cfg.mensaje = b.mensaje.trim().slice(0, 5000);
      if (cfg.activa && (!cfg.asunto || !cfg.mensaje)) return res.status(400).json({ error: "Escribe el asunto y el mensaje antes de activarlo." });
      await db.guardar("config", "campana", cfg);
      return res.status(200).json({ campana: cfg });
    }
    if (a === "campana-ahora" && req.method === "POST") {
      return res.status(200).json(await campanaAutomatica());
    }
    if (a === "enviar" && req.method === "POST") {
      return res.status(200).json(await enviarRestaurantes(cuerpo(req)));
    }
    return res.status(404).json({ error: "Ruta desconocida" });
  } catch (e) {
    console.error("Panel:", e.message);
    return res.status(500).json({ error: e.message });
  }
};

module.exports.campanaAutomatica = campanaAutomatica;
