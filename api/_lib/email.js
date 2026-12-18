// Envío de correos con Resend. La clave va en Vercel como RESEND_API_KEY (nunca en el código).

const SITIO = "https://www.aogane.cl";
const REMITENTE = process.env.EMAIL_FROM || "Aogane <hola@aogane.cl>";

function resendListo() {
  return Boolean(process.env.RESEND_API_KEY);
}

async function resend(ruta, cuerpo, extraHeaders) {
  const r = await fetch(`https://api.resend.com${ruta}`, {
    method: "POST",
    headers: Object.assign({
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json"
    }, extraHeaders || {}),
    body: cuerpo ? JSON.stringify(cuerpo) : undefined
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Resend: ${j.message || r.status}`);
  return j;
}

function base(correo) {
  const m = { from: REMITENTE, to: [correo.to], subject: correo.subject, html: correo.html, text: correo.text };
  if (process.env.EMAIL_REPLY_TO) m.reply_to = process.env.EMAIL_REPLY_TO;
  if (correo.scheduledAt) m.scheduled_at = correo.scheduledAt;
  if (correo.headers) m.headers = correo.headers;
  return m;
}

// Envía (o programa) un correo y devuelve su id
async function enviar(correo) {
  const j = await resend("/emails", base(correo),
    correo.idempotencyKey ? { "Idempotency-Key": correo.idempotencyKey } : null);
  return j.id;
}

// Hasta 100 correos en una sola llamada
async function enviarLote(correos) {
  const j = await resend("/emails/batch", correos.map(base));
  return (j.data || []).map((x) => x.id);
}

async function cancelar(id) {
  try { await resend(`/emails/${id}/cancel`); return true; } catch (e) { return false; }
}

// ---------- Plantilla común ----------
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function plantilla({ titulo, cuerpoHtml, boton, pie }) {
  return `<!doctype html><html><body style="margin:0;background:#f4efe6;font-family:Arial,Helvetica,sans-serif;color:#1b2440">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4efe6;padding:24px 0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fffdf8;border-radius:14px;overflow:hidden">
<tr><td style="background:#192340;padding:20px;text-align:center">
<img src="${SITIO}/img/logo.png" width="72" height="72" alt="Aogane" style="border-radius:50%;background:#fff">
<div style="color:#fff;font-family:Georgia,serif;font-size:22px;letter-spacing:.2em;margin-top:8px">AOGANE</div></td></tr>
<tr><td style="padding:28px 28px 8px"><h1 style="font-family:Georgia,serif;font-size:24px;margin:0 0 14px;color:#192340">${titulo}</h1>
${cuerpoHtml}</td></tr>
${boton ? `<tr><td align="center" style="padding:8px 28px 28px"><a href="${boton.url}" style="display:inline-block;background:#e2531b;color:#fff;text-decoration:none;font-weight:bold;padding:14px 26px;border-radius:999px">${esc(boton.texto)}</a></td></tr>` : ""}
<tr><td style="padding:16px 28px 24px;border-top:1px solid #eee;font-size:12px;color:#7a8094;line-height:1.5">
Aogane · Afilado artesanal y cuchillos · Peñalolén, Santiago<br>
<a href="${SITIO}" style="color:#7a8094">aogane.cl</a> · Instagram @aogane.cuchillos · WhatsApp +56 9 7847 3454
${pie ? `<br><br>${pie}` : ""}</td></tr>
</table></td></tr></table></body></html>`;
}

module.exports = { SITIO, resendListo, enviar, enviarLote, cancelar, plantilla, esc };
