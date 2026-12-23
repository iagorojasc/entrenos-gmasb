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

const TIPOS = { fuerza: "Fuerza", aerobico: "Aeróbico", tiro: "Tiro", movilidad: "Movilidad", deporte: "Otro deporte" };
const REAC = { vamos: "¡Vamos!", bestia: "Bestia", triple: "Triple" };
let codigo = demo ? "demo" : mem.get("codigo"), yo = null, clave = mem.get("clave"), editando = null, filtro = false, tope = 12, topeE = 5, periodo = "semana", clase = "puntos", rival = null;
let D = { entrenos: [], jugadoras: [], actividades: [], retos: [], reacciones: [] }, C = null;

// ---------- Servidor ----------
const MENSAJES = { codigo_equipo: "Ese código de equipo no es correcto.", codigo_entrenador: "La clave del entrenador no es correcta.", nombre: "Escribe tu nombre y apellido.", archivo: "No se ha podido subir la foto o el vídeo. Prueba con otro.", enlace: "El enlace tiene que empezar por https://", titulo: "Falta el título.", prueba: "Para que cuente un entreno del equipo hace falta una foto o un vídeo.", dia: "Solo puedes subir entrenos de hoy, ayer o anteayer.", permiso: "Solo puedes borrar lo que has subido tú desde este móvil." };
const cab = { apikey: CONFIG.key };
async function pide(ruta, o) {
  let r; try { r = await fetch(CONFIG.url + ruta, o); } catch { throw Error("No hay conexión. Inténtalo otra vez."); }
  const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch {}
  if (!r.ok) { const e = Error(MENSAJES[d?.message] || (ruta.startsWith("/storage") ? MENSAJES.archivo : "Algo ha fallado. Inténtalo otra vez.")); e.cod = d?.message; throw e; }
  return d;
}
const rpc = (fn, p) => demo ? DEMO(fn, p) : pide("/rest/v1/rpc/" + fn, { method: "POST", headers: { ...cab, "Content-Type": "application/json" }, body: JSON.stringify(p) });
const base = () => ({ p_codigo: codigo, p_dispositivo: mem.get("disp") });
const url = a => demo ? DEMO.url(a) : `${CONFIG.url}/storage/v1/object/public/gmasb/${encodeURIComponent(a)}`;
async function subir(blob) {
  const ext = { "image/jpeg": "jpg", "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" }[blob.type];
  if (!ext) throw Error(MENSAJES.archivo);
  const a = await rpc("gb_subida", { ...base(), p_ext: ext });
  if (demo) DEMO.subir(a, blob);
  else await pide("/storage/v1/object/gmasb/" + a, { method: "POST", headers: { ...cab, "Content-Type": blob.type, "cache-control": "max-age=31536000" }, body: blob });
  return a;
}
// Si falla el borrado del archivo, el registro ya no existe y nadie lo ve en la web.
const limpiar = async l => { if (l?.length && !demo) await pide("/storage/v1/object/gmasb", { method: "DELETE", headers: { ...cab, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: l }) }).catch(() => {}); };

// ---------- Fotos y vídeos: se reducen en el móvil antes de subir ----------
async function reducirFoto(f) {
  const u = URL.createObjectURL(f), im = new Image();
  try { im.src = u; await im.decode(); } catch { throw Error(MENSAJES.archivo); } finally { URL.revokeObjectURL(u); }
  // Al redibujarla también se pierde la ubicación GPS.
  const k = Math.min(1, 1280 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(Error(MENSAJES.archivo)), "image/jpeg", .76));
}
const SEG = 30, MAXV = 25 * 1048576;
async function reducirVideo(f, avance) {
  const v = document.createElement("video"), u = URL.createObjectURL(f);
  v.muted = v.playsInline = true; v.src = u;
  const orig = () => { if (f.size > MAXV) throw Error("El vídeo pesa demasiado y este navegador no puede reducirlo. Sube uno más corto."); return f; };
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
const chips = (acc, op, sel) => `<div class="chips">${Object.entries(op).map(([k, v]) => `<button data-a="${acc}" data-id="${k}" aria-pressed="${k === sel}">${v}</button>`).join("")}</div>`;
// El código se queda en la dirección: así se puede reenviar o guardar en la pantalla de inicio.
const fijarEnlace = () => { if (!demo && codigo) history.replaceState(null, "", location.pathname + "#equipo=" + encodeURIComponent(codigo)); };
document.querySelector(".barra").addEventListener("click", e => { const a = e.target.closest("a"); if (a) { e.preventDefault(); $(a.getAttribute("href").slice(1)).scrollIntoView(); } });
const mio = () => C.P.get(yo.id);

const CLASES = { puntos: "Puntos", ...TIPOS, racha: "Racha", equipo: "Entrenos del equipo" };
function tabla(per = periodo, cl = clase, c = C) {
  const [a, b] = per === "semana" ? [c.lunes, "9"] : ["0", "9"];
  const L = [...c.P.values()].map(p => {
    const A = p.A.filter(x => x.dia >= a && x.dia <= b && x.tipo === cl);
    const n = cl === "puntos" ? p.puntos(a, b) : cl === "racha" ? p.racha : cl === "equipo" ? D.entrenos.filter(e => p.hechos.has(e.id)).length : cl === "tiro" ? suma(A, x => x.metidos || 0) : suma(A, x => x.minutos);
    const t = suma(A, x => x.tirados || 0);
    return { p, n, extra: cl === "tiro" && t ? `${Math.round(n / t * 100)} % de acierto` : cl === "racha" ? `Récord: ${p.mejor}` : cl === "equipo" ? `${D.entrenos.length - n} sin hacer` : "" };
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
    yo = j; mem.set("yo", JSON.stringify(j)); await cargar(); scrollTo(0, 0);
  });
}
function enviar(form, f) {
  form.onsubmit = async e => {
    e.preventDefault();
    const b = form.querySelector(".pri"), er = form.querySelector(".error"), t = b.textContent;
    if (b.disabled) return;
    b.disabled = true; b.textContent = "Un momento…"; er.textContent = "";
    try { await f(b); form.closest("dialog")?.close(); } catch (x) { er.textContent = x.message; er.scrollIntoView({ block: "center" }); }
    b.disabled = false; b.textContent = t;
  };
}

const reacciones = a => Object.entries(REAC).map(([k, v]) => { const L = D.reacciones.filter(r => r.actividad === a.id && r.tipo === k); return `<button data-a="reac" data-id="${+a.id}" data-t="${k}" aria-pressed="${L.some(r => r.jugadora === yo.id)}">${v}${L.length ? ` <b>${L.length}</b>` : ""}</button>`; }).join("");
const persecucion = () => {
  const L = tabla("semana", "puntos"), i = L.findIndex(x => x.p.id === yo.id), m = L[i], sup = [...L.slice(0, i)].reverse().find(x => x.n > m.n), inf = L.slice(i + 1).find(x => x.n < m.n);
  if (!m.n) return L[0].n ? `Esta semana manda ${esc(L[0].p.nombre)} con ${L[0].n} puntos. Tú aún no has sumado.` : "Semana nueva y nadie ha sumado todavía. Estrénala tú.";
  if (!sup) return L.some(x => x !== m && x.n === m.n) ? "Vas primera esta semana, pero empatada." : inf ? `Vas primera esta semana. ${esc(inf.p.nombre)} está a ${m.n - inf.n} puntos.` : "Vas primera esta semana.";
  return `Vas ${m.pos}.ª esta semana, a ${pl(sup.n - m.n, "punto", "puntos")} de ${esc(sup.p.nombre)}.`;
};
const abiertos = new Map();
const VISTAS = {
  heroe() {
    const p = mio(), n = p.puntos(C.lunes);
    return `<div class="saluda"><h2>Hola, ${esc(yo.nombre.split(" ")[0])}</h2><p>${persecucion()}</p><div class="fila"><button class="pri" data-a="irEntrenos">Ver entrenos</button><button class="sec" data-a="subir">Subir el mío</button></div></div>
      <dl class="cuenta"><div><dd>${n}</dd><dt>puntos esta semana</dt></div><div><dd>${p.racha}</dd><dt>${p.racha === 1 ? "día" : "días"} de racha</dt></div></dl>`;
  },
  cinta() {
    const n = new Map(D.jugadoras.map(j => [j.id, j.nombre])), L = D.actividades.slice(0, 8).map(a => `${esc(n.get(a.jugadora))}: ${+a.minutos} min de ${TIPOS[a.tipo].toLowerCase()}`);
    const u = (L.length ? L : ["Granada Baloncesto", "Entrena, sube y gana"]).map(t => `<span>${t}</span>${BOLA}`).join("").repeat(L.length > 3 ? 1 : 4);
    return u + u;
  },
  ranking() {
    const L = tabla(), max = Math.max(1, L[0]?.n || 0), con = L.filter(x => x.n), podio = con.slice(0, 3), R = PUNTOS, fijo = clase === "racha" || clase === "equipo";
    const fila = x => { const t = clase === "equipo" ? x.n / Math.max(1, D.entrenos.length) : x.n / max; return `<article class="jug ${x.p.id === yo.id ? "soy" : ""}">
      <div class="quien"><h3><span>${x.pos}</span> ${esc(x.p.nombre)}${x.p.id === yo.id ? " (tú)" : ""}</h3><p><b>${x.n}</b> ${unidad(x.n)}${x.extra ? `<small>${x.extra}</small>` : ""}</p></div>
      <div class="pista" aria-hidden="true"><i style="width:calc((100% - 62px)*${t} + 20px)"></i><span style="left:calc((100% - 62px)*${t})">${BOLA}</span>${ARO}</div>
      ${clase === "equipo" ? `<ul>${[...D.entrenos].reverse().map(e => `<li class="${x.p.hechos.has(e.id) ? "si" : ""}" aria-label="Entreno ${+e.num}, ${x.p.hechos.has(e.id) ? "hecho" : "sin hacer"}">${+e.num}</li>`).join("")}</ul>` : ""}
      ${clave ? `<button class="liso" data-a="borraJugadora" data-id="${+x.p.id}">Quitar del equipo</button>` : ""}</article>`; };
    return `<div class="cab"><h2>Ranking</h2>${fijo ? "" : chips("periodo", { semana: "Esta semana", temporada: "Temporada" }, periodo)}</div>${chips("clase", CLASES, clase)}
      ${podio.length ? `<ol class="podio">${podio.map((x, i) => `<li class="p${i + 1}"><b>${esc(x.p.nombre)}</b>${i ? "" : BOLA}<div style="--h:${Math.max(.35, x.n / max)}"><strong>${x.pos}</strong><span>${x.n} ${unidad(x.n)}</span></div></li>`).join("")}</ol>` : vacio("Nadie ha sumado todavía", "El primer entreno que subas te pone líder.")}
      ${podio.length ? `<div class="fila centro"><button class="pri" data-a="compartir">Compartir por WhatsApp</button></div>` : ""}
      ${L.map(fila).join("")}
      ${C.mvps.length ? `<h3 class="sub">MVP de cada semana</h3><ul class="mvps">${C.mvps.slice(0, 8).map(m => `<li>${BOLA}<div><b>${m.nombres.map(esc).join(" y ")}</b><span>Semana del ${new Date(m.lunes + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "long" })}, ${m.puntos} puntos</span></div></li>`).join("")}</ul>` : ""}
      <details class="reglas"><summary>Cómo se suman puntos</summary><ul><li>${R.actividad} puntos por entreno, más ${R.cada5min} por cada 5 minutos, hasta ${R.maxMinutos} minutos.</li><li>${R.prueba} más si lleva foto o vídeo.</li><li>${R.entreno} más la primera vez que haces cada entreno del equipo.</li><li>${R.racha} más por día desde el tercero de racha. Un día de descanso no la rompe; dos, sí.</li><li>Los puntos de cada reto que completes.</li><li>Puntúan ${R.maxAlDia} entrenos al día como máximo. Descansar también es entrenar.</li></ul></details>`;
  },
  muro() {
    const J = new Map(D.jugadoras.map(j => [j.id, j.nombre])), E = new Map(D.entrenos.map(e => [e.id, e]));
    return `<div class="cab"><h2>Muro</h2><button class="pri" data-a="subir">Subir entreno</button></div>${clave ? `<p class="uso">Espacio usado: ${Math.round(suma(D.actividades, a => a.bytes) / 1048576)} MB de 1000 MB</p>` : ""}` +
      (D.actividades.length ? `<div class="rejilla">${D.actividades.slice(0, tope).map(a => { const n = esc(J.get(a.jugadora)), e = E.get(a.entreno), pts = C.P.get(a.jugadora).porAct.get(a.id); return `<article class="post ${a.medio || "nada"}">
        ${a.medio === "video" ? `<div class="marco"><video src="${esc(url(a.archivo))}#t=0.1" controls playsinline preload="metadata" aria-label="Vídeo de ${n}"></video></div>`
          : a.medio ? `<button class="marco" data-a="ver" data-id="${+a.id}" aria-label="Ampliar la foto de ${n}"><img src="${esc(url(a.archivo))}" loading="lazy" alt="${n} entrenando"></button>`
          : `<div class="marco plano"><b>${+a.minutos}</b><span>min de ${TIPOS[a.tipo].toLowerCase()}</span></div>`}
        <h3>${n}</h3><p class="datos"><b>${TIPOS[a.tipo]}</b><span>${+a.minutos} min</span>${a.tirados ? `<span>${+a.metidos} de ${+a.tirados} tiros</span>` : ""}<span>+${pts} puntos</span></p>
        ${e ? `<p>Entreno ${+e.num}: ${esc(e.titulo)}</p>` : ""}${a.texto ? `<p class="dice">${esc(a.texto)}</p>` : ""}<p class="cuando">${cuando(a.dia)}</p>
        <div class="reac">${reacciones(a)}</div>${a.mia || clave ? `<button class="liso" data-a="borraActividad" data-id="${+a.id}">Borrar</button>` : ""}</article>`; }).join("")}</div>${D.actividades.length > tope ? `<button class="sec mas" data-a="mas">Ver más</button>` : ""}`
        : vacio("Aún no hay entrenos", "Sube el primero y estrena el muro."));
  },
  retos() {
    const p = mio(), act = D.retos.filter(r => r.hasta >= D.hoy);
    $("retos").hidden = !act.length && !clave;
    return `<div class="cab"><h2>Retos</h2>${clave ? `<button class="pri" data-a="reto">Crear reto</button>` : ""}</div>` + (act.length ? `<div class="lretos">${act.map(r => { const m = p.retos.get(r.id), q = MOTOR.dif(D.hoy, r.hasta), h = [...C.P.values()].filter(x => x.retos.get(r.id).hecho);
      return `<article class="reto ${m.hecho ? "hecho" : ""}"><h3>${esc(r.titulo)}</h3><p>${r.desde > D.hoy ? "Empieza el " + esc(fecha(r.desde)) : q ? `Quedan ${pl(q, "día", "días")}` : "Acaba hoy"}. Vale ${+r.puntos} puntos.</p>
        <div class="pista" aria-hidden="true"><i style="width:calc((100% - 62px)*${Math.min(1, m.v / r.meta)} + 20px)"></i><span style="left:calc((100% - 62px)*${Math.min(1, m.v / r.meta)})">${BOLA}</span>${ARO}</div>
        <p><b>${m.hecho ? "¡Conseguido!" : `Llevas ${m.v} de ${+r.meta} ${esc(r.medida)}`}</b></p><p>${h.length ? "Lo han logrado: " + h.map(x => esc(x.nombre)).join(", ") : "Nadie lo ha logrado todavía."}</p>
        ${clave ? `<button class="liso" data-a="borraReto" data-id="${+r.id}">Borrar reto</button>` : ""}</article>`; }).join("")}</div>` : vacio("Sin retos esta semana", "Crea uno para picar al equipo."));
  },
  entrenos() {
    const h = mio().hechos, n = D.entrenos.filter(e => h.has(e.id)).length, L = D.entrenos.filter(e => !filtro || !h.has(e.id)), prox = [...D.entrenos].reverse().find(e => !h.has(e.id))?.id;
    return `<div class="cab"><h2>Entrenos</h2><div class="fila">${D.entrenos.length ? `<p><b>${n}</b> ${n === 1 ? "hecho" : "hechos"}, <b>${D.entrenos.length - n}</b> sin hacer</p><button class="sec" data-a="filtro">${filtro ? "Ver todos" : "Ver solo los que me faltan"}</button>` : ""}${clave ? `<button class="pri" data-a="nuevo">Añadir entrenamiento</button>` : ""}</div></div>` +
      (L.slice(0, topeE).map(e => { const si = h.has(e.id); return `<details class="entreno ${si ? "hecho" : ""}" data-e="${+e.id}" ${(abiertos.get(e.id) ?? e.id === prox) ? "open" : ""}>
        <summary><span class="num">${+e.num}</span><span class="tit"><b>${esc(e.titulo)}</b><small>Entrenamiento ${+e.num}${e.fecha ? " · " + esc(fecha(e.fecha)) : ""}</small></span><span class="estado">${si ? BOLA + "Hecho" : "Sin hacer"}</span></summary>
        <div class="dentro"><p class="detalle">${esc(e.detalle)}</p>${e.archivo ? `<img src="${esc(url(e.archivo))}" loading="lazy" alt="Imagen del entrenamiento ${+e.num}">` : ""}
        <div class="fila"><button class="pri" data-a="subir" data-id="${+e.id}">${si ? "Repetirlo" : "Ya lo he hecho"}</button>
        ${/^https?:\/\//.test(e.enlace) ? `<a class="sec" href="${esc(e.enlace)}" target="_blank" rel="noopener">Ver vídeo o PDF</a>` : ""}
        ${clave ? `<button class="liso" data-a="editar" data-id="${+e.id}">Editar</button><button class="liso" data-a="borraEntreno" data-id="${+e.id}">Borrar</button>` : ""}</div></div></details>`; }).join("") + (L.length > topeE ? `<button class="sec mas" data-a="masEntrenos">Ver los ${L.length - topeE} anteriores</button>` : "")
        || (D.entrenos.length ? vacio("Los tienes todos hechos", "Cuando haya uno nuevo, saldrá aquí.") : vacio("Todavía no hay entrenamientos", clave ? "Añade el primero con el botón de arriba." : "Cuando el entrenador suba el primero, aparecerá aquí.")));
  },
  duelo() {
    const p = mio(), otras = [...C.P.values()].filter(x => x.id !== yo.id), M = MOTOR.medallas(p, D);
    const arriba = tabla("temporada", "puntos"), i = arriba.findIndex(x => x.p.id === yo.id);
    const r = C.P.get(rival) && rival !== yo.id ? C.P.get(rival) : (arriba[i - 1] || arriba[i + 1])?.p;
    const min = t => x => suma(x.A.filter(a => a.tipo === t), a => a.minutos);
    const F = [["Puntos", x => x.puntos()], ["Entrenos", x => x.A.length], ["Racha récord", x => x.mejor], ["Canastas", x => suma(x.A, a => a.metidos || 0)], ["Min de fuerza", min("fuerza")], ["Min de aeróbico", min("aerobico")], ["Semanas MVP", x => x.mvp]];
    return `<div class="cab"><h2>Cara a cara</h2></div>` + (r ? `<div class="lados"><h3>${esc(p.nombre)}</h3><div><label for="rival">Elige rival</label><select id="rival">${otras.sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map(x => `<option value="${+x.id}" ${x === r ? "selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select></div></div>
      <div class="duelo">${F.map(([t, f]) => { const a = f(p), b = f(r), m = Math.max(1, a, b); return `<div><b class="${a > b ? "gana" : ""}">${a}</b><i class="iz"><u style="width:${a / m * 100}%"></u></i><span>${t}</span><i><u style="width:${b / m * 100}%"></u></i><b class="${b > a ? "gana" : ""}">${b}</b></div>`; }).join("")}</div>` : vacio("Falta rival", "En cuanto entre otra jugadora podrás retarla."))
      + `<h3 class="sub">Tus medallas: ${M.filter(m => m[2] >= m[3]).length} de ${M.length}</h3><ul class="medallas">${M.map(([t, d, v, m]) => `<li class="${v >= m ? "si" : ""}"><div>${v >= m ? BOLA : `<span>${Math.min(v, m)}/${m}</span>`}</div><b>${t}</b><small>${d}</small></li>`).join("")}</ul>`;
  }
};
function pintar(...solo) {
  document.body.className = "";
  $("tabs").hidden = $("main").hidden = $("salir").hidden = $("coach").hidden = $("mas").hidden = false;
  $("coach").textContent = clave ? "Salir del modo entrenador" : "Soy el entrenador";
  for (const v of solo.length ? solo : Object.keys(VISTAS)) $(v).innerHTML = VISTAS[v]();
  mover();
}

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

async function cargar() {
  D = await rpc("gb_cargar", base()); C = MOTOR.calcular(D, PUNTOS); fijarEnlace();
  if (yo) yo = D.jugadoras.find(j => j.id === yo.id) || null;
  yo ? pintar() : puerta();
}

// ---------- Subir entreno ----------
const fSub = $("dSubir").querySelector("form"), tipoSel = () => fSub.elements.tipo.value;
const nueva = () => ({ id: Infinity, jugadora: yo.id, entreno: +$("sEntreno").value || null, tipo: tipoSel(), minutos: Math.min(300, +$("sMin").value || 0), metidos: +$("sMet").value || 0, tirados: +$("sTir").value || 0, archivo: $("sArchivo").files[0] ? "x" : null, dia: $("sDia").value });
function previa() {
  $("sTiros").hidden = tipoSel() !== "tiro"; $("sMet").disabled = $("sTir").disabled = tipoSel() !== "tiro";
    $("sArchivoL").textContent = $("sEntreno").value ? "Añade tu foto o vídeo" : `Añade foto o vídeo: +${PUNTOS.prueba} puntos`;
  const n = nueva(), c = MOTOR.calcular({ ...D, actividades: [...D.actividades, n] }, PUNTOS);
  $("sPuntos").textContent = n.minutos >= 5 ? `+${c.P.get(yo.id).puntos() - mio().puntos()} puntos` : "";
}
function abrirSubir(id) {
  fSub.reset(); fSub.querySelector(".error").textContent = ""; $("sFoto").hidden = $("sVideo").hidden = true; $("sArchivoL").classList.remove("cambia");
  $("sEntreno").innerHTML = `<option value="">Lo he hecho por mi cuenta</option>` + D.entrenos.map(e => `<option value="${+e.id}" ${e.id === id ? "selected" : ""}>${+e.num}. ${esc(e.titulo)}</option>`).join("");
  $("sDia").innerHTML = ["Hoy", "Ayer", "Anteayer"].map((t, i) => `<option value="${mas(D.hoy, -i)}">${t}</option>`).join("");
  previa(); $("dSubir").showModal();
}
fSub.oninput = e => { if (e.target !== $("sArchivo")) { const t = $("sArchivoL").textContent; previa(); if ($("sArchivo").files[0]) $("sArchivoL").textContent = t; } };
let uPrevia = null;
$("sArchivo").onchange = () => {
  const f = $("sArchivo").files[0], v = f?.type.startsWith("video"); if (uPrevia) URL.revokeObjectURL(uPrevia); uPrevia = f ? URL.createObjectURL(f) : null;
  $("sFoto").hidden = !f || v; $("sVideo").hidden = !v; $("sFoto").removeAttribute("src"); $("sVideo").removeAttribute("src");
  $("sArchivoL").classList.toggle("cambia", !!f);
  if (f) $(v ? "sVideo" : "sFoto").src = uPrevia + (v ? "#t=0.1" : ""); previa(); if (f) $("sArchivoL").textContent = "Cambiar";
};
$("dSubir").addEventListener("close", () => $("sVideo").pause());
enviar(fSub, async b => {
  const n = nueva(), f = $("sArchivo").files[0], antes = tabla("semana", "puntos"), pAntes = mio().puntos(), pos = l => l.find(x => x.p.id === yo.id).pos;
  if (n.tipo === "tiro" && (n.metidos > n.tirados)) throw Error("No puedes meter más tiros de los que has tirado.");
  if (n.entreno && !f) throw Error(MENSAJES.prueba);
  let archivo = null;
  if (f) {
    const blob = f.type.startsWith("video") ? await reducirVideo(f, p => b.textContent = `Preparando el vídeo, ${p} %`) : await reducirFoto(f);
    b.textContent = "Subiendo…"; archivo = await subir(blob);
  }
  const t = n.tipo === "tiro" && n.tirados > 0;
  await rpc("gb_publicar", { ...base(), p_jugadora: yo.id, p_entreno: n.entreno, p_tipo: n.tipo, p_minutos: n.minutos, p_metidos: t ? n.metidos : null, p_tirados: t ? n.tirados : null, p_texto: $("sTexto").value.trim(), p_dia: n.dia, p_archivo: archivo });
  await cargar();
  const ahora = tabla("semana", "puntos"), mia = ahora.find(x => x.p.id === yo.id), pasadas = antes.filter(x => x.pos < pos(antes) && ahora.find(y => y.p.id === x.p.id)?.n < mia.n).map(x => x.p.nombre);
  $("canTxt").textContent = `¡Canasta! +${mio().puntos() - pAntes} puntos`;
  $("canSub").textContent = pasadas.length ? `Has adelantado a ${pasadas.join(", ")}.` : persecucionTexto();
  $("dCanasta").showModal();
});
const persecucionTexto = () => { const t = document.createElement("template"); t.innerHTML = persecucion(); return t.content.textContent; };

// ---------- Entrenador ----------
function abrirEntreno(e) {
  editando = e || null; const d = $("dEntreno"); d.querySelector("form").reset(); d.querySelector(".error").textContent = "";
  $("tEntreno").textContent = e ? "Editar entrenamiento " + e.num : "Nuevo entrenamiento";
  $("eTitulo").value = e?.titulo || ""; $("eFecha").value = e?.fecha || ""; $("eDetalle").value = e?.detalle || ""; $("eEnlace").value = e?.enlace || "";
  $("eQuitarL").hidden = !e?.archivo; d.showModal();
}
enviar($("dEntreno").querySelector("form"), async () => {
  const f = $("eImagen").files[0], a = f ? await subir(await reducirFoto(f)) : $("eQuitar").checked ? "" : null;
  await limpiar(await rpc("gb_guardar_entreno", { p_entrenador: clave, p_dispositivo: mem.get("disp"), p_id: editando?.id ?? null, p_titulo: $("eTitulo").value, p_fecha: $("eFecha").value || null, p_detalle: $("eDetalle").value.trim(), p_enlace: $("eEnlace").value.trim(), p_archivo: a }));
  await cargar();
});
enviar($("dReto").querySelector("form"), async () => {
  if ($("rHasta").value < $("rDesde").value) throw Error("El final tiene que ser después del principio.");
  await rpc("gb_guardar_reto", { p_entrenador: clave, p_titulo: $("rTitulo").value, p_tipo: $("rMedida").value === "canastas" ? "tiro" : $("rTipo").value, p_medida: $("rMedida").value, p_meta: +$("rMeta").value, p_desde: $("rDesde").value, p_hasta: $("rHasta").value, p_puntos: +$("rPuntos").value });
  await cargar();
});
enviar($("dCoach").querySelector("form"), async () => {
  const c = $("cClave").value.trim();
  if (!await rpc("gb_soy_entrenador", { p_entrenador: c })) throw Error(MENSAJES.codigo_entrenador);
  clave = c; mem.set("clave", c); pintar(); $("entrenos").scrollIntoView();
});
$("rTipo").innerHTML = `<option value="">Cualquiera</option>` + Object.entries(TIPOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
$("sTipos").innerHTML = Object.entries(TIPOS).map(([k, v], i) => `<label><input type="radio" name="tipo" value="${k}" ${i ? "" : "checked"}><span>${v}</span></label>`).join("");

const borrar = (que, t) => id => confirm(t + " No se puede deshacer.") && rpc("gb_borrar", { p_entrenador: clave, p_que: que, p_id: id }).then(limpiar).then(cargar);
function textoRanking() {
  const L = tabla().filter(x => x.n).slice(0, 5), t = clase === "racha" || clase === "equipo" ? CLASES[clase] : `${CLASES[clase]}, ${periodo === "semana" ? "esta semana" : "temporada"}`;
  return `Ranking G+B (${t})\n` + L.map(x => `${x.pos}. ${x.p.nombre}: ${x.n} ${unidad(x.n)}`).join("\n") + `\n\n¿Quién la alcanza? ${location.href}`;
}
const ACC = {
  compartir: async () => {
    const text = textoRanking();
    if (navigator.share) { try { await navigator.share({ text }); } catch (e) { if (e.name !== "AbortError") throw Error("No se ha podido compartir."); } }
    else open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
  },
  subir: id => abrirSubir(id), irEntrenos: () => $("entrenos").scrollIntoView(), masEntrenos: () => { topeE = Infinity; pintar("entrenos"); }, nuevo: () => abrirEntreno(), editar: id => abrirEntreno(D.entrenos.find(e => e.id === id)),
  filtro: () => { filtro = !filtro; pintar("entrenos"); }, mas: () => { tope += 12; pintar("muro"); },
  periodo: v => { periodo = v; pintar("ranking"); }, clase: v => { clase = v; pintar("ranking"); },
  reac: async (id, b) => { await rpc("gb_reaccionar", { p_codigo: codigo, p_jugadora: yo.id, p_actividad: id, p_tipo: b.dataset.t }); D = await rpc("gb_cargar", base()); C = MOTOR.calcular(D, PUNTOS); const a = D.actividades.find(x => x.id === id); if (a) b.closest(".reac").innerHTML = reacciones(a); },
  ver: id => { const a = D.actividades.find(x => x.id === id), n = C.P.get(a.jugadora).nombre; $("vImg").src = url(a.archivo); $("vImg").alt = n + " entrenando"; $("vTexto").textContent = n + (a.texto ? ": " + a.texto : ""); $("dVer").showModal(); },
  reto: () => { const d = $("dReto"); d.querySelector("form").reset(); d.querySelector(".error").textContent = ""; $("rDesde").value = C.lunes; $("rHasta").value = mas(C.lunes, 6); d.showModal(); },
  borraActividad: id => confirm("¿Borrar este entreno? No se puede deshacer.") && rpc("gb_borrar_actividad", { ...base(), p_entrenador: clave, p_id: id }).then(limpiar).then(cargar),
  borraEntreno: borrar("entreno", "¿Borrar este entrenamiento? Lo que han subido las jugadoras se queda en el muro."),
  borraJugadora: borrar("jugadora", "¿Quitar a esta jugadora y todo lo que ha subido?"), borraReto: borrar("reto", "¿Borrar este reto y sus puntos?")
};
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const id = b.dataset.id; try { await ACC[b.dataset.a](/^\d+$/.test(id) ? +id : id, b); } catch (x) { alert(x.message); }
});
$("duelo").addEventListener("change", e => { if (e.target.id === "rival") { rival = +e.target.value; pintar("duelo"); $("rival").focus(); } });
$("entrenos").addEventListener("toggle", e => abiertos.set(+e.target.dataset.e, e.target.open), true);
$("dCanasta").addEventListener("close", () => { periodo = "semana"; clase = "puntos"; pintar("ranking"); $("ranking").scrollIntoView(); });
document.querySelectorAll("[data-cerrar]").forEach(b => b.onclick = () => b.closest("dialog").close());
$("coach").onclick = () => { if (clave) { clave = null; mem.del("clave"); pintar(); } else { $("cClave").value = ""; $("dCoach").querySelector(".error").textContent = ""; $("dCoach").showModal(); } };
$("salir").onclick = () => { yo = null; mem.del("yo"); puerta(); scrollTo(0, 0); };

$("aviso").hidden = !demo;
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
