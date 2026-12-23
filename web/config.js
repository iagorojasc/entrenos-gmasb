// Datos del proyecto de Supabase. La clave "publishable" es pública por diseño:
// sin el código del equipo no da acceso a nada. Vacío = modo demostración (también con ?demo).
window.CONFIG = { url: "https://gmlhsnjzhexoerptfefd.supabase.co", key: "sb_publishable_fBCdbovDVT9QYGv2S17czg_HhOSFgIQ" };
// Reglas de puntos. Se pueden cambiar aquí: el ranking se recalcula solo.
window.PUNTOS = {
  actividad: 10,      // por cada entreno que subes
  cada5min: 1,        // por cada 5 minutos...
  maxMinutos: 60,     // ...hasta este tope por entreno
  prueba: 5,          // si lleva foto o vídeo
  entreno: 15,        // extra la primera vez que haces un entreno del equipo
  racha: 3,           // extra por cada día activo a partir del tercero seguido
  maxAlDia: 2         // entrenos por día que puntúan (los del equipo siempre puntúan)
};
