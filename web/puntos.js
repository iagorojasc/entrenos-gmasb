"use strict";
// Cálculo de puntos, rachas, retos, MVP y medallas a partir de las actividades. Sin acceso a la página.
window.MOTOR = (() => {
  const mas = (d, n) => new Date(Date.parse(d + "T12:00Z") + n * 864e5).toISOString().slice(0, 10);
  const dif = (a, b) => Math.round((Date.parse(b + "T12:00Z") - Date.parse(a + "T12:00Z")) / 864e5);
  const lunes = d => mas(d, -((new Date(d + "T12:00Z").getUTCDay() + 6) % 7));
  const suma = (l, f) => l.reduce((s, x) => s + f(x), 0);
  const valor = (a, medida) => medida === "sesiones" ? 1 : medida === "minutos" ? a.minutos : a.metidos || 0;

  function jugadora(id, D, R) {
    const A = D.actividades.filter(a => a.jugadora === id).sort((a, b) => a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : a.id - b.id);
    const ev = [], porAct = new Map(), hechos = new Set(), dias = new Map();
    for (const a of A) {
      const n = (dias.get(a.dia) || 0) + 1, nuevo = a.entreno && !hechos.has(a.entreno); dias.set(a.dia, n);
      let p = 0;
      if (n <= R.maxAlDia || nuevo) p = R.actividad + Math.floor(Math.min(a.minutos, R.maxMinutos) / 5) * R.cada5min + (a.archivo ? R.prueba : 0);
      if (nuevo) { hechos.add(a.entreno); p += R.entreno; }
      porAct.set(a.id, p); ev.push({ dia: a.dia, p });
    }
    // Un día de descanso no rompe la racha; dos sí.
    let racha = 0, mejor = 0, ant = null;
    for (const d of dias.keys()) { racha = ant && dif(ant, d) <= 2 ? racha + 1 : 1; ant = d; mejor = Math.max(mejor, racha); if (racha >= 3) ev.push({ dia: d, p: R.racha }); }
    if (!ant || dif(ant, D.hoy) > 2) racha = 0;
    const retos = new Map();
    for (const r of D.retos) {
      let v = 0, dia = null;
      for (const a of A) if (a.dia >= r.desde && a.dia <= r.hasta && (!r.tipo || a.tipo === r.tipo)) { v += valor(a, r.medida); if (v >= r.meta && !dia) dia = a.dia; }
      retos.set(r.id, { v, hecho: !!dia }); if (dia) ev.push({ dia, p: r.puntos });
    }
    return { id, A, porAct, hechos, racha, mejor, retos, puntos: (a = "0", b = "9") => suma(ev.filter(e => e.dia >= a && e.dia <= b), e => e.p) };
  }

  function calcular(D, R) {
    const P = new Map(D.jugadoras.map(j => [j.id, { ...jugadora(j.id, D, R), nombre: j.nombre, mvp: 0 }]));
    const mvps = [], ini = D.actividades.reduce((m, a) => a.dia < m ? a.dia : m, D.hoy), esta = lunes(D.hoy);
    for (let l = lunes(ini); l < esta; l = mas(l, 7)) {
      const t = [...P.values()].map(p => [p, p.puntos(l, mas(l, 6))]), max = Math.max(0, ...t.map(x => x[1]));
      if (max) { const g = t.filter(x => x[1] === max).map(x => x[0]); g.forEach(p => p.mvp++); mvps.unshift({ lunes: l, puntos: max, nombres: g.map(p => p.nombre) }); }
    }
    return { P, mvps, lunes: esta };
  }
  function medallas(p, D) {
    const semanas = new Map(); p.A.forEach(a => { const l = lunes(a.dia); semanas.set(l, (semanas.get(l) || new Set()).add(a.tipo)); });
    const n = p.A.length, tipos = Math.max(0, ...[...semanas.values()].map(s => s.size));
    return [["Debut", "Sube tu primer entreno", n, 1], ["Diez de diez", "10 entrenos", n, 10], ["Veterana", "25 entrenos", n, 25], ["Leyenda", "50 entrenos", n, 50],
      ["En racha", "Racha de 3 días", p.mejor, 3], ["Imparable", "Racha de 7 días", p.mejor, 7], ["Motor", "1000 minutos", suma(p.A, a => a.minutos), 1000],
      ["Francotiradora", "500 canastas", suma(p.A, a => a.metidos || 0), 500], ["Completa", "4 tipos en una semana", tipos, 4], ["MVP", "Gana una semana", p.mvp, 1],
      ["Al día", "Todos los entrenos del equipo", D.entrenos.filter(e => p.hechos.has(e.id)).length, Math.max(1, D.entrenos.length)], ["Retadora", "Completa 3 retos", [...p.retos.values()].filter(r => r.hecho).length, 3]];
  }
  return { calcular, medallas, mas, dif, lunes, suma };
})();
