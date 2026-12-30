"use strict";
// Cálculo de puntos, rachas, retos, MVP y medallas a partir de las actividades. Sin acceso a la página.
window.MOTOR = (() => {
  const mas = (d, n) => new Date(Date.parse(d + "T12:00Z") + n * 864e5).toISOString().slice(0, 10);
  const dif = (a, b) => Math.round((Date.parse(b + "T12:00Z") - Date.parse(a + "T12:00Z")) / 864e5);
  // La semana empieza el miércoles y acaba el martes.
  const semana = d => mas(d, -((new Date(d + "T12:00Z").getUTCDay() + 4) % 7));
  // Los entrenos del equipo van por semanas. Valen los de la última que traiga alguno, hasta "dia"; los anteriores se guardan.
  const suSemana = e => e.fecha ? semana(e.fecha) : "";
  const tanda = (E, dia) => { const s = E.map(suSemana).filter(x => x <= semana(dia)).sort().pop(); return E.filter(e => suSemana(e) === s).sort((a, b) => a.num - b.num); };
  const suma = (l, f) => l.reduce((s, x) => s + f(x), 0);
  const valor = (a, medida) => medida === "sesiones" ? 1 : medida === "minutos" ? a.minutos : a.metidos || 0;

  function jugadora(id, D, R) {
    const A = D.actividades.filter(a => a.jugadora === id).sort((a, b) => a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : a.id - b.id);
    const ev = [], porAct = new Map(), hechos = new Set(), vistos = new Set(), dias = new Map(), meta = new Set(), diasMeta = new Map();
    for (const a of A) {
      const n = (dias.get(a.dia) || 0) + 1, vez = a.entreno + " " + semana(a.dia), nuevo = a.entreno && !vistos.has(vez); dias.set(a.dia, n);
      let p = 0;
      if (n <= R.maxAlDia || nuevo) p = ((a.tipo === "paseo" ? R.paseo : R.actividad) + Math.floor(Math.min(a.minutos, R.maxMinutos) / (a.tipo === "paseo" ? R.paseoCada : 5)) * R.cada5min + (a.archivo ? R.prueba : 0)) * (a.entreno || a.tipo === "pista" ? R.doble : 1);
      // La meta del equipo lleva su propio tope diario: pista y paseos ni cuentan ni gastan hueco.
      if (!R.noMeta.includes(a.tipo)) { const k = (diasMeta.get(a.dia) || 0) + 1; diasMeta.set(a.dia, k); if (k <= R.maxAlDia || nuevo) meta.add(a.id); }
      if (nuevo) { hechos.add(a.entreno); vistos.add(vez); }
      porAct.set(a.id, p); ev.push({ dia: a.dia, p });
    }
    // Un día de descanso no rompe la racha; dos sí.
    const rachas = new Map(); let racha = 0, mejor = 0, ant = null;
    for (const d of dias.keys()) { racha = ant && dif(ant, d) <= 2 ? racha + 1 : 1; ant = d; rachas.set(d, racha); mejor = Math.max(mejor, racha); if (racha >= 3) ev.push({ dia: d, p: R.racha }); }
    if (!ant || dif(ant, D.hoy) > 2) racha = 0;
    const retos = new Map();
    for (const r of D.retos) {
      let v = 0, dia = null;
      for (const a of A) if (a.dia >= r.desde && a.dia <= r.hasta && (!r.tipo || a.tipo === r.tipo)) { v += valor(a, r.medida); if (v >= r.meta && !dia) dia = a.dia; }
      retos.set(r.id, { v, hecho: !!dia }); if (dia) ev.push({ dia, p: r.puntos });
    }
    // Retos entre jugadoras: lo que gana una lo pierde la otra, el día que decide el entrenador.
    let ganados = 0;
    for (const x of D.apuestas) if (x.estado === "resuelta" && (x.reta === id || x.retada === id)) { const g = x.ganadora === id; if (g) ganados++; ev.push({ dia: x.dia, p: g ? x.puntos : -x.puntos }); }
    // "marcados": publicados o marcados con el botón de hecho. El botón solo no da puntos.
    const marcados = new Set([...hechos, ...D.hechos.filter(x => x.jugadora === id).map(x => x.entreno)]);
    return { id, A, porAct, meta, hechos, subido: (e, dia) => vistos.has(e + " " + semana(dia)), marcados, racha, mejor, rachas, retos, ganados, puntos: (a = "0", b = "9") => suma(ev.filter(e => e.dia >= a && e.dia <= b), e => e.p) };
  }

  function calcular(D, R) {
    const P = new Map(D.jugadoras.map(j => [j.id, { ...jugadora(j.id, D, R), nombre: j.nombre, foto: j.foto, avatar: j.avatar, mvp: 0 }]));
    const mvps = [], ini = D.actividades.reduce((m, a) => a.dia < m ? a.dia : m, D.hoy), esta = semana(D.hoy);
    for (let l = semana(ini); l < esta; l = mas(l, 7)) {
      const t = [...P.values()].map(p => [p, p.puntos(l, mas(l, 6))]), max = Math.max(0, ...t.map(x => x[1]));
      if (max) { const g = t.filter(x => x[1] === max).map(x => x[0]); g.forEach(p => p.mvp++); mvps.unshift({ inicio: l, puntos: max, nombres: g.map(p => p.nombre) }); }
    }
    return { P, mvps, inicio: esta };
  }
  // Resumen de la semana que empieza en "ini". Minutos y activas: lo que puntúa. Sesiones: lo que cuenta para la meta.
  function resumen(C, D, ini) {
    const fin = mas(ini, 6), en = d => d >= ini && d <= fin, P = [...C.P.values()].map(p => ({ p, A: p.A.filter(a => en(a.dia) && p.porAct.get(a.id) > 0), n: p.puntos(ini, fin), racha: Math.max(0, ...[...p.rachas].filter(x => en(x[0])).map(x => x[1])) }));
    const M = P.map(x => x.p.A.filter(a => en(a.dia) && x.p.meta.has(a.id)).length), top = P.filter(x => x.n > 0).sort((a, b) => b.n - a.n), mr = Math.max(0, ...P.map(x => x.racha));
    return { ini, sesiones: suma(M, x => x), sumando: M.filter(x => x).length, minutos: suma(P, x => suma(x.A, a => a.minutos)), activas: P.filter(x => x.A.length).length, top, mvp: top.filter(x => x.n === top[0].n).map(x => x.p), racha: mr, retos: D.apuestas.filter(x => x.estado === "resuelta" && en(x.dia)) };
  }
  // Meta de sesiones de la semana que empieza en "ini": la del último cambio, o la de partida.
  const metaDe = (ini, R) => R.metas[Object.keys(R.metas).filter(d => d <= ini).sort().pop()] || R.metaSesiones;
  function medallas(p, D) {
    const semanas = new Map(); p.A.forEach(a => { if (a.tipo === "fuerza" || a.tipo === "aerobico") { const l = semana(a.dia); semanas.set(l, (semanas.get(l) || new Set()).add(a.tipo)); } });
    // "Al día" es completar los entrenos de una semana: cuenta la que lleve mejor, para no perderla cuando llegan otros.
    const T = new Map(); D.entrenos.forEach(e => T.set(suSemana(e), [...(T.get(suSemana(e)) || []), p.hechos.has(e.id)]));
    const [hechas, todas] = [...T.values()].map(t => [t.filter(Boolean).length, t.length]).sort((a, b) => b[0] / b[1] - a[0] / a[1])[0] || [0, 1];
    const n = p.A.length, hibrida = Math.max(0, ...[...semanas.values()].map(s => s.size));
    return [["Debut", "Sube tu primer entreno", n, 1], ["Diez de diez", "10 entrenos", n, 10], ["Veterana", "20 entrenos", n, 20],
      ["En racha", "Racha de 3 días", p.mejor, 3], ["Imparable", "Racha de 7 días", p.mejor, 7], ["Motor", "500 minutos", suma(p.A, a => a.minutos), 500],
      ["Hybrid athlete", "Fuerza y aeróbico en la misma semana", hibrida, 2], ["MVP", "Gana una semana", p.mvp, 1],
      ["Al día", "Sube todos los entrenos del equipo de una semana", hechas, todas], ["Retadora", "Completa 3 retos del equipo", [...p.retos.values()].filter(r => r.hecho).length, 3]];
  }
  return { calcular, resumen, metaDe, tanda, suSemana, medallas, mas, dif, semana, suma };
})();
