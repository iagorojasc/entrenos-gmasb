"use strict";
// Avatares dibujados y el camino de puntos. Todo devuelve imágenes, para poder usarlas en la página y en lo que se comparte.
window.CARA = (() => {
  const PIEL = ["#fbdcc4", "#f2c19d", "#dca27a", "#b97b50", "#8a5534", "#5d3722"], PELO = ["#1d1420", "#4b2a1a", "#8a5428", "#d9a441", "#b3401f", "#7b3fb5"], FONDO = ["#ff8a00", "#eadcfb", "#2bb5a0", "#ffd23f", "#ff6f91", "#5aa9ff"];
  const PARTES = ["Peinado", "Color de pelo", "Piel", "Fondo"];
  const uri = s => "data:image/svg+xml," + encodeURIComponent(s);
  function dibujo(cod) {
    const [p, c, s, f] = cod.split("-").map(Number), pelo = PELO[c], piel = PIEL[s];
    const detras = [`<path d="M66 20Q92 14 88 44Q86 62 78 70Q80 44 62 32Z"/>`, `<path d="M22 46Q20 14 50 14T78 46L82 84H18Z"/>`, `<circle cx="50" cy="11" r="11"/>`,
      `<g><circle cx="26" cy="32" r="13"/><circle cx="20" cy="50" r="13"/><circle cx="24" cy="66" r="11"/><circle cx="74" cy="32" r="13"/><circle cx="80" cy="50" r="13"/><circle cx="76" cy="66" r="11"/><circle cx="40" cy="20" r="13"/><circle cx="60" cy="20" r="13"/></g>`,
      `<g><circle cx="22" cy="56" r="7"/><circle cx="20" cy="68" r="6.5"/><circle cx="19" cy="79" r="6"/><circle cx="78" cy="56" r="7"/><circle cx="80" cy="68" r="6.5"/><circle cx="81" cy="79" r="6"/></g>`, `<path d="M24 58Q18 16 50 16T76 58Z"/>`][p];
    return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 100 100"><rect width="100" height="100" fill="${FONDO[f]}"/><g fill="${pelo}">${detras}</g>
      <path d="M14 100Q16 80 38 77H62Q84 80 86 100Z" fill="#fff"/><path d="M14 100Q16 84 30 79L34 100ZM86 100Q84 84 70 79L66 100Z" fill="#5a2791"/><path d="M42 64H58V78Q50 86 42 78Z" fill="${piel}"/><path d="M42 70Q50 76 58 70V73Q50 79 42 73Z" fill="#000" opacity=".14"/>
      <circle cx="27" cy="50" r="5" fill="${piel}"/><circle cx="73" cy="50" r="5" fill="${piel}"/><ellipse cx="50" cy="47" rx="23" ry="26" fill="${piel}"/>
      <path d="M26 46Q24 17 50 17T74 46Q70 33 58 31Q40 32 33 34Q28 38 26 46Z" fill="${pelo}"/><path d="M27 36Q50 24 73 36L74 42Q50 30 26 42Z" fill="#ff8a00" stroke="#210a3b" stroke-width="1"/>
      <g fill="#210a3b"><circle cx="41" cy="50" r="3"/><circle cx="59" cy="50" r="3"/></g><path d="M41 59Q50 68 59 59Z" fill="#fff" stroke="#210a3b" stroke-width="2" stroke-linejoin="round"/><g fill="#ff5a5a" opacity=".3"><circle cx="35" cy="57" r="4"/><circle cx="65" cy="57" r="4"/></g></svg>`;
  }
  const iniciales = j => { const l = j.nombre.split(" ").filter(Boolean), t = ((l[0]?.[0] || "") + (l[1]?.[0] || "")).toUpperCase().replace(/[<>&]/g, ""), k = [...j.nombre].reduce((s, c) => s + c.charCodeAt(), 0) % 3;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 100 100"><rect width="100" height="100" fill="${["#7b55a5", "#5a2791", "#8a55c9"][k]}"/><text x="50" y="64" text-anchor="middle" font-family="Archivo,Arial,sans-serif" font-weight="900" font-size="40" fill="#fff">${t}</text></svg>`; };
  const sinFoto = j => uri(j.avatar ? dibujo(j.avatar) : iniciales(j));
  const azar = () => [6, 6, 6, 6].map(n => Math.floor(Math.random() * n)).join("-");

  // ---------- Camino: carretera en zigzag, de abajo arriba, con la canasta al final ----------
  const W = 360, XA = 68, XB = 292, R = 48, FILAS = 5, Y0 = 150, LF = XB - XA, LC = Math.PI * R, LARGO = FILAS * LF + (FILAS - 1) * LC, YB = Y0 + (FILAS - 1) * 2 * R;
  function punto(s) {
    s = Math.max(0, Math.min(LARGO, s)); const n = Math.min(FILAS - 1, Math.floor(s / (LF + LC))), d = s - n * (LF + LC), der = n % 2 === 0, y = YB - n * 2 * R;
    if (d <= LF) return [der ? XA + d : XB - d, y];
    const a = (d - LF) / R; return [der ? XB + Math.sin(a) * R : XA - Math.sin(a) * R, y - R + Math.cos(a) * R];
  }
  const METAS = [300, 600, 1000, 1500, 2000, 3000, 4000, 6000, 8000, 12000];
  const cache = new Map();
  const cargaImg = u => { if (!cache.has(u)) cache.set(u, new Promise(ok => { const i = new Image(); if (/^http/.test(u)) i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => { cache.delete(u); ok(null); }; i.src = u; })); return cache.get(u); };
  const corto = (n, todos) => { const [a, b] = n.split(" "), rep = todos.filter(x => x.split(" ")[0].toLowerCase() === a.toLowerCase()).length > 1; const t = a.length > 9 ? a.slice(0, 8) + "." : a; return rep && b ? `${t.slice(0, 7)} ${b[0]}.` : t; };

  // L: [{ nombre, n, img, j, yo }] de más a menos puntos
  async function prepara(L, titulo) {
    const meta = METAS.find(m => m >= (L[0]?.n || 0)) || Math.ceil(L[0].n / 1000) * 1000, nombres = L.map(x => x.nombre);
    const con = L.filter(x => x.n > 0).map(x => ({ ...x })).reverse(), sin = L.filter(x => x.n <= 0), SEP = Math.min(56, LARGO / Math.max(1, con.length));
    con.forEach((x, i) => x.s = Math.max(x.n / meta * LARGO, i ? con[i - 1].s + SEP : 20));
    for (let i = con.length - 1, lim = LARGO - 6; i >= 0; i--) { con[i].s = Math.min(con[i].s, lim); lim = con[i].s - SEP; }
    const imgs = new Map(await Promise.all(L.map(async x => [x.nombre, await cargaImg(x.img) || await cargaImg(sinFoto(x.j))])));
    await Promise.all(["900 28px Archivo", "700 11px Archivo"].map(f => document.fonts.load(f))).catch(() => {});
    return { con, sin, meta, imgs, titulo, nombres, alto: YB + 70 + (sin.length ? 34 + Math.ceil(sin.length / 6) * 62 : 0) + 26 };
  }
  function pinta(cv, E, k = 1) {
    const Z = 3; if (cv.width !== W * Z || cv.height !== E.alto * Z) { cv.width = W * Z; cv.height = E.alto * Z; }
    const c = cv.getContext("2d"); c.setTransform(Z, 0, 0, Z, 0, 0); c.fillStyle = "#210a3b"; c.fillRect(0, 0, W, E.alto);
    const letra = (t, x, y, f, col = "#fff", al = "center", borde = 0) => { c.font = f + " Archivo, sans-serif"; c.textAlign = al; if (borde) { c.lineJoin = "round"; c.lineWidth = borde; c.strokeStyle = "#210a3b"; c.strokeText(t, x, y); } c.fillStyle = col; c.fillText(t, x, y); };
    letra("El camino", 18, 42, "900 30px", "#fff", "left"); letra(E.titulo, 18, 61, "700 12px", "#ffb14d", "left");
    const via = () => { c.beginPath(); for (let s = 0; s <= LARGO; s += 4) { const [x, y] = punto(s); s ? c.lineTo(x, y) : c.moveTo(x, y); } };
    c.lineCap = c.lineJoin = "round"; via(); c.lineWidth = 34; c.strokeStyle = "#5a2791"; c.stroke(); via(); c.lineWidth = 2.5; c.strokeStyle = "#ff8a00"; c.setLineDash([7, 9]); c.stroke(); c.setLineDash([]);
    for (const q of [.25, .5, .75]) { const [x, y] = punto(q * LARGO); c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); letra(Math.round(q * E.meta), x, y - 21, "700 11px", "#dccbf0", "center", 3); }
    // Canasta
    c.fillStyle = "#fff"; c.fillRect(300, 74, 48, 34); c.strokeStyle = "#5a2791"; c.lineWidth = 2; c.strokeRect(315, 87, 18, 14);
    c.strokeStyle = "#fff"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(312, 109); c.lineTo(317, 126); c.moveTo(336, 109); c.lineTo(331, 126); c.moveTo(320, 109); c.lineTo(326, 126); c.moveTo(328, 109); c.lineTo(322, 126); c.stroke();
    c.strokeStyle = "#ff8a00"; c.lineWidth = 4; c.beginPath(); c.moveTo(310, 108); c.lineTo(338, 108); c.stroke(); letra(E.meta + " puntos", 292, 95, "900 14px", "#fff", "right");
    letra("Salida", XA - 26, YB + 36, "900 13px", "#dccbf0", "center");
    const ficha = (x, px, py, r) => { const im = E.imgs.get(x.nombre); c.save(); c.beginPath(); c.arc(px, py, r, 0, 7); c.fillStyle = "#7b55a5"; c.fill(); c.clip();
      if (im) { const w = im.naturalWidth || 200, h = im.naturalHeight || 200, l = Math.min(w, h); c.drawImage(im, (w - l) / 2, (h - l) / 2, l, l, px - r, py - r, 2 * r, 2 * r); } c.restore();
      c.beginPath(); c.arc(px, py, r, 0, 7); c.lineWidth = 3; c.strokeStyle = x.yo ? "#ff8a00" : "#fff"; c.stroke(); };
    const sitio = x => punto(x.s * k);
    E.con.forEach(x => ficha(x, ...sitio(x), 19));
    E.con.forEach(x => { const [px, py] = sitio(x); const n = corto(x.nombre, E.nombres), p = Math.round(x.n * k);
      // En las curvas el nombre va hacia dentro, para no pisar a la siguiente.
      if (px > XB + 26 || px < XA - 26) { const d = px > XB, tx = px + (d ? -24 : 24), al = d ? "right" : "left"; letra(n, tx, py - 1, "700 11px", "#fff", al, 4); letra(p, tx, py + 12, "900 12px", "#ffb14d", al, 4); }
      else { letra(n, px, py + 32, "700 11px", "#fff", "center", 4); letra(p, px, py + 45, "900 12px", "#ffb14d", "center", 4); } });
    if (E.sin.length) { const y = YB + 78; letra("Aún en la salida", 18, y, "700 13px", "#dccbf0", "left"); E.sin.forEach((x, i) => { const px = 40 + i % 6 * 56, py = y + 30 + Math.floor(i / 6) * 62; ficha(x, px, py, 17); letra(corto(x.nombre, E.nombres), px, py + 30, "700 11px", "#fff"); }); }
    letra("Granada Baloncesto", W - 18, E.alto - 12, "700 11px", "#dccbf0", "right");
  }
  // ---------- Resumen de la semana, 1080 x 1350 ----------
  async function resumen(cv, R) {
    const Z = 3, H = 450; cv.width = W * Z; cv.height = H * Z; const c = cv.getContext("2d"); c.setTransform(Z, 0, 0, Z, 0, 0);
    const [esc, im] = await Promise.all([cargaImg("escudo.png"), R.mvp ? cargaImg(R.mvp.img).then(i => i || cargaImg(sinFoto(R.mvp.j))) : null, document.fonts.load("900 30px Archivo").catch(() => {}), document.fonts.load("700 12px Archivo").catch(() => {})]);
    // Reduce la letra hasta que el texto quepa.
    const t = (s, x, y, peso, px, col, ancho = 320, al = "left") => { do c.font = `${peso} ${px}px Archivo, sans-serif`; while (c.measureText(s).width > ancho && px-- > 9); c.textAlign = al; c.fillStyle = col; c.fillText(s, x, y); };
    const caja = (x, y, w, h, r, col) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
    c.fillStyle = "#5a2791"; c.fillRect(0, 0, W, H); c.fillStyle = "#ffffff0d"; c.font = "900 190px Archivo, sans-serif"; c.textAlign = "left"; c.fillText("G+B", 60, 190);
    t("La semana del equipo", 20, 44, 900, 26, "#fff", 262); t(R.titulo, 20, 64, 700, 13, "#ffb14d", 262); if (esc) { c.save(); c.beginPath(); c.arc(318, 40, 25, 0, 7); c.clip(); c.drawImage(esc, 292, 14, 52, 52); c.restore(); }
    c.save(); c.beginPath(); c.arc(76, 142, 52, 0, 7); c.fillStyle = "#7b55a5"; c.fill(); c.clip();
    if (im) { const w = im.naturalWidth || 200, h = im.naturalHeight || 200, l = Math.min(w, h); c.drawImage(im, (w - l) / 2, (h - l) / 2, l, l, 24, 90, 104, 104); } c.restore();
    c.beginPath(); c.arc(76, 142, 52, 0, 7); c.lineWidth = 5; c.strokeStyle = "#ff8a00"; c.stroke();
    t("MVP", 146, 122, 900, 17, "#ffb14d"); t(R.mvpNombre, 146, 149, 900, 25, "#fff", 196); t(R.mvpPuntos + " puntos", 146, 171, 700, 15, "#eadcfb", 196);
    caja(20, 212, 320, 74, 18, "#210a3b"); t(`${R.sesiones} de ${R.meta} sesiones`, 34, 240, 900, 20, "#fff", 190); t(R.sesiones >= R.meta ? "¡Conseguido!" : R.acabada ? `Faltaron ${R.meta - R.sesiones}` : `Faltan ${R.meta - R.sesiones}`, 326, 239, 700, 13, "#ffb14d", 96, "right");
    caja(34, 254, 292, 16, 8, "#5a2791"); const q = Math.min(1, R.sesiones / R.meta); if (q) caja(34, 254, Math.max(16, 292 * q), 16, 8, "#ff8a00");
    [[R.minutos.toLocaleString("es-ES"), "minutos"], [R.racha, "días, mejor racha"], [R.activas, R.activas === 1 ? "persona activa" : "personas activas"]].forEach(([n, l], i) => { const x = 72 + i * 108; t(String(n), x, 330, 900, 34, "#fff", 100, "center"); t(l, x, 347, 700, 11, "#eadcfb", 100, "center"); });
    t(R.lineas.titulo, 20, 380, 900, 15, "#ffb14d"); R.lineas.l.slice(0, 3).forEach((s, i) => t(s, 20, 399 + i * 17, 700, 13, "#fff"));
  }
  return { resumen, PARTES, dibujo, sinFoto, azar, uri, prepara, pinta };
})();
