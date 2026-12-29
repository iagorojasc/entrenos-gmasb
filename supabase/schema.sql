-- Entrenos G+B. Las tablas viven en un esquema no expuesto: solo se llega a
-- ellas por las funciones gb_*, que exigen el código del equipo o la clave del entrenador.
create schema if not exists gmasb;
revoke all on schema gmasb from public;

create table if not exists gmasb.ajustes (
  id int primary key default 1 check (id = 1), equipo text not null, entrenador text not null
);
create table if not exists gmasb.jugadoras (
  id bigint generated always as identity primary key, nombre text not null, clave text not null unique
);
create table if not exists gmasb.entrenos (
  id bigint generated always as identity primary key, num int not null unique, titulo text not null,
  fecha date, detalle text not null default '', enlace text not null default '', archivo text
);
create table if not exists gmasb.actividades (
  id bigint generated always as identity primary key,
  jugadora bigint not null references gmasb.jugadoras on delete cascade,
  entreno bigint references gmasb.entrenos on delete set null,
  tipo text not null check (tipo in ('fuerza', 'aerobico', 'tiro', 'movilidad', 'deporte')),
  minutos int not null check (minutos between 5 and 300),
  metidos int, tirados int,
  texto text not null default '',
  archivo text unique, medio text check (medio in ('foto', 'video')), bytes bigint not null default 0,
  dia date not null, dispositivo text not null, creada timestamptz not null default now(),
  check ((archivo is null) = (medio is null)),
  check ((metidos is null) = (tirados is null)),
  check (tirados is null or (tirados between 1 and 2000 and metidos between 0 and tirados))
);
create index if not exists actividades_jugadora on gmasb.actividades (jugadora);
create index if not exists actividades_entreno on gmasb.actividades (entreno);
create table if not exists gmasb.reacciones (
  actividad bigint references gmasb.actividades on delete cascade,
  jugadora bigint references gmasb.jugadoras on delete cascade,
  tipo text not null check (tipo in ('vamos', 'bestia', 'triple')),
  primary key (actividad, jugadora)
);
create index if not exists reacciones_jugadora on gmasb.reacciones (jugadora);
create table if not exists gmasb.retos (
  id bigint generated always as identity primary key, titulo text not null,
  tipo text check (tipo in ('fuerza', 'aerobico', 'tiro', 'movilidad', 'deporte')),
  medida text not null check (medida in ('sesiones', 'minutos', 'canastas')),
  meta int not null check (meta between 1 and 100000),
  desde date not null, hasta date not null, puntos int not null check (puntos between 0 and 500),
  check (hasta >= desde)
);
-- Entrenos marcados como hechos con el botón, sin publicar nada.
create table if not exists gmasb.hechos (
  entreno bigint references gmasb.entrenos on delete cascade,
  jugadora bigint references gmasb.jugadoras on delete cascade,
  primary key (entreno, jugadora)
);
create index if not exists hechos_jugadora on gmasb.hechos (jugadora);
-- Retos entre jugadoras: la rival acepta y el entrenador decide quién gana.
create table if not exists gmasb.apuestas (
  id bigint generated always as identity primary key,
  reta bigint not null references gmasb.jugadoras on delete cascade,
  retada bigint not null references gmasb.jugadoras on delete cascade,
  texto text not null check (length(texto) between 3 and 280),
  puntos int not null check (puntos between 1 and 50),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aceptada', 'resuelta')),
  ganadora bigint, dia date, creada timestamptz not null default now(),
  check (reta <> retada), check (ganadora is null or ganadora in (reta, retada)),
  check ((estado = 'resuelta') = (ganadora is not null and dia is not null))
);
create index if not exists apuestas_reta on gmasb.apuestas (reta);
create index if not exists apuestas_retada on gmasb.apuestas (retada);
-- Ampliaciones sobre las tablas ya creadas.
alter table gmasb.jugadoras add column if not exists foto text;
alter table gmasb.jugadoras add column if not exists avatar text check (avatar ~ '^[0-5]-[0-5]-[0-5]-[0-5]$');
alter table gmasb.ajustes add column if not exists foto text;
-- Esfuerzo percibido (RPE). Solo se devuelve al entrenador, con gb_carga.
alter table gmasb.actividades add column if not exists esfuerzo int check (esfuerzo between 1 and 10);
alter table gmasb.actividades drop constraint if exists actividades_tipo_check;
alter table gmasb.actividades add constraint actividades_tipo_check check (tipo in ('fuerza', 'aerobico', 'tiro', 'movilidad', 'deporte', 'pista', 'paseo'));
alter table gmasb.retos drop constraint if exists retos_tipo_check;
alter table gmasb.retos add constraint retos_tipo_check check (tipo in ('fuerza', 'aerobico', 'tiro', 'movilidad', 'deporte', 'pista', 'paseo'));
alter table gmasb.reacciones drop constraint if exists reacciones_tipo_check;
alter table gmasb.reacciones add constraint reacciones_tipo_check check (tipo in ('gusta', 'vamos', 'bestia', 'triple'));
alter table gmasb.reacciones drop constraint if exists reacciones_pkey;
alter table gmasb.reacciones add constraint reacciones_pkey primary key (actividad, jugadora, tipo);
create table if not exists gmasb.comentarios (
  id bigint generated always as identity primary key,
  actividad bigint not null references gmasb.actividades on delete cascade,
  jugadora bigint not null references gmasb.jugadoras on delete cascade,
  texto text not null check (length(texto) between 1 and 500),
  dispositivo text not null, creada timestamptz not null default now()
);
create index if not exists comentarios_actividad on gmasb.comentarios (actividad);
create index if not exists comentarios_jugadora on gmasb.comentarios (jugadora);
-- Permisos de subida (duran una hora) y archivos pendientes de borrar del almacén.
create table if not exists gmasb.subidas (archivo text primary key, dispositivo text not null, creada timestamptz not null default now());
create table if not exists gmasb.papelera (archivo text primary key);
do $$ declare t text; begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'gmasb' loop
    execute format('alter table gmasb.%I enable row level security', t);
  end loop;
end $$;

create or replace function gmasb.h(t text) returns text language sql immutable set search_path = '' as
$$ select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(coalesce(t, ''), 'UTF8')), 'hex') $$;
create or replace function gmasb.hoy() returns date language sql stable set search_path = '' as
$$ select (now() at time zone 'Europe/Madrid')::date $$;
-- La semana del equipo empieza el miércoles.
create or replace function gmasb.semana(d date) returns date language sql immutable set search_path = '' as
$$ select d - ((extract(dow from d)::int + 4) % 7) $$;
create or replace function gmasb.configurar(p_equipo text, p_entrenador text) returns void
language sql set search_path = '' as $$
  insert into gmasb.ajustes (id, equipo, entrenador) values (1, gmasb.h(p_equipo), gmasb.h(p_entrenador))
  on conflict (id) do update set equipo = excluded.equipo, entrenador = excluded.entrenador
$$;
create or replace function gmasb.es_entrenador(c text) returns boolean language sql stable set search_path = '' as
$$ select exists (select 1 from gmasb.ajustes where entrenador = gmasb.h(c)) $$;
create or replace function gmasb.exige_equipo(c text) returns void language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from gmasb.ajustes where equipo = gmasb.h(c)) then raise exception 'codigo_equipo'; end if;
end $$;
create or replace function gmasb.exige_entrenador(c text) returns void language plpgsql stable set search_path = '' as $$
begin
  if not gmasb.es_entrenador(c) then raise exception 'codigo_entrenador'; end if;
end $$;

-- Gasta un permiso de subida y devuelve el tamaño del archivo ya subido.
create or replace function gmasb.usar_subida(p_archivo text, p_dispositivo text) returns bigint
language plpgsql set search_path = '' as $$
declare b bigint;
begin
  delete from gmasb.subidas where archivo = p_archivo and dispositivo = gmasb.h(p_dispositivo);
  if not found then raise exception 'archivo'; end if;
  select coalesce((metadata->>'size')::bigint, 0) into b from storage.objects where bucket_id = 'gmasb' and name = p_archivo;
  if not found then raise exception 'archivo'; end if;
  return b;
end $$;
create or replace function gmasb.tirar(p_archivo text) returns void language sql set search_path = '' as
$$ insert into gmasb.papelera select p_archivo where p_archivo is not null on conflict do nothing $$;

create or replace function public.gb_cargar(p_codigo text, p_dispositivo text) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform gmasb.exige_equipo(p_codigo);
  return json_build_object(
    'hoy', gmasb.hoy(),
    'entrenos', (select coalesce(json_agg(e order by num desc), '[]') from gmasb.entrenos e),
    'jugadoras', (select coalesce(json_agg(json_build_object('id', id, 'nombre', nombre, 'foto', foto, 'avatar', avatar) order by clave), '[]') from gmasb.jugadoras),
    'foto', (select foto from gmasb.ajustes),
    'apuestas', (select coalesce(json_agg(p order by id desc), '[]') from gmasb.apuestas p),
    'hechos', (select coalesce(json_agg(x), '[]') from gmasb.hechos x),
    'retos', (select coalesce(json_agg(r order by hasta desc, id desc), '[]') from gmasb.retos r),
    'reacciones', (select coalesce(json_agg(x), '[]') from gmasb.reacciones x),
    'comentarios', (select coalesce(json_agg(json_build_object('id', id, 'actividad', actividad, 'jugadora', jugadora, 'texto', texto,
       'creada', creada, 'mia', dispositivo = gmasb.h(p_dispositivo)) order by id), '[]') from gmasb.comentarios),
    'actividades', (select coalesce(json_agg(json_build_object('id', id, 'jugadora', jugadora, 'entreno', entreno, 'tipo', tipo,
       'minutos', minutos, 'metidos', metidos, 'tirados', tirados, 'texto', texto, 'archivo', archivo, 'medio', medio, 'bytes', bytes,
       'dia', dia, 'creada', creada, 'mia', dispositivo = gmasb.h(p_dispositivo)) order by id desc), '[]') from gmasb.actividades));
end $$;

create or replace function public.gb_entrar(p_codigo text, p_nombre text) returns json
language plpgsql security definer set search_path = '' as $$
declare n text := regexp_replace(btrim(p_nombre), '\s+', ' ', 'g'); k text; r gmasb.jugadoras;
begin
  perform gmasb.exige_equipo(p_codigo);
  if n is null or length(n) not between 2 and 60 then raise exception 'nombre'; end if;
  k := translate(lower(n), 'áéíóúàèìòùäëïöüâêîôûñçÁÉÍÓÚÑ', 'aeiouaeiouaeiouaeiouncaeioun');
  insert into gmasb.jugadoras (nombre, clave) values (n, k) on conflict (clave) do nothing;
  select * into r from gmasb.jugadoras where clave = k;
  return json_build_object('id', r.id, 'nombre', r.nombre);
end $$;

create or replace function public.gb_subida(p_codigo text, p_dispositivo text, p_ext text) returns text
language plpgsql security definer set search_path = '' as $$
declare a text;
begin
  perform gmasb.exige_equipo(p_codigo);
  if length(coalesce(p_dispositivo, '')) < 16 then raise exception 'dispositivo'; end if;
  if p_ext is null or p_ext not in ('jpg', 'mp4', 'webm', 'mov') then raise exception 'archivo'; end if;
  a := pg_catalog.gen_random_uuid()::text || '.' || p_ext;
  insert into gmasb.subidas (archivo, dispositivo) values (a, gmasb.h(p_dispositivo));
  return a;
end $$;

drop function if exists public.gb_publicar(text, text, bigint, bigint, text, int, int, int, text, date, text);
create or replace function public.gb_publicar(p_codigo text, p_dispositivo text, p_jugadora bigint, p_entreno bigint,
  p_tipo text, p_minutos int, p_metidos int, p_tirados int, p_texto text, p_dia date, p_archivo text, p_esfuerzo int default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare r bigint; b bigint := 0;
begin
  perform gmasb.exige_equipo(p_codigo);
  if length(coalesce(p_dispositivo, '')) < 16 then raise exception 'dispositivo'; end if;
  if p_dia is null or p_dia not between gmasb.hoy() - 2 and gmasb.hoy() then raise exception 'dia'; end if;
  if p_entreno is not null and p_archivo is null then raise exception 'prueba'; end if;
  -- Cada entreno del equipo, una vez por semana y persona. El bloqueo evita dos envíos a la vez.
  if p_entreno is not null then
    perform 1 from gmasb.jugadoras where id = p_jugadora for update;
    if exists (select 1 from gmasb.actividades where jugadora = p_jugadora and entreno = p_entreno and gmasb.semana(dia) = gmasb.semana(p_dia)) then raise exception 'repetido'; end if;
  end if;
  if p_archivo is not null then b := gmasb.usar_subida(p_archivo, p_dispositivo); end if;
  insert into gmasb.actividades (jugadora, entreno, tipo, minutos, metidos, tirados, texto, dia, archivo, medio, bytes, dispositivo, esfuerzo)
  values (p_jugadora, p_entreno, p_tipo, p_minutos, case when p_tipo = 'tiro' then p_metidos end, case when p_tipo = 'tiro' then p_tirados end,
    left(coalesce(p_texto, ''), 1000), p_dia, p_archivo,
    case when p_archivo is null then null when p_archivo like '%.jpg' then 'foto' else 'video' end, b, gmasb.h(p_dispositivo), p_esfuerzo)
  returning id into r;
  return r;
end $$;

create or replace function public.gb_reaccionar(p_codigo text, p_jugadora bigint, p_actividad bigint, p_tipo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform gmasb.exige_equipo(p_codigo);
  delete from gmasb.reacciones where actividad = p_actividad and jugadora = p_jugadora and tipo = p_tipo;
  if not found then
    -- El "me gusta" va aparte; de las otras reacciones, una por persona.
    if p_tipo <> 'gusta' then delete from gmasb.reacciones where actividad = p_actividad and jugadora = p_jugadora and tipo <> 'gusta'; end if;
    insert into gmasb.reacciones (actividad, jugadora, tipo) values (p_actividad, p_jugadora, p_tipo) on conflict do nothing;
  end if;
end $$;

create or replace function public.gb_comentar(p_codigo text, p_dispositivo text, p_jugadora bigint, p_actividad bigint, p_texto text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare r bigint; t text := btrim(coalesce(p_texto, ''), E' \n\r\t');
begin
  perform gmasb.exige_equipo(p_codigo);
  if length(coalesce(p_dispositivo, '')) < 16 then raise exception 'dispositivo'; end if;
  if length(t) not between 1 and 500 then raise exception 'comentario'; end if;
  if not exists (select 1 from gmasb.actividades where id = p_actividad) then raise exception 'borrado'; end if;
  insert into gmasb.comentarios (actividad, jugadora, texto, dispositivo) values (p_actividad, p_jugadora, t, gmasb.h(p_dispositivo)) returning id into r;
  return r;
end $$;
create or replace function public.gb_borrar_comentario(p_codigo text, p_dispositivo text, p_entrenador text, p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform gmasb.exige_equipo(p_codigo);
  delete from gmasb.comentarios where id = p_id and (dispositivo = gmasb.h(p_dispositivo) or gmasb.es_entrenador(p_entrenador));
  if not found then raise exception 'permiso'; end if;
end $$;

create or replace function public.gb_hecho(p_codigo text, p_jugadora bigint, p_entreno bigint, p_hecho boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform gmasb.exige_equipo(p_codigo);
  if p_hecho then insert into gmasb.hechos (entreno, jugadora) values (p_entreno, p_jugadora) on conflict do nothing;
  else delete from gmasb.hechos where entreno = p_entreno and jugadora = p_jugadora; end if;
end $$;

create or replace function public.gb_retar(p_codigo text, p_reta bigint, p_retada bigint, p_texto text, p_puntos int) returns bigint
language plpgsql security definer set search_path = '' as $$
declare r bigint;
begin
  perform gmasb.exige_equipo(p_codigo);
  if length(btrim(coalesce(p_texto, ''))) not between 3 and 280 or p_puntos is null or p_puntos not between 1 and 50 then raise exception 'apuesta'; end if;
  insert into gmasb.apuestas (reta, retada, texto, puntos) values (p_reta, p_retada, btrim(p_texto), p_puntos) returning id into r;
  return r;
end $$;
-- Mientras está pendiente: la retada acepta o rechaza, y quien reta puede retirarlo.
create or replace function public.gb_responder(p_codigo text, p_jugadora bigint, p_id bigint, p_acepta boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform gmasb.exige_equipo(p_codigo);
  if p_acepta then update gmasb.apuestas set estado = 'aceptada' where id = p_id and estado = 'pendiente' and retada = p_jugadora;
  else delete from gmasb.apuestas where id = p_id and estado = 'pendiente' and p_jugadora in (reta, retada); end if;
  if not found then raise exception 'reto'; end if;
end $$;
create or replace function public.gb_moderar(p_entrenador text, p_id bigint, p_accion text, p_ganadora bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform gmasb.exige_entrenador(p_entrenador);
  if p_accion = 'aceptar' then update gmasb.apuestas set estado = 'aceptada' where id = p_id and estado = 'pendiente';
  elsif p_accion = 'gana' then
    update gmasb.apuestas set estado = 'resuelta', ganadora = p_ganadora, dia = coalesce(dia, gmasb.hoy())
      where id = p_id and estado <> 'pendiente' and p_ganadora in (reta, retada);
  elsif p_accion = 'anular' then delete from gmasb.apuestas where id = p_id;
  else raise exception 'reto'; end if;
  if not found then raise exception 'reto'; end if;
end $$;

-- Foto de perfil (p_archivo) o avatar dibujado (p_avatar). Uno sustituye al otro.
create or replace function public.gb_perfil(p_codigo text, p_dispositivo text, p_jugadora bigint, p_avatar text, p_archivo text) returns text[]
language plpgsql security definer set search_path = '' as $$
declare viejo text;
begin
  perform gmasb.exige_equipo(p_codigo);
  if (p_avatar is null) = (p_archivo is null) then raise exception 'archivo'; end if;
  if p_archivo is not null then
    if p_archivo not like '%.jpg' then raise exception 'archivo'; end if;
    perform gmasb.usar_subida(p_archivo, p_dispositivo);
  end if;
  select foto into viejo from gmasb.jugadoras where id = p_jugadora for update;
  if not found then raise exception 'nombre'; end if;
  update gmasb.jugadoras set foto = p_archivo, avatar = p_avatar where id = p_jugadora;
  perform gmasb.tirar(viejo);
  return array_remove(array[viejo], null);
end $$;

create or replace function public.gb_foto_equipo(p_entrenador text, p_dispositivo text, p_archivo text) returns text[]
language plpgsql security definer set search_path = '' as $$
declare viejo text;
begin
  perform gmasb.exige_entrenador(p_entrenador);
  perform gmasb.usar_subida(p_archivo, p_dispositivo);
  select foto into viejo from gmasb.ajustes for update;
  update gmasb.ajustes set foto = p_archivo where id = 1;
  perform gmasb.tirar(viejo);
  return array_remove(array[viejo], null);
end $$;

-- Las funciones de borrado devuelven los archivos que la web debe quitar del almacén.
create or replace function public.gb_borrar_actividad(p_codigo text, p_dispositivo text, p_entrenador text, p_id bigint) returns text[]
language plpgsql security definer set search_path = '' as $$
declare a text;
begin
  perform gmasb.exige_equipo(p_codigo);
  delete from gmasb.actividades where id = p_id
    and (dispositivo = gmasb.h(p_dispositivo) or gmasb.es_entrenador(p_entrenador)) returning archivo into a;
  if not found then raise exception 'permiso'; end if;
  perform gmasb.tirar(a);
  return array_remove(array[a], null);
end $$;

create or replace function public.gb_soy_entrenador(p_entrenador text) returns boolean
language sql stable security definer set search_path = '' as $$ select gmasb.es_entrenador(p_entrenador) $$;

create or replace function public.gb_carga(p_entrenador text) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform gmasb.exige_entrenador(p_entrenador);
  return (select coalesce(json_object_agg(id, esfuerzo), '{}') from gmasb.actividades where esfuerzo is not null);
end $$;

-- p_archivo: null = dejar la imagen que hay, '' = quitarla
create or replace function public.gb_guardar_entreno(p_entrenador text, p_dispositivo text, p_id bigint, p_titulo text, p_fecha date,
  p_detalle text, p_enlace text, p_archivo text) returns text[]
language plpgsql security definer set search_path = '' as $$
declare viejo text;
begin
  perform gmasb.exige_entrenador(p_entrenador);
  if length(btrim(coalesce(p_titulo, ''))) not between 1 and 120 then raise exception 'titulo'; end if;
  if coalesce(p_enlace, '') !~ '^($|https?://)' then raise exception 'enlace'; end if;
  if p_archivo <> '' then perform gmasb.usar_subida(p_archivo, p_dispositivo); end if;
  if p_id is null then
    insert into gmasb.entrenos (num, titulo, fecha, detalle, enlace, archivo)
    values ((select coalesce(max(num), 0) + 1 from gmasb.entrenos), btrim(p_titulo), p_fecha,
      left(coalesce(p_detalle, ''), 8000), coalesce(p_enlace, ''), nullif(p_archivo, ''));
  else
    select archivo into viejo from gmasb.entrenos where id = p_id for update;
    update gmasb.entrenos set titulo = btrim(p_titulo), fecha = p_fecha, detalle = left(coalesce(p_detalle, ''), 8000),
      enlace = coalesce(p_enlace, ''), archivo = case when p_archivo is null then archivo else nullif(p_archivo, '') end where id = p_id;
    if p_archivo is not null and viejo is not null then perform gmasb.tirar(viejo); return array[viejo]; end if;
  end if;
  return '{}';
end $$;

create or replace function public.gb_guardar_reto(p_entrenador text, p_titulo text, p_tipo text, p_medida text, p_meta int,
  p_desde date, p_hasta date, p_puntos int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform gmasb.exige_entrenador(p_entrenador);
  if length(btrim(coalesce(p_titulo, ''))) not between 1 and 120 then raise exception 'titulo'; end if;
  insert into gmasb.retos (titulo, tipo, medida, meta, desde, hasta, puntos)
  values (btrim(p_titulo), nullif(p_tipo, ''), p_medida, p_meta, p_desde, p_hasta, p_puntos);
end $$;

create or replace function public.gb_borrar(p_entrenador text, p_que text, p_id bigint) returns text[]
language plpgsql security definer set search_path = '' as $$
declare a text[] := '{}';
begin
  perform gmasb.exige_entrenador(p_entrenador);
  if p_que = 'entreno' then
    delete from gmasb.entrenos where id = p_id returning array_remove(array[archivo], null) into a;
  elsif p_que = 'jugadora' then
    select coalesce(array_agg(archivo), '{}') into a from (
      select archivo from gmasb.actividades where jugadora = p_id union all select foto from gmasb.jugadoras where id = p_id) t where archivo is not null;
    delete from gmasb.jugadoras where id = p_id;
  elsif p_que = 'reto' then
    delete from gmasb.retos where id = p_id;
  end if;
  perform gmasb.tirar(x) from unnest(a) x;
  return coalesce(a, '{}');
end $$;

-- Almacén: solo se puede subir a un nombre con permiso vigente y borrar lo que está en la papelera.
-- Los archivos se ven por su dirección, que es aleatoria y no se puede listar.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gmasb', 'gmasb', true, 26214400, array['image/jpeg', 'video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.gb_puede_subir(n text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from gmasb.subidas where archivo = n and creada > now() - interval '1 hour') $$;
create or replace function public.gb_en_papelera(n text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from gmasb.papelera where archivo = n) $$;
drop policy if exists gb_subir on storage.objects;
create policy gb_subir on storage.objects for insert to anon with check (bucket_id = 'gmasb' and public.gb_puede_subir(name));
drop policy if exists gb_ver_papelera on storage.objects;
create policy gb_ver_papelera on storage.objects for select to anon using (bucket_id = 'gmasb' and public.gb_en_papelera(name));
drop policy if exists gb_borrar_papelera on storage.objects;
create policy gb_borrar_papelera on storage.objects for delete to anon using (bucket_id = 'gmasb' and public.gb_en_papelera(name));

grant execute on function public.gb_cargar, public.gb_entrar, public.gb_subida, public.gb_publicar, public.gb_reaccionar, public.gb_comentar, public.gb_borrar_comentario, public.gb_hecho, public.gb_retar, public.gb_responder, public.gb_moderar, public.gb_perfil, public.gb_foto_equipo,
  public.gb_borrar_actividad, public.gb_soy_entrenador, public.gb_carga, public.gb_guardar_entreno, public.gb_guardar_reto, public.gb_borrar,
  public.gb_puede_subir, public.gb_en_papelera to anon;
notify pgrst, 'reload schema';
