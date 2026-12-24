(function () {
  "use strict";

  var $ = function (s, el) { return (el || document).querySelector(s); };
  var clp = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
  var money = function (n) { return clp.format(Number(n) || 0); };
  var fecha = function (t) {
    if (!t) return "—";
    return new Date(t).toLocaleString("es-CL", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  };
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // Número chileno → enlace de WhatsApp
  function waLink(numero, texto) {
    var d = String(numero || "").replace(/\D/g, "");
    if (!d) return "";
    if (d.length === 9 && d[0] === "9") d = "56" + d;
    if (d.length === 8) d = "569" + d;
    return "https://wa.me/" + d + (texto ? "?text=" + encodeURIComponent(texto) : "");
  }

  function api(a, opciones) {
    opciones = opciones || {};
    var init = { method: opciones.body ? "POST" : "GET", credentials: "same-origin", headers: {} };
    if (opciones.body) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(opciones.body); }
    return fetch("/api/admin?a=" + a + (opciones.query || ""), init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401 && a !== "login") { mostrarLogin(); throw new Error("Inicia sesión"); }
        if (!r.ok) throw new Error(j.error || "Error " + r.status);
        return j;
      });
    });
  }

  var view = $("#view");
  function cargando() { view.innerHTML = '<div class="empty">Cargando…</div>'; }
  function error(e) { view.innerHTML = '<div class="alert">⚠️ ' + esc(e.message) + "</div>"; }

  // ---------- Sesión ----------
  function mostrarLogin(info) {
    $("#app").hidden = true;
    $("#login").hidden = false;
    if (info) $("#loginInfo").textContent = info;
  }
  function mostrarApp() {
    $("#login").hidden = true;
    $("#app").hidden = false;
    irA(location.hash.slice(1) || "resumen");
  }

  $("#loginForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var msg = $("#loginMsg");
    msg.textContent = "";
    api("login", { body: { clave: e.target.clave.value } })
      .then(function () { e.target.reset(); mostrarApp(); })
      .catch(function (err) { msg.textContent = err.message; });
  });
  function salir() { api("logout").then(function () { mostrarLogin(); }); }
  $("#logoutBtn").addEventListener("click", salir);
  $("#logoutBtnM").addEventListener("click", salir);

  // ---------- Navegación ----------
  var TITULOS = { resumen: "Resumen", ventas: "Ventas", clientes: "Clientes", carritos: "Carritos abandonados", restaurantes: "Restaurantes" };
  var actual = "resumen";
  function irA(tab) {
    if (!TITULOS[tab]) tab = "resumen";
    actual = tab;
    $("#titulo").textContent = TITULOS[tab];
    document.querySelectorAll("#nav a").forEach(function (a) {
      if (a.dataset.tab === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    ({ resumen: verResumen, ventas: verVentas, clientes: verClientes, carritos: verCarritos, restaurantes: verRestaurantes })[tab]();
  }
  window.addEventListener("hashchange", function () { if (!$("#app").hidden) irA(location.hash.slice(1)); });
  $("#refreshBtn").addEventListener("click", function () { irA(actual); });

  // ---------- Resumen ----------
  function card(label, big, sub, hl) {
    return '<div class="card' + (hl ? " hl" : "") + '"><div class="label">' + esc(label) + '</div><div class="big">' +
      esc(big) + '</div><div class="sub">' + esc(sub || "") + "</div></div>";
  }
  function conexion(nombre, ok) {
    return '<span class="tag ' + (ok ? "ok" : "warn") + '">' + (ok ? "✓ " : "⚠ ") + esc(nombre) + "</span>";
  }

  function verResumen() {
    cargando();
    api("resumen").then(function (r) {
      var h = '<div class="conexiones">' +
        conexion("Mercado Pago", r.conexiones.mercadoPago) +
        conexion("Base de datos", r.conexiones.baseDeDatos) +
        conexion("Correos (Resend)", r.conexiones.correos) + "</div>";
      if (!r.conexiones.baseDeDatos || !r.conexiones.correos) {
        h += '<div class="alert">Faltan conexiones por activar. Mientras tanto verás solo las ventas de Mercado Pago; ' +
          "los clientes, carritos y restaurantes aparecen cuando la base de datos esté conectada.</div>";
      }
      var v = r.ventas;
      h += '<h2 class="section-title">Ventas</h2><div class="cards">' +
        (v ? card("Este mes", money(v.mes.monto), v.mes.cantidad + " ventas", true) +
          card("Últimos 7 días", money(v.semana.monto), v.semana.cantidad + " ventas") +
          card("Ticket promedio", money(v.ticketPromedio), "últimos 90 días") +
          card("Pagos pendientes", v.pendientes, "por confirmar en Mercado Pago")
          : '<div class="alert">No se pudieron leer las ventas de Mercado Pago.</div>') + "</div>";
      h += '<h2 class="section-title">Clientes y carritos</h2><div class="cards">' +
        card("Clientes", r.clientes.total, r.clientes.nuevosMes + " nuevos este mes") +
        card("Compradores", r.clientes.compradores, "pagaron al menos una vez") +
        card("Carritos pendientes", r.carritos.pendientes, "con recordatorios en curso") +
        card("Carritos recuperados", r.carritos.recuperados, r.carritos.pagados + " carritos pagados") + "</div>";
      h += '<h2 class="section-title">Restaurantes</h2><div class="cards">' +
        card("En la base", r.restaurantes.total, r.restaurantes.conCorreo + " con correo") +
        card("Solo WhatsApp", r.restaurantes.soloWhatsapp, "para contactar tú mismo") +
        card("Contactados", r.restaurantes.contactados, "") +
        card("Ya son clientes", r.restaurantes.clientes, "") + "</div>";
      h += '<h2 class="section-title">Stock</h2><div class="cards">' +
        card("Unidades", r.stock.unidades, "cuchillos en stock") +
        card("Valor del stock", money(r.stock.valor), "a precio de venta actual") + "</div>";
      if (r.stock.alertas.length) {
        h += '<div class="alert">🔥 <strong>Stock bajo:</strong> ' + r.stock.alertas.map(function (a) {
          return esc(a.nombre) + (a.stock === 0 ? " (agotado)" : " (queda 1)");
        }).join(" · ") + "</div>";
      }
      view.innerHTML = h;
    }).catch(error);
  }

  // ---------- Ventas ----------
  var ESTADO_PAGO = {
    approved: ["Pagado", "ok"], pending: ["Pendiente", "warn"], in_process: ["En revisión", "warn"],
    rejected: ["Rechazado", "bad"], cancelled: ["Cancelado", "bad"], refunded: ["Devuelto", "bad"], charged_back: ["Contracargo", "bad"]
  };
  var ventasCache = [];
  function verVentas() {
    cargando();
    api("ventas").then(function (j) {
      ventasCache = j.ventas;
      view.innerHTML = '<div class="toolbar"><select id="fVenta"><option value="approved">Pagadas</option>' +
        '<option value="todas">Todas</option><option value="pendientes">Pendientes</option><option value="malas">Rechazadas</option></select>' +
        '<span class="muted" id="totVentas"></span></div><div class="list" id="lista"></div>';
      $("#fVenta").addEventListener("change", pintarVentas);
      pintarVentas();
    }).catch(error);
  }
  function pintarVentas() {
    var f = $("#fVenta").value;
    var arr = ventasCache.filter(function (v) {
      if (f === "todas") return true;
      if (f === "approved") return v.estado === "approved";
      if (f === "pendientes") return v.estado === "pending" || v.estado === "in_process";
      return ["rejected", "cancelled", "refunded", "charged_back"].indexOf(v.estado) >= 0;
    });
    var total = arr.reduce(function (s, v) { return s + (Number(v.monto) || 0); }, 0);
    $("#totVentas").textContent = arr.length + " ventas · " + money(total) + " (últimos 90 días)";
    $("#lista").innerHTML = arr.length ? arr.map(function (v) {
      var e = ESTADO_PAGO[v.estado] || [v.estado, ""];
      var wa = waLink(v.telefono, "Hola " + (v.nombre || "") + ", te escribo de Aogane por tu compra 🔪");
      return '<div class="row nocheck"><div><h3>' + esc(v.nombre || "Cliente") + ' <span class="tag ' + e[1] + '">' + esc(e[0]) + "</span></h3>" +
        '<div class="meta">' + esc(v.productos) + "<br>" + fecha(v.fecha) + " · " + esc(v.entrega || "—") +
        (v.cuotas > 1 ? " · " + v.cuotas + " cuotas" : "") + "<br>" + esc(v.email) + (v.telefono ? " · " + esc(v.telefono) : "") + "</div></div>" +
        '<div class="right"><span class="amount">' + money(v.monto) + "</span>" +
        (v.neto ? '<span class="muted" style="font-size:12px">Recibes ' + money(v.neto) + "</span>" : "") +
        '<div class="actions">' + (wa ? '<a class="btn btn-wa btn-small" target="_blank" rel="noopener" href="' + wa + '">WhatsApp</a>' : "") +
        (v.email ? '<a class="btn btn-ghost btn-small" href="mailto:' + esc(v.email) + '">Correo</a>' : "") + "</div></div></div>";
    }).join("") : '<div class="empty">No hay ventas en este filtro.</div>';
  }

  // ---------- Clientes ----------
  var clientesCache = [];
  function verClientes() {
    cargando();
    api("clientes").then(function (j) {
      clientesCache = j.clientes;
      view.innerHTML = '<div class="toolbar"><input type="search" id="qCli" placeholder="Buscar por nombre, correo o teléfono">' +
        '<button class="btn btn-ghost btn-small" id="csvCli">⬇ Descargar Excel (CSV)</button></div><div class="list" id="lista"></div>';
      $("#qCli").addEventListener("input", pintarClientes);
      $("#csvCli").addEventListener("click", function () {
        descargarCSV("clientes-aogane.csv", ["nombre", "email", "telefono", "compras", "gastado", "carritos", "creado"],
          clientesCache.map(function (c) { return Object.assign({}, c, { creado: new Date(c.creado).toLocaleDateString("es-CL") }); }));
      });
      pintarClientes();
    }).catch(error);
  }
  function pintarClientes() {
    var q = $("#qCli").value.toLowerCase();
    var arr = clientesCache.filter(function (c) { return !q || [c.nombre, c.email, c.telefono].join(" ").toLowerCase().indexOf(q) >= 0; });
    $("#lista").innerHTML = arr.length ? arr.map(function (c) {
      var wa = waLink(c.telefono, "Hola " + (c.nombre || "").split(" ")[0] + ", te escribo de Aogane 🔪");
      return '<div class="row nocheck"><div><h3>' + esc(c.nombre || c.email) + " " +
        (c.compras ? '<span class="tag ok">' + c.compras + (c.compras === 1 ? " compra" : " compras") + "</span>" : '<span class="tag">Sin compras</span>') + (c.cupon ? ' <span class="tag orange">Cupón 10%</span>' : "") +
        '</h3><div class="meta">' + esc(c.email) + (c.telefono ? " · " + esc(c.telefono) : "") +
        "<br>Cliente desde " + fecha(c.creado) + " · " + (c.carritos || 0) + " carritos" + "</div></div>" +
        '<div class="right">' + (c.gastado ? '<span class="amount">' + money(c.gastado) + "</span>" : "") +
        '<div class="actions">' + (wa ? '<a class="btn btn-wa btn-small" target="_blank" rel="noopener" href="' + wa + '">WhatsApp</a>' : "") +
        '<a class="btn btn-ghost btn-small" href="mailto:' + esc(c.email) + '">Correo</a></div></div></div>';
    }).join("") : '<div class="empty">Aún no hay clientes. Aparecerán cuando alguien deje su correo al comprar.</div>';
  }

  // ---------- Carritos ----------
  var ESTADO_CARRITO = {
    pendiente: ["Pendiente", "warn"], pagado: ["Pagado", "ok"], reemplazado: ["Reemplazado", ""], "sin recordatorios": ["Pidió no recibir correos", "bad"]
  };
  var carritosCache = [];
  function verCarritos() {
    cargando();
    api("carritos").then(function (j) {
      carritosCache = j.carritos;
      view.innerHTML = '<div class="alert ok">Cada carrito recibe 3 recordatorios: a las 2 horas, al día siguiente y 2 días después. ' +
        "Si el cliente paga, los que faltan se cancelan solos. También puedes escribirle tú por WhatsApp.</div>" +
        '<div class="toolbar"><select id="fCar"><option value="pendiente">Pendientes</option><option value="todos">Todos</option>' +
        '<option value="pagado">Pagados</option></select><span class="muted" id="totCar"></span></div><div class="list" id="lista"></div>';
      $("#fCar").addEventListener("change", pintarCarritos);
      pintarCarritos();
    }).catch(error);
  }
  function pintarCarritos() {
    var f = $("#fCar").value;
    var arr = carritosCache.filter(function (c) { return f === "todos" || c.estado === f; });
    var total = arr.reduce(function (s, c) { return s + (c.total || 0); }, 0);
    $("#totCar").textContent = arr.length + " carritos · " + money(total);
    $("#lista").innerHTML = arr.length ? arr.map(function (c) {
      var e = ESTADO_CARRITO[c.estado] || [c.estado, ""];
      var enviados = (c.recordatorios || []).filter(function (t) { return t <= Date.now(); }).length;
      var productos = c.items.map(function (i) { return i.qty + " × " + i.nombre; }).join(", ");
      var nombre = (c.cliente.nombre || "").split(" ")[0];
      var wa = waLink(c.cliente.telefono, "Hola " + nombre + "! Te escribo de Aogane 🔪 Vi que dejaste pendiente tu compra (" +
        productos + "). ¿Te puedo ayudar con alguna duda? Te dejo el link para terminarla: https://www.aogane.cl/?carrito=" + c.id);
      return '<div class="row nocheck"><div><h3>' + esc(c.cliente.nombre || c.cliente.email || "Cliente") + ' <span class="tag ' + e[1] + '">' + esc(e[0]) + "</span>" +
        (c.recuperado ? ' <span class="tag orange">Recuperado</span>' : "") + "</h3>" +
        '<div class="meta">' + esc(productos) + "<br>" + fecha(c.creado) + " · " + esc(c.cliente.entrega || "") +
        "<br>" + esc(c.cliente.email) + (c.cliente.telefono ? " · " + esc(c.cliente.telefono) : "") +
        (c.estado === "pendiente" ? "<br>Recordatorios enviados: " + enviados + " de " + (c.recordatorios || []).length : "") + "</div></div>" +
        '<div class="right"><span class="amount">' + money(c.total) + "</span>" +
        '<div class="actions">' + (wa && c.estado !== "pagado" ? '<a class="btn btn-wa btn-small" target="_blank" rel="noopener" href="' + wa + '">WhatsApp</a>' : "") +
        (c.cliente.email ? '<a class="btn btn-ghost btn-small" href="mailto:' + esc(c.cliente.email) + '">Correo</a>' : "") + "</div></div></div>";
    }).join("") : '<div class="empty">No hay carritos en este filtro.</div>';
  }

  // ---------- Restaurantes ----------
  var restCache = [];
  var seleccion = {};
  var ESTADOS_REST = ["nuevo", "contactado", "respondió", "cliente", "no contactar"];
  var MENSAJE_BASE = "Hola equipo de {nombre}:\n\n¡Feliz año! Soy Matías, cocinero profesional y fundador de Aogane, un taller de afilado de cuchillos en Peñalolén.\n\nComo cocinero sé lo que cuesta un servicio con cuchillos sin filo. Por eso armamos un plan de mantención mensual para restaurantes, con valores preferenciales desde $6.000 por cuchillo. Los precios van abajo en este correo.\n\nNos adaptamos a su cocina: coordinamos retiro y entrega antes o después del servicio, para que nunca se queden sin sus herramientas en pleno turno.\n\n¿Les gustaría una cotización? Escríbannos por correo o por Instagram (@aogane.cuchillos) con unas fotos de sus cuchillos y cuántos son, y les enviamos el presupuesto exacto.\n\n¡Que tengan un excelente servicio!\n\nMatías Bórquez · Aogane\nWhatsApp +56 9 7847 3454";

  function verRestaurantes() {
    cargando();
    api("restaurantes").then(function (j) {
      restCache = j.restaurantes;
      seleccion = {};
      var comunas = restCache.map(function (r) { return r.comuna; }).filter(Boolean)
        .filter(function (c, i, a) { return a.indexOf(c) === i; }).sort();
      view.innerHTML =
        '<section class="auto" id="auto"><div class="auto-head"><h2>🤖 Envío automático</h2><span class="tag" id="autoEstado">…</span></div>' +
        '<p class="muted" id="autoInfo">Cargando…</p>' +
        '<div class="auto-row"><label class="switch"><input type="checkbox" id="autoActiva"> Activar envío automático</label>' +
        '<label>Correos por día <input type="number" id="autoPorDia" min="1" max="50" value="15"></label></div>' +
        '<p class="muted">Usa el asunto y el mensaje de abajo (“Redactar correo”). Se envía de lunes a viernes cerca de las 10:00, ' +
        'solo a restaurantes en estado <strong>nuevo</strong> que tengan correo. Después quedan como <strong>contactado</strong>.</p>' +
        '<div class="auto-row"><button class="btn btn-primary btn-small" id="autoGuardar">Guardar</button>' +
        '<button class="btn btn-ghost btn-small" id="autoAhora">Enviar el lote de hoy ahora</button></div>' +
        '<p class="msg" id="autoMsg"></p></section>' +
        '<details class="compose" id="compose"><summary><strong>✉️ Redactar correo a los seleccionados</strong></summary>' +
        '<input id="asunto" placeholder="Asunto" value="Cuchillos afilados para partir el año en {nombre}">' +
        '<textarea id="mensaje" rows="9">' + esc(MENSAJE_BASE) + "</textarea>" +
        '<div class="foot"><span class="muted">Usa <code>{nombre}</code> para el nombre del restaurante. Se agrega solo el enlace para no recibir más correos. Máximo 50 por envío.</span>' +
        '<button class="btn btn-primary" id="enviarBtn" disabled>Enviar</button></div><p class="msg" id="envioMsg"></p></details>' +
        '<div class="toolbar"><input type="search" id="qRest" placeholder="Buscar restaurante">' +
        '<select id="fComuna"><option value="">Todas las comunas</option>' + comunas.map(function (c) { return "<option>" + esc(c) + "</option>"; }).join("") + "</select>" +
        '<select id="fEstado"><option value="">Todos los estados</option>' + ESTADOS_REST.map(function (s) { return "<option>" + s + "</option>"; }).join("") + "</select>" +
        '<select id="fContacto"><option value="">Correo o WhatsApp</option><option value="correo">Con correo</option><option value="wa">Solo WhatsApp / teléfono</option></select>' +
        "</div>" +
        '<div class="toolbar"><button class="btn btn-ghost btn-small" id="selTodos">☑ Seleccionar los visibles con correo</button>' +
        '<button class="btn btn-ghost btn-small" id="nuevoRest">＋ Agregar</button>' +
        '<button class="btn btn-ghost btn-small" id="importRest">⬆ Importar CSV</button>' +
        '<button class="btn btn-ghost btn-small" id="csvRest">⬇ Descargar CSV</button>' +
        '<span class="muted" id="totRest"></span></div><div class="list" id="lista"></div>';
      ["qRest", "fComuna", "fEstado", "fContacto"].forEach(function (id) { $("#" + id).addEventListener("input", pintarRestaurantes); });
      $("#selTodos").addEventListener("click", function () {
        visibles().forEach(function (r) { if (r.email && r.estado !== "no contactar") seleccion[r.id] = true; });
        pintarRestaurantes();
      });
      $("#nuevoRest").addEventListener("click", function () { abrirRest(null); });
      $("#importRest").addEventListener("click", function () { $("#importMsg").textContent = ""; $("#importDialog").showModal(); });
      $("#csvRest").addEventListener("click", function () {
        descargarCSV("restaurantes-aogane.csv", ["nombre", "comuna", "tipo", "email", "telefono", "whatsapp", "web", "instagram", "direccion", "estado", "notas"], restCache);
      });
      $("#enviarBtn").addEventListener("click", enviarCorreos);
      $("#autoGuardar").addEventListener("click", guardarAuto);
      $("#autoAhora").addEventListener("click", enviarAutoAhora);
      cargarAuto();
      pintarRestaurantes();
    }).catch(error);
  }

  function visibles() {
    var q = $("#qRest").value.toLowerCase(), co = $("#fComuna").value, es = $("#fEstado").value, ct = $("#fContacto").value;
    return restCache.filter(function (r) {
      if (q && [r.nombre, r.tipo, r.email, r.comuna].join(" ").toLowerCase().indexOf(q) < 0) return false;
      if (co && r.comuna !== co) return false;
      if (es && r.estado !== es) return false;
      if (ct === "correo" && !r.email) return false;
      if (ct === "wa" && (r.email || !(r.whatsapp || r.telefono))) return false;
      return true;
    });
  }

  function pintarRestaurantes() {
    var arr = visibles();
    var n = Object.keys(seleccion).filter(function (k) { return seleccion[k]; }).length;
    $("#totRest").textContent = arr.length + " restaurantes · " + n + " seleccionados";
    $("#enviarBtn").disabled = n === 0;
    $("#enviarBtn").textContent = n ? "Enviar a " + n + " restaurante" + (n > 1 ? "s" : "") : "Enviar";
    $("#lista").innerHTML = arr.length ? arr.map(function (r) {
      var tel = r.whatsapp || r.telefono;
      var wa = waLink(tel, "Hola equipo de " + r.nombre + "! Soy Matías de Aogane, taller de afilado artesanal de cuchillos en Peñalolén 🔪 " +
        "Trabajamos con restaurantes con precios especiales. ¿Les puedo enviar una propuesta?");
      var tagEstado = { cliente: "ok", "respondió": "orange", contactado: "", "no contactar": "bad", nuevo: "warn" }[r.estado] || "";
      return '<div class="row"><input type="checkbox" data-sel="' + esc(r.id) + '"' + (seleccion[r.id] ? " checked" : "") +
        (r.email && r.estado !== "no contactar" ? "" : " disabled") + ' aria-label="Seleccionar">' +
        "<div><h3>" + esc(r.nombre) + ' <span class="tag ' + tagEstado + '">' + esc(r.estado) + "</span></h3>" +
        '<div class="meta">' + esc([r.tipo, r.comuna].filter(Boolean).join(" · ")) +
        (r.email ? "<br>✉️ " + esc(r.email) : "<br>Sin correo") + (tel ? " · 📞 " + esc(tel) : "") +
        (r.ultimoEnvio ? "<br>Último correo: " + fecha(r.ultimoEnvio) + " (" + (r.envios || 0) + " en total)" : "") +
        (r.notas ? "<br>📝 " + esc(r.notas) : "") + "</div></div>" +
        '<div class="right"><select data-estado="' + esc(r.id) + '">' + ESTADOS_REST.map(function (s) {
          return "<option" + (s === r.estado ? " selected" : "") + ">" + s + "</option>";
        }).join("") + "</select>" +
        '<div class="actions">' + (wa ? '<a class="btn btn-wa btn-small" target="_blank" rel="noopener" href="' + wa + '">WhatsApp</a>' : "") +
        (r.web ? '<a class="btn btn-ghost btn-small" target="_blank" rel="noopener" href="' + esc(/^https?:/.test(r.web) ? r.web : "https://" + r.web) + '">Web</a>' : "") +
        (r.instagram ? '<a class="btn btn-ghost btn-small" target="_blank" rel="noopener" href="https://instagram.com/' + esc(r.instagram.replace(/^@|https?:\/\/(www\.)?instagram\.com\//g, "")) + '">IG</a>' : "") +
        '<button class="btn btn-ghost btn-small" data-editar="' + esc(r.id) + '">Editar</button></div></div></div>';
    }).join("") : '<div class="empty">No hay restaurantes con estos filtros. Agrégalos o importa la lista.</div>';
  }

  view.addEventListener("change", function (e) {
    var t = e.target;
    if (t.dataset.sel) { seleccion[t.dataset.sel] = t.checked; pintarRestaurantes(); }
    if (t.dataset.estado) {
      api("restaurante", { body: { restaurante: { id: t.dataset.estado, estado: t.value } } }).then(function (j) {
        restCache = restCache.map(function (r) { return r.id === j.restaurante.id ? j.restaurante : r; });
        if (j.restaurante.estado === "no contactar") delete seleccion[j.restaurante.id];
        pintarRestaurantes();
      }).catch(function (err) { alert(err.message); });
    }
  });
  view.addEventListener("click", function (e) {
    var t = e.target.closest("[data-editar]");
    if (t) abrirRest(restCache.filter(function (r) { return r.id === t.dataset.editar; })[0]);
  });

  // ---------- Envío automático ----------
  function pintarAuto(j) {
    var c = j.campana;
    $("#autoActiva").checked = c.activa;
    $("#autoPorDia").value = c.porDia;
    if (c.asunto) $("#asunto").value = c.asunto;
    if (c.mensaje) $("#mensaje").value = c.mensaje;
    var est = $("#autoEstado");
    est.textContent = c.activa ? "Activo" : "Apagado";
    est.className = "tag " + (c.activa ? "ok" : "");
    var ultimo = (c.historial || [])[0];
    var dias = j.pendientes ? Math.ceil(j.pendientes / (c.porDia || 15)) : 0;
    $("#autoInfo").innerHTML = "Quedan <strong>" + j.pendientes + "</strong> restaurantes nuevos con correo" +
      (j.pendientes && c.activa ? " (≈ " + dias + " días hábiles)" : "") + "." +
      (ultimo ? " Último envío: " + fecha(ultimo.fecha) + " · " + ultimo.enviados + " correos." : "") +
      (j.correosListos ? "" : " <strong>⚠ Falta activar Resend para que salgan los correos.</strong>");
  }
  function cargarAuto() {
    api("campana").then(pintarAuto).catch(function (e) { $("#autoInfo").textContent = e.message; });
  }
  function guardarAuto() {
    var msg = $("#autoMsg");
    msg.className = "msg"; msg.textContent = "Guardando…";
    api("campana", { body: { activa: $("#autoActiva").checked, porDia: $("#autoPorDia").value,
      asunto: $("#asunto").value, mensaje: $("#mensaje").value } })
      .then(function () { msg.className = "msg ok"; msg.textContent = "✓ Guardado"; cargarAuto(); })
      .catch(function (e) { msg.className = "msg"; msg.textContent = e.message; });
  }
  function enviarAutoAhora() {
    if (!confirm("¿Enviar ahora el lote de hoy con el mensaje guardado? No se puede deshacer.")) return;
    var msg = $("#autoMsg");
    msg.className = "msg"; msg.textContent = "Enviando…";
    api("campana-ahora", { body: {} }).then(function (j) {
      msg.className = j.enviados ? "msg ok" : "msg";
      msg.textContent = j.enviados ? "✓ Enviados: " + j.enviados : (j.motivo || "No se envió nada.");
      setTimeout(verRestaurantes, 2000);
    }).catch(function (e) { msg.className = "msg"; msg.textContent = e.message; });
  }

  function enviarCorreos() {
    var ids = Object.keys(seleccion).filter(function (k) { return seleccion[k]; });
    var asunto = $("#asunto").value.trim(), mensaje = $("#mensaje").value.trim();
    if (!asunto || !mensaje) { alert("Escribe el asunto y el mensaje."); return; }
    if (!confirm("¿Enviar este correo a " + ids.length + " restaurante(s)? No se puede deshacer.")) return;
    var btn = $("#enviarBtn"), msg = $("#envioMsg");
    btn.disabled = true; msg.className = "msg"; msg.textContent = "Enviando…";
    api("enviar", { body: { ids: ids, asunto: asunto, mensaje: mensaje } }).then(function (j) {
      msg.className = "msg ok";
      msg.textContent = "✓ Enviados: " + j.enviados + (j.omitidos ? " · Omitidos (sin correo, dados de baja o sobre el límite): " + j.omitidos : "");
      setTimeout(verRestaurantes, 2500);
    }).catch(function (err) { msg.textContent = err.message; btn.disabled = false; });
  }

  // Formulario agregar / editar
  var restForm = $("#restForm");
  function abrirRest(r) {
    restForm.reset();
    $("#restTitulo").textContent = r ? "Editar restaurante" : "Nuevo restaurante";
    ["id", "nombre", "comuna", "tipo", "email", "telefono", "whatsapp", "web", "instagram", "direccion", "notas"].forEach(function (k) {
      restForm[k].value = (r && r[k]) || "";
    });
    $("#restDialog").returnValue = "";
    $("#restDialog").showModal();
  }
  $("#restDialog").addEventListener("close", function () {
    if ($("#restDialog").returnValue !== "ok") return;
    var datos = {};
    ["id", "nombre", "comuna", "tipo", "email", "telefono", "whatsapp", "web", "instagram", "direccion", "notas"].forEach(function (k) {
      datos[k] = restForm[k].value.trim();
    });
    if (!datos.id) delete datos.id;
    api("restaurante", { body: { restaurante: datos } }).then(verRestaurantes).catch(function (err) { alert(err.message); });
  });

  // Importar CSV
  function parseCSV(texto) {
    var filas = [], fila = [], campo = "", comillas = false;
    texto = texto.replace(/^﻿/, "");
    var sep = (texto.split("\n")[0].match(/;/g) || []).length > (texto.split("\n")[0].match(/,/g) || []).length ? ";" : ",";
    for (var i = 0; i < texto.length; i++) {
      var ch = texto[i];
      if (comillas) {
        if (ch === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
        else if (ch === '"') comillas = false;
        else campo += ch;
      } else if (ch === '"') comillas = true;
      else if (ch === sep) { fila.push(campo); campo = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && texto[i + 1] === "\n") i++;
        fila.push(campo); filas.push(fila); fila = []; campo = "";
      } else campo += ch;
    }
    if (campo || fila.length) { fila.push(campo); filas.push(fila); }
    filas = filas.filter(function (f) { return f.some(function (c) { return c.trim(); }); });
    if (!filas.length) return [];
    var cab = filas[0].map(function (h) {
      return h.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/^correo.*|^e-?mail$/, "email");
    });
    return filas.slice(1).map(function (f) {
      var o = {};
      cab.forEach(function (h, i) { o[h] = (f[i] || "").trim(); });
      return o;
    });
  }
  $("#importForm").addEventListener("submit", function (e) {
    if (e.submitter && e.submitter.value === "cancel") return;
    e.preventDefault();
    var form = e.target, msg = $("#importMsg");
    var archivo = form.archivo.files[0];
    var leer = archivo ? archivo.text() : Promise.resolve(form.texto.value);
    leer.then(function (texto) {
      var filas = parseCSV(texto).filter(function (r) { return r.nombre; });
      if (!filas.length) throw new Error("No encontré filas con la columna 'nombre'.");
      msg.className = "msg"; msg.textContent = "Importando " + filas.length + "…";
      return api("importar", { body: { restaurantes: filas } });
    }).then(function (j) {
      msg.className = "msg ok";
      msg.textContent = "✓ " + j.nuevos + " nuevos y " + j.actualizados + " actualizados.";
      form.reset();
      verRestaurantes();
    }).catch(function (err) { msg.className = "msg"; msg.textContent = err.message; });
  });

  // ---------- Descargar CSV ----------
  function descargarCSV(nombre, columnas, filas) {
    var lineas = [columnas.join(";")].concat(filas.map(function (f) {
      return columnas.map(function (c) { return '"' + String(f[c] == null ? "" : f[c]).replace(/"/g, '""') + '"'; }).join(";");
    }));
    var blob = new Blob(["﻿" + lineas.join("\r\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = nombre; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  // ---------- Instalar como app ----------
  var instalar = null;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); instalar = e;
    $("#installBtn").hidden = false; $("#installBtnM").hidden = false;
  });
  function pedirInstalar() {
    if (!instalar) return;
    instalar.prompt();
    instalar.userChoice.then(function () { instalar = null; $("#installBtn").hidden = true; $("#installBtnM").hidden = true; });
  }
  $("#installBtn").addEventListener("click", pedirInstalar);
  $("#installBtnM").addEventListener("click", pedirInstalar);
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/panel/sw.js").catch(function () {});

  // ---------- Inicio ----------
  fetch("/api/admin?a=estado", { credentials: "same-origin" })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (!j.claveConfigurada) return mostrarLogin("El panel aún no tiene clave. Créala en Vercel como ADMIN_PASSWORD.");
      if (j.sesion) mostrarApp(); else mostrarLogin();
    })
    .catch(function () { mostrarLogin("No se pudo conectar con el servidor."); });
})();
