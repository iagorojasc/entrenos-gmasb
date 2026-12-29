// Datos del proyecto de Supabase. La clave "publishable" es pública por diseño:
// sin el código del equipo no da acceso a nada. Vacío = modo demostración (también con ?demo).
window.CONFIG = { url: "https://gmlhsnjzhexoerptfefd.supabase.co", key: "sb_publishable_fBCdbovDVT9QYGv2S17czg_HhOSFgIQ" };
// Reglas de puntos. Se pueden cambiar aquí: el ranking se recalcula solo.
window.PUNTOS = {
  actividad: 10,      // por cada entreno que subes
  paseo: 5,           // los paseos y la actividad moderada valen menos: estos puntos...
  paseoCada: 8,       // ...más 1 por cada 8 minutos, en vez de cada 5
  cada5min: 1,        // por cada 5 minutos...
  maxMinutos: 60,     // ...hasta este tope por entreno
  prueba: 5,          // si lleva foto o vídeo
  doble: 2,           // los entrenos del equipo y la pista presencial valen el doble
  racha: 3,           // extra por cada día activo a partir del tercero seguido
  metaSesiones: 40,   // meta del equipo: sesiones entre todas cada semana
  metas: { "2026-12-30": 50 }, // cambios de meta: desde la semana que empieza ese miércoles
  noMeta: ["pista", "paseo"], // suman puntos, pero no cuentan para esa meta
  maxAlDia: 2         // entrenos por día que puntúan (los del equipo siempre puntúan)
};
