// Servidor de Entrenos G+B en Cloudflare: los datos en D1 (DB) y las fotos y los vídeos en KV (FOTOS).
// Nada funciona sin el código del equipo o la clave del entrenador, que se guardan cifrados en "ajustes".
const TIPO = { jpg: "image/jpeg", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime" }, MAX = 25 * 1048576;
const NOMBRE = /^[0-9a-f-]{36}\.(jpg|mp4|webm|mov)$/;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, HEAD, POST, PUT, OPTIONS", "Access-Control-Allow-Headers": "content-type, range, x-equipo", "Access-Control-Expose-Headers": "content-length, content-range", "Access-Control-Max-Age": "86400" };
// La web estuvo parada del 31 de diciembre al 2 de enero: hasta el día 5 se puede subir lo hecho desde el 31.
const GRACIA = { desde: "2026-12-31", hasta: "2027-01-05" };

class Falla extends Error {}
const no = m => { throw new Falla(m); };
const json = (d, s = 200) => new Response(JSON.stringify(d ?? null), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const h = async t => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t ?? "")))].map(b => b.toString(16).padStart(2, "0")).join("");
const hoy = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const mas = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const semana = d => mas(d, -((new Date(d + "T00:00:00Z").getUTCDay() + 4) % 7)); // empieza el miércoles
const primerDia = d => { const a = mas(d, -2); return d <= GRACIA.hasta && GRACIA.desde < a ? GRACIA.desde : a; };
const esDia = d => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d)) && mas(d, 0) === d;
const num = v => { const n = typeof v === "string" && v.trim() ? +v : v; return Number.isSafeInteger(n) ? n : no("dato"); };
const numN = v => v == null ? null : num(v);
const txt = v => v == null ? "" : String(v);

function api(env, ctx) {
  const q = (s, ...v) => env.DB.prepare(s).bind(...v), corre = async (s, ...v) => (await q(s, ...v).run()).meta.changes;
  const esEntrenador = async c => !!await q("SELECT 1 FROM ajustes WHERE entrenador = ?", await h(c)).first();
  const equipo = async p => await q("SELECT 1 FROM ajustes WHERE equipo = ?", await h(p.codigo)).first() || no("codigo_equipo");
  const entrenador = async p => await esEntrenador(p.entrenador) || no("codigo_entrenador");
  const disp = p => txt(p.dispositivo).length < 16 ? no("dispositivo") : h(p.dispositivo);
  const tirar = (...l) => { l = l.filter(Boolean); if (l.length) ctx.waitUntil(Promise.all(l.flatMap(a => [env.FOTOS.delete(a), caches.default.delete(clave(a)), corre("DELETE FROM archivos WHERE nombre = ?", a)]))); return []; };
  // Gasta un permiso de subida y devuelve el tamaño del archivo ya subido.
  const usar = async (archivo, d) => {
    const f = await q("SELECT bytes FROM archivos WHERE nombre = ?", txt(archivo)).first() || no("archivo");
    await corre("DELETE FROM subidas WHERE archivo = ? AND dispositivo = ?", archivo, d) || no("archivo"); return f.bytes;
  };
  return {
    esEntrenador, equipo, q, corre,
    async gb_cargar(p) {
      await equipo(p); const d = await h(p.dispositivo), T = ["ajustes", "entrenos", "jugadoras", "apuestas", "hechos", "retos", "reacciones", "comentarios", "actividades", "archivos"];
      const O = { entrenos: "num DESC", jugadoras: "clave", apuestas: "id DESC", retos: "hasta DESC, id DESC", comentarios: "id", actividades: "id DESC" };
      const R = await env.DB.batch(T.map(t => q(`SELECT * FROM ${t}${O[t] ? " ORDER BY " + O[t] : ""}`))), X = Object.fromEntries(T.map((t, i) => [t, R[i].results]));
      // Si un archivo todavía no se ha traído de Supabase, la web enseña un aviso en su lugar.
      const hay = new Set(X.archivos.map(a => a.nombre)), si = a => hay.has(a) ? a : null, H = hoy();
      return {
        hoy: H, desde: primerDia(H), foto: si(X.ajustes[0].foto), apuestas: X.apuestas, hechos: X.hechos, retos: X.retos, reacciones: X.reacciones,
        entrenos: X.entrenos.map(e => ({ ...e, archivo: si(e.archivo) })),
        jugadoras: X.jugadoras.map(j => ({ id: j.id, nombre: j.nombre, foto: si(j.foto), avatar: j.avatar })),
        comentarios: X.comentarios.map(({ dispositivo, ...c }) => ({ ...c, mia: dispositivo === d })),
        actividades: X.actividades.map(({ dispositivo, esfuerzo, ...a }) => ({ ...a, mia: dispositivo === d, ...(a.archivo && !hay.has(a.archivo) ? { falta: true } : {}) })),
      };
    },
    async gb_entrar(p) {
      await equipo(p); const n = txt(p.nombre).trim().replace(/\s+/g, " "); if (n.length < 2 || n.length > 60) no("nombre");
      const k = n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      await corre("INSERT INTO jugadoras (nombre, clave) VALUES (?, ?) ON CONFLICT (clave) DO NOTHING", n, k);
      return q("SELECT id, nombre FROM jugadoras WHERE clave = ?", k).first();
    },
    async gb_subida(p) {
      await equipo(p); const d = await disp(p); if (!Object.hasOwn(TIPO, txt(p.ext))) no("archivo");
      // Lo que se subió hace más de un día y no se llegó a publicar se borra.
      const viejas = (await q("SELECT archivo FROM subidas WHERE creada < ?", Date.now() - 864e5).all()).results.map(x => x.archivo);
      if (viejas.length) { await corre("DELETE FROM subidas WHERE creada < ?", Date.now() - 864e5); tirar(...viejas); }
      const a = crypto.randomUUID() + "." + p.ext; await corre("INSERT INTO subidas (archivo, dispositivo, creada) VALUES (?, ?, ?)", a, d, Date.now()); return a;
    },
    async gb_publicar(p) {
      await equipo(p); const d = await disp(p), H = hoy();
      if (!esDia(p.dia) || p.dia < primerDia(H) || p.dia > H) no("dia");
      const jug = num(p.jugadora), ent = numN(p.entreno), tiro = p.tipo === "tiro", ini = semana(p.dia), ar = p.archivo ?? null; if (ent !== null && !ar) no("prueba");
      const dup = "SELECT 1 FROM actividades WHERE jugadora = ? AND entreno = ? AND dia BETWEEN ? AND ?";
      if (ent !== null && await q(dup, jug, ent, ini, mas(ini, 6)).first()) no("repetido");
      const datos = [jug, ent, txt(p.tipo), num(p.minutos), tiro ? numN(p.metidos) : null, tiro ? numN(p.tirados) : null, txt(p.texto).slice(0, 1000), p.dia, ar, ar ? (ar.endsWith(".jpg") ? "foto" : "video") : null], rpe = numN(p.esfuerzo);
      const b = ar ? await usar(ar, d) : 0;
      // La condición va dentro del alta para que dos envíos a la vez no cuenten doble.
      const r = await q(`INSERT INTO actividades (jugadora, entreno, tipo, minutos, metidos, tirados, texto, dia, archivo, medio, bytes, dispositivo, esfuerzo, creada)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (${dup}) RETURNING id`, ...datos, b, d, rpe, new Date().toISOString(), jug, ent, ini, mas(ini, 6)).first();
      return r?.id ?? no("repetido");
    },
    async gb_reaccionar(p) {
      await equipo(p); const a = num(p.actividad), j = num(p.jugadora), t = txt(p.tipo);
      if (await corre("DELETE FROM reacciones WHERE actividad = ? AND jugadora = ? AND tipo = ?", a, j, t)) return;
      // El "me gusta" va aparte; de las otras reacciones, una por persona.
      await env.DB.batch([...(t !== "gusta" ? [q("DELETE FROM reacciones WHERE actividad = ? AND jugadora = ? AND tipo <> 'gusta'", a, j)] : []),
        q("INSERT INTO reacciones (actividad, jugadora, tipo) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", a, j, t)]);
    },
    async gb_comentar(p) {
      await equipo(p); const d = await disp(p), t = txt(p.texto).trim(), a = num(p.actividad); if (!t || t.length > 500) no("comentario");
      if (!await q("SELECT 1 FROM actividades WHERE id = ?", a).first()) no("borrado");
      return (await q("INSERT INTO comentarios (actividad, jugadora, texto, dispositivo, creada) VALUES (?, ?, ?, ?, ?) RETURNING id", a, num(p.jugadora), t, d, new Date().toISOString()).first()).id;
    },
    async gb_borrar_comentario(p) {
      await equipo(p); await corre("DELETE FROM comentarios WHERE id = ? AND (dispositivo = ? OR ?)", num(p.id), await h(p.dispositivo), +await esEntrenador(p.entrenador)) || no("permiso");
    },
    async gb_hecho(p) {
      await equipo(p); const e = num(p.entreno), j = num(p.jugadora);
      await corre(p.hecho ? "INSERT INTO hechos (entreno, jugadora) VALUES (?, ?) ON CONFLICT DO NOTHING" : "DELETE FROM hechos WHERE entreno = ? AND jugadora = ?", e, j);
    },
    async gb_retar(p) {
      await equipo(p); const t = txt(p.texto).trim(), n = Number(p.puntos); if (t.length < 3 || t.length > 280 || !Number.isInteger(n) || n < 1 || n > 50) no("apuesta");
      return (await q("INSERT INTO apuestas (reta, retada, texto, puntos, creada) VALUES (?, ?, ?, ?, ?) RETURNING id", num(p.reta), num(p.retada), t, n, new Date().toISOString()).first()).id;
    },
    // Mientras está pendiente: la retada acepta o rechaza, y quien reta puede retirarlo.
    async gb_responder(p) {
      await equipo(p); const j = num(p.jugadora), i = num(p.id);
      (p.acepta ? await corre("UPDATE apuestas SET estado = 'aceptada' WHERE id = ? AND estado = 'pendiente' AND retada = ?", i, j)
        : await corre("DELETE FROM apuestas WHERE id = ? AND estado = 'pendiente' AND ? IN (reta, retada)", i, j)) || no("reto");
    },
    async gb_moderar(p) {
      await entrenador(p); const i = num(p.id);
      const n = p.accion === "aceptar" ? await corre("UPDATE apuestas SET estado = 'aceptada' WHERE id = ? AND estado = 'pendiente'", i)
        : p.accion === "gana" ? await corre("UPDATE apuestas SET estado = 'resuelta', ganadora = ?1, dia = coalesce(dia, ?2) WHERE id = ?3 AND estado <> 'pendiente' AND ?1 IN (reta, retada)", num(p.ganadora), hoy(), i)
        : p.accion === "anular" ? await corre("DELETE FROM apuestas WHERE id = ?", i) : 0;
      n || no("reto");
    },
    // Foto de perfil o avatar dibujado. Uno sustituye al otro.
    async gb_perfil(p) {
      await equipo(p); const ar = p.archivo ?? null, av = p.avatar ?? null, j = num(p.jugadora); if ((ar === null) === (av === null)) no("archivo");
      if (av !== null && !/^[0-5]-[0-5]-[0-5]-[0-5]$/.test(av)) no("dato"); if (ar !== null && !txt(ar).endsWith(".jpg")) no("archivo");
      const v = await q("SELECT foto FROM jugadoras WHERE id = ?", j).first() || no("nombre"); if (ar) await usar(ar, await h(p.dispositivo));
      await corre("UPDATE jugadoras SET foto = ?, avatar = ? WHERE id = ?", ar, av, j); return tirar(v.foto);
    },
    async gb_foto_equipo(p) {
      await entrenador(p); await usar(p.archivo, await h(p.dispositivo)); const v = await q("SELECT foto FROM ajustes").first();
      await corre("UPDATE ajustes SET foto = ? WHERE id = 1", p.archivo); return tirar(v.foto);
    },
    async gb_borrar_actividad(p) {
      await equipo(p); const a = await q("DELETE FROM actividades WHERE id = ? AND (dispositivo = ? OR ?) RETURNING archivo", num(p.id), await h(p.dispositivo), +await esEntrenador(p.entrenador)).first() || no("permiso");
      return tirar(a.archivo);
    },
    // Vuelve a poner la foto o el vídeo de un entreno cuyo archivo no llegó a traerse de Supabase.
    async gb_reponer(p) {
      await equipo(p); const d = await disp(p), i = num(p.id), ar = txt(p.archivo);
      await q("SELECT 1 FROM actividades WHERE id = ? AND archivo IS NOT NULL AND archivo NOT IN (SELECT nombre FROM archivos) AND (dispositivo = ? OR ?)", i, d, +await esEntrenador(p.entrenador)).first() || no("permiso");
      const b = await usar(ar, d); await corre("UPDATE actividades SET archivo = ?, medio = ?, bytes = ? WHERE id = ?", ar, ar.endsWith(".jpg") ? "foto" : "video", b, i);
    },
    gb_soy_entrenador: p => esEntrenador(p.entrenador),
    async gb_carga(p) { await entrenador(p); return Object.fromEntries((await q("SELECT id, esfuerzo FROM actividades WHERE esfuerzo IS NOT NULL").all()).results.map(a => [a.id, a.esfuerzo])); },
    // archivo: null = dejar la imagen que hay, "" = quitarla
    async gb_guardar_entreno(p) {
      await entrenador(p); const t = txt(p.titulo).trim(), l = txt(p.enlace), f = p.fecha || null, de = txt(p.detalle).slice(0, 8000), ar = p.archivo ?? null;
      if (!t || t.length > 120) no("titulo"); if (l && !/^https?:\/\//.test(l)) no("enlace"); if (f && !esDia(f)) no("dato"); if (ar) await usar(ar, await h(p.dispositivo));
      if (p.id == null) { await corre("INSERT INTO entrenos (num, titulo, fecha, detalle, enlace, archivo) SELECT coalesce(max(num), 0) + 1, ?, ?, ?, ?, ? FROM entrenos", t, f, de, l, ar || null); return []; }
      const v = await q("SELECT archivo FROM entrenos WHERE id = ?", num(p.id)).first();
      await corre("UPDATE entrenos SET titulo = ?, fecha = ?, detalle = ?, enlace = ? WHERE id = ?", t, f, de, l, num(p.id));
      if (ar === null) return []; await corre("UPDATE entrenos SET archivo = ? WHERE id = ?", ar || null, num(p.id)); return tirar(v?.archivo);
    },
    async gb_guardar_reto(p) {
      await entrenador(p); const t = txt(p.titulo).trim(); if (!t || t.length > 120) no("titulo"); if (!esDia(p.desde) || !esDia(p.hasta)) no("dato");
      await corre("INSERT INTO retos (titulo, tipo, medida, meta, desde, hasta, puntos) VALUES (?, ?, ?, ?, ?, ?, ?)", t, p.tipo || null, txt(p.medida), num(p.meta), p.desde, p.hasta, num(p.puntos));
    },
    async gb_borrar(p) {
      await entrenador(p); const i = num(p.id);
      if (p.que === "entreno") return tirar((await q("DELETE FROM entrenos WHERE id = ? RETURNING archivo", i).first())?.archivo);
      if (p.que === "jugadora") { const l = (await q("SELECT archivo FROM actividades WHERE jugadora = ?1 UNION ALL SELECT foto FROM jugadoras WHERE id = ?1", i).all()).results.map(x => x.archivo); await corre("DELETE FROM jugadoras WHERE id = ?", i); return tirar(...l); }
      if (p.que === "reto") await corre("DELETE FROM retos WHERE id = ?", i);
      return [];
    },
  };
}

async function guardar(env, F, a, pet) {
  const n = +pet.headers.get("content-length"); if (!n || n > MAX || !pet.body) no("archivo");
  await env.FOTOS.put(a, pet.body);
  await F.corre("INSERT INTO archivos (nombre, bytes) VALUES (?, ?) ON CONFLICT (nombre) DO UPDATE SET bytes = excluded.bytes", a, n);
}
// Safari pide los vídeos por trozos (Range): sin esa respuesta no los reproduce en el iPhone. Cada vídeo son muchas
// peticiones, así que la primera deja una copia en la caché de Cloudflare y las demás salen de ahí sin leer el almacén.
const clave = a => "https://fotos.entrenos-gmasb/" + a;
async function ver(env, ctx, a, pet) {
  const rango = /^bytes=(\d*)-(\d*)$/.exec(pet.headers.get("range") || ""), trozo = rango && (rango[1] || rango[2]), nada = pet.method === "HEAD";
  const copia = await caches.default.match(new Request(clave(a), { headers: trozo ? { range: rango[0] } : {} }));
  if (copia && copia.status === (trozo ? 206 : 200)) return new Response(nada ? null : copia.body, { status: copia.status, headers: copia.headers });
  const v = await env.FOTOS.get(a, { type: "arrayBuffer", cacheTtl: 86400 });
  if (!v) return new Response("No está", { status: 404, headers: { ...CORS, "Cache-Control": "no-store" } });
  const c = { ...CORS, "Content-Type": TIPO[a.split(".")[1]], "Cache-Control": "public, max-age=31536000, s-maxage=604800, immutable", "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff" }, n = v.byteLength;
  ctx.waitUntil(caches.default.put(clave(a), new Response(v, { headers: { ...c, "Content-Length": n } })));
  if (!trozo) return new Response(nada ? null : v, { headers: { ...c, "Content-Length": n } });
  const i = rango[1] ? +rango[1] : Math.max(0, n - rango[2]), f = rango[1] && rango[2] ? Math.min(+rango[2], n - 1) : n - 1;
  if (i > f || i >= n) return new Response(null, { status: 416, headers: { ...c, "Content-Range": `bytes */${n}` } });
  return new Response(nada ? null : new Uint8Array(v, i, f - i + 1), { status: 206, headers: { ...c, "Content-Length": f - i + 1, "Content-Range": `bytes ${i}-${f}/${n}` } });
}

export default {
  async fetch(pet, env, ctx) {
    if (pet.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const [, zona, que] = new URL(pet.url).pathname.split("/"), F = api(env, ctx);
    try {
      if (zona === "rpc" && pet.method === "POST" && /^gb_/.test(que) && Object.hasOwn(F, que)) {
        const p = await pet.json().catch(() => null) || {};
        return json(await F[que](Object.fromEntries(Object.entries(p).map(([k, v]) => [k.replace(/^p_/, ""), v]))));
      }
      if (zona === "archivo" && NOMBRE.test(que || "")) {
        if (pet.method === "GET" || pet.method === "HEAD") return await ver(env, ctx, que, pet);
        if (pet.method === "POST") {
          if (!await F.q("SELECT 1 FROM subidas WHERE archivo = ? AND creada > ?", que, Date.now() - 36e5).first()) no("archivo");
          await guardar(env, F, que, pet); return json(null);
        }
        // Traer un archivo de Supabase, solo si algún registro lo espera: el entrenador, o un móvil del equipo que
        // aún lo tenga guardado, si falta y pesa lo mismo que el original.
        if (pet.method === "PUT") {
          const eq = pet.headers.get("x-equipo");
          if (eq) { await F.equipo({ codigo: eq }); await F.q("SELECT 1 FROM actividades WHERE archivo = ?1 AND bytes = ?2 AND ?1 NOT IN (SELECT nombre FROM archivos)", que, +pet.headers.get("content-length")).first() || no("archivo"); }
          else await F.esEntrenador(pet.headers.get("x-entrenador")) || no("codigo_entrenador");
          await F.q("SELECT 1 FROM (SELECT archivo FROM actividades UNION ALL SELECT archivo FROM entrenos UNION ALL SELECT foto FROM jugadoras UNION ALL SELECT foto FROM ajustes) WHERE archivo = ?", que).first() || no("archivo");
          await guardar(env, F, que, pet); return json(null);
        }
      }
      return json({ message: "ruta" }, 404);
    } catch (e) {
      if (!(e instanceof Falla)) console.error(que, e.message);
      return json({ message: e instanceof Falla ? e.message : "error" }, e instanceof Falla || /constraint|D1_TYPE/i.test(e.message) ? 400 : 500);
    }
  },
};
