/* Recepción Nutricional — núcleo sin pantallas (versión celular).
 * © Bonmen Systems. Propiedad de Bonmen Systems; prohibida su copia, modificación o distribución sin autorización.
 * Es la misma lógica que nucleo.py (versión PC). Si cambia uno, hay que cambiar el otro.
 */
(function (raiz) {
  "use strict";
  const PREFIJO_REGRESO = "RECEP1:";
  const VERSION_DATOS = 1;
  const DIAS_ARCHIVO = 60;
  const FORMAS_PAGO = ["Efectivo", "Tarjeta de débito", "Tarjeta de crédito", "Transferencia"];
  const MOTIVOS = ["Primera vez", "Subsecuente", "Seguimiento GLP-1", "Composición corporal (InBody)", "Entrega de plan"];
  const ESTADOS = ["Agendada", "Confirmada", "Llegó", "Atendida", "No llegó", "Cancelada"];
  const DURACIONES = [15, 20, 30, 45, 60, 90];
  const CAMPOS_MEDIDA = [["pe", "Peso", "kg"], ["ta", "Talla", "m"], ["ci", "Cintura", "cm"], ["ca", "Cadera", "cm"],
                         ["gr", "% de grasa (báscula)", "%"], ["pa", "Presión arterial", "mmHg"]];

  // ------------------------------------------------------------------ codificar (igual que «Mi Plan»)
  function b64url(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function desdeB64url(t) {
    t = t.replace(/-/g, "+").replace(/_/g, "/");
    while (t.length % 4) t += "=";
    const s = atob(t), b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  async function _flujo(bytes, Clase) {
    const st = new Blob([bytes]).stream().pipeThrough(new Clase("deflate-raw"));
    return new Uint8Array(await new Response(st).arrayBuffer());
  }
  async function comprimir(obj) {
    return b64url(await _flujo(new TextEncoder().encode(JSON.stringify(obj)), CompressionStream));
  }
  async function descomprimir(texto) {
    return JSON.parse(new TextDecoder().decode(await _flujo(desdeB64url(texto.trim()), DecompressionStream)));
  }
  async function leerHoja(texto) {
    const limpio = String(texto || "").replace(/\s/g, "");
    const m = limpio.match(/[#&?]r=([A-Za-z0-9_\-]+)/) || limpio.match(/^r?=?([A-Za-z0-9_\-]{20,})$/);
    if (!m) throw new Error("No encontré la hoja de recepción. Pegue el enlace completo que le mandó el nutriólogo.");
    let hoja;
    try { hoja = await descomprimir(m[1]); } catch (e) {
      throw new Error("El enlace está incompleto o dañado. Pida que se lo vuelvan a mandar.");
    }
    if (!hoja || hoja.tipo !== "hoja") throw new Error("El enlace no es una hoja de recepción del Consultorio Nutricional.");
    return hoja;
  }

  // ------------------------------------------------------------------ utilidades
  const dos = n => String(n).padStart(2, "0");
  function isoDia(d) { d = d || new Date(); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`; }
  function ahora() { const d = new Date(); return `${isoDia(d)} ${dos(d.getHours())}:${dos(d.getMinutes())}`; }
  function hoy() { return isoDia(); }
  function sumarDias(iso, n) { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return isoDia(d); }
  function sinAcentos(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function soloDigitos(t) { return String(t || "").replace(/\D/g, ""); }
  function telWhatsapp(tel) {
    let d = soloDigitos(tel);
    if (d.startsWith("00")) d = d.slice(2);
    if (d.length === 10) return "52" + d;
    if (d.length === 12 && d.startsWith("52")) return d;
    if (d.length === 13 && d.startsWith("521")) return "52" + d.slice(3);
    return d.length >= 11 && d.length <= 15 ? d : "";
  }
  function numero(v) {
    const x = parseFloat(String(v == null ? "" : v).replace(",", ".").replace("$", "").trim());
    return isFinite(x) && x > 0 ? x : null;
  }
  function dinero(m) {
    return "$" + Number(m || 0).toLocaleString("es-MX", {minimumFractionDigits: 2, maximumFractionDigits: 2});
  }
  const UNI = ["", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce",
    "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiún",
    "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
  const DEC = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
  const CEN = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos",
    "ochocientos", "novecientos"];
  function menorMil(n) {
    if (n === 0) return "";
    if (n === 100) return "cien";
    const c = Math.floor(n / 100), r = n % 100, p = [];
    if (c) p.push(CEN[c]);
    if (r < 30) p.push(UNI[r]); else { const d = Math.floor(r / 10), u = r % 10; p.push(DEC[d] + (u ? " y " + UNI[u] : "")); }
    return p.filter(Boolean).join(" ");
  }
  function enteroLetra(n) {
    if (n === 0) return "cero";
    const p = [], mill = Math.floor(n / 1e6), resto = n % 1e6, miles = Math.floor(resto / 1000), u = resto % 1000;
    if (mill) p.push(mill === 1 ? "un millón" : menorMil(mill) + " millones");
    if (miles) p.push(miles === 1 ? "mil" : menorMil(miles) + " mil");
    if (u) p.push(menorMil(u));
    return p.join(" ");
  }
  function montoEnLetra(m) {
    const cent = Math.round(Number(m || 0) * 100), pesos = Math.floor(cent / 100), c = cent % 100;
    let unidad = pesos === 1 ? "PESO" : "PESOS";
    if (pesos && pesos % 1e6 === 0) unidad = "DE PESOS";
    return `${enteroLetra(pesos).toUpperCase()} ${unidad} ${dos(c)}/100 M.N.`;
  }
  function azar(alfabeto, n) {
    const b = new Uint8Array(n); crypto.getRandomValues(b);
    return Array.from(b, x => alfabeto[x % alfabeto.length]).join("");
  }
  const idDispositivo = () => azar("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 4);
  const uidNuevo = () => azar("0123456789abcdef", 32);
  const pad5 = n => String(n).padStart(5, "0");

  // ------------------------------------------------------------------ estado
  function estadoNuevo(nombre) {
    return {v: VERSION_DATOS, dev: idDispositivo(), serie: "A", sig_recibo: 1, seq: 0, nombre: nombre || "Recepción",
            hoja: null, mapa: {}, archivo: [], creado: ahora()};
  }
  function ack(est) { const h = est.hoja || {}; return Number((h.ok || {})[est.dev] || 0); }
  function pendientes(est) { const a = ack(est); return est.archivo.filter(e => e.s > a); }
  function cargarHoja(est, hoja) {
    const ant = est.hoja || {};
    if (ant.g && hoja.g && hoja.g < ant.g) throw new Error(`Esa hoja es más vieja (${hoja.g}) que la que ya tiene (${ant.g}).`);
    est.hoja = hoja;
    Object.assign(est.mapa, hoja.mp || {});
    const limite = sumarDias(hoy(), -DIAS_ARCHIVO), a = ack(est);
    est.archivo = est.archivo.filter(e => e.s > a || e.f.slice(0, 10) >= limite);
    return est;
  }
  function evento(est, t, datos) {
    est.seq += 1;
    const ev = {s: est.seq, t, f: ahora()};
    for (const [k, v] of Object.entries(datos || {})) if (v !== null && v !== undefined && v !== "") ev[k] = v;
    est.archivo.push(ev);
    return ev;
  }
  const resolver = (est, clave) => (est.mapa || {})[clave] || clave;

  function pacientes(est) {
    const res = {}, hoja = est.hoja || {};
    for (const f of hoja.pa || []) {
      const [folio, nombre, tel, mail, sexo, fn, peso, talla] = f;
      res[folio] = {clave: folio, folio, nombre: nombre || "", tel: tel || "", email: mail || "", sexo: sexo || "",
                    fn: fn || "", peso, talla, nuevo: false};
    }
    for (const e of pendientes(est)) {
      if (e.t === "pn") res[e.i] = {clave: e.i, folio: "", nombre: e.n || "", tel: e.tel || "", email: e.em || "",
                                    sexo: e.sx || "", fn: e.fn || "", peso: null, talla: null, nuevo: true};
      else if (e.t === "dp") {
        const p = res[resolver(est, e.p)];
        if (p) { if ("tel" in e) p.tel = e.tel; if ("em" in e) p.email = e.em; }
      }
    }
    return res;
  }
  function buscar(est, texto, limite) {
    const pal = sinAcentos(texto).split(/\s+/).filter(Boolean);
    return Object.values(pacientes(est))
      .filter(p => pal.every(w => sinAcentos(`${p.nombre} ${p.folio} ${p.tel}`).includes(w)))
      .sort((a, b) => sinAcentos(a.nombre).localeCompare(sinAcentos(b.nombre))).slice(0, limite || 60);
  }
  function citas(est) {
    const res = {}, hoja = est.hoja || {};
    for (const f of hoja.ci || []) {
      const [uid, fh, dur, folio, estado, motivo] = f;
      res[uid] = {uid, fh, dur: Number(dur || 30), p: folio, estado: estado || "Agendada", motivo: motivo || "",
                  llegada: "", nueva: false};
    }
    for (const e of pendientes(est)) {
      if (e.t === "ct") {
        const c = res[e.c] || (res[e.c] = {uid: e.c, estado: "Agendada", motivo: "", llegada: "", dur: 30, nueva: true});
        Object.assign(c, {fh: e.fh, dur: Number(e.du || c.dur || 30), p: e.p || c.p, motivo: e.mo || c.motivo || "",
                          estado: e.es || c.estado});
      } else if (e.t === "es" && res[e.c]) {
        res[e.c].estado = e.es;
        if (e.es === "Llegó") res[e.c].llegada = e.h || e.f.slice(11, 16);
      }
    }
    for (const c of Object.values(res)) c.p = resolver(est, c.p);
    return res;
  }
  function recibos(est, dia) {
    const pac = pacientes(est), cancel = {};
    for (const e of est.archivo) if (e.t === "cx") cancel[e.r] = e.mt || "";
    const res = [];
    for (const e of est.archivo) {
      if (e.t !== "cb" || (dia && e.fe !== dia)) continue;
      const clave = resolver(est, e.p || "");
      res.push({folio: e.r, fecha: e.fe, hora: e.f.slice(11, 16), clave, nombre: (pac[clave] || {}).nombre || e.nm || "",
                concepto: e.co || "", monto: Number(e.mo || 0), forma: e.fp || "", c: e.c || "", notas: e.no || "",
                cancelado: e.r in cancel, motivo_cancelacion: cancel[e.r] || ""});
    }
    return res.sort((a, b) => a.folio.localeCompare(b.folio));
  }
  function citasDelDia(est, dia) {
    const pac = pacientes(est);
    const medidos = new Set(est.archivo.filter(e => e.t === "md").map(e => resolver(est, e.p) + "|" + e.fe));
    const cancel = new Set(recibos(est).filter(r => r.cancelado && r.c).map(r => r.c));
    const cobradas = new Set(est.archivo.filter(e => e.t === "cb" && e.c && !cancel.has(e.c)).map(e => e.c));
    return Object.values(citas(est)).filter(c => (c.fh || "").slice(0, 10) === dia)
      .map(c => Object.assign({}, c, {paciente: pac[c.p] || {nombre: "(paciente)", tel: "", folio: c.p, clave: c.p},
                                      medido: medidos.has(c.p + "|" + dia), cobrado: cobradas.has(c.uid)}))
      .sort((a, b) => a.fh.localeCompare(b.fh));
  }

  // ------------------------------------------------------------------ acciones
  function nuevoPaciente(est, nombre, sexo, fn, tel, email) {
    nombre = String(nombre || "").trim().replace(/\s+/g, " ");
    if (nombre.length < 3) throw new Error("Escriba el nombre completo del paciente.");
    if (fn && !/^\d{2}\/\d{2}\/\d{4}$/.test(fn)) throw new Error("La fecha de nacimiento va como dd/mm/aaaa.");
    const clave = `N-${est.dev}-${est.seq + 1}`;
    evento(est, "pn", {i: clave, n: nombre, sx: sexo, fn, tel: soloDigitos(tel), em: String(email || "").trim()});
    return clave;
  }
  function actualizarContacto(est, clave, tel, email) {
    const d = {p: clave};
    if (soloDigitos(tel)) d.tel = soloDigitos(tel);
    if (String(email || "").trim()) d.em = String(email).trim();
    if (!d.tel && !d.em) throw new Error("Escriba el celular o el correo.");
    return evento(est, "dp", d);
  }
  function validarFH(fh) {
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(fh || "")) throw new Error("Revise la fecha y la hora.");
  }
  function guardarCita(est, claveP, fh, dur, motivo, uid, estadoCita) {
    validarFH(fh);
    if (!claveP) throw new Error("Elija al paciente.");
    const actual = uid ? citas(est)[uid] : null;
    uid = uid || uidNuevo();
    evento(est, "ct", {c: uid, p: claveP, fh, du: Number(dur || 30), mo: motivo,
                       es: estadoCita || (actual || {}).estado || "Agendada"});
    return uid;
  }
  function cambiarEstado(est, uid, nuevo) {
    if (!ESTADOS.includes(nuevo)) throw new Error("Estado no válido: " + nuevo);
    const d = new Date();
    return evento(est, "es", Object.assign({c: uid, es: nuevo}, nuevo === "Llegó" ? {h: `${dos(d.getHours())}:${dos(d.getMinutes())}`} : {}));
  }
  function cruces(est, fh, dur, excepto) {
    const t = s => new Date(s.replace(" ", "T") + ":00").getTime();
    const ini = t(fh), fin = ini + Number(dur || 30) * 60000;
    return citasDelDia(est, fh.slice(0, 10)).filter(c => c.uid !== excepto && !["Cancelada", "No llegó"].includes(c.estado)
      && t(c.fh) < fin && ini < t(c.fh) + c.dur * 60000);
  }
  function guardarMedidas(est, claveP, valores, notas, fecha) {
    const datos = {}, nombres = Object.fromEntries(CAMPOS_MEDIDA.map(([a, b]) => [a, b]));
    const lim = {pe: [1, 400], ta: [0.4, 2.5], ci: [20, 250], ca: [20, 250], gr: [1, 80]};
    for (const [k] of CAMPOS_MEDIDA) {
      const v = String(valores[k] == null ? "" : valores[k]).trim();
      if (!v) continue;
      if (k === "pa") {
        if (!/^\d{2,3}\s*\/\s*\d{2,3}$/.test(v)) throw new Error("La presión va como 120/80.");
        datos.pa = v.replace(/\s/g, ""); continue;
      }
      let n = numero(v);
      if (n === null) throw new Error(`Revise el valor de ${nombres[k].toLowerCase()}.`);
      if (k === "ta" && n > 3) n = n / 100;
      if (n < lim[k][0] || n > lim[k][1]) throw new Error(`El valor ${v} no parece correcto para ${nombres[k].toLowerCase()}.`);
      datos[k] = Math.round(n * 100) / 100;
    }
    if (!Object.keys(datos).length) throw new Error("Escriba al menos el peso.");
    return evento(est, "md", Object.assign({p: claveP, fe: fecha || hoy(), no: String(notas || "").trim()}, datos));
  }
  function imc(peso, talla) { const x = Number(peso) / Math.pow(Number(talla), 2); return isFinite(x) && x > 0 ? Math.round(x * 10) / 10 : null; }
  function cobrar(est, concepto, monto, forma, claveP, nombre, citaUid, notas) {
    const m = numero(monto);
    if (m === null) throw new Error("Escriba el monto.");
    if (!String(concepto || "").trim()) throw new Error("Escriba el concepto.");
    if (!claveP && String(nombre || "").trim().length < 3) throw new Error("Elija al paciente o escriba el nombre de quien paga.");
    const folio = `${est.serie}-${pad5(est.sig_recibo)}`;
    est.sig_recibo += 1;
    return evento(est, "cb", {r: folio, p: claveP, nm: String(nombre || "").trim(), fe: hoy(), co: concepto.trim(),
                              mo: Math.round(m * 100) / 100, fp: forma || FORMAS_PAGO[0], c: citaUid, no: String(notas || "").trim()});
  }
  function cancelarRecibo(est, folio, motivo) {
    if (!String(motivo || "").trim()) throw new Error("Escriba por qué se cancela el recibo.");
    return evento(est, "cx", {r: folio, mt: motivo.trim()});
  }
  function corte(est, dia) {
    const tot = {};
    for (const r of recibos(est, dia)) if (!r.cancelado) tot[r.forma] = (tot[r.forma] || 0) + r.monto;
    return [tot, Object.values(tot).reduce((a, b) => a + b, 0)];
  }

  // ------------------------------------------------------------------ regreso
  async function codigoRegreso(est) {
    const h = est.hoja || {};
    return PREFIJO_REGRESO + await comprimir({v: VERSION_DATOS, tipo: "rec", d: est.dev, n: est.nombre || "", h: h.h || "",
                                              g: ahora(), ev: pendientes(est)});
  }
  async function mensajeRegreso(est) {
    const nombres = {es: "cambios de cita", ct: "citas nuevas o movidas", pn: "pacientes nuevos", md: "mediciones",
                     cb: "cobros", cx: "recibos cancelados", dp: "datos de contacto"};
    const cuenta = {};
    for (const e of pendientes(est)) cuenta[e.t] = (cuenta[e.t] || 0) + 1;
    const resumen = Object.entries(cuenta).map(([t, n]) => `${n} ${nombres[t] || t}`).join(", ") || "sin movimientos";
    const d = new Date();
    return `Movimientos de ${est.nombre || "la recepción"} (${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()} ` +
      `${dos(d.getHours())}:${dos(d.getMinutes())}): ${resumen}.\nPegue este mensaje en Consultorio Nutricional → ` +
      `Recepción → «Recibir de recepción».\n\n${await codigoRegreso(est)}`;
  }
  function fechaMx(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || ""); }
  function textoRecibo(est, folio) {
    const r = recibos(est).find(x => x.folio === folio);
    if (!r) throw new Error("No encontré ese recibo.");
    const nu = (est.hoja || {}).nu || {};
    return [`*Recibo ${r.folio}*` + (r.cancelado ? "  — CANCELADO" : ""), nu.n || "", `Fecha: ${fechaMx(r.fecha)} ${r.hora}`,
            `Recibimos de: ${r.nombre}`, `Concepto: ${r.concepto}`, `Importe: ${dinero(r.monto)} (${montoEnLetra(r.monto)})`,
            `Forma de pago: ${r.forma}`, "Este recibo no es un comprobante fiscal."].filter(Boolean).join("\n");
  }
  function letrasSerie(t) { return (String(t || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2)) || "A"; }

  const N = {PREFIJO_REGRESO, FORMAS_PAGO, MOTIVOS, ESTADOS, DURACIONES, CAMPOS_MEDIDA, comprimir, descomprimir, leerHoja,
    ahora, hoy, isoDia, sumarDias, sinAcentos, soloDigitos, telWhatsapp, numero, dinero, montoEnLetra, estadoNuevo, ack,
    pendientes, cargarHoja, pacientes, buscar, citas, citasDelDia, recibos, resolver, nuevoPaciente, actualizarContacto,
    guardarCita, cambiarEstado, cruces, guardarMedidas, imc, cobrar, cancelarRecibo, corte, codigoRegreso, mensajeRegreso,
    textoRecibo, fechaMx, letrasSerie, uidNuevo};
  if (typeof module !== "undefined" && module.exports) module.exports = N; else raiz.Nucleo = N;
})(typeof window !== "undefined" ? window : globalThis);
