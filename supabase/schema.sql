-- Web de entrenamientos G+B. Las tablas viven en un esquema no expuesto:
-- solo se llega a ellas por las funciones de abajo, que exigen un código.
create schema if not exists gmasb;
revoke all on schema gmasb from public;

create table if not exists gmasb.ajustes (
  id int primary key default 1 check (id = 1),
  equipo text not null,
  entrenador text not null
);
create table if not exists gmasb.jugadoras (
  id bigint generated always as identity primary key,
  nombre text not null,
  clave text not null unique
);
create table if not exists gmasb.entrenos (
  id bigint generated always as identity primary key,
  num int not null unique,
  titulo text not null,
  fecha date,
  detalle text not null default '',
  enlace text not null default '',
  imagen text
);
create table if not exists gmasb.fotos (
  id bigint generated always as identity primary key,
  jugadora bigint not null references gmasb.jugadoras on delete cascade,
  entreno bigint not null references gmasb.entrenos on delete cascade,
  imagen text not null,
  texto text not null default '',
  dispositivo text not null,
  creada timestamptz not null default now()
);
create index if not exists fotos_jugadora on gmasb.fotos (jugadora);
create index if not exists fotos_entreno on gmasb.fotos (entreno);
alter table gmasb.ajustes enable row level security;
alter table gmasb.jugadoras enable row level security;
alter table gmasb.entrenos enable row level security;
alter table gmasb.fotos enable row level security;

create or replace function gmasb.h(t text) returns text
language sql immutable set search_path = '' as
$$ select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(coalesce(t, ''), 'UTF8')), 'hex') $$;

create or replace function gmasb.configurar(p_equipo text, p_entrenador text) returns void
language sql set search_path = '' as $$
  insert into gmasb.ajustes values (1, gmasb.h(p_equipo), gmasb.h(p_entrenador))
  on conflict (id) do update set equipo = excluded.equipo, entrenador = excluded.entrenador
$$;

create or replace function gmasb.es_entrenador(c text) returns boolean
language sql stable set search_path = '' as
$$ select exists (select 1 from gmasb.ajustes where entrenador = gmasb.h(c)) $$;

create or replace function gmasb.exige_equipo(c text) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from gmasb.ajustes where equipo = gmasb.h(c)) then
    raise exception 'codigo_equipo';
  end if;
end $$;

create or replace function gmasb.exige_entrenador(c text) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not gmasb.es_entrenador(c) then raise exception 'codigo_entrenador'; end if;
end $$;

create or replace function gmasb.imagen_ok(t text) returns boolean
language sql immutable set search_path = '' as
$$ select length(t) < 700000 and t ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$' $$;

create or replace function public.gb_cargar(p_codigo text, p_dispositivo text) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform gmasb.exige_equipo(p_codigo);
  return json_build_object(
    'entrenos', (select coalesce(json_agg(json_build_object('id', id, 'num', num, 'titulo', titulo,
       'fecha', fecha, 'detalle', detalle, 'enlace', enlace, 'imagen', imagen is not null) order by num desc), '[]') from gmasb.entrenos),
    'jugadoras', (select coalesce(json_agg(json_build_object('id', id, 'nombre', nombre) order by clave), '[]') from gmasb.jugadoras),
    'fotos', (select coalesce(json_agg(json_build_object('id', id, 'jugadora', jugadora, 'entreno', entreno,
       'texto', texto, 'creada', creada, 'mia', dispositivo = gmasb.h(p_dispositivo)) order by id desc), '[]') from gmasb.fotos));
end $$;

create or replace function public.gb_imagen(p_codigo text, p_tipo text, p_id bigint) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform gmasb.exige_equipo(p_codigo);
  if p_tipo = 'entreno' then return (select imagen from gmasb.entrenos where id = p_id); end if;
  return (select imagen from gmasb.fotos where id = p_id);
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

create or replace function public.gb_publicar(p_codigo text, p_dispositivo text, p_jugadora bigint,
  p_entreno bigint, p_imagen text, p_texto text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare r bigint;
begin
  perform gmasb.exige_equipo(p_codigo);
  if gmasb.imagen_ok(p_imagen) is not true then raise exception 'imagen'; end if;
  if length(coalesce(p_dispositivo, '')) < 16 then raise exception 'dispositivo'; end if;
  insert into gmasb.fotos (jugadora, entreno, imagen, texto, dispositivo)
  values (p_jugadora, p_entreno, p_imagen, left(coalesce(p_texto, ''), 280), gmasb.h(p_dispositivo))
  returning id into r;
  return r;
end $$;

create or replace function public.gb_borrar_foto(p_codigo text, p_dispositivo text, p_entrenador text, p_id bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform gmasb.exige_equipo(p_codigo);
  delete from gmasb.fotos where id = p_id
    and (dispositivo = gmasb.h(p_dispositivo) or gmasb.es_entrenador(p_entrenador));
  return found;
end $$;

create or replace function public.gb_soy_entrenador(p_entrenador text) returns boolean
language sql stable security definer set search_path = '' as $$ select gmasb.es_entrenador(p_entrenador) $$;

-- p_imagen: null = dejar la que hay, '' = quitarla
create or replace function public.gb_guardar_entreno(p_entrenador text, p_id bigint, p_titulo text, p_fecha date,
  p_detalle text, p_enlace text, p_imagen text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare r bigint;
begin
  perform gmasb.exige_entrenador(p_entrenador);
  if length(btrim(coalesce(p_titulo, ''))) not between 1 and 120 then raise exception 'titulo'; end if;
  if coalesce(p_enlace, '') !~ '^($|https?://)' then raise exception 'enlace'; end if;
  if p_imagen <> '' and not gmasb.imagen_ok(p_imagen) then raise exception 'imagen'; end if;
  if p_id is null then
    insert into gmasb.entrenos (num, titulo, fecha, detalle, enlace, imagen)
    values ((select coalesce(max(num), 0) + 1 from gmasb.entrenos), btrim(p_titulo), p_fecha,
      left(coalesce(p_detalle, ''), 8000), coalesce(p_enlace, ''), nullif(p_imagen, '')) returning id into r;
  else
    update gmasb.entrenos set titulo = btrim(p_titulo), fecha = p_fecha, detalle = left(coalesce(p_detalle, ''), 8000),
      enlace = coalesce(p_enlace, ''), imagen = case when p_imagen is null then imagen else nullif(p_imagen, '') end
    where id = p_id returning id into r;
  end if;
  return r;
end $$;

create or replace function public.gb_borrar(p_entrenador text, p_tipo text, p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform gmasb.exige_entrenador(p_entrenador);
  if p_tipo = 'entreno' then delete from gmasb.entrenos where id = p_id;
  elsif p_tipo = 'jugadora' then delete from gmasb.jugadoras where id = p_id;
  end if;
end $$;

grant execute on function public.gb_cargar, public.gb_imagen, public.gb_entrar, public.gb_publicar,
  public.gb_borrar_foto, public.gb_soy_entrenador, public.gb_guardar_entreno, public.gb_borrar to anon;
