-- =====================================================================
-- Alan: Ping Pong Master — base de datos (Supabase / PostgreSQL)
-- Cómo usarlo: en Supabase abrí "SQL Editor", pegá TODO este archivo y tocá "Run".
-- Se puede volver a ejecutar sin perder datos.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- Tablas ----------
create table if not exists public.ajustes (
  id int primary key default 1 check (id = 1),
  admin_hash text not null,
  puntos_victoria int not null default 3 check (puntos_victoria >= 0),
  alan_jugados_iniciales int not null default 0 check (alan_jugados_iniciales >= 0),
  alan_ganados_iniciales int not null default 0 check (alan_ganados_iniciales >= 0),
  dias int[] not null default '{1,2,3,4,5}',
  hora_inicio time not null default '18:00',
  hora_fin time not null default '21:00',
  duracion int not null default 30 check (duracion between 10 and 240),
  semanas int not null default 4 check (semanas between 1 and 26),
  zona_horaria text not null default 'America/Argentina/Buenos_Aires'
);

create table if not exists public.avatares (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 30),
  imagen text not null default '' check (char_length(imagen) < 200000),
  creado timestamptz not null default clock_timestamp()
);

create table if not exists public.jugadores (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 40),
  avatar_id uuid references public.avatares(id) on delete set null,
  puntos_iniciales int not null default 0,
  es_alan boolean not null default false,
  creado timestamptz not null default clock_timestamp()
);
create unique index if not exists jugadores_nombre_unico on public.jugadores (lower(nombre));

create table if not exists public.partidos (
  id uuid primary key default gen_random_uuid(),
  jugador_id uuid not null references public.jugadores(id) on delete cascade,
  ganador text not null check (ganador in ('alan', 'rival')),
  partidas_totales int not null check (partidas_totales between 1 and 99),
  victorias_alan int not null check (victorias_alan >= 0 and victorias_alan <= partidas_totales),
  marcador text not null check (char_length(marcador) between 1 and 60),
  cronica text not null default '' check (char_length(cronica) <= 1000),
  creado timestamptz not null default clock_timestamp()
);

create table if not exists public.reservas (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  hora time not null,
  nombre text not null check (char_length(nombre) between 1 and 60),
  contacto text not null check (char_length(contacto) between 1 and 80),
  creado timestamptz not null default clock_timestamp(),
  unique (fecha, hora)
);

-- ---------- Datos iniciales (solo la primera vez) ----------
-- Contraseña inicial de administrador: reemplazá CAMBIAR-ESTA-CLAVE por la tuya antes de ejecutar
-- (solo se usa la primera vez; después se cambia desde admin.html).
insert into public.ajustes (id, admin_hash)
values (1, extensions.crypt('CAMBIAR-ESTA-CLAVE', extensions.gen_salt('bf')))
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from public.avatares) then
    insert into public.avatares (nombre) values ('Pro');
    insert into public.avatares (nombre) values ('Flash');
    insert into public.avatares (nombre) values ('Guerrero');
  end if;
  if not exists (select 1 from public.jugadores) then
    insert into public.jugadores (nombre, avatar_id, es_alan) select 'Alan (Master)', id, true from public.avatares where nombre = 'Pro' limit 1;
    insert into public.jugadores (nombre, avatar_id) select 'Sebastián', id from public.avatares where nombre = 'Flash' limit 1;
    insert into public.jugadores (nombre, avatar_id) select 'Tato', id from public.avatares where nombre = 'Guerrero' limit 1;
    insert into public.jugadores (nombre, avatar_id) select 'Nielsen', id from public.avatares where nombre = 'Pro' limit 1;
  end if;
end $$;

-- ---------- Seguridad: lectura pública, escritura solo por funciones ----------
alter table public.ajustes   enable row level security;
alter table public.avatares  enable row level security;
alter table public.jugadores enable row level security;
alter table public.partidos  enable row level security;
alter table public.reservas  enable row level security;

revoke all on public.ajustes, public.avatares, public.jugadores, public.partidos, public.reservas from anon, authenticated;
grant select on public.avatares, public.jugadores, public.partidos to anon, authenticated;

drop policy if exists lectura_publica on public.avatares;
drop policy if exists lectura_publica on public.jugadores;
drop policy if exists lectura_publica on public.partidos;
create policy lectura_publica on public.avatares  for select using (true);
create policy lectura_publica on public.jugadores for select using (true);
create policy lectura_publica on public.partidos  for select using (true);

-- Vistas públicas: ajustes sin la contraseña, y turnos ocupados sin datos personales
create or replace view public.config_publica as
  select puntos_victoria, alan_jugados_iniciales, alan_ganados_iniciales, dias,
         to_char(hora_inicio, 'HH24:MI') as hora_inicio, to_char(hora_fin, 'HH24:MI') as hora_fin,
         duracion, semanas
  from public.ajustes;
create or replace view public.turnos_ocupados as
  select fecha, to_char(hora, 'HH24:MI') as hora from public.reservas;
grant select on public.config_publica, public.turnos_ocupados to anon, authenticated;

-- ---------- Funciones ----------
create or replace function public._check_admin(p_password text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_password is null or not exists (select 1 from ajustes where admin_hash = crypt(p_password, admin_hash)) then
    perform pg_sleep(1);  -- frena intentos de adivinar la contraseña
    raise exception 'Contraseña incorrecta.' using errcode = '28P01';
  end if;
end $$;

create or replace function public.verificar_admin(p_password text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _check_admin(p_password);
  return true;
end $$;

create or replace function public.registrar_partido(
  p_password text, p_nombre text, p_avatar_id uuid, p_ganador text,
  p_partidas_totales int, p_victorias_alan int, p_marcador text, p_cronica text default ''
) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_jugador uuid; v_id uuid;
begin
  perform _check_admin(p_password);
  if coalesce(trim(p_nombre), '') = '' then raise exception 'Falta el nombre del contrincante.'; end if;
  select id into v_jugador from jugadores where lower(nombre) = lower(trim(p_nombre)) and not es_alan;
  if v_jugador is null then
    if exists (select 1 from jugadores where lower(nombre) = lower(trim(p_nombre))) then
      raise exception 'Alan no puede jugar contra sí mismo.';
    end if;
    insert into jugadores (nombre, avatar_id) values (trim(p_nombre), p_avatar_id) returning id into v_jugador;
  elsif p_avatar_id is not null then
    update jugadores set avatar_id = p_avatar_id where id = v_jugador;
  end if;
  insert into partidos (jugador_id, ganador, partidas_totales, victorias_alan, marcador, cronica)
  values (v_jugador, p_ganador, p_partidas_totales, p_victorias_alan, trim(p_marcador), coalesce(trim(p_cronica), ''))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.guardar_jugador(p_password text, p_id uuid, p_nombre text, p_avatar_id uuid, p_puntos_iniciales int)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  perform _check_admin(p_password);
  if p_id is null then
    insert into jugadores (nombre, avatar_id, puntos_iniciales) values (trim(p_nombre), p_avatar_id, coalesce(p_puntos_iniciales, 0)) returning id into v_id;
  else
    update jugadores set nombre = trim(p_nombre), avatar_id = p_avatar_id, puntos_iniciales = coalesce(p_puntos_iniciales, 0) where id = p_id returning id into v_id;
  end if;
  return v_id;
exception when unique_violation then raise exception 'Ya existe un jugador con ese nombre.';
end $$;

create or replace function public.borrar_jugador(p_password text, p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _check_admin(p_password);
  if exists (select 1 from jugadores where id = p_id and es_alan) then raise exception 'No se puede borrar a Alan.'; end if;
  delete from jugadores where id = p_id;
end $$;

create or replace function public.guardar_avatar(p_password text, p_id uuid, p_nombre text, p_imagen text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  perform _check_admin(p_password);
  if coalesce(p_imagen, '') <> '' and p_imagen !~ '^data:image/(png|jpeg|jpg|webp|gif);base64,' then
    raise exception 'Formato de imagen no válido.';
  end if;
  if p_id is null then
    insert into avatares (nombre, imagen) values (trim(p_nombre), coalesce(p_imagen, '')) returning id into v_id;
  else
    update avatares set nombre = trim(p_nombre), imagen = coalesce(p_imagen, '') where id = p_id returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.borrar_avatar(p_password text, p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _check_admin(p_password);
  delete from avatares where id = p_id;
end $$;

create or replace function public.borrar_partido(p_password text, p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _check_admin(p_password);
  delete from partidos where id = p_id;
end $$;

create or replace function public.guardar_config(p_password text, p_config jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _check_admin(p_password);
  update ajustes set
    puntos_victoria        = coalesce((p_config->>'puntos_victoria')::int, puntos_victoria),
    alan_jugados_iniciales = coalesce((p_config->>'alan_jugados_iniciales')::int, alan_jugados_iniciales),
    alan_ganados_iniciales = coalesce((p_config->>'alan_ganados_iniciales')::int, alan_ganados_iniciales),
    dias        = coalesce((select array_agg(x::int) from jsonb_array_elements_text(p_config->'dias') x), case when p_config ? 'dias' then '{}'::int[] else dias end),
    hora_inicio = coalesce((p_config->>'hora_inicio')::time, hora_inicio),
    hora_fin    = coalesce((p_config->>'hora_fin')::time, hora_fin),
    duracion    = coalesce((p_config->>'duracion')::int, duracion),
    semanas     = coalesce((p_config->>'semanas')::int, semanas)
  where id = 1;
  if exists (select 1 from ajustes where alan_ganados_iniciales > alan_jugados_iniciales or hora_inicio >= hora_fin) then
    raise exception 'Datos no válidos.';
  end if;
end $$;

create or replace function public.cambiar_password(p_password text, p_nueva text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _check_admin(p_password);
  if char_length(coalesce(p_nueva, '')) < 8 then raise exception 'La contraseña debe tener al menos 8 caracteres.'; end if;
  update ajustes set admin_hash = crypt(p_nueva, gen_salt('bf')) where id = 1;
end $$;

create or replace function public.reservar_turno(p_fecha date, p_hora time, p_nombre text, p_contacto text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare a ajustes; v_id uuid; v_inicio timestamptz; v_hoy date;
begin
  select * into a from ajustes where id = 1;
  v_hoy := (now() at time zone a.zona_horaria)::date;
  v_inicio := (p_fecha + p_hora) at time zone a.zona_horaria;
  if coalesce(trim(p_nombre), '') = '' or coalesce(trim(p_contacto), '') = '' then raise exception 'Completá tu nombre y un contacto.'; end if;
  if v_inicio <= now() then raise exception 'Ese horario ya pasó.'; end if;
  if p_fecha > v_hoy + a.semanas * 7 then raise exception 'Esa fecha todavía no está disponible.'; end if;
  if not (extract(dow from p_fecha)::int = any (a.dias)) then raise exception 'Ese día no hay turnos.'; end if;
  if p_hora < a.hora_inicio or p_hora + make_interval(mins => a.duracion) > a.hora_fin
     or (extract(epoch from (p_hora - a.hora_inicio))::int / 60) % a.duracion <> 0 then
    raise exception 'Ese horario no está disponible.';
  end if;
  insert into reservas (fecha, hora, nombre, contacto) values (p_fecha, p_hora, trim(p_nombre), trim(p_contacto)) returning id into v_id;
  return v_id;
exception when unique_violation then raise exception 'Ese turno ya fue reservado. Elegí otro.';
end $$;

create or replace function public.listar_reservas(p_password text)
returns table (id uuid, fecha date, hora text, nombre text, contacto text)
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _check_admin(p_password);
  return query select r.id, r.fecha, to_char(r.hora, 'HH24:MI'), r.nombre, r.contacto from reservas r order by r.fecha, r.hora;
end $$;

create or replace function public.cancelar_reserva(p_password text, p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _check_admin(p_password);
  delete from reservas where id = p_id;
end $$;

-- Permisos de ejecución
revoke execute on function public._check_admin(text) from public, anon, authenticated;
grant execute on function
  public.verificar_admin(text),
  public.registrar_partido(text, text, uuid, text, int, int, text, text),
  public.guardar_jugador(text, uuid, text, uuid, int),
  public.borrar_jugador(text, uuid),
  public.guardar_avatar(text, uuid, text, text),
  public.borrar_avatar(text, uuid),
  public.borrar_partido(text, uuid),
  public.guardar_config(text, jsonb),
  public.cambiar_password(text, text),
  public.reservar_turno(date, time, text, text),
  public.listar_reservas(text),
  public.cancelar_reserva(text, uuid)
to anon, authenticated;
