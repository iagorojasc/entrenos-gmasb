// Imita en memoria las funciones de Supabase. Solo se usa si config.js está vacío.
window.DEMO = (() => {
  const hoy = Date.now(), dia = n => new Date(hoy - n * 864e5).toISOString().slice(0, 10);
  const foto = (a, b) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><rect width="400" height="500" fill="${a}"/><rect y="370" width="400" height="130" fill="${b}"/><circle cx="200" cy="270" r="110" fill="#f39200"/><path d="M92 250q108 50 216 0M200 160v220" stroke="#2b1247" stroke-width="6" fill="none"/></svg>`);
  let sig = 100;
  const E = [
    { id: 3, num: 3, titulo: "Movilidad de cadera", fecha: dia(1), detalle: "2 vueltas:\n90/90, 8 por lado\nZancada con rotación, 6 por lado\nSentadilla profunda mantenida, 40 s", enlace: "", img: null },
    { id: 2, num: 2, titulo: "Fuerza de tren superior", fecha: dia(4), detalle: "3 series:\nFlexiones, 10\nRemo con goma, 12\nPlancha, 30 s", enlace: "", img: null },
    { id: 1, num: 1, titulo: "Fuerza de tren inferior", fecha: dia(7), detalle: "3 series:\nSentadilla, 10\nPuente de glúteo, 12\nGemelo a una pierna, 12 por lado", enlace: "", img: null }];
  const J = [{ id: 1, nombre: "Jugadora Uno" }, { id: 2, nombre: "Jugadora Dos" }];
  const F = [[13, 1, 2, "#4a2079", "#2b1247", "¡Hecho!"], [12, 2, 1, "#7b55a5", "#4a2079", ""], [11, 1, 1, "#2b1247", "#4a2079", "Primer entreno"]]
    .map(([id, jugadora, entreno, a, b, texto], i) => ({ id, jugadora, entreno, texto, img: foto(a, b), mia: false, creada: new Date(hoy - (i + 1) * 864e5).toISOString() }));
  const quita = (l, f) => { for (let i = l.length; i--;) if (f(l[i])) l.splice(i, 1); };
  const norm = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const api = {
    gb_cargar: () => ({ entrenos: E.map(({ img, ...e }) => ({ ...e, imagen: !!img })), jugadoras: J, fotos: F.map(({ img, ...f }) => f) }),
    gb_imagen: p => (p.p_tipo === "entreno" ? E : F).find(x => x.id === p.p_id)?.img,
    gb_entrar: p => { let n = p.p_nombre.trim().replace(/\s+/g, " "), j = J.find(x => norm(x.nombre) === norm(n)); if (!j) J.push(j = { id: ++sig, nombre: n }); return j; },
    gb_publicar: p => { F.unshift({ id: ++sig, jugadora: p.p_jugadora, entreno: p.p_entreno, texto: p.p_texto, img: p.p_imagen, mia: true, creada: new Date().toISOString() }); return sig; },
    gb_borrar_foto: p => { quita(F, f => f.id === p.p_id); return true; },
    gb_soy_entrenador: () => true,
    gb_guardar_entreno: p => {
      let e = E.find(x => x.id === p.p_id);
      if (!e) E.unshift(e = { id: ++sig, num: Math.max(0, ...E.map(x => x.num)) + 1, img: null });
      Object.assign(e, { titulo: p.p_titulo, fecha: p.p_fecha, detalle: p.p_detalle, enlace: p.p_enlace });
      if (p.p_imagen !== null) e.img = p.p_imagen || null; return e.id;
    },
    gb_borrar: p => { quita(p.p_tipo === "entreno" ? E : J, x => x.id === p.p_id); quita(F, f => f[p.p_tipo] === p.p_id); }
  };
  return async (fn, p) => JSON.parse(JSON.stringify(api[fn](p) ?? null));
})();
