// Imita en memoria las funciones del servidor, con datos inventados.
window.DEMO = (() => {
  const mas = (d, n) => new Date(Date.parse(d + "T12:00Z") + n * 864e5).toISOString().slice(0, 10);
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Madrid" }), archivos = new Map();
  let sig = 1000, s = 7; const az = n => (s = (s * 16807) % 2147483647) % n;
  const dibujo = i => { const [a, b] = [["#4a2079", "#210a3b"], ["#7b55a5", "#4a2079"], ["#210a3b", "#5a2791"]][i % 3]; return "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><rect width="400" height="500" fill="${a}"/><rect y="370" width="400" height="130" fill="${b}"/><circle cx="200" cy="270" r="110" fill="#f39200"/><path d="M92 250q108 50 216 0M200 160v220" stroke="#2b1247" stroke-width="6" fill="none"/></svg>`); };
  const D = {
    hoy,
    entrenos: [
      { id: 5, num: 5, titulo: "Carrera 1", fecha: hoy, detalle: "37 min\nInicio | Trote suave | 5 min | 3-4 / 10\nA | Tramos fuertes | 1-2-2-1 min | Fuerte 8 / 10", enlace: "", archivo: null },
      { id: 4, num: 4, titulo: "Fuerza 1", fecha: hoy, detalle: "~75 min\nA | Sentadilla | 4 × 10 | RIR 1-2 | Baja en 3 segundos\nB | Hip thrust | 4 × 12 | RIR 1-2", enlace: "", archivo: null },
      { id: 3, num: 3, titulo: "Movilidad de cadera", fecha: null, detalle: "2 vueltas:\n90/90, 8 por lado\nZancada con rotación, 6 por lado\nSentadilla profunda mantenida, 40 s", enlace: "", archivo: null },
      { id: 2, num: 2, titulo: "Fuerza de tren superior", fecha: null, detalle: "3 series:\nFlexiones, 10\nRemo con goma, 12\nPlancha, 30 s", enlace: "", archivo: null },
      { id: 1, num: 1, titulo: "Fuerza de tren inferior", fecha: null, detalle: "3 series:\nSentadilla, 10\nPuente de glúteo, 12\nGemelo a una pierna, 12 por lado", enlace: "", archivo: null }],
    jugadoras: ["Uno", "Dos", "Tres", "Cuatro", "Cinco"].map((n, i) => ({ id: i + 1, nombre: "Jugadora " + n, foto: null, avatar: [null, "1-3-1-4", "4-0-4-3", "0-1-2-2", "3-4-0-5"][i] })),
    retos: [{ id: 1, titulo: "100 canastas esta semana", tipo: "tiro", medida: "canastas", meta: 100, desde: mas(hoy, -((new Date(hoy + "T12:00Z").getUTCDay() + 4) % 7)), puntos: 30 }],
    reacciones: [], comentarios: [], actividades: [], hechos: [{ entreno: 3, jugadora: 2 }, { entreno: 3, jugadora: 4 }], apuestas: [{ id: 1, reta: 3, retada: 5, texto: "Quién mete más triples de 50", puntos: 20, estado: "aceptada", ganadora: null, dia: null }], foto: null
  };
  D.retos[0].hasta = mas(D.retos[0].desde, 6);
  for (let d = 24; d >= 0; d--) for (const j of D.jugadoras) {
    if (az(10) > 7 - j.id) continue;
    const tipo = ["fuerza", "aerobico", "tiro", "movilidad", "deporte", "pista", "paseo"][az(7)], ti = 40 + az(80), id = ++sig, foto = az(3) > 0;
    if (foto) archivos.set(id + ".jpg", dibujo(id));
    D.actividades.unshift({ id, jugadora: j.id, entreno: foto && d < 7 && az(2) ? 1 + az(3) : null, tipo, minutos: 20 + az(9) * 5, metidos: tipo === "tiro" ? Math.round(ti * (.4 + az(30) / 100)) : null, tirados: tipo === "tiro" ? ti : null,
      texto: ["", "", "Buenas sensaciones", "Costó, pero hecho"][az(4)], archivo: foto ? id + ".jpg" : null, medio: foto ? "foto" : null, bytes: 200000, dia: mas(hoy, -d), creada: mas(hoy, -d) + "T18:00:00Z", mia: false });
    if (az(2)) D.reacciones.push({ actividad: id, jugadora: 1 + az(5), tipo: ["gusta", "vamos", "bestia", "triple"][az(4)] });
  }
  D.comentarios = [[0, 2, "¡Qué máquina!"], [0, 4, "Mañana voy contigo"], [2, 1, "Eso cuenta doble, ¿no?"]].map(([i, j, texto]) => ({ id: ++sig, actividad: D.actividades[i].id, jugadora: j, texto, creada: hoy + "T18:30:00Z", mia: false }));
  const RPE = Object.fromEntries(D.actividades.filter(() => az(8)).map(a => [a.id, 3 + az(7)]));
  const norm = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const quita = (k, f) => { const q = D[k].filter(f); D[k] = D[k].filter(x => !f(x)); return q.map(x => x.archivo).filter(Boolean); };
  const api = {
    gb_cargar: () => D,
    gb_entrar: p => { const n = p.p_nombre.trim().replace(/\s+/g, " "); let j = D.jugadoras.find(x => norm(x.nombre) === norm(n)); if (!j) D.jugadoras.push(j = { id: ++sig, nombre: n, foto: null, avatar: null }); return j; },
    gb_subida: p => ++sig + "." + p.p_ext,
    gb_publicar: p => { const sem = d => mas(d, -((new Date(d + "T12:00Z").getUTCDay() + 4) % 7));
      if (p.p_entreno && D.actividades.some(a => a.jugadora === p.p_jugadora && a.entreno === p.p_entreno && sem(a.dia) === sem(p.p_dia))) throw Error("Ese entreno ya lo has subido esta semana.");
      const o = { id: ++sig, mia: true, creada: new Date().toISOString(), bytes: 0, medio: p.p_archivo ? /jpg$/.test(p.p_archivo) ? "foto" : "video" : null };
      for (const k of ["jugadora", "entreno", "tipo", "minutos", "metidos", "tirados", "texto", "dia", "archivo"]) o[k] = p["p_" + k]; D.actividades.unshift(o); if (p.p_esfuerzo) RPE[o.id] = p.p_esfuerzo; return o.id; },
    gb_reaccionar: p => { const es = r => r.actividad === p.p_actividad && r.jugadora === p.p_jugadora, v = D.reacciones.some(r => es(r) && r.tipo === p.p_tipo);
      D.reacciones = D.reacciones.filter(r => !es(r) || (v ? r.tipo !== p.p_tipo : p.p_tipo === "gusta" || r.tipo === "gusta")); if (!v) D.reacciones.push({ actividad: p.p_actividad, jugadora: p.p_jugadora, tipo: p.p_tipo }); },
    gb_comentar: p => { D.comentarios.push({ id: ++sig, actividad: p.p_actividad, jugadora: p.p_jugadora, texto: p.p_texto.trim(), creada: new Date().toISOString(), mia: true }); return sig; },
    gb_borrar_comentario: p => { D.comentarios = D.comentarios.filter(x => x.id !== p.p_id); },
    gb_retar: p => { D.apuestas.unshift({ id: ++sig, reta: p.p_reta, retada: p.p_retada, texto: p.p_texto, puntos: p.p_puntos, estado: "pendiente", ganadora: null, dia: null }); return sig; },
    gb_responder: p => { if (p.p_acepta) D.apuestas.find(x => x.id === p.p_id).estado = "aceptada"; else D.apuestas = D.apuestas.filter(x => x.id !== p.p_id); },
    gb_moderar: p => { const x = D.apuestas.find(x => x.id === p.p_id); if (p.p_accion === "anular") D.apuestas = D.apuestas.filter(y => y !== x); else if (p.p_accion === "aceptar") x.estado = "aceptada"; else Object.assign(x, { estado: "resuelta", ganadora: p.p_ganadora, dia: hoy }); },
    gb_hecho: p => { D.hechos = D.hechos.filter(x => x.entreno !== p.p_entreno || x.jugadora !== p.p_jugadora); if (p.p_hecho) D.hechos.push({ entreno: p.p_entreno, jugadora: p.p_jugadora }); },
    gb_perfil: p => { Object.assign(D.jugadoras.find(j => j.id === p.p_jugadora), { foto: p.p_archivo, avatar: p.p_avatar }); return []; },
    gb_foto_equipo: p => { D.foto = p.p_archivo; return []; },
    gb_borrar_actividad: p => quita("actividades", a => a.id === p.p_id),
    gb_carga: () => RPE,
    gb_soy_entrenador: () => true,
    gb_guardar_entreno: p => { let e = D.entrenos.find(x => x.id === p.p_id); if (!e) D.entrenos.unshift(e = { id: ++sig, num: Math.max(0, ...D.entrenos.map(x => x.num)) + 1, archivo: null });
      Object.assign(e, { titulo: p.p_titulo, fecha: p.p_fecha, detalle: p.p_detalle, enlace: p.p_enlace }); if (p.p_archivo !== null) e.archivo = p.p_archivo || null; return []; },
    gb_guardar_reto: p => { D.retos.unshift({ id: ++sig, titulo: p.p_titulo, tipo: p.p_tipo || null, medida: p.p_medida, meta: p.p_meta, desde: p.p_desde, hasta: p.p_hasta, puntos: p.p_puntos }); },
    gb_borrar: p => { if (p.p_que === "entreno") D.actividades.forEach(a => { if (a.entreno === p.p_id) a.entreno = null; }); if (p.p_que === "jugadora") D.comentarios = D.comentarios.filter(x => x.jugadora !== p.p_id); if (p.p_que === "jugadora") quita("actividades", a => a.jugadora === p.p_id); return quita({ entreno: "entrenos", jugadora: "jugadoras", reto: "retos" }[p.p_que], x => x.id === p.p_id); }
  };
  const f = async (fn, p) => JSON.parse(JSON.stringify(api[fn](p) ?? null));
  f.subir = (n, b) => archivos.set(n, URL.createObjectURL(b)); f.url = n => archivos.get(n);
  return f;
})();
