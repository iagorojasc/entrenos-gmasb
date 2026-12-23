"use strict";
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt() + ";");
const demo = !CONFIG.url, pre = demo ? "gbdemo-" : "gb-";
const mem = { get: k => localStorage.getItem(pre + k), set: (k, v) => localStorage.setItem(pre + k, v), del: k => localStorage.removeItem(pre + k) };

// El enlace del grupo lleva el código detrás de #, que no se envía a ningún servidor.
const enlace = new URLSearchParams(location.hash.slice(1)).get("equipo");
if (enlace) { mem.set("codigo", enlace); history.replaceState(null, "", location.pathname + location.search); }
if (!mem.get("disp")) mem.set("disp", [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join(""));

let codigo = demo ? "demo" : mem.get("codigo"), yo = null, clave = mem.get("clave"), editando = null, filtro = false, tope = 12;
let D = { entrenos: [], jugadoras: [], fotos: [] };
const imgs = new Map();

const MENSAJES = { codigo_equipo: "Ese código de equipo no es correcto.", codigo_entrenador: "La clave del entrenador no es correcta.", nombre: "Escribe tu nombre y apellido.", imagen: "No se ha podido usar esa imagen. Prueba con otra.", enlace: "El enlace tiene que empezar por https://", titulo: "Falta el título." };
async function rpc(fn, p) {
  if (demo) return DEMO(fn, p);
  let r;
  try { r = await fetch(CONFIG.url + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: CONFIG.key, "Content-Type": "application/json" }, body: JSON.stringify(p) }); }
  catch { throw Error("No hay conexión. Inténtalo otra vez."); }
  const t = await r.text(), d = t ? JSON.parse(t) : null;
  if (!r.ok) { const e = Error(MENSAJES[d?.message] || "Algo ha fallado. Inténtalo otra vez."); e.cod = d?.message; throw e; }
  return d;
}
const base = () => ({ p_codigo: codigo, p_dispositivo: mem.get("disp") });

function imagen(tipo, id) {
  const k = tipo + id;
  if (!imgs.has(k)) { const p = rpc("gb_imagen", { p_codigo: codigo, p_tipo: tipo, p_id: id }); imgs.set(k, p); p.catch(() => imgs.delete(k)); }
  return imgs.get(k);
}
const ojo = new IntersectionObserver(es => es.forEach(async e => {
  if (!e.isIntersecting) return;
  ojo.unobserve(e.target);
  try { const s = await imagen(e.target.dataset.tipo, +e.target.dataset.id); if (s) e.target.src = s; } catch { e.target.alt = "No se ha podido cargar la imagen"; }
}), { rootMargin: "300px" });

// Reduce la foto antes de subirla. Al redibujarla también se pierde la ubicación GPS.
async function reducir(f) {
  const u = URL.createObjectURL(f), im = new Image();
  try { im.src = u; await im.decode(); } catch { throw Error(MENSAJES.imagen); } finally { URL.revokeObjectURL(u); }
  for (let lado = 1280, q = .76; ; lado *= .8, q = .68) {
    const k = Math.min(1, lado / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    const s = c.toDataURL("image/jpeg", q);
    if (s.length < 420000 || lado < 400) return s;
  }
}

const fecha = f => f ? new Date(f.length === 10 ? f + "T12:00" : f).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }) : "";
const hechos = j => new Set(D.fotos.filter(f => f.jugadora === j).map(f => f.entreno));

function puerta(error = "") {
  document.body.className = "fuera";
  $("tabs").hidden = $("main").hidden = $("salir").hidden = $("coach").hidden = true;
  $("heroe").innerHTML = `<form class="puerta" id="fEntrar"><h2>Entrenos de la temporada</h2>
    <label for="nombre">Tu nombre y apellido</label><input id="nombre" list="lista" minlength="2" maxlength="60" required autocomplete="name">
    <datalist id="lista">${D.jugadoras.map(j => `<option value="${esc(j.nombre)}">`).join("")}</datalist>
    ${codigo ? "" : `<label for="codigo">Código del equipo</label><input id="codigo" required autocomplete="off" autocapitalize="none">`}
    <p class="error" role="alert">${esc(error)}</p><button class="pri">Entrar</button><p class="nota">Usa siempre el mismo nombre para que tus entrenos se sumen juntos.</p></form>`;
  enviar($("fEntrar"), async () => {
    const c = codigo || $("codigo").value.trim();
    const j = await rpc("gb_entrar", { p_codigo: c, p_nombre: $("nombre").value });
    codigo = c; if (!demo) mem.set("codigo", c);
    yo = j; mem.set("yo", JSON.stringify(j)); await cargar(); scrollTo(0, 0);
  });
}

function enviar(form, f) {
  form.onsubmit = async e => {
    e.preventDefault();
    const b = form.querySelector(".pri"), er = form.querySelector(".error"), t = b.textContent;
    b.disabled = true; b.textContent = "Un momento…"; er.textContent = "";
    try { await f(); form.closest("dialog")?.close(); } catch (x) { er.textContent = x.message; }
    b.disabled = false; b.textContent = t;
  };
}

const vacio = (t, p) => `<div class="vacio"><h3>${t}</h3><p>${p}</p></div>`;
const plural = n => n === 1 ? "hecho" : "hechos";
const BOLA = `<svg class="bola" viewBox="0 0 200 200" aria-hidden="true"><use href="#cuerpo" width="200" height="200"/><use href="#lineas" width="200" height="200"/><use href="#luz" width="200" height="200"/></svg>`;
const abiertos = new Map();
const VISTAS = {
  heroe() {
    const h = hechos(yo.id), t = D.entrenos.length, n = h.size, sig = [...D.entrenos].reverse().find(e => !h.has(e.id));
    return `<div class="saluda"><h2>Hola, ${esc(yo.nombre.split(" ")[0])}</h2><p>${!t ? "Todavía no hay entrenamientos." : sig ? `Te toca el entrenamiento ${+sig.num}: ${esc(sig.titulo)}.` : "Los tienes todos hechos."}</p>
      ${sig ? `<button class="pri" data-a="ir" data-id="${+sig.id}">Ver mi entrenamiento</button>` : ""}</div>
      <dl class="cuenta"><div><dd>${n}</dd><dt>${plural(n)}</dt></div><div><dd>${t - n}</dd><dt>sin hacer</dt></div></dl>`;
  },
  cinta() {
    const u = (D.entrenos.length ? [...D.entrenos].slice(0, 6).map(e => `Entrenamiento ${+e.num}: ${esc(e.titulo)}`) : ["Granada Baloncesto", "Entrenos de la temporada"]).map(t => `<span>${t}</span>${BOLA}`).join("");
    const m = u.repeat(D.entrenos.length > 3 ? 1 : 3);
    return m + m;
  },
  entrenos() {
    const h = hechos(yo.id), L = D.entrenos.filter(e => !filtro || !h.has(e.id)), prox = [...D.entrenos].reverse().find(e => !h.has(e.id))?.id;
    return `<div class="cab"><h2>Entrenos</h2><div class="fila">${D.entrenos.length ? `<button class="sec" data-a="filtro" aria-pressed="${filtro}">${filtro ? "Ver todos" : "Ver solo los que me faltan"}</button>` : ""}${clave ? `<button class="pri" data-a="nuevo">Añadir entrenamiento</button>` : ""}</div></div>` +
      (L.map(e => { const si = h.has(e.id); return `<details class="entreno ${si ? "hecho" : ""}" data-e="${+e.id}" ${(abiertos.get(e.id) ?? e.id === prox) ? "open" : ""}>
        <summary><span class="num">${+e.num}</span><span class="tit"><b>${esc(e.titulo)}</b><small>Entrenamiento ${+e.num}${e.fecha ? " · " + esc(fecha(e.fecha)) : ""}</small></span><span class="estado">${si ? BOLA + "Hecho" : "Sin hacer"}</span></summary>
        <div class="dentro"><p class="detalle">${esc(e.detalle)}</p>${e.imagen ? `<img data-tipo="entreno" data-id="${+e.id}" alt="Imagen del entrenamiento ${+e.num}">` : ""}
        <div class="fila"><button class="pri" data-a="foto" data-id="${+e.id}">${si ? "Subir otra foto" : "Subir mi foto"}</button>
        ${/^https?:\/\//.test(e.enlace) ? `<a class="sec" href="${esc(e.enlace)}" target="_blank" rel="noopener">Ver vídeo o PDF</a>` : ""}
        ${clave ? `<button class="liso" data-a="editar" data-id="${+e.id}">Editar</button><button class="liso" data-a="borraEntreno" data-id="${+e.id}">Borrar</button>` : ""}</div></div></details>`; }).join("")
        || (D.entrenos.length ? vacio("Los tienes todos hechos", "Cuando haya uno nuevo, saldrá aquí.") : vacio("Todavía no hay entrenamientos", clave ? "Añade el primero con el botón de arriba." : "Cuando el entrenador suba el primero, aparecerá aquí.")));
  },
  muro() {
    const J = new Map(D.jugadoras.map(j => [j.id, j.nombre])), E = new Map(D.entrenos.map(e => [e.id, e]));
    return `<div class="cab"><h2>Muro</h2>${D.entrenos.length ? `<button class="pri" data-a="foto">Subir foto</button>` : ""}</div>` +
      (D.fotos.length ? `<div class="rejilla">${D.fotos.slice(0, tope).map(f => { const n = esc(J.get(f.jugadora)), e = E.get(f.entreno); return `<article class="post">
        <button class="marco" data-a="ver" data-id="${+f.id}" aria-label="Ampliar la foto de ${n}"><img data-tipo="foto" data-id="${+f.id}" alt="${n} entrenando"><span>${+e?.num}</span></button>
        <h3>${n}</h3><p>Entrenamiento ${+e?.num}: ${esc(e?.titulo)}</p>${f.texto ? `<p class="dice">${esc(f.texto)}</p>` : ""}<p class="cuando">${esc(fecha(f.creada))}</p>
        ${f.mia || clave ? `<button class="liso" data-a="borraFoto" data-id="${+f.id}">Borrar foto</button>` : ""}</article>`; }).join("")}</div>${D.fotos.length > tope ? `<button class="sec mas" data-a="mas">Ver más fotos</button>` : ""}`
        : vacio("Aún no hay fotos", "Haz un entrenamiento y estrena el muro."));
  },
  marcador() {
    const E = [...D.entrenos].reverse(), t = E.length;
    return `<div class="cab"><h2>Marcador</h2><p>Cada foto que subes mueve tu balón hacia la canasta.</p></div>` + D.jugadoras.map(j => ({ ...j, h: hechos(j.id) })).sort((a, b) => b.h.size - a.h.size).map(j => { const n = j.h.size; return `<article class="jug ${j.id === yo.id ? "soy" : ""}">
      <div class="quien"><h3>${esc(j.nombre)}${j.id === yo.id ? " (tú)" : ""}</h3><p><b>${n}</b> ${plural(n)} <b>${t - n}</b> sin hacer</p></div>
      <div class="pista" aria-hidden="true"><i style="width:calc((100% - 62px)*${t ? n / t : 0} + 20px)"></i><span style="left:calc((100% - 62px)*${t ? n / t : 0})">${BOLA}</span><svg class="aro" viewBox="0 0 40 46"><path d="M8 14L13 43M20 14V44M32 14L27 43M10 26H30M12 36H28" stroke="#fff" stroke-width="2"/><path d="M3 12H37" stroke="#ff8a00" stroke-width="6" stroke-linecap="round"/></svg></div>
      <ul>${E.map(e => `<li class="${j.h.has(e.id) ? "si" : ""}" aria-label="Entrenamiento ${+e.num}, ${j.h.has(e.id) ? "hecho" : "sin hacer"}">${+e.num}</li>`).join("")}</ul>
      ${clave ? `<button class="liso" data-a="borraJugadora" data-id="${+j.id}">Quitar del equipo</button>` : ""}</article>`; }).join("");
  }
};
function pintar() {
  document.body.className = "";
  $("tabs").hidden = $("main").hidden = $("salir").hidden = $("coach").hidden = false;
  $("coach").textContent = clave ? "Salir del modo entrenador" : "Soy el entrenador";
  for (const v in VISTAS) $(v).innerHTML = VISTAS[v]();
  $("main").querySelectorAll("img[data-id]").forEach(i => ojo.observe(i));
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
  D = await rpc("gb_cargar", base());
  if (yo) yo = D.jugadoras.find(j => j.id === yo.id) || null;
  yo ? pintar() : puerta();
}

function abrirFoto(id) {
  const h = hechos(yo.id), sel = id || D.entrenos.find(e => !h.has(e.id))?.id;
  $("dFoto").querySelector("form").reset(); $("dFoto").querySelector(".error").textContent = ""; $("fPrevia").hidden = true;
  $("fEntreno").innerHTML = D.entrenos.map(e => `<option value="${+e.id}" ${e.id === sel ? "selected" : ""}>${+e.num}. ${esc(e.titulo)}</option>`).join("");
  $("dFoto").showModal();
}
function abrirEntreno(e) {
  editando = e || null;
  $("dEntreno").querySelector("form").reset(); $("dEntreno").querySelector(".error").textContent = "";
  $("tEntreno").textContent = e ? "Editar entrenamiento " + e.num : "Nuevo entrenamiento";
  $("eTitulo").value = e?.titulo || ""; $("eFecha").value = e?.fecha || ""; $("eDetalle").value = e?.detalle || ""; $("eEnlace").value = e?.enlace || "";
  $("eQuitarL").hidden = !e?.imagen;
  $("dEntreno").showModal();
}
$("fFoto").onchange = () => {
  const f = $("fFoto").files[0]; $("fPrevia").hidden = !f;
  if (f) { const u = URL.createObjectURL(f); $("fPrevia").onload = $("fPrevia").onerror = () => URL.revokeObjectURL(u); $("fPrevia").src = u; }
};
enviar($("dFoto").querySelector("form"), async () => {
  await rpc("gb_publicar", { ...base(), p_jugadora: yo.id, p_entreno: +$("fEntreno").value, p_imagen: await reducir($("fFoto").files[0]), p_texto: $("fTexto").value.trim() });
  const e = D.entrenos.find(x => x.id === +$("fEntreno").value);
  await cargar();
  const n = hechos(yo.id).size;
  $("canTxt").textContent = `¡Canasta! Entrenamiento ${e.num} hecho`;
  $("canSub").textContent = `Llevas ${n} de ${D.entrenos.length}.`;
  $("dCanasta").showModal();
});
enviar($("dEntreno").querySelector("form"), async () => {
  const f = $("eImagen").files[0], id = editando?.id ?? null;
  await rpc("gb_guardar_entreno", { p_entrenador: clave, p_id: id, p_titulo: $("eTitulo").value, p_fecha: $("eFecha").value || null, p_detalle: $("eDetalle").value.trim(), p_enlace: $("eEnlace").value.trim(), p_imagen: f ? await reducir(f) : $("eQuitar").checked ? "" : null });
  imgs.delete("entreno" + id); await cargar();
});
enviar($("dCoach").querySelector("form"), async () => {
  const c = $("cClave").value.trim();
  if (!await rpc("gb_soy_entrenador", { p_entrenador: c })) throw Error(MENSAJES.codigo_entrenador);
  clave = c; mem.set("clave", c); pintar(); $("entrenos").scrollIntoView();
});
const ACC = {
  ir: id => { filtro = false; abiertos.set(id, true); pintar(); document.querySelector(`[data-e="${id}"]`).scrollIntoView(); },
  filtro: () => { filtro = !filtro; pintar(); }, mas: () => { tope += 12; pintar(); },
  ver: async id => {
    const f = D.fotos.find(x => x.id === id); $("vImg").removeAttribute("src"); $("vImg").alt = "Foto ampliada";
    $("vTexto").textContent = D.jugadoras.find(j => j.id === f.jugadora).nombre + (f.texto ? ": " + f.texto : "");
    $("dVer").showModal(); $("vImg").src = await imagen("foto", id);
  },
  nuevo: () => abrirEntreno(), foto: id => abrirFoto(id), editar: id => abrirEntreno(D.entrenos.find(e => e.id === id)),
  borraEntreno: id => confirm("¿Borrar este entrenamiento y todas sus fotos? No se puede deshacer.") && rpc("gb_borrar", { p_entrenador: clave, p_tipo: "entreno", p_id: id }).then(cargar),
  borraJugadora: id => confirm("¿Quitar a esta jugadora y todas sus fotos? No se puede deshacer.") && rpc("gb_borrar", { p_entrenador: clave, p_tipo: "jugadora", p_id: id }).then(cargar),
  borraFoto: id => confirm("¿Borrar esta foto? No se puede deshacer.") && rpc("gb_borrar_foto", { ...base(), p_entrenador: clave, p_id: id }).then(cargar)
};
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  try { await ACC[b.dataset.a](+b.dataset.id || undefined); } catch (x) { alert(x.message); }
});
$("entrenos").addEventListener("toggle", e => abiertos.set(+e.target.dataset.e, e.target.open), true);
$("dCanasta").addEventListener("close", () => $("muro").scrollIntoView());
document.querySelectorAll("[data-cerrar]").forEach(b => b.onclick = () => b.closest("dialog").close());
$("coach").onclick = () => { if (clave) { clave = null; mem.del("clave"); pintar(); } else { $("cClave").value = ""; $("dCoach").querySelector(".error").textContent = ""; $("dCoach").showModal(); } };
$("salir").onclick = () => { yo = null; mem.del("yo"); puerta(); scrollTo(0, 0); };

$("aviso").hidden = !demo;
try { yo = demo ? null : JSON.parse(mem.get("yo")); } catch {}
if (!codigo) puerta();
else {
  $("heroe").innerHTML = `<p>Cargando los entrenos…</p>`;
  cargar().catch(e => {
    if (e.cod === "codigo_equipo") { codigo = null; mem.del("codigo"); puerta(e.message); }
    else { $("heroe").innerHTML = `<p class="error">${esc(e.message)}</p>`; }
  });
}
}
