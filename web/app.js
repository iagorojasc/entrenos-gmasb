"use strict";
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt() + ";");
const { mas, suma } = MOTOR;
const demo = !CONFIG.url || new URLSearchParams(location.search).has("demo"), pre = demo ? "gbdemo-" : "gb-";
const mem = { get: k => localStorage.getItem(pre + k), set: (k, v) => localStorage.setItem(pre + k, v), del: k => localStorage.removeItem(pre + k) };
// El enlace del grupo lleva el código detrás de #, que no se envía a ningún servidor.
const enlace = new URLSearchParams(location.hash.slice(1)).get("equipo");
if (enlace) mem.set("codigo", enlace);
if (!mem.get("disp")) mem.set("disp", [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join(""));

const TIPOS = { fuerza: "Fuerza", aerobico: "Aeróbico", tiro: "Tiro", movilidad: "Movilidad", deporte: "Otro deporte", pista: "Pista presencial", paseo: "Paseo / actividad moderada" };
const REAC = { gusta: ["❤️", "Me gusta"], vamos: ["🔥", "¡Vamos!"], bestia: ["💪", "Bestia"], triple: ["🎯", "Triple"] };
let codigo = demo ? "demo" : mem.get("codigo"), yo = null, clave = mem.get("clave"), editando = null, filtro = false, tope = 12, topeE = 8, periodo = "semana", clase = "puntos", rival = null;
let D = { entrenos: [], jugadoras: [], actividades: [], retos: [], reacciones: [], hechos: [], apuestas: [], comentarios: [] }, C = null, RPE = {};

// ---------- Servidor ----------
const MENSAJES = { codigo_equipo: "Ese código de equipo no es correcto.", codigo_entrenador: "La clave del entrenador no es correcta.", nombre: "Escribe tu nombre y apellido.", archivo: "No se ha podido subir la foto o el vídeo. Prueba con otro.", heic: "Esta foto está en formato HEIC y el navegador no la puede abrir. Hazle una captura de pantalla y sube la captura.", lectura: "El móvil no deja leer ese archivo. Si está en la nube (Google Fotos), descárgalo antes. Si acabas de hacer la foto, elígela desde la galería.", enlace: "El enlace tiene que empezar por https://", titulo: "Falta el título.", prueba: "Para que cuente un entreno del equipo hace falta una foto o un vídeo.", dia: "Ese día ya no se puede subir. Recarga la página y elige uno de la lista.", apuesta: "Escribe la apuesta y pon entre 1 y 50 puntos.", esfuerzo: "Marca cuánto te ha costado, del 1 al 10.", reto: "Ese reto ya ha cambiado. Recarga la página.", repetido: "Ese entreno ya lo has subido esta semana. Cada uno se puede subir una vez por semana.", comentario: "Escribe un comentario de hasta 500 letras.", borrado: "Ese entreno ya no está en el muro.", permiso: "Solo puedes borrar lo que has subido tú desde este móvil." };
async function pide(ruta, o) {
  let r; try { r = await fetch(CONFIG.url + ruta, o); } catch { throw Error("No hay conexión. Inténtalo otra vez."); }
  if (r.status === 429) throw Error("La web está parada ahora mismo por un límite del servidor. Tu entrenador ya lo sabe: prueba más tarde.");
  const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch {}
  if (!r.ok) { const e = Error(MENSAJES[d?.message] || (ruta.startsWith("/archivo") ? MENSAJES.archivo : "Algo ha fallado. Inténtalo otra vez.")); e.cod = d?.message; throw e; }
  return d;
}
const rpc = (fn, p) => demo ? DEMO(fn, p) : pide("/rpc/" + fn, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
const base = () => ({ p_codigo: codigo, p_dispositivo: mem.get("disp") });
const url = a => demo ? DEMO.url(a) : `${CONFIG.url}/archivo/${encodeURIComponent(a)}`;
async function subir(blob) {
  const ext = { "image/jpeg": "jpg", "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" }[blob.type];
  if (!ext) throw Error(MENSAJES.archivo);
  const a = await rpc("gb_subida", { ...base(), p_ext: ext });
  if (demo) DEMO.subir(a, blob);
  else await pide("/archivo/" + a, { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
  return a;
}

// ---------- Fotos y vídeos: se reducen en el móvil antes de subir ----------
// Se copia nada más elegirla: en Android, el permiso para leer el archivo puede caducar antes de subirlo.
const copia = async f => { try { return new Blob([await f.arrayBuffer()], { type: f.type }); } catch { throw Error(MENSAJES.lectura); } };
async function abreFoto(f) {
  const d = await copia(f), u = URL.createObjectURL(d), im = new Image();
  try { im.src = u; await im.decode(); return im; } catch {} finally { URL.revokeObjectURL(u); }
  try { return await createImageBitmap(d); } catch {} // algunas fotos muy grandes solo se abren así
  throw Error(/^ftyp(hei|hev|mif1|msf1)/.test(await d.slice(4, 12).text()) ? MENSAJES.heic : MENSAJES.archivo);
}
// Algunos móviles dan el archivo sin tipo: entonces se mira la extensión.
const tipoVideo = f => f.type.startsWith("video") ? f.type : f.type ? "" : { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", "3gp": "video/3gpp", mkv: "video/x-matroska" }[/\w+$/.exec(f.name || "")?.[0].toLowerCase()] || "";
async function reducirFoto(f, lado = 1280, cuadrada = false) {
  const im = await abreFoto(f);
  // Al redibujarla también se pierde la ubicación GPS.
  const c = document.createElement("canvas"), w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
  if (cuadrada) { const l = Math.min(w, h); c.width = c.height = Math.min(lado, l); c.getContext("2d").drawImage(im, (w - l) / 2, (h - l) / 2, l, l, 0, 0, c.width, c.height); return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(Error(MENSAJES.archivo)), "image/jpeg", .8)); }
  const k = Math.min(1, lado / Math.max(w, h));
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(Error(MENSAJES.archivo)), "image/jpeg", .76));
}
const SEG = 30, MAXV = 25 * 1048576;
async function reducirVideo(f, avance) {
  const v = document.createElement("video"), u = URL.createObjectURL(f);
  v.muted = v.playsInline = true; v.src = u;
  const orig = () => { if (f.size > MAXV) throw Error("El vídeo pesa demasiado y este navegador no puede reducirlo. Sube uno más corto."); return f.type ? f : new Blob([f], { type: tipoVideo(f) }); };
  try {
    await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; setTimeout(no, 15000); });
    const mime = window.MediaRecorder && HTMLCanvasElement.prototype.captureStream && ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp8", "video/webm"].find(m => MediaRecorder.isTypeSupported(m));
    if (!mime || (f.type === "video/mp4" && f.size < 5e6 && v.duration <= SEG + 1)) return orig();
    const k = Math.min(1, 854 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement("canvas"), par = n => Math.max(2, Math.round(n * k / 2) * 2);
    c.width = par(v.videoWidth); c.height = par(v.videoHeight);
    const x = c.getContext("2d"), rec = new MediaRecorder(c.captureStream(30), { mimeType: mime, videoBitsPerSecond: 1.4e6 }), partes = [], fin = Math.min(SEG, v.duration || SEG);
    rec.ondataavailable = e => e.data.size && partes.push(e.data);
    const listo = new Promise((ok, no) => { rec.onstop = ok; rec.onerror = no; });
    x.drawImage(v, 0, 0, c.width, c.height); rec.start(1000); await v.play();
    await new Promise((ok, no) => {
      let t0 = performance.now();
      const paso = () => { x.drawImage(v, 0, 0, c.width, c.height); avance(Math.min(99, Math.round(v.currentTime / fin * 100)));
        if (v.ended || v.currentTime >= fin) return ok(); if (performance.now() - t0 > fin * 3000 + 15000) return no(); requestAnimationFrame(paso); };
      paso();
    });
    v.pause(); rec.stop(); await listo;
    const b = new Blob(partes, { type: mime.split(";")[0] });
    return b.size > 1000 && b.size <= MAXV ? b : orig();
  } catch (e) { if (e instanceof Error && e.message.startsWith("El vídeo")) throw e; return orig(); }
  finally { v.pause(); URL.revokeObjectURL(u); }
}

// ---------- Utilidades de vista ----------
const fecha = f => f ? new Date(f + "T12:00").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }) : "";
const cuando = d => { const n = MOTOR.dif(d, D.hoy); return n <= 0 ? "Hoy" : n === 1 ? "Ayer" : n < 7 ? `Hace ${n} días` : fecha(d); };
const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const BOLA = `<svg class="bola" viewBox="0 0 200 200" aria-hidden="true"><use href="#cuerpo" width="200" height="200"/><use href="#lineas" width="200" height="200"/><use href="#luz" width="200" height="200"/></svg>`;
const ARO = `<svg class="aro" viewBox="0 0 40 46"><path d="M8 14L13 43M20 14V44M32 14L27 43M10 26H30M12 36H28" stroke="#fff" stroke-width="2"/><path d="M3 12H37" stroke="#ff8a00" stroke-width="6" stroke-linecap="round"/></svg>`;
const vacio = (t, p) => `<div class="vacio"><h3>${t}</h3><p>${p}</p></div>`;
const cara = (p, t = 44) => `<img class="cara" src="${esc(p.foto ? url(p.foto) : CARA.sinFoto(p))}" ${p.foto && !demo ? 'crossorigin="anonymous"' : ""} width="${t}" height="${t}" alt="" loading="lazy">`;
const doble = a => !!(a.entreno || a.tipo === "pista");
// Las líneas "A | Ejercicio | 4 × 12 | RIR 2 | Nota" salen como fichas; lo demás, como texto.
const detalle = t => { let s = "", txt = []; const suelta = () => { const x = txt.join("\n").trim(); if (x) s += `<p class="detalle">${esc(x)}</p>`; txt = []; };
  for (const l of String(t || "").split("\n")) { const c = l.split("|").map(x => x.trim()); if (c.length < 3) { if (s.endsWith("</li>")) s += "</ul>"; txt.push(l); continue; }
    suelta(); if (!s.endsWith("</li>")) s += `<ul class="ejer">`; s += `<li><span>${esc(c[0])}</span><div><b>${esc(c[1])}</b>${c[4] ? `<small>${esc(c[4])}</small>` : ""}</div><p><b>${esc(c[2])}</b>${c[3] ? `<small>${esc(c[3]).replace(/(\d) (s|min)\b/g, "$1\u00a0$2")}</small>` : ""}</p></li>`; }
  if (s.endsWith("</li>")) s += "</ul>"; suelta(); return s; };
const chips = (acc, op, sel) => `<div class="chips">${Object.entries(op).map(([k, v]) => `<button data-a="${acc}" data-id="${k}" aria-pressed="${k === sel}">${v}</button>`).join("")}</div>`;
// El código se queda en la dirección: así se puede reenviar o guardar en la pantalla de inicio.
const fijarEnlace = () => { if (!demo && codigo) history.replaceState(null, "", location.pathname + "#equipo=" + encodeURIComponent(codigo)); };
document.querySelector(".barra").addEventListener("click", e => { const a = e.target.closest("a"); if (a) { e.preventDefault(); $(a.getAttribute("href").slice(1)).scrollIntoView(); } });
const mio = () => C.P.get(yo.id);
const vivos = () => MOTOR.tanda(D.entrenos, D.hoy); // los entrenos del equipo de esta semana
const dia = f => new Date(f + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "long" });

const CLASES = { puntos: "Puntos", ...TIPOS, racha: "Racha", equipo: "Entrenos del equipo" };
function tabla(per = periodo, cl = clase, c = C) {
  const [a, b] = per === "semana" ? [c.inicio, "9"] : ["0", "9"];
  const L = [...c.P.values()].map(p => {
    const A = p.A.filter(x => x.dia >= a && x.dia <= b && x.tipo === cl);
    const n = cl === "puntos" ? p.puntos(a, b) : cl === "racha" ? p.racha : cl === "equipo" ? vivos().filter(e => p.marcados.has(e.id)).length : cl === "tiro" ? suma(A, x => x.metidos || 0) : suma(A, x => x.minutos);
    const t = suma(A, x => x.tirados || 0);
    return { p, n, extra: cl === "tiro" && t ? `${Math.round(n / t * 100)} % de acierto` : cl === "racha" ? `Récord: ${p.mejor}` : cl === "equipo" ? `${vivos().length - n} sin hacer` : "" };
  }).sort((x, y) => y.n - x.n || x.p.nombre.localeCompare(y.p.nombre, "es"));
  L.forEach((x, i) => x.pos = i && L[i - 1].n === x.n ? L[i - 1].pos : i + 1);
  return L;
}
const unidad = (n, cl = clase) => cl === "puntos" ? "puntos" : cl === "tiro" ? "canastas" : cl === "racha" ? n === 1 ? "día" : "días" : cl === "equipo" ? n === 1 ? "hecho" : "hechos" : "min";

function puerta(error = "") {
  document.body.className = "fuera";
  $("tabs").hidden = $("main").hidden = $("salir").hidden = $("coach").hidden = $("mas").hidden = true;
  $("heroe").innerHTML = `<form class="puerta" id="fEntrar"><h2>Entrena, sube y gana</h2>
    <label for="nombre">Tu nombre y apellido</label><input id="nombre" list="lista" minlength="2" maxlength="60" required autocomplete="name">
    <datalist id="lista">${D.jugadoras.map(j => `<option value="${esc(j.nombre)}">`).join("")}</datalist>
    ${codigo ? "" : `<label for="codigo">Código del equipo</label><input id="codigo" required autocomplete="off" autocapitalize="none">`}
    <p class="error" role="alert">${esc(error)}</p><button class="pri">Entrar</button><p class="nota">Usa siempre el mismo nombre para que tus puntos se sumen juntos.</p></form>`;
  enviar($("fEntrar"), async () => {
    const c = codigo || $("codigo").value.trim(), j = await rpc("gb_entrar", { p_codigo: c, p_nombre: $("nombre").value });
    codigo = c; if (!demo) mem.set("codigo", c);
    yo = j; mem.set("yo", JSON.stringify(j)); await cargar(); scrollTo(0, 0); if (!mio().foto && !mio().avatar) abrirPerfil();
  });
}
function enviar(form, f, cierra = true) {
  form.onsubmit = async e => {
    e.preventDefault();
    const b = form.querySelector(".pri"), er = form.querySelector(".error"), t = b.textContent;
    if (b.disabled) return;
    b.disabled = true; b.textContent = "Un momento…"; er.textContent = "";
    try { await f(b); if (cierra) form.closest("dialog")?.close(); } catch (x) { er.textContent = x.message; er.scrollIntoView({ block: "center" }); }
    b.disabled = false; b.textContent = t;
  };
}

const reacciones = a => Object.entries(REAC).map(([k, v]) => { const L = D.reacciones.filter(r => r.actividad === a.id && r.tipo === k); return `<button data-a="reac" data-id="${+a.id}" data-t="${k}" aria-label="${v[1]}, ${L.length}" title="${v[1]}" aria-pressed="${L.some(r => r.jugadora === yo.id)}">${v[0]}${L.length ? ` <b>${L.length}</b>` : ""}</button>`; }).join("");
const comentariosDe = id => (D.comentarios || []).filter(x => x.actividad === id);
// En el muro sale el último; el resto se abre al tocar.
const resumenComentarios = id => { const L = comentariosDe(id), u = L.at(-1); return `${u ? `<p><b>${esc(C.P.get(u.jugadora).nombre.split(" ")[0])}</b> ${esc(u.texto)}</p>` : ""}<button class="liso" data-a="comentar" data-id="${+id}">${L.length > 1 ? `Ver los ${L.length} comentarios` : L.length ? "Responder" : "Comentar"}</button>`; };
// Columnas hechas a mano: con "columns" de CSS, el iPhone pinta los vídeos fuera de sitio, encima del ranking.
const estrecha = matchMedia("(max-width:900px)");
const columnas = L => { const n = estrecha.matches ? 2 : 3; return Array.from({ length: n }, (_, i) => `<div>${L.filter((_, k) => k % n === i).join("")}</div>`).join(""); };
estrecha.addEventListener("change", () => { if (yo && C) pintar("muro"); });
const persecucion = () => {
  const L = tabla("semana", "puntos"), i = L.findIndex(x => x.p.id === yo.id), m = L[i], sup = [...L.slice(0, i)].reverse().find(x => x.n > m.n), inf = L.slice(i + 1).find(x => x.n < m.n);
  if (m.n <= 0) return L[0].n > 0 ? `Esta semana manda ${esc(L[0].p.nombre)} con ${L[0].n} puntos. ${m.n < 0 ? `Tú vas con ${m.n}.` : "Tú aún no has sumado."}` : "Semana nueva y nadie ha sumado todavía. Estrénala tú.";
  if (!sup) return L.some(x => x !== m && x.n === m.n) ? "Vas primera esta semana, pero empatada." : inf ? `Vas primera esta semana. ${esc(inf.p.nombre)} está a ${m.n - inf.n} puntos.` : "Vas primera esta semana.";
  return `Vas ${m.pos}.ª esta semana, a ${pl(sup.n - m.n, "punto", "puntos")} de ${esc(sup.p.nombre)}.`;
};
const abiertos = new Map();
const VISTAS = {
  heroe() {
    const p = mio(), n = p.puntos(C.inicio);
    return `<div class="saluda"><div class="hola"><button data-a="perfil" aria-label="Cambiar mi foto">${cara(p, 72)}<span>Cambiar</span></button><h2>Hola, ${esc(yo.nombre.split(" ")[0])}</h2></div><p>${persecucion()}</p>${D.apuestas.filter(x => x.retada === yo.id && x.estado === "pendiente").map(x => `<div class="aviso-reto"><p><b>${esc(C.P.get(x.reta).nombre)} te reta por ${+x.puntos} puntos</b>${esc(x.texto)}</p><div class="fila"><button class="pri" data-a="acepta" data-id="${+x.id}">Acepto</button><button class="liso" data-a="rechaza" data-id="${+x.id}">Paso</button></div></div>`).join("")}<div class="fila"><button class="pri" data-a="irEntrenos">Ver entrenos</button><button class="sec" data-a="subir">Subir el mío</button>${clave ? `<button class="liso" data-a="irCarga">Ver la carga</button>` : ""}</div></div>
      <dl class="cuenta"><div><dd>${n}</dd><dt>puntos esta semana</dt></div><div><dd>${p.racha}</dd><dt>${p.racha === 1 ? "día" : "días"} de racha</dt></div></dl>`;
  },
  // Sale la semana en que llegan entrenos nuevos, hasta que se cierra o se hacen todos.
  nuevas() {
    const E = vivos(), s = E.length ? MOTOR.suSemana(E[0]) : "";
    if (s !== C.inicio || mem.get("nuevas") === s || E.length === D.entrenos.length || E.every(e => mio().marcados.has(e.id))) return "";
    return `<button data-a="irEntrenos">${BOLA}<span><b>¡Nuevas sesiones!</b><small>${pl(E.length, "entreno", "entrenos")} para esta semana</small></span></button><button data-a="cierraNuevas" aria-label="Cerrar el aviso">×</button>`;
  },
  cinta() {
    const n = new Map(D.jugadoras.map(j => [j.id, j.nombre])), L = [...D.apuestas.filter(x => x.estado === "aceptada").slice(0, 3).map(x => `${esc(n.get(x.reta))} contra ${esc(n.get(x.retada))}: ${+x.puntos} puntos en juego`), ...D.actividades.slice(0, 8).map(a => `${esc(n.get(a.jugadora))}: ${+a.minutos} min de ${TIPOS[a.tipo].toLowerCase()}`)];
    const u = (L.length ? L : ["Granada Baloncesto", "Entrena, sube y gana"]).map(t => `<span>${t}</span>${BOLA}`).join("").repeat(L.length > 3 ? 1 : 4);
    return u + u;
  },
  ranking() {
    const L = tabla(), max = Math.max(1, L[0]?.n || 0), con = L.filter(x => x.n > 0), podio = con.slice(0, 3), R = PUNTOS, fijo = clase === "racha" || clase === "equipo";
    const fila = x => { const t = clase === "equipo" ? x.n / Math.max(1, vivos().length) : Math.max(0, x.n / max); return `<article class="jug ${x.p.id === yo.id ? "soy" : ""}">
      <div class="quien"><h3><span>${x.pos}</span> ${cara(x.p)} ${esc(x.p.nombre)}${x.p.id === yo.id ? " (tú)" : ""}</h3><p><b>${x.n}</b> ${unidad(x.n)}${x.extra ? `<small>${x.extra}</small>` : ""}</p></div>
      <div class="pista" aria-hidden="true"><i style="width:calc((100% - 62px)*${t} + 20px)"></i><span style="left:calc((100% - 62px)*${t})">${BOLA}</span>${ARO}</div>
      ${clase === "equipo" ? `<ul>${vivos().map(e => `<li class="${x.p.marcados.has(e.id) ? "si" : ""}" aria-label="Entreno ${+e.num}, ${x.p.marcados.has(e.id) ? "hecho" : "sin hacer"}">${+e.num}</li>`).join("")}</ul>` : ""}
      ${clave ? `<button class="liso" data-a="borraJugadora" data-id="${+x.p.id}">Quitar del equipo</button>` : ""}</article>`; };
    return `<div class="cab"><h2>Ranking</h2>${fijo ? "" : chips("periodo", { semana: "Esta semana", temporada: "Temporada" }, periodo)}</div>${chips("clase", CLASES, clase)}
      ${podio.length ? `<ol class="podio">${podio.map((x, i) => `<li class="p${i + 1}">${cara(x.p, 64)}<b>${esc(x.p.nombre)}</b>${i ? "" : BOLA}<div style="--h:${Math.max(.35, x.n / max)}"><strong>${x.pos}</strong><span>${x.n} ${unidad(x.n)}</span></div></li>`).join("")}</ol>` : vacio("Nadie ha sumado todavía", "El primer entreno que subas te pone líder.")}
      ${podio.length ? `<div class="fila centro"><button class="pri" data-a="compartir">Compartir por WhatsApp</button><button class="sec res" data-a="resumen">Resumen de la semana</button></div>` : `<div class="fila centro"><button class="sec res" data-a="resumen">Resumen de la semana</button></div>`}
      ${clase === "puntos" ? `<div class="camino"><canvas id="camino" role="img" aria-label="Camino de puntos. Las posiciones están en la lista de abajo."></canvas><button class="pri" data-a="compartirCamino">Compartir el camino</button></div>` : ""}
      ${L.map(fila).join("")}
      ${C.mvps.length ? `<h3 class="sub">MVP de cada semana</h3><ul class="mvps">${C.mvps.slice(0, 8).map(m => `<li>${BOLA}<div><b>${m.nombres.map(esc).join(" y ")}</b><span>Semana del ${new Date(m.inicio + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "long" })}, ${m.puntos} puntos</span></div></li>`).join("")}</ul>` : ""}
      <details class="reglas"><summary>Cómo se suman puntos</summary><ul><li>${R.actividad} puntos por entreno, más ${R.cada5min} por cada 5 minutos, hasta ${R.maxMinutos} minutos.</li><li>Un paseo o actividad moderada: ${R.paseo} puntos, más ${R.cada5min} por cada ${R.paseoCada} minutos, hasta ${R.maxMinutos}.</li><li>${R.prueba} más si lleva foto o vídeo.</li><li>Los entrenos del equipo y la pista presencial valen el doble.</li><li>El botón de «hecho» no da puntos: se suman al subirlo con foto o vídeo.</li><li>En los retos entre jugadoras, la ganadora suma los puntos apostados y la otra los pierde.</li><li>Cada entreno del equipo se puede subir una vez por semana.</li><li>Para la meta del equipo cuentan hasta ${R.maxAlDia} sesiones al día por persona, más los entrenos del equipo. La pista presencial y los paseos no cuentan.</li><li>La semana va de miércoles a miércoles: el ranking semanal empieza de cero cada miércoles a las 00:00.</li><li>${R.racha} más por día desde el tercero de racha. Un día de descanso no la rompe; dos, sí.</li><li>Los puntos de cada reto que completes.</li><li>Puntúan ${R.maxAlDia} entrenos al día como máximo. Descansar también es entrenar.</li></ul></details>`;
  },
  muro() {
    const J = new Map(D.jugadoras.map(j => [j.id, j])), E = new Map(D.entrenos.map(e => [e.id, e]));
    return `<div class="cab"><h2>Muro</h2><button class="pri" data-a="subir">Subir entreno</button></div>${clave ? `<p class="uso">Espacio usado: ${Math.round(suma(D.actividades, a => a.bytes) / 1048576)} MB de 1000 MB</p>` : ""}` +
      (D.actividades.length ? `<div class="rejilla">${columnas(D.actividades.slice(0, tope).map(a => { const j = J.get(a.jugadora), n = esc(j.nombre), e = E.get(a.entreno), pts = C.P.get(a.jugadora).porAct.get(a.id); return `<article class="post ${a.medio && !a.falta ? a.medio : "nada"}">
        ${a.falta ? `<div class="marco plano"><b>${+a.minutos}</b><span>min de ${TIPOS[a.tipo].toLowerCase()}. ${a.medio === "video" ? "El vídeo" : "La foto"} vuelve a finales de enero</span>${a.mia || clave ? `<button class="sec" data-a="reponer" data-id="${+a.id}">Ponerl${a.medio === "video" ? "o" : "a"} ya</button>` : ""}</div>`
          : a.medio === "video" ? `<div class="marco"><video data-src="${esc(url(a.archivo))}#t=0.1" controls playsinline preload="metadata" aria-label="Vídeo de ${n}"></video></div>`
          : a.medio ? `<button class="marco" data-a="ver" data-id="${+a.id}" aria-label="Ampliar la foto de ${n}"><img src="${esc(url(a.archivo))}" loading="lazy" alt="${n} entrenando"></button>`
          : `<div class="marco plano"><b>${+a.minutos}</b><span>min de ${TIPOS[a.tipo].toLowerCase()}</span></div>`}
        <h3 class="autora">${cara(j, 40)}<span>${n}</span></h3><p class="datos"><b>${TIPOS[a.tipo]}</b><span>${+a.minutos} min</span>${a.tirados ? `<span>${+a.metidos} de ${+a.tirados} tiros</span>` : ""}<span>+${pts} puntos${pts && doble(a) ? " (x2)" : ""}</span></p>
        ${e ? `<p>Entreno ${+e.num}: ${esc(e.titulo)}</p>` : ""}${a.texto ? `<p class="dice">${esc(a.texto)}</p>` : ""}<p class="cuando">${cuando(a.dia)}</p>
        <div class="reac">${reacciones(a)}</div><div class="coms" data-coms="${+a.id}">${resumenComentarios(a.id)}</div>${a.mia || clave ? `<button class="liso" data-a="borraActividad" data-id="${+a.id}">Borrar entreno</button>` : ""}</article>`; }))}</div>${D.actividades.length > tope ? `<button class="sec mas" data-a="mas">Ver más</button>` : ""}`
        : vacio("Aún no hay entrenos", "Sube el primero y estrena el muro."));
  },
  retos() {
    const p = mio(), act = D.retos.filter(r => r.hasta >= D.hoy);
    const orden = { aceptada: 0, pendiente: 1, resuelta: 2 }, ap = [...D.apuestas].sort((x, y) => orden[x.estado] - orden[y.estado] || y.id - x.id), vistas = ap.filter(x => x.estado !== "resuelta").concat(ap.filter(x => x.estado === "resuelta").slice(0, 6));
    const lado = (x, id) => { const j = C.P.get(id), g = x.ganadora === id; return `<div class="${x.estado === "resuelta" ? g ? "gana" : "pierde" : ""}">${cara(j, 72)}<b>${esc(j.nombre)}</b>${x.estado === "resuelta" ? `<small>${g ? "+" : "−"}${+x.puntos} puntos</small>` : ""}</div>`; };
    const apuesta = x => `<article class="apuesta ${x.estado}"><p class="est">${{ aceptada: "En juego", pendiente: "Esperando respuesta", resuelta: "Terminado" }[x.estado]}</p>
      <div class="vs">${lado(x, x.reta)}<strong>${+x.puntos}<small>puntos</small></strong>${lado(x, x.retada)}</div><p class="dice">${esc(x.texto)}</p>
      ${x.estado === "resuelta" ? `<p><b>Ha ganado ${esc(C.P.get(x.ganadora).nombre)}</b></p>` : ""}
      ${x.estado === "pendiente" && !clave ? `<div class="fila">${x.retada === yo.id ? `<button class="pri" data-a="acepta" data-id="${+x.id}">Acepto</button><button class="liso" data-a="rechaza" data-id="${+x.id}">Paso</button>` : x.reta === yo.id ? `<button class="liso" data-a="rechaza" data-id="${+x.id}">Retirar el reto</button>` : ""}</div>` : ""}
      ${clave ? `<div class="fila">${x.estado === "pendiente" ? `<button class="pri" data-a="modera" data-id="${+x.id}" data-t="aceptar">Darlo por aceptado</button>` : [x.reta, x.retada].filter(g => g !== x.ganadora).map(g => `<button class="pri" data-a="modera" data-id="${+x.id}" data-t="gana" data-g="${+g}">${x.ganadora ? "Corregir: gana" : "Gana"} ${esc(C.P.get(g).nombre)}</button>`).join("")}<button class="liso" data-a="modera" data-id="${+x.id}" data-t="anular">Anular</button></div>` : ""}</article>`;
    return `<div class="cab"><h2>Retos</h2><div class="fila"><button class="pri" data-a="retar">Retar a alguien</button>${clave ? `<button class="sec" data-a="reto">Crear reto de equipo</button>` : ""}</div></div>` +
      (vistas.length ? `<div class="lretos">${vistas.map(apuesta).join("")}</div>` : vacio("Nadie se ha picado todavía", "Reta a una compañera y apostad puntos. Iago decide quién gana.")) + (act.length ? `<h3 class="sub">Retos del equipo</h3>` : "") + (act.length ? `<div class="lretos">${act.map(r => { const m = p.retos.get(r.id), q = MOTOR.dif(D.hoy, r.hasta), h = [...C.P.values()].filter(x => x.retos.get(r.id).hecho);
      return `<article class="reto ${m.hecho ? "hecho" : ""}"><h3>${esc(r.titulo)}</h3><p>${r.desde > D.hoy ? "Empieza el " + esc(fecha(r.desde)) : q ? `Quedan ${pl(q, "día", "días")}` : "Acaba hoy"}. Vale ${+r.puntos} puntos.</p>
        <div class="pista" aria-hidden="true"><i style="width:calc((100% - 62px)*${Math.min(1, m.v / r.meta)} + 20px)"></i><span style="left:calc((100% - 62px)*${Math.min(1, m.v / r.meta)})">${BOLA}</span>${ARO}</div>
        <p><b>${m.hecho ? "¡Conseguido!" : `Llevas ${m.v} de ${+r.meta} ${esc(r.medida)}`}</b></p><p>${h.length ? "Lo han logrado: " + h.map(x => esc(x.nombre)).join(", ") : "Nadie lo ha logrado todavía."}</p>
        ${clave ? `<button class="liso" data-a="borraReto" data-id="${+r.id}">Borrar reto</button>` : ""}</article>`; }).join("")}</div>` : "");
  },
  entrenos() {
    // El entrenador ve además los que ha dejado preparados para otra semana.
    const E = [...vivos(), ...(clave ? D.entrenos.filter(e => MOTOR.suSemana(e) > C.inicio) : [])], h = mio().marcados, n = E.filter(e => h.has(e.id)).length;
    // Los que llevan fecha, el más nuevo primero; los que no, en su orden.
    const orden = [...E].sort((a, b) => (b.fecha || "").localeCompare(a.fecha || "") || a.num - b.num), L = orden.filter(e => !filtro || !h.has(e.id)), prox = orden.find(e => !h.has(e.id))?.id;
    return `<div class="cab"><h2>Entrenos</h2><div class="fila">${E.length ? `<p><b>${n}</b> ${n === 1 ? "hecho" : "hechos"}, <b>${E.length - n}</b> sin hacer. Valen x${PUNTOS.doble}.</p><button class="sec" data-a="filtro">${filtro ? "Ver todos" : "Ver solo los que me faltan"}</button>` : ""}${clave ? `<button class="pri" data-a="nuevo">Añadir entrenamiento</button>` : ""}</div></div>` +
      (L.slice(0, topeE).map(e => { const si = h.has(e.id), subido = mio().hechos.has(e.id), Q = [...C.P.values()].filter(x => x.marcados.has(e.id)), van = Q.length ? `${pl(Q.length, "persona ya lo ha hecho", "personas ya lo han hecho")}` : "";
        return `<details class="entreno ${si ? "hecho" : ""}" data-e="${+e.id}" ${(abiertos.get(e.id) ?? e.id === prox) ? "open" : ""}>
        <summary><span class="num">${+e.num}</span><span class="tit"><b>${esc(e.titulo)}</b><small>${e.fecha ? "Semana del " + esc(dia(MOTOR.suSemana(e))) : "Entrenamiento " + +e.num}${van ? " · " + van : ""}</small></span><span class="estado">${si ? BOLA + "Hecho" : "Sin hacer"}</span></summary>
        <div class="dentro">${detalle(e.detalle)}${e.archivo ? `<button class="lamina" data-a="lamina" data-id="${+e.id}" aria-label="Ampliar la ficha"><img src="${esc(url(e.archivo))}" loading="lazy" alt="Ficha del entrenamiento ${+e.num}"></button>` : ""}
        <button class="hecho-b" data-a="hecho" data-id="${+e.id}" aria-pressed="${si}" ${subido ? "disabled" : ""}><i aria-hidden="true"></i>${si ? "¡Hecho!" : "Marcar como hecho"}</button>
        <p class="van"><span>${Q.slice(0, 8).map(x => cara(x, 34)).join("")}</span>${van ? `¡${van}!` : "Sé la primera en hacerlo."}</p>
        <div class="fila">${mio().subido(e.id, D.hoy) ? `<p class="ya">Ya lo has subido esta semana</p>` : `<button class="pri" data-a="subir" data-id="${+e.id}">${subido ? "Subirlo otra vez" : "Subirlo y sumar puntos"}</button>`}
        ${/^https?:\/\//.test(e.enlace) ? `<a class="sec" href="${esc(e.enlace)}" target="_blank" rel="noopener">Ver vídeo o PDF</a>` : ""}
        ${clave ? `<button class="liso" data-a="editar" data-id="${+e.id}">Editar</button><button class="liso" data-a="borraEntreno" data-id="${+e.id}">Borrar</button>` : ""}</div></div></details>`; }).join("") + (L.length > topeE ? `<button class="sec mas" data-a="masEntrenos">Ver ${L.length - topeE} más</button>` : "")
        || (E.length ? vacio("Los tienes todos hechos", "Cuando haya uno nuevo, saldrá aquí.") : vacio("Todavía no hay entrenamientos", clave ? "Añade el primero con el botón de arriba." : "Cuando el entrenador suba el primero, aparecerá aquí.")));
  },
  metaEq() {
    const R = MOTOR.resumen(C, D, C.inicio), m = MOTOR.metaDe(C.inicio, PUNTOS), q = MOTOR.dif(D.hoy, mas(C.inicio, 7)), ya = R.sesiones >= m;
    return `<h2><b>${R.sesiones}</b> de ${m} sesiones</h2><p>${ya ? "¡Meta del equipo conseguida! Todo lo que venga ahora es propina." : `Es la meta del equipo para esta semana. ${q === 1 ? "Hoy es el último día" : `Quedan ${q} días`}.`} La pista presencial y los paseos no cuentan aquí.</p>
      <div class="bolas" aria-hidden="true">${Array.from({ length: m }, (_, i) => i < R.sesiones ? BOLA : "<i></i>").join("")}</div><p><b>${R.sumando} de ${D.jugadoras.length}</b> ya ${R.sumando === 1 ? "ha" : "han"} sumado esta semana.</p>`;
  },
  carga() {
    $("carga").hidden = !clave; if (!clave) return "";
    const S = [0, -7, -14].map(d => mas(C.inicio, d)), dat = (p, ini) => { const A = p.A.filter(a => a.dia >= ini && a.dia <= mas(ini, 6)), B = A.filter(a => RPE[a.id]), min = suma(B, a => a.minutos), ua = suma(B, a => a.minutos * RPE[a.id]); return { n: A.length, min: suma(A, a => a.minutos), ua, rpe: min ? (ua / min).toFixed(1).replace(".", ",") : "–", sin: A.length - B.length }; };
    const L = [...C.P.values()].map(p => ({ p, s: S.map(i => dat(p, i)), ult: p.A.at(-1)?.dia })).sort((a, b) => b.s[0].ua - a.s[0].ua || a.p.nombre.localeCompare(b.p.nombre, "es")), max = Math.max(1, ...L.flatMap(x => x.s.map(y => y.ua)));
    return `<div class="cab"><h2>Carga</h2><p>Solo la ves tú. Carga = minutos × esfuerzo.</p></div>` + L.map(({ p, s: [a, b, c], ult }) => { const d = ult ? MOTOR.dif(ult, D.hoy) : null;
      return `<article class="car"><h3>${cara(p, 40)} ${esc(p.nombre)}</h3><p class="ult ${d === null || d > 3 ? "ojo" : ""}">${d === null ? "Todavía no ha subido nada" : d === 0 ? "Último entreno: hoy" : d === 1 ? "Último entreno: ayer" : `Lleva ${d} días sin subir`}</p>
        <dl><div><dd>${a.ua}</dd><dt>carga</dt></div><div><dd>${a.n}</dd><dt>${a.n === 1 ? "sesión" : "sesiones"}</dt></div><div><dd>${a.min}</dd><dt>minutos</dt></div><div><dd>${a.rpe}</dd><dt>esfuerzo medio</dt></div></dl>
        <div class="sem">${[["Esta semana", a], ["La pasada", b], ["Hace dos", c]].map(([t, x]) => `<span>${t}</span><i><u style="width:${x.ua / max * 100}%"></u></i><b>${x.ua}</b>`).join("")}</div>${a.sin ? `<p class="nota">${pl(a.sin, "sesión", "sesiones")} sin esfuerzo anotado, fuera de la carga.</p>` : ""}</article>`; }).join("");
  },
  equipo() {
    $("equipo").hidden = !D.foto && !clave;
    return (D.foto ? `<img src="${esc(url(D.foto))}" alt="Foto del equipo" loading="lazy"><p>Vamos, equipo</p>` : "") + (clave ? `<label class="sec fichero">Cambiar la foto del equipo<input id="fEquipo" type="file" accept="image/*"></label>` : "");
  },
  duelo() {
    const p = mio(), otras = [...C.P.values()].filter(x => x.id !== yo.id), M = MOTOR.medallas(p, D);
    const arriba = tabla("temporada", "puntos"), i = arriba.findIndex(x => x.p.id === yo.id);
    const r = C.P.get(rival) && rival !== yo.id ? C.P.get(rival) : (arriba[i - 1] || arriba[i + 1])?.p;
    const min = t => x => suma(x.A.filter(a => a.tipo === t), a => a.minutos);
    const F = [["Puntos", x => x.puntos()], ["Entrenos", x => x.A.length], ["Racha récord", x => x.mejor], ["Canastas", x => suma(x.A, a => a.metidos || 0)], ["Min de fuerza", min("fuerza")], ["Min de aeróbico", min("aerobico")], ["Semanas MVP", x => x.mvp], ["Retos ganados", x => x.ganados]];
    return `<div class="cab"><h2>Cara a cara</h2>${r ? `<button class="pri" data-a="retar" data-id="${+r.id}">Retarla</button>` : ""}</div>` + (r ? `<div class="lados"><h3>${cara(p, 56)} ${esc(p.nombre)}</h3><div><label for="rival">Elige rival</label><select id="rival">${otras.sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map(x => `<option value="${+x.id}" ${x === r ? "selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select></div></div>
      <div class="duelo">${F.map(([t, f]) => { const a = f(p), b = f(r), m = Math.max(1, a, b); return `<div><b class="${a > b ? "gana" : ""}">${a}</b><i class="iz"><u style="width:${a / m * 100}%"></u></i><span>${t}</span><i><u style="width:${b / m * 100}%"></u></i><b class="${b > a ? "gana" : ""}">${b}</b></div>`; }).join("")}</div>` : vacio("Falta rival", "En cuanto entre otra jugadora podrás retarla."))
      + `<h3 class="sub">Tus medallas: ${M.filter(m => m[2] >= m[3]).length} de ${M.length}</h3><ul class="medallas">${M.map(([t, d, v, m]) => `<li class="${v >= m ? "si" : ""}"><div>${v >= m ? BOLA : `<span>${Math.min(v, m)}/${m}</span>`}</div><b>${t}</b><small>${d}</small></li>`).join("")}</ul>`;
  }
};
function pintar(...solo) {
  document.body.className = "";
  $("tabs").hidden = $("main").hidden = $("salir").hidden = $("coach").hidden = $("mas").hidden = false;
  $("coach").textContent = clave ? "Salir del modo entrenador" : "Soy el entrenador";
  for (const v of solo.length ? solo : Object.keys(VISTAS)) $(v).innerHTML = VISTAS[v]();
  if (!solo.length || solo.includes("muro")) videos();
  if (!solo.length || solo.includes("ranking")) camino();
  mover();
}

// ---------- Vídeos del muro ----------
// Cada vídeo se empieza a cargar cuando está a punto de verse, y se conserva al repintar para no descargarlo otra vez.
const VID = new Map(), cerca = new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting) { cerca.unobserve(x.target); x.target.src = x.target.dataset.src; } }), { rootMargin: "300px" });
function videos() {
  document.querySelectorAll("#muro video").forEach(v => { const s = v.dataset.src, g = VID.get(s); if (g) v.replaceWith(g); else VID.set(s, v); const x = g || v; if (!x.src) cerca.observe(x); });
}

// ---------- Camino ----------
let eCamino = null, turno = 0, visto = false;
const corta = d => new Date(d + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "long" });
async function camino() {
  const cv = $("camino"), t = ++turno; eCamino = null; if (!cv) return;
  const E = await CARA.prepara(tabla(periodo, "puntos").map(x => ({ nombre: x.p.nombre, n: x.n, j: x.p, img: x.p.foto ? url(x.p.foto) : CARA.sinFoto(x.p), yo: x.p.id === yo.id })), periodo === "semana" ? `Del miércoles ${corta(C.inicio)} al miércoles ${corta(mas(C.inicio, 7))}` : "Toda la temporada");
  if (t !== turno) return;
  eCamino = E; CARA.pinta(cv, E, visto || quieto.matches ? 1 : 0);
  if (visto || quieto.matches) return;
  new IntersectionObserver((en, ob) => { if (!en[0].isIntersecting) return; ob.disconnect(); if (t !== turno) return; visto = true; const t0 = performance.now();
    const paso = a => { if (t !== turno) return; const q = Math.max(0, Math.min(1, (a - t0) / 1600)); CARA.pinta(cv, E, 1 - (1 - q) ** 3); if (q < 1) requestAnimationFrame(paso); }; requestAnimationFrame(paso); }, { threshold: .3 }).observe(cv);
}

// ---------- Foto de perfil o avatar ----------
let pAv = "0-0-0-0", pFich = null, uCara = null;
function pintaPerfil() {
  if (uCara) { URL.revokeObjectURL(uCara); uCara = null; }
  $("pCara").src = pFich ? uCara = URL.createObjectURL(pFich) : CARA.uri(CARA.dibujo(pAv));
  const v = pAv.split("-");
  $("pPartes").innerHTML = CARA.PARTES.map((t, i) => `<fieldset><legend>${t}</legend><div class="partes">${[0, 1, 2, 3, 4, 5].map(k => { const w = [...v]; w[i] = k; const c = w.join("-"); return `<button type="button" data-av="${c}" aria-label="${t} ${k + 1}" aria-pressed="${!pFich && c === pAv}"><img src="${CARA.uri(CARA.dibujo(c))}" alt="" width="48" height="48"></button>`; }).join("")}</div></fieldset>`).join("");
}
function abrirPerfil() { pFich = null; pAv = mio().avatar || CARA.azar(); $("pFoto").value = ""; $("dPerfil").querySelector(".error").textContent = ""; pintaPerfil(); $("dPerfil").showModal(); $("dPerfil").scrollTop = 0; }
$("pPartes").addEventListener("click", e => { const b = e.target.closest("[data-av]"); if (b) { pFich = null; $("pFoto").value = ""; pAv = b.dataset.av; pintaPerfil(); } });
$("pAzar").onclick = () => { pFich = null; $("pFoto").value = ""; pAv = CARA.azar(); pintaPerfil(); };
$("pFoto").onchange = () => { if ($("pFoto").files[0]) { pFich = $("pFoto").files[0]; pintaPerfil(); } };
enviar($("dPerfil").querySelector("form"), async () => {
  const a = pFich ? await subir(await reducirFoto(pFich, 512, true)) : null;
  await rpc("gb_perfil", { ...base(), p_jugadora: yo.id, p_avatar: a ? null : pAv, p_archivo: a }); await cargar();
});

// El balón rueda y la palabra se desplaza en sentido contrario al hacer scroll.
const quieto = matchMedia("(prefers-reduced-motion: reduce)");
function mover() {
  if (quieto.matches) return;
  const y = Math.min(scrollY, innerHeight), x = y * innerWidth / innerHeight * .75, r = $("rueda").offsetWidth / 2;
  $("rueda").style.transform = `translateX(${-x}px)`;
  $("gira").setAttribute("transform", `rotate(${-x / r * 57.3 - 18} 100 100)`);
  $("palabra").style.transform = `translateX(${y * .12}px)`;
}
let pend = false;
addEventListener("scroll", () => { if (!pend) { pend = true; requestAnimationFrame(() => { pend = false; mover(); }); } }, { passive: true });
addEventListener("resize", mover); mover();

async function recalcula() {
  const [d, c] = await Promise.all([rpc("gb_cargar", base()), clave ? rpc("gb_carga", { p_entrenador: clave }).catch(e => { if (e.cod === "codigo_entrenador") { clave = null; mem.del("clave"); } return {}; }) : {}]);
  D = d; RPE = c || {};
  { const k = new Map(); [...D.entrenos].sort((a, b) => a.num - b.num).forEach(e => { const s = MOTOR.suSemana(e); k.set(s, (k.get(s) || 0) + 1); e.num = k.get(s); }); } // cada semana se numera desde el 1
  C = MOTOR.calcular(D, PUNTOS);
}
async function cargar() {
  await recalcula(); fijarEnlace();
  if (yo) yo = D.jugadoras.find(j => j.id === yo.id) || null;
  yo ? pintar() : puerta(); rescata();
}

// Las fotos que no se pudieron traer de Supabase pueden seguir guardadas en los móviles que ya las vieron.
// Una vez al día se buscan ahí y, si aparecen, se mandan al servidor nuevo.
async function rescata() {
  const L = D.actividades.filter(a => a.falta); if (demo || !L.length || mem.get("rescate") === D.hoy) return;
  mem.set("rescate", D.hoy); let n = 0;
  for (const a of L) try {
    const r = await fetch("https://gmlhsnjzhexoerptfefd.supabase.co/storage/v1/object/public/gmasb/" + a.archivo, { cache: "force-cache" }), b = r.ok && await r.blob();
    if (b && b.size === a.bytes) { await pide("/archivo/" + a.archivo, { method: "PUT", headers: { "Content-Type": b.type, "x-equipo": codigo }, body: b }); n++; }
  } catch {}
  if (n && !document.querySelector("dialog[open]")) await cargar();
}

// ---------- Subir entreno ----------
const fSub = $("dSubir").querySelector("form"), tipoSel = () => fSub.elements.tipo.value;
const nueva = () => ({ id: Infinity, jugadora: yo.id, entreno: +$("sEntreno").value || null, tipo: tipoSel(), minutos: Math.min(300, +$("sMin").value || 0), metidos: +$("sMet").value || 0, tirados: +$("sTir").value || 0, archivo: $("sArchivo").files[0] ? "x" : null, dia: $("sDia").value });
// Se ofrecen los entrenos de la semana del día elegido: los de ayer pueden ser los de la semana pasada.
function opciones(id) {
  const s = $("sEntreno"), E = MOTOR.tanda(D.entrenos, $("sDia").value), ids = E.map(e => String(e.id)).join();
  if (id === undefined) { if (s.dataset.ids === ids) return; const n = D.entrenos.find(e => e.id === +s.value)?.num; id = E.find(e => e.num === n)?.id; }
  s.dataset.ids = ids; s.innerHTML = `<option value="">Lo he hecho por mi cuenta</option>` + E.map(e => `<option value="${+e.id}" ${e.id === id ? "selected" : ""}>${+e.num}. ${esc(e.titulo)}</option>`).join("");
}
function previa() {
  opciones();
  $("sTiros").hidden = tipoSel() !== "tiro"; $("sMet").disabled = $("sTir").disabled = tipoSel() !== "tiro";
    $("sArchivoL").textContent = $("sEntreno").value ? "Añade tu foto o vídeo" : `Añade foto o vídeo: +${PUNTOS.prueba} puntos`;
  $("sNoMeta").hidden = !PUNTOS.noMeta.includes(tipoSel()); $("sNoMeta").textContent = `Suma ${tipoSel() === "paseo" ? "menos que un entreno" : "puntos"} y no cuenta para la meta de sesiones del equipo.`;
  // Los del equipo ya subidos en la semana de ese día no se pueden elegir.
  for (const o of $("sEntreno").options) if (o.value) { const e = D.entrenos.find(x => x.id === +o.value), si = mio().subido(e.id, $("sDia").value); o.disabled = si; o.textContent = `${e.num}. ${e.titulo}${si ? " (ya subido)" : ""}`; }
  const n = nueva(), c = MOTOR.calcular({ ...D, actividades: [...D.actividades, n] }, PUNTOS);
  $("sPuntos").textContent = n.minutos >= 5 ? `+${c.P.get(yo.id).puntos() - mio().puntos()} puntos` : "";
}
function abrirSubir(id) {
  fSub.reset(); fSub.querySelector(".error").textContent = ""; $("sFoto").hidden = $("sVideo").hidden = true; $("sArchivoL").classList.remove("cambia");
  { const dias = ["Hoy", "Ayer", "Anteayer"]; $("sDia").innerHTML = ""; for (let i = 0, d; (d = mas(D.hoy, -i)) >= (D.desde || mas(D.hoy, -2)); i++) $("sDia").add(new Option(dias[i] || corta(d), d)); } // el servidor dice hasta qué día se puede subir
  opciones(id ?? null); deEntreno(); previa(); $("dSubir").showModal();
}
// Al elegir un entreno del equipo se rellenan tipo y minutos, si se pueden deducir.
function deEntreno() {
  const e = D.entrenos.find(x => x.id === +$("sEntreno").value); if (!e) return;
  const t = /pista/i.test(e.titulo) ? "pista" : /carrera|fartlek|aer[oó]bic/i.test(e.titulo) ? "aerobico" : /fuerza/i.test(e.titulo) ? "fuerza" : /tiro/i.test(e.titulo) ? "tiro" : /movilidad/i.test(e.titulo) ? "movilidad" : null, m = +/(\d+) min/.exec(e.detalle.split("\n")[0])?.[1];
  if (t) fSub.elements.tipo.value = t; if (m >= 5 && m <= 300) $("sMin").value = m;
}
$("sEntreno").addEventListener("change", () => { deEntreno(); previa(); });
fSub.oninput = e => { if (e.target !== $("sArchivo")) { const t = $("sArchivoL").textContent; previa(); if ($("sArchivo").files[0]) $("sArchivoL").textContent = t; } };
let uPrevia = null, leida = null;
$("sArchivo").onchange = () => {
  const f = $("sArchivo").files[0], v = !!f && !!tipoVideo(f), er = fSub.querySelector(".error"); er.textContent = ""; leida = f && !v ? copia(f) : null; leida?.catch(() => {}); if (uPrevia) URL.revokeObjectURL(uPrevia); uPrevia = f ? URL.createObjectURL(f) : null;
  $("sFoto").hidden = !f || v; $("sVideo").hidden = !v; $("sFoto").removeAttribute("src"); $("sVideo").removeAttribute("src");
  $("sArchivoL").classList.toggle("cambia", !!f);
  // Si la foto no se puede abrir, se dice al momento y no al final.
  $("sFoto").onerror = () => { $("sFoto").hidden = true; const l = leida; l?.then(abreFoto).then(() => {}, e => { if (l === leida) { $("sArchivoL").classList.remove("cambia"); $("sArchivoL").textContent = e.message; } }); };
  if (f) $(v ? "sVideo" : "sFoto").src = uPrevia + (v ? "#t=0.1" : ""); previa(); if (f) $("sArchivoL").textContent = "Cambiar";
};
$("dSubir").addEventListener("close", () => $("sVideo").pause());
enviar(fSub, async b => {
  const n = nueva(), f = $("sArchivo").files[0], antes = tabla("semana", "puntos"), pAntes = mio().puntos(), pos = l => l.find(x => x.p.id === yo.id).pos;
  if (n.tipo === "tiro" && (n.metidos > n.tirados)) throw Error("No puedes meter más tiros de los que has tirado.");
  if (n.entreno && mio().subido(n.entreno, n.dia)) throw Error(MENSAJES.repetido);
  if (n.entreno && !f) throw Error(MENSAJES.prueba);
  const esf = +fSub.elements.esfuerzo.value; if (!esf) throw Error(MENSAJES.esfuerzo);
  let archivo = null;
  if (f) {
    const blob = tipoVideo(f) ? await reducirVideo(f, p => b.textContent = `Preparando el vídeo, ${p} %`) : await reducirFoto(await leida);
    b.textContent = "Subiendo…"; archivo = await subir(blob);
  }
  const t = n.tipo === "tiro" && n.tirados > 0;
  await rpc("gb_publicar", { ...base(), p_jugadora: yo.id, p_entreno: n.entreno, p_tipo: n.tipo, p_minutos: n.minutos, p_metidos: t ? n.metidos : null, p_tirados: t ? n.tirados : null, p_texto: $("sTexto").value.trim(), p_dia: n.dia, p_archivo: archivo, p_esfuerzo: esf });
  await cargar();
  const ahora = tabla("semana", "puntos"), mia = ahora.find(x => x.p.id === yo.id), pasadas = antes.filter(x => x.pos < pos(antes) && ahora.find(y => y.p.id === x.p.id)?.n < mia.n).map(x => x.p.nombre);
  $("canTxt").textContent = `¡Canasta! +${mio().puntos() - pAntes} puntos`;
  $("canSub").textContent = pasadas.length ? `Has adelantado a ${pasadas.join(", ")}.` : persecucionTexto();
  { const s = MOTOR.resumen(C, D, C.inicio).sesiones, m = MOTOR.metaDe(C.inicio, PUNTOS); $("canSub").textContent += s >= m ? " ¡Meta del equipo conseguida!" : ` El equipo lleva ${s} de ${m} sesiones.`; }
  $("dCanasta").showModal();
});
const persecucionTexto = () => { const t = document.createElement("template"); t.innerHTML = persecucion(); return t.content.textContent; };

// ---------- Entrenador ----------
function abrirEntreno(e) {
  editando = e || null; const d = $("dEntreno"); d.querySelector("form").reset(); d.querySelector(".error").textContent = "";
  $("tEntreno").textContent = e ? "Editar entrenamiento " + e.num : "Nuevo entrenamiento";
  $("eTitulo").value = e?.titulo || ""; $("eFecha").value = e ? e.fecha || "" : D.hoy; $("eDetalle").value = e?.detalle || ""; $("eEnlace").value = e?.enlace || "";
  $("eQuitarL").hidden = !e?.archivo; d.showModal();
}
enviar($("dEntreno").querySelector("form"), async () => {
  const f = $("eImagen").files[0], a = f ? await subir(await reducirFoto(f)) : $("eQuitar").checked ? "" : null;
  await rpc("gb_guardar_entreno", { p_entrenador: clave, p_dispositivo: mem.get("disp"), p_id: editando?.id ?? null, p_titulo: $("eTitulo").value, p_fecha: $("eFecha").value || null, p_detalle: $("eDetalle").value.trim(), p_enlace: $("eEnlace").value.trim(), p_archivo: a });
  await cargar();
});
enviar($("dApuesta").querySelector("form"), async () => {
  await rpc("gb_retar", { p_codigo: codigo, p_reta: yo.id, p_retada: +$("aRival").value, p_texto: $("aTexto").value.trim(), p_puntos: +$("aPuntos").value });
  await cargar(); $("retos").scrollIntoView();
});
let comentando = null;
// Con el teclado abierto, la ventana ocupa solo el hueco visible y el botón no queda debajo.
const hueco = () => { const v = window.visualViewport, d = $("dComenta"); if (!v || !d.open) return; d.style.setProperty("--alto", v.height + "px"); d.style.setProperty("--arriba", v.offsetTop + "px"); };
window.visualViewport?.addEventListener("resize", hueco); window.visualViewport?.addEventListener("scroll", hueco);
function pintaComentarios() {
  const L = comentariosDe(comentando), caja = document.querySelector(`[data-coms="${comentando}"]`);
  if (caja) caja.innerHTML = resumenComentarios(comentando);
  $("oLista").innerHTML = L.map(x => { const p = C.P.get(x.jugadora); return `<li>${cara(p, 40)}<div><b>${esc(p.nombre)}</b> <small>${cuando(new Date(x.creada).toLocaleDateString("en-CA", { timeZone: "Europe/Madrid" }))}</small><p>${esc(x.texto)}</p>${x.mia || clave ? `<button class="liso" data-a="borraComentario" data-id="${+x.id}">Borrar</button>` : ""}</div></li>`; }).join("") || "<li>Todavía no hay comentarios. Escribe el primero.</li>";
  $("oLista").scrollTop = $("oLista").scrollHeight;
}
enviar($("dComenta").querySelector("form"), async () => {
  await rpc("gb_comentar", { ...base(), p_jugadora: yo.id, p_actividad: comentando, p_texto: $("oTexto").value }); $("oTexto").value = "";
  await recalcula(); pintaComentarios();
}, false);
enviar($("dReto").querySelector("form"), async () => {
  if ($("rHasta").value < $("rDesde").value) throw Error("El final tiene que ser después del principio.");
  await rpc("gb_guardar_reto", { p_entrenador: clave, p_titulo: $("rTitulo").value, p_tipo: $("rMedida").value === "canastas" ? "tiro" : $("rTipo").value, p_medida: $("rMedida").value, p_meta: +$("rMeta").value, p_desde: $("rDesde").value, p_hasta: $("rHasta").value, p_puntos: +$("rPuntos").value });
  await cargar();
});
enviar($("dCoach").querySelector("form"), async () => {
  const c = $("cClave").value.trim();
  if (!await rpc("gb_soy_entrenador", { p_entrenador: c })) throw Error(MENSAJES.codigo_entrenador);
  clave = c; mem.set("clave", c); await cargar(); $("entrenos").scrollIntoView();
});
$("rTipo").innerHTML = `<option value="">Cualquiera</option>` + Object.entries(TIPOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
$("sTipos").innerHTML = Object.entries(TIPOS).map(([k, v], i) => `<label><input type="radio" name="tipo" value="${k}" ${i ? "" : "checked"}><span>${v}</span></label>`).join("");

$("sEsf").innerHTML = Array.from({ length: 10 }, (_, i) => `<label><input type="radio" name="esfuerzo" value="${i + 1}"><span>${i + 1}</span></label>`).join("");

// ---------- Resumen semanal ----------
let sResumen = "pasada";
async function pintaResumen() {
  const ini = sResumen === "pasada" ? mas(C.inicio, -7) : C.inicio, R = MOTOR.resumen(C, D, ini), m = R.mvp[0], nom = id => C.P.get(id).nombre.split(" ")[0], hay = !!m;
  $("zChips").innerHTML = chips("semanaResumen", { pasada: "Semana pasada", esta: "Esta semana" }, sResumen);
  $("zCanvas").hidden = !hay; $("zNada").hidden = hay; $("dResumen").querySelector(".pri").hidden = !hay; if (!hay) return;
  await CARA.resumen($("zCanvas"), { ...R, titulo: `Del ${corta(ini)} al ${corta(mas(ini, 7))}`, meta: MOTOR.metaDe(ini, PUNTOS), acabada: ini < C.inicio, mvp: { j: m, img: m.foto ? url(m.foto) : CARA.sinFoto(m) }, mvpNombre: R.mvp.map(x => R.mvp.length > 1 ? x.nombre.split(" ")[0] : x.nombre).join(" y "), mvpPuntos: R.top[0].n,
    lineas: R.retos.length ? { titulo: "Retos ganados", l: R.retos.map(x => `${nom(x.ganadora)} le gana ${x.puntos} puntos a ${nom(x.ganadora === x.reta ? x.retada : x.reta)}`) } : { titulo: "Las primeras", l: R.top.slice(0, 3).map((x, i) => `${R.top.findIndex(y => y.n === x.n) + 1}. ${x.p.nombre}: ${x.n} puntos`) } });
}
async function compartirImagen(cv, nombre) {
  const b = await new Promise(ok => cv.toBlob(ok, "image/png")), f = b && new File([b], nombre, { type: "image/png" });
  if (!f) throw Error("No se ha podido crear la imagen.");
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== "AbortError") throw Error("No se ha podido compartir."); } }
  else { const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
}

const borrar = (que, t) => id => confirm(t + " No se puede deshacer.") && rpc("gb_borrar", { p_entrenador: clave, p_que: que, p_id: id }).then(cargar);
function textoRanking() {
  const L = tabla().filter(x => x.n > 0).slice(0, 5), t = clase === "racha" || clase === "equipo" ? CLASES[clase] : `${CLASES[clase]}, ${periodo === "semana" ? "esta semana" : "temporada"}`;
  return `Ranking G+B (${t})\n` + L.map(x => `${x.pos}. ${x.p.nombre}: ${x.n} ${unidad(x.n)}`).join("\n") + `\n\n¿Quién la alcanza? ${location.href}`;
}
const ACC = {
  perfil: () => abrirPerfil(),
  retar: id => {
    const L = [...C.P.values()].filter(x => x.id !== yo.id).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")); if (!L.length) throw Error("Todavía no hay nadie más a quien retar.");
    const d = $("dApuesta"); d.querySelector("form").reset(); d.querySelector(".error").textContent = "";
    $("aRival").innerHTML = `<option value="">Elige rival</option>` + L.map(x => `<option value="${+x.id}" ${x.id === id ? "selected" : ""}>${esc(x.nombre)}</option>`).join(""); d.showModal();
  },
  acepta: id => rpc("gb_responder", { p_codigo: codigo, p_jugadora: yo.id, p_id: id, p_acepta: true }).then(cargar),
  rechaza: id => confirm("¿Seguro? El reto desaparecerá.") && rpc("gb_responder", { p_codigo: codigo, p_jugadora: yo.id, p_id: id, p_acepta: false }).then(cargar),
  modera: (id, b) => { const t = b.dataset.t, g = t === "gana" ? +b.dataset.g : null; return confirm(t === "gana" ? `¿Gana ${C.P.get(g).nombre}? Se mueven los puntos.` : t === "anular" ? "¿Anular este reto? Desaparece, y los puntos vuelven a como estaban." : "¿Dar el reto por aceptado?") && rpc("gb_moderar", { p_entrenador: clave, p_id: id, p_accion: t, p_ganadora: g }).then(cargar); },
  hecho: async (id, b) => { const si = b.getAttribute("aria-pressed") !== "true"; b.disabled = true; abiertos.set(id, true);
    try { await rpc("gb_hecho", { p_codigo: codigo, p_jugadora: yo.id, p_entreno: id, p_hecho: si }); await recalcula(); } finally { b.disabled = false; } pintar("entrenos", "ranking"); },
  lamina: id => { const e = D.entrenos.find(x => x.id === id); $("vImg").src = url(e.archivo); $("vImg").alt = "Ficha: " + e.titulo; $("vTexto").textContent = e.titulo; $("dVer").showModal(); },
  compartirCamino: async () => { if (!eCamino) return; const cv = document.createElement("canvas"); CARA.pinta(cv, eCamino); await compartirImagen(cv, "camino-gb.png"); },
  resumen: async () => { sResumen = MOTOR.resumen(C, D, mas(C.inicio, -7)).mvp.length ? "pasada" : "esta"; $("dResumen").showModal(); await pintaResumen(); },
  semanaResumen: async v => { sResumen = v; await pintaResumen(); },
  compartirResumen: () => compartirImagen($("zCanvas"), "semana-gb.png"),
  cierraNuevas: () => { mem.set("nuevas", C.inicio); pintar("nuevas"); },
  irCarga: () => $("carga").scrollIntoView(),
  compartir: async () => {
    const text = textoRanking();
    if (navigator.share) { try { await navigator.share({ text }); } catch (e) { if (e.name !== "AbortError") throw Error("No se ha podido compartir."); } }
    else open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
  },
  subir: id => abrirSubir(id), irEntrenos: () => $("entrenos").scrollIntoView(), masEntrenos: () => { topeE = Infinity; pintar("entrenos"); }, nuevo: () => abrirEntreno(), editar: id => abrirEntreno(D.entrenos.find(e => e.id === id)),
  filtro: () => { filtro = !filtro; pintar("entrenos"); }, mas: () => { tope += 12; pintar("muro"); },
  periodo: v => { periodo = v; pintar("ranking"); }, clase: v => { clase = v; pintar("ranking"); },
  reac: async (id, b) => { await rpc("gb_reaccionar", { p_codigo: codigo, p_jugadora: yo.id, p_actividad: id, p_tipo: b.dataset.t }); await recalcula(); const a = D.actividades.find(x => x.id === id); if (a) b.closest(".reac").innerHTML = reacciones(a); },
  comentar: id => { const a = D.actividades.find(x => x.id === id), d = $("dComenta"); comentando = id; d.querySelector("form").reset(); d.querySelector(".error").textContent = "";
    $("oDe").textContent = `${C.P.get(a.jugadora).nombre}: ${TIPOS[a.tipo].toLowerCase()}, ${a.minutos} min`; d.showModal(); hueco(); pintaComentarios(); },
  borraComentario: async id => { if (!confirm("¿Borrar este comentario?")) return; await rpc("gb_borrar_comentario", { ...base(), p_entrenador: clave, p_id: id }); await recalcula(); pintaComentarios(); },
  ver: id => { const a = D.actividades.find(x => x.id === id), n = C.P.get(a.jugadora).nombre; $("vImg").src = url(a.archivo); $("vImg").alt = n + " entrenando"; $("vTexto").textContent = n + (a.texto ? ": " + a.texto : ""); $("dVer").showModal(); },
  reto: () => { const d = $("dReto"); d.querySelector("form").reset(); d.querySelector(".error").textContent = ""; $("rDesde").value = C.inicio; $("rHasta").value = mas(C.inicio, 6); d.showModal(); },
  reponer: (id, b) => {
    const i = document.createElement("input"); i.type = "file"; i.accept = "image/*,video/*"; i.hidden = true; document.body.append(i);
    i.onchange = async () => {
      const f = i.files[0]; i.remove(); if (!f) return; const t = b.textContent; b.disabled = true; b.textContent = "Subiendo…";
      try { const a = await subir(tipoVideo(f) ? await reducirVideo(f, p => b.textContent = `Preparando, ${p} %`) : await reducirFoto(f)); await rpc("gb_reponer", { ...base(), p_entrenador: clave, p_id: id, p_archivo: a }); await cargar(); }
      catch (x) { b.disabled = false; b.textContent = t; alert(x.message); }
    };
    i.click();
  },
  borraActividad: id => confirm("¿Borrar este entreno? No se puede deshacer.") && rpc("gb_borrar_actividad", { ...base(), p_entrenador: clave, p_id: id }).then(cargar),
  borraEntreno: borrar("entreno", "¿Borrar este entrenamiento? Lo que han subido las jugadoras se queda en el muro."),
  borraJugadora: borrar("jugadora", "¿Quitar a esta jugadora y todo lo que ha subido?"), borraReto: borrar("reto", "¿Borrar este reto y sus puntos?")
};
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const id = b.dataset.id; try { await ACC[b.dataset.a](/^\d+$/.test(id) ? +id : id, b); } catch (x) { alert(x.message); }
});
$("duelo").addEventListener("change", e => { if (e.target.id === "rival") { rival = +e.target.value; pintar("duelo"); $("rival").focus(); } });
$("equipo").addEventListener("change", async e => { const f = e.target.files?.[0]; if (!f) return; try { const a = await subir(await reducirFoto(f, 1500)); await rpc("gb_foto_equipo", { p_entrenador: clave, p_dispositivo: mem.get("disp"), p_archivo: a }); await cargar(); } catch (x) { alert(x.message); } });
$("entrenos").addEventListener("toggle", e => abiertos.set(+e.target.dataset.e, e.target.open), true);
$("dCanasta").addEventListener("close", () => { periodo = "semana"; clase = "puntos"; pintar("ranking"); $("ranking").scrollIntoView(); });
document.querySelectorAll("[data-cerrar]").forEach(b => b.onclick = () => b.closest("dialog").close());
$("coach").onclick = () => { if (clave) { clave = null; RPE = {}; mem.del("clave"); pintar(); } else { $("cClave").value = ""; $("dCoach").querySelector(".error").textContent = ""; $("dCoach").showModal(); } };
$("salir").onclick = () => { yo = null; mem.del("yo"); puerta(); scrollTo(0, 0); };

// El móvil puede guardar la página unos minutos o tenerla abierta días: al entrar y al volver
// se mira si hay versión nueva, y si no la hay se traen los datos recientes.
let mirada = 0;
async function alDia(volver) {
  if (demo || document.hidden || Date.now() - mirada < 30000 || document.querySelector("dialog[open]")) return;
  mirada = Date.now();
  try {
    const t = await (await fetch(location.pathname + location.search, { cache: "reload" })).text(), v = /app\.js\?v=(\w+)/.exec(t)?.[1];
    if (document.querySelector("dialog[open]")) return;
    if (v && !document.querySelector('script[src*="app.js"]').src.includes(v) && sessionStorage.getItem("gb-version") !== v) { sessionStorage.setItem("gb-version", v); return location.reload(); }
    if (volver && yo && ![...document.querySelectorAll("video")].some(x => !x.paused)) await cargar();
  } catch {} // Sin conexión: se queda lo que había.
}
document.addEventListener("visibilitychange", () => alDia(true)); addEventListener("pageshow", e => { if (e.persisted) alDia(true); }); alDia(false);

$("aviso").hidden = !demo;
{ const m = new Date().getMonth(), d = new Date().getDate(); $("gorro").toggleAttribute("hidden", !(m === 11 || m === 0 && d < 8)); } // gorro de Navidad, hasta el 7 de enero
try { yo = demo ? null : JSON.parse(mem.get("yo")); } catch {}
if (!codigo) puerta();
else {
  $("heroe").innerHTML = `<p>Cargando…</p>`;
  cargar().catch(e => {
    if (e.cod === "codigo_equipo") { codigo = null; mem.del("codigo"); puerta(e.message); }
    else $("heroe").innerHTML = `<p class="error">${esc(e.message)}</p>`;
  });
}
}
