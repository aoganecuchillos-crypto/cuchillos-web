(function () {
  "use strict";

  var $ = function (s) { return document.querySelector(s); };
  var clp = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
  var money = function (n) { return clp.format(n); };

  function waLink(text) {
    return "https://wa.me/" + SITE.whatsapp + (text ? "?text=" + encodeURIComponent(text) : "");
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // ---------- Siluetas de cuchillos (se usan mientras no haya foto) ----------
  var BLADES = {
    gyuto:       "M112 24 L262 24 Q290 25 298 32 Q246 58 112 60 Z",
    nakiri:      "M112 18 L284 18 Q292 18 292 26 L292 58 Q292 62 286 62 L112 62 Z",
    yanagiba:    "M112 30 L270 30 Q294 31 299 35 Q258 46 112 47 Z",
    deba:        "M112 20 L230 25 Q272 30 296 40 Q230 63 112 64 Z",
    cleaver:     "M112 12 L292 12 L292 66 L112 66 Z",
    kiricleaver: "M112 14 L256 14 L294 34 L294 66 L112 66 Z"
  };
  var EDGES = {
    gyuto:       "M112 56 Q240 54 296 33",
    nakiri:      "M112 58 L290 58",
    yanagiba:    "M112 44 Q250 43 298 35",
    deba:        "M112 60 Q230 59 294 41",
    cleaver:     "M112 62 L292 62",
    kiricleaver: "M112 62 L294 62"
  };

  function knifeSvg(forma, i) {
    var gid = "steel" + i;
    var hole = forma === "cleaver" ? '<circle cx="272" cy="24" r="5" fill="#efe8db"/>' : "";
    return (
      '<svg viewBox="0 0 310 80" role="img" aria-label="Silueta de cuchillo ' + esc(forma) + '">' +
        '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#3b4250"/><stop offset=".35" stop-color="#5d6676"/>' +
          '<stop offset=".7" stop-color="#c9d0da"/><stop offset="1" stop-color="#eef1f5"/>' +
        "</linearGradient></defs>" +
        '<rect x="14" y="31" width="92" height="20" rx="7" class="k-handle"/>' +
        '<rect x="100" y="29" width="14" height="24" rx="2" class="k-ferrule"/>' +
        '<path d="' + BLADES[forma] + '" fill="url(#' + gid + ')"/>' +
        '<path d="' + EDGES[forma] + '" class="k-edge"/>' + hole +
      "</svg>"
    );
  }

  // ---------- Contenido dinámico ----------
  function renderAfilado() {
    $("#priceGrid").innerHTML = AFILADO.map(function (a) {
      return (
        '<article class="price-card">' +
          "<h3>" + esc(a.nombre) + "</h3>" +
          '<p class="ejemplos">' + esc(a.ejemplos) + "</p>" +
          '<div class="precio">' + money(a.precio) + " <small>por pieza</small></div>" +
        "</article>"
      );
    }).join("");
  }

  var filtro = "todos";

  function renderFilters() {
    var chips = [{ id: "todos", nombre: "Todos" }].concat(TIPOS.filter(function (t) {
      return PRODUCTS.some(function (p) { return p.tipo === t.id; });
    }));
    $("#filters").innerHTML = chips.map(function (t) {
      return '<button type="button" class="chip" data-filter="' + esc(t.id) + '" aria-pressed="' + (t.id === filtro) + '">' + esc(t.nombre) + "</button>";
    }).join("");
    var tipo = TIPOS.filter(function (t) { return t.id === filtro; })[0];
    $("#filterUso").textContent = tipo ? tipo.uso : "";
  }

  function renderProducts() {
    $("#productGrid").innerHTML = LINEAS.map(function (l) {
      var items = PRODUCTS.filter(function (p) {
        return p.linea === l.id && (filtro === "todos" || p.tipo === filtro);
      });
      if (!items.length) return "";
      return (
        '<div class="linea">' +
          '<header class="linea-head"><h3>' + esc(l.titulo) + "</h3><p>" + esc(l.texto) + "</p>" +
            (l.promo && ofertaActiva() ? '<p class="linea-promo">🎁 ' + esc(l.promo) + "</p>" : "") + "</header>" +
          '<div class="product-grid">' + items.map(productCard).join("") + "</div>" +
        "</div>"
      );
    }).join("");
  }

  function isAgotado(p) { return p.agotado || p.stock === 0; }

  function maxQty(p) { return typeof p.stock === "number" ? Math.min(p.stock, 10) : 10; }

  function stockHtml(p) {
    if (isAgotado(p) || typeof p.stock !== "number" || p.stock > 3) return "";
    return '<p class="stock">' + (p.stock === 1 ? "🔥 ¡Última unidad!" : "🔥 ¡Últimas unidades! Quedan " + p.stock) + "</p>";
  }

  function photos(p) {
    if (p.imagenes && p.imagenes.length) return p.imagenes;
    return p.imagen ? [p.imagen] : [];
  }

  function productImg(p, prefix) {
    var fotos = photos(p);
    return fotos.length
      ? '<img src="' + esc(fotos[0]) + '" alt="Cuchillo ' + esc(p.marca + " " + p.nombre) + '" loading="lazy">'
      : knifeSvg(p.forma, prefix + PRODUCTS.indexOf(p));
  }

  function detailGallery(p) {
    var fotos = photos(p);
    if (fotos.length < 2) return '<div class="detail-img">' + productImg(p, "d") + "</div>";
    return (
      '<div class="detail-img">' +
        '<img id="detailMain" src="' + esc(fotos[0]) + '" alt="Cuchillo ' + esc(p.marca + " " + p.nombre) + ', foto 1">' +
        '<div class="thumbs">' + fotos.map(function (f, i) {
          return '<button type="button" class="thumb" data-photo="' + esc(f) + '" aria-label="Ver foto ' + (i + 1) + '"' +
            (i === 0 ? ' aria-current="true"' : "") + '><img src="' + esc(f) + '" alt="" loading="lazy"></button>';
        }).join("") + "</div>" +
      "</div>"
    );
  }

  function consultLink(p) {
    return waLink("Hola Aogane, quiero consultar por el cuchillo " + p.marca + " " + p.nombre + ".");
  }

  function priceHtml(p) {
    if (isAgotado(p)) return '<span class="product-price consultar">Agotado</span>';
    return find(p.id)
      ? '<span class="precios">' +
          (precioActual(p) < p.precio ? '<span class="precio-antes">' + money(p.precio) + "</span>" : "") +
          '<span class="product-price">' + money(precioActual(p)) + "</span>" +
        "</span>"
      : '<span class="product-price consultar">Consultar precio</span>';
  }

  function buyBtn(p) {
    if (isAgotado(p)) {
      return '<a class="btn btn-ghost" target="_blank" rel="noopener" href="' + consultLink(p) + '">Avísame</a>';
    }
    return find(p.id)
      ? '<button class="btn btn-blue" data-add="' + esc(p.id) + '">Agregar</button>'
      : '<a class="btn btn-ghost" target="_blank" rel="noopener" href="' + consultLink(p) + '">Consultar</a>';
  }

  function productCard(p) {
    var badge = isAgotado(p) ? "Agotado" : (precioActual(p) < p.precio ? OFERTA.etiqueta : p.etiqueta);
    return (
      '<article class="product' + (isAgotado(p) ? " is-agotado" : "") + '">' +
        '<button type="button" class="product-img" data-detail="' + esc(p.id) + '" aria-label="Ver detalle de ' + esc(p.marca + " " + p.nombre) + '">' +
          productImg(p, "c") +
          (badge ? '<span class="badge">' + esc(badge) + "</span>" : "") +
        "</button>" +
        '<div class="product-body">' +
          '<span class="product-brand">' + esc(p.marca) + "</span>" +
          '<h3><button type="button" class="link-btn" data-detail="' + esc(p.id) + '">' + esc(p.nombre) + "</button></h3>" +
          "<p>" + esc(p.descripcion) + "</p>" +
          '<p class="acero">' + esc(p.acero || "") + "</p>" +
          (p.medidas ? '<p class="medidas">' + esc(p.medidas) + "</p>" : "") +
          stockHtml(p) +
          '<div class="product-foot">' + priceHtml(p) + buyBtn(p) + "</div>" +
        "</div>" +
      "</article>"
    );
  }

  // ---------- Ficha ampliada ----------
  var dialog = $("#productDialog");

  function openDetail(id) {
    var p = PRODUCTS.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    var tipo = TIPOS.filter(function (t) { return t.id === p.tipo; })[0];
    var linea = LINEAS.filter(function (l) { return l.id === p.linea; })[0];
    $("#dialogBody").innerHTML =
      detailGallery(p) +
      '<div class="detail-info">' +
        '<span class="product-brand">' + esc(p.marca) + (p.serie ? ' · ' + esc(p.serie) : "") + "</span>" +
        "<h2>" + esc(p.nombre) + "</h2>" +
        '<p class="detail-acero">' + esc(p.acero || "") + "</p>" +
        (p.medidas ? '<p class="detail-medidas">' + esc(p.medidas) + "</p>" : "") +
        "<p>" + esc(p.descripcion) + "</p>" +
        (tipo ? '<p class="detail-uso"><strong>Uso:</strong> ' + esc(tipo.uso) + "</p>" : "") +
        (p.incluye ? '<p class="detail-uso"><strong>Incluye:</strong> ' + esc(p.incluye) + "</p>" : "") +
        (linea && linea.promo && ofertaActiva() ? '<p class="linea-promo">🎁 ' + esc(linea.promo) + "</p>" : "") +
        (linea && linea.detalle ? '<p class="detail-steel">' + esc(linea.detalle) + "</p>" : "") +
        '<div class="detail-price">' + priceHtml(p) + "</div>" +
        stockHtml(p) +
        '<div class="detail-actions">' + buyBtn(p) +
          '<a class="btn btn-ghost" target="_blank" rel="noopener" href="' +
            waLink("Hola Aogane, me gustaría ver más fotos del " + p.marca + " " + p.nombre + ".") + '">Pedir más fotos</a>' +
        "</div>" +
        '<p class="detail-note">Retiro en Metro Grecia o envío a regiones por pagar.</p>' +
      "</div>";
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute("open", "");
  }

  function closeDetail() {
    if (dialog.close) dialog.close(); else dialog.removeAttribute("open");
  }

  function renderGallery() {
    var g = $("#gallery");
    var fotos = typeof GALERIA !== "undefined" ? GALERIA : [];
    if (!fotos.length) {
      g.classList.add("empty");
      g.innerHTML = '<p class="quote"><span>研</span>Un buen filo se nota en el servicio.</p>';
      return;
    }
    g.innerHTML = fotos.map(function (f) {
      return '<img src="' + esc(f.src) + '" alt="' + esc(f.alt || "Trabajo de Aogane") + '" loading="lazy">';
    }).join("");
  }

  function renderContact() {
    var items = [
      { ico: "☎", t: "WhatsApp", d: '<a href="' + waLink() + '" target="_blank" rel="noopener">' + esc(SITE.telefonoVisible) + "</a>" },
      { ico: "⌂", t: "Taller", d: esc(SITE.taller) },
      { ico: "⇄", t: "Retiro y entrega", d: "Coordinamos en " + esc(SITE.puntoEntrega) },
      { ico: "✈", t: "Regiones", d: "Envíos por pagar, de cargo del cliente (ida y vuelta para afilado)" }
    ];
    if (SITE.instagram) items.push({ ico: "◎", t: "Instagram", d: '<a href="https://instagram.com/' + esc(SITE.instagram) + '" target="_blank" rel="noopener">@' + esc(SITE.instagram) + "</a>" });
    if (SITE.correo) items.push({ ico: "✉", t: "Correo", d: '<a href="mailto:' + esc(SITE.correo) + '">' + esc(SITE.correo) + "</a>" });
    $("#contactList").innerHTML = items.map(function (i) {
      return '<li><span class="ico" aria-hidden="true">' + i.ico + "</span><div><strong>" + i.t + "</strong><span>" + i.d + "</span></div></li>";
    }).join("");

    var cotizar = waLink("Hola Aogane, quiero cotizar un afilado. Te envío fotos de mis cuchillos.");
    $("#heroInstagram").href = SITE.instagram ? "https://ig.me/m/" + SITE.instagram : cotizar;
    $("#contactWhatsapp").href = cotizar;
    $("#waFloat").href = waLink("Hola Aogane, tengo una consulta.");
    $("#year").textContent = "© " + new Date().getFullYear();
  }

  // ---------- Carrito ----------
  var KEY = "aogane-cart";
  var cart = load();

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY)) || {};
      // descarta productos que ya no existen o no tienen precio
      Object.keys(raw).forEach(function (id) {
        var p = find(id);
        if (!p) delete raw[id]; else raw[id] = Math.min(raw[id], maxQty(p));
      });
      return raw;
    } catch (e) { return {}; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} }
  function find(id) {
    for (var i = 0; i < PRODUCTS.length; i++) {
      var p = PRODUCTS[i];
      if (p.id === id && typeof p.precio === "number" && p.precio > 0 && !isAgotado(p)) return p;
    }
    return null;
  }
  function lines() {
    return Object.keys(cart).map(function (id) { return { p: find(id), qty: cart[id] }; })
      .filter(function (l) { return l.p && l.qty > 0; });
  }
  function subtotal() { return lines().reduce(function (s, l) { return s + precioActual(l.p) * l.qty; }, 0); }
  // Cupón aplicado en el carrito: { codigo, porcentaje }. El descuento real lo calcula el servidor.
  var cupon = null;
  function descuento() {
    if (!cupon) return 0;
    return lines().reduce(function (s, l) {
      var p = precioActual(l.p);
      return s + (p - Math.round(p * (100 - cupon.porcentaje) / 1000) * 10) * l.qty;
    }, 0);
  }
  function total() { return subtotal() - descuento(); }

  function renderCart() {
    var ls = lines();
    var count = ls.reduce(function (s, l) { return s + l.qty; }, 0);
    $("#cartCount").hidden = count === 0;
    $("#cartCount").textContent = count;
    $("#cartEmpty").hidden = ls.length > 0;
    $("#checkoutForm").hidden = ls.length === 0;
    $("#cartItems").innerHTML = ls.map(function (l) {
      return (
        '<li class="cart-item">' +
          '<span class="name">' + esc(l.p.marca + " " + l.p.nombre) + "</span>" +
          "<strong>" + money(precioActual(l.p) * l.qty) + "</strong>" +
          '<span class="sub">' + money(precioActual(l.p)) + " c/u</span>" +
          '<span class="qty">' +
            '<button type="button" data-dec="' + esc(l.p.id) + '" aria-label="Quitar uno">−</button>' +
            "<span>" + l.qty + "</span>" +
            '<button type="button" data-inc="' + esc(l.p.id) + '" aria-label="Agregar uno"' +
              (l.qty >= maxQty(l.p) ? ' disabled title="No hay más stock"' : "") + ">+</button>" +
          "</span>" +
        "</li>"
      );
    }).join("");
    $("#cartDesc").hidden = !cupon || !ls.length;
    if (cupon) {
      $("#cartDescLabel").textContent = "(" + cupon.porcentaje + "% · " + cupon.codigo + ")";
      $("#cartDescMonto").textContent = "−" + money(descuento());
    }
    $("#cartTotal").textContent = money(total());
  }

  function setQty(id, q) {
    var p = find(id);
    if (q <= 0 || !p) delete cart[id]; else cart[id] = Math.min(q, maxQty(p));
    save(); renderCart();
  }

  function openCart() {
    $("#drawer").classList.add("open");
    $("#drawer").setAttribute("aria-hidden", "false");
    $("#backdrop").hidden = false;
  }
  function closeCart() {
    $("#drawer").classList.remove("open");
    $("#drawer").setAttribute("aria-hidden", "true");
    $("#backdrop").hidden = true;
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-add],[data-inc],[data-dec],[data-detail],[data-filter],[data-photo]");
    if (!t) return;
    if (t.dataset.photo) {
      $("#detailMain").src = t.dataset.photo;
      document.querySelectorAll(".thumb").forEach(function (b) { b.removeAttribute("aria-current"); });
      t.setAttribute("aria-current", "true");
      return;
    }
    if (t.dataset.filter) { filtro = t.dataset.filter; renderFilters(); renderProducts(); return; }
    if (t.dataset.detail) { openDetail(t.dataset.detail); return; }
    if (t.dataset.add) { closeDetail(); setQty(t.dataset.add, (cart[t.dataset.add] || 0) + 1); openCart(); }
    if (t.dataset.inc) setQty(t.dataset.inc, (cart[t.dataset.inc] || 0) + 1);
    if (t.dataset.dec) setQty(t.dataset.dec, (cart[t.dataset.dec] || 0) - 1);
  });
  $("#cartOpen").addEventListener("click", openCart);
  $("#cartClose").addEventListener("click", closeCart);
  $("#backdrop").addEventListener("click", closeCart);
  $("#dialogClose").addEventListener("click", closeDetail);
  dialog.addEventListener("click", function (e) { if (e.target === dialog) closeDetail(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeCart(); });

  var form = $("#checkoutForm");
  function updateEntrega() {
    var regiones = form.entrega.value === "regiones";
    form.querySelector(".only-regiones").hidden = !regiones;
    form.direccion.required = regiones;
  }
  form.addEventListener("change", updateEntrega);

  // Recuerda los datos del cliente en su navegador para que no los vuelva a escribir
  var DATOS = KEY + "-cliente";
  try {
    var guardado = JSON.parse(localStorage.getItem(DATOS)) || {};
    ["nombre", "email", "telefono", "direccion"].forEach(function (k) { if (guardado[k]) form[k].value = guardado[k]; });
    if (guardado.entrega) form.entrega.value = guardado.entrega;
  } catch (e) {}
  updateEntrega();
  function rememberCliente(data) {
    try {
      localStorage.setItem(DATOS, JSON.stringify({
        nombre: data.nombre, email: data.email, telefono: data.telefono, direccion: data.direccion, entrega: data.entrega
      }));
    } catch (e) {}
  }

  function whatsappOrder(data, pagado) {
    var txt = (pagado ? "Hola Aogane, acabo de pagar este pedido con Mercado Pago:\n" : "Hola Aogane, quiero hacer este pedido:\n") +
      lines().map(function (l) { return "• " + l.qty + " × " + l.p.marca + " " + l.p.nombre + " (" + money(precioActual(l.p) * l.qty) + ")"; }).join("\n") +
      "\nTotal: " + money(total()) +
      "\nEntrega: " + (data.entrega === "regiones" ? "Envío a regiones (por pagar) – " + data.direccion : "Retiro en Metro Grecia") +
      "\nNombre: " + data.nombre + "\nTeléfono: " + data.telefono;
    return waLink(txt);
  }

  // Si Mercado Pago aún no está conectado, el carrito envía el pedido por WhatsApp
  var pagoOnline = false;

  function setCheckoutMode(online) {
    pagoOnline = online;
    $("#payBtn").textContent = online ? "Pagar con Mercado Pago" : "Enviar pedido por WhatsApp";
    $("#payNote").textContent = online
      ? "Pago seguro con tarjeta de crédito o débito a través de Mercado Pago."
      : "Te respondemos por WhatsApp para confirmar stock, entrega y forma de pago.";
  }

  setCheckoutMode(false);
  fetch("/api/checkout")
    .then(function (r) { return r.ok ? r.json() : { online: false }; })
    .then(function (j) { setCheckoutMode(Boolean(j.online)); })
    .catch(function () {});

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var data = {
      entrega: form.entrega.value,
      nombre: form.nombre.value.trim(),
      email: form.email.value.trim(),
      telefono: form.telefono.value.trim(),
      direccion: form.direccion.value.trim()
    };
    rememberCliente(data);
    var btn = $("#payBtn"), msg = $("#formMsg");
    if (!pagoOnline) {
      window.open(whatsappOrder(data), "_blank", "noopener");
      msg.textContent = "¡Listo! Se abrió WhatsApp con tu pedido. Solo falta enviarlo.";
      return;
    }
    btn.disabled = true;
    msg.textContent = "Conectando con Mercado Pago…";

    fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: lines().map(function (l) { return { id: l.p.id, qty: l.qty }; }),
        cliente: data,
        cupon: cupon ? cupon.codigo : undefined
      })
    })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw j; return j; }); })
      .then(function (j) {
        // Se guarda el detalle para avisar por WhatsApp al volver de Mercado Pago
        try { localStorage.setItem(KEY + "-pedido", whatsappOrder(data, true)); } catch (e) {}
        window.location.href = j.url;
      })
      .catch(function (err) {
        btn.disabled = false;
        // Problema con el cupón: se avisa y se puede pagar sin él
        if (err && err.cupon) {
          quitarCupon();
          cuponMsg(err.error + ". Puedes pagar sin cupón.", "bad");
          msg.textContent = "";
          return;
        }
        // Si el pago online aún no está configurado, el pedido se envía por WhatsApp
        msg.innerHTML = 'El pago online no está disponible en este momento. <a href="' +
          whatsappOrder(data) + '" target="_blank" rel="noopener">Envía tu pedido por WhatsApp</a> y te ayudamos a pagar.';
      });
  });

  // ---------- Cupón de descuento ----------
  var CUPON_KEY = KEY + "-cupon";
  function cuponMsg(t, tipo) { var m = $("#cuponMsg"); m.textContent = t || ""; m.className = "cupon-msg" + (tipo ? " " + tipo : ""); }
  function quitarCupon() { cupon = null; try { localStorage.removeItem(CUPON_KEY); } catch (e) {} renderCart(); }
  function aplicarCupon(codigo, silencioso) {
    codigo = String(codigo || "").trim().toUpperCase();
    if (!codigo) { quitarCupon(); cuponMsg(""); return; }
    $("#cuponInput").value = codigo;
    if (!silencioso) cuponMsg("Revisando…");
    fetch("/api/cupon?codigo=" + encodeURIComponent(codigo))
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) { quitarCupon(); if (!silencioso) cuponMsg(j.error || "Cupón no válido", "bad"); return; }
        cupon = { codigo: j.codigo, porcentaje: j.porcentaje };
        try { localStorage.setItem(CUPON_KEY, j.codigo); } catch (e) {}
        cuponMsg("✓ " + j.porcentaje + "% de descuento aplicado", "ok");
        renderCart();
      })
      .catch(function () { if (!silencioso) cuponMsg("No pudimos revisar el cupón. Intenta de nuevo.", "bad"); });
  }
  $("#cuponBtn").addEventListener("click", function () { aplicarCupon($("#cuponInput").value); });
  $("#cuponInput").addEventListener("keydown", function (e) {
    if (e.key === "Enter") { e.preventDefault(); aplicarCupon(this.value); }
  });
  // Cupón que llega desde el correo (?cupon=) o que ya se había guardado
  var cuponUrl = new URLSearchParams(location.search).get("cupon");
  var cuponGuardado = null;
  try { cuponGuardado = localStorage.getItem(CUPON_KEY); } catch (e) {}
  if (cuponUrl) {
    try { localStorage.setItem(KEY + "-promo-visto", "1"); } catch (e) {}
    history.replaceState(null, "", location.pathname + "#tienda");
  }
  if (cuponUrl || cuponGuardado) aplicarCupon(cuponUrl || cuponGuardado, !cuponUrl);

  // ---------- Ventana "Activa tu 10%" (1,5 segundos después de entrar, una sola vez) ----------
  var promo = $("#promo");
  function cerrarPromo() {
    try { localStorage.setItem(KEY + "-promo-visto", "1"); } catch (e) {}
    if (promo.open) promo.close();
  }
  (function () {
    var visto = false;
    try { visto = Boolean(localStorage.getItem(KEY + "-promo-visto")); } catch (e) {}
    var qs = new URLSearchParams(location.search);
    // El campo del carrito y la ventana solo aparecen si el cupón está activo (api/_lib/cupones.js)
    var estado = fetch("/api/cupon?a=estado")
      .then(function (r) { return r.ok ? r.json() : { activo: false }; })
      .catch(function () { return { activo: false }; })
      .then(function (j) { $("#cuponBox").hidden = !j.activo; return j; });
    if (visto || cuponGuardado || qs.get("carrito") || qs.get("pago") || typeof promo.showModal !== "function") return;
    estado.then(function (j) {
        if (!j.activo) return;
        setTimeout(function () {
          if (document.querySelector(".drawer.open") || dialog.open) return;
          promo.showModal();
        }, 1500);
      })
      .catch(function () {});
  })();
  $("#promoClose").addEventListener("click", cerrarPromo);
  $("#promoSkip").addEventListener("click", cerrarPromo);
  promo.addEventListener("cancel", function () { try { localStorage.setItem(KEY + "-promo-visto", "1"); } catch (e) {} });
  promo.addEventListener("click", function (e) { if (e.target === promo) cerrarPromo(); });
  $("#promoForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, m = $("#promoMsg"), b = f.querySelector("button");
    var email = f.email.value.trim();
    b.disabled = true; m.className = "promo-msg"; m.textContent = "Activando…";
    fetch("/api/cupon", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw j; return j; }); })
      .then(function (j) {
        try { localStorage.setItem(KEY + "-promo-visto", "1"); } catch (e) {}
        if (!form.email.value) form.email.value = email;
        f.hidden = true; $("#promoSkip").hidden = true;
        m.className = "promo-msg ok";
        if (j.enviado) {
          m.innerHTML = "¡Listo! 🎉 Te enviamos tu cupón a <strong>" + esc(email) + "</strong>.<br>Revisa tu correo (y la carpeta de spam).";
        } else {
          m.innerHTML = "¡Listo! 🎉 Este es tu cupón:<br><span class=\"promo-code\">" + esc(j.codigo) + "</span><br>Ya quedó aplicado en tu carrito.";
          aplicarCupon(j.codigo, true);
        }
        var ver = document.createElement("a");
        ver.className = "btn btn-primary btn-block"; ver.href = "#tienda"; ver.textContent = "Ver cuchillos";
        ver.addEventListener("click", function () { promo.close(); });
        m.after(ver);
      })
      .catch(function (err) { b.disabled = false; m.textContent = (err && err.error) || "No pudimos activar tu cupón. Intenta de nuevo."; });
  });

  // Retomar un carrito desde el correo de recordatorio (?carrito=...)
  var carritoGuardado = new URLSearchParams(location.search).get("carrito");
  if (carritoGuardado) {
    history.replaceState(null, "", location.pathname + "#tienda");
    fetch("/api/carrito?id=" + encodeURIComponent(carritoGuardado))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j) return;
        if (j.estado === "pagado") { alert("¡Esta compra ya está pagada! Gracias por confiar en Aogane."); return; }
        var nuevo = {};
        j.items.forEach(function (i) {
          var p = find(i.id);
          if (p) nuevo[i.id] = Math.min(i.qty, maxQty(p));
        });
        if (!Object.keys(nuevo).length) {
          alert("Los productos de tu carrito ya no están disponibles. Revisa la tienda o escríbenos por WhatsApp.");
          return;
        }
        cart = nuevo; save(); renderCart(); openCart();
      })
      .catch(function () {});
  }

  // Mensaje al volver desde Mercado Pago
  var estado = new URLSearchParams(location.search).get("pago");
  if (estado) {
    var textos = {
      ok: "¡Gracias! Recibimos tu pago.\n\n¿Nos envías el detalle por WhatsApp para coordinar la entrega?",
      pendiente: "Tu pago quedó pendiente. Apenas se confirme coordinamos la entrega.\n\n¿Nos envías el detalle por WhatsApp?",
      error: "El pago no se completó. Puedes intentarlo de nuevo o escribirnos por WhatsApp."
    };
    var pedido = null;
    try { pedido = localStorage.getItem(KEY + "-pedido"); } catch (e) {}
    if (estado === "ok") { cart = {}; save(); }
    if ((estado === "ok" || estado === "pendiente") && pedido) {
      try { localStorage.removeItem(KEY + "-pedido"); } catch (e) {}
      if (confirm(textos[estado])) location.href = pedido;
    } else {
      alert(textos[estado] || textos.error);
    }
    history.replaceState(null, "", location.pathname + "#tienda");
  }

  // ---------- Menú móvil ----------
  $("#menuBtn").addEventListener("click", function () {
    var open = $("#nav").classList.toggle("open");
    this.setAttribute("aria-expanded", open);
  });
  $("#nav").addEventListener("click", function (e) {
    if (e.target.tagName === "A") { $("#nav").classList.remove("open"); $("#menuBtn").setAttribute("aria-expanded", "false"); }
  });

  // La decoración de Navidad se quita sola el 26-12
  if (Date.now() >= Date.parse("2026-12-26T00:00:00-03:00")) {
    document.documentElement.classList.add("sin-navidad");
    $(".brand-logo").src = "img/logo.png";
  }
  // Oculta los avisos de la oferta cuando ya terminó
  if (!ofertaActiva()) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-oferta]"), function (el) { el.remove(); });
  }
  // ---------- Vitrina de la portada ----------
  function renderHero() {
    var ids = ["dv-cleaver", "dv-gyuto", "xz-f3-sakimaru", "dv-yanagiba", "xz-pm8b-bunka", "dv-deba"];
    var elegidos = ids.map(find).filter(Boolean).slice(0, 3);
    if (elegidos.length < 3) {
      PRODUCTS.forEach(function (p) { if (elegidos.length < 3 && find(p.id) && elegidos.indexOf(p) < 0) elegidos.push(p); });
    }
    $("#heroVitrina").innerHTML = elegidos.map(function (p, i) {
      var oferta = precioActual(p) < p.precio;
      var quedan = typeof p.stock === "number" && p.stock <= 2 ? (p.stock === 1 ? "Última unidad" : "Quedan " + p.stock) : "";
      return '<button type="button" class="vitrina-card v' + i + '" data-detail="' + esc(p.id) + '">' +
        '<img src="' + esc((p.imagenes || [])[0] || "") + '" alt="Cuchillo ' + esc(p.marca + " " + p.nombre) + '"' + (i ? ' loading="lazy"' : "") + ">" +
        (quedan ? '<span class="vitrina-stock">🔥 ' + quedan + "</span>" : "") +
        '<span class="vitrina-info"><span class="vitrina-nombre">' + esc(p.marca + " " + p.nombre) + "</span>" +
        '<span class="vitrina-precio">' + (oferta ? "<s>" + money(p.precio) + "</s> " : "") + money(precioActual(p)) + "</span></span>" +
        "</button>";
    }).join("");
  }
  renderHero();
  renderAfilado();
  renderFilters();
  renderProducts();
  renderGallery();
  renderContact();
  renderCart();
})();
