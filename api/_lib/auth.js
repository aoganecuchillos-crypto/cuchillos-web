// Inicio de sesión del panel. La clave se guarda en Vercel como ADMIN_PASSWORD (nunca en el código).

const crypto = require("crypto");

const COOKIE = "aogane_panel";

function secreto() {
  return process.env.LINK_SECRET || process.env.ADMIN_PASSWORD || "";
}

function firmar(texto) {
  return crypto.createHmac("sha256", secreto()).update(String(texto)).digest("hex").slice(0, 32);
}

function igual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function cookies(req) {
  const out = {};
  String(req.headers.cookie || "").split(";").forEach((par) => {
    const i = par.indexOf("=");
    if (i > 0) out[par.slice(0, i).trim()] = decodeURIComponent(par.slice(i + 1).trim());
  });
  return out;
}

function tokenSesion() {
  return crypto.createHmac("sha256", process.env.ADMIN_PASSWORD).update("aogane-panel-v1").digest("hex");
}

function esAdmin(req) {
  if (!process.env.ADMIN_PASSWORD) return false;
  const c = cookies(req)[COOKIE];
  return Boolean(c) && igual(c, tokenSesion());
}

function claveCorrecta(clave) {
  return Boolean(process.env.ADMIN_PASSWORD) && igual(clave || "", process.env.ADMIN_PASSWORD);
}

function abrirSesion(res) {
  const treintaDias = 60 * 60 * 24 * 30;
  res.setHeader("Set-Cookie",
    `${COOKIE}=${tokenSesion()}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${treintaDias}`);
}

function cerrarSesion(res) {
  res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`);
}

module.exports = { esAdmin, claveCorrecta, abrirSesion, cerrarSesion, firmar, igual };
