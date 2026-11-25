-- Super configuración (admin y vigilante) — YA APLICADO en el proyecto Supabase «Parqueadero».
-- Se deja aquí solo como registro de lo que se cambió. Todo es aditivo: los valores por defecto
-- mantienen el comportamiento anterior.

-- 1) Columnas nuevas
alter table public.configuracion
  add column if not exists telefono text,
  add column if not exists mensaje_recibo text,
  add column if not exists logo_data text,
  add column if not exists tope_diario integer check (tope_diario is null or tope_diario >= 0),
  add column if not exists redondeo integer not null default 0 check (redondeo >= 0),
  add column if not exists electricas_gratis boolean not null default false,
  add column if not exists permisos jsonb not null default '{}'::jsonb,
  add column if not exists alertas jsonb not null default '{}'::jsonb,
  add column if not exists seguridad jsonb not null default '{}'::jsonb,
  add column if not exists impresion jsonb not null default '{}'::jsonb,
  add column if not exists capacidad jsonb not null default '{}'::jsonb,
  add column if not exists color_marca text not null default 'cian';

alter table public.vigilantes
  add column if not exists turno_inicio time,
  add column if not exists turno_fin time,
  add column if not exists dias_turno smallint[] not null default '{}';

-- 2) Los vigilantes pueden reportar un problema al admin
alter table public.notificaciones drop constraint if exists notificaciones_destinatario_check;
alter table public.notificaciones add constraint notificaciones_destinatario_check
  check (destinatario in ('vigilante', 'todos', 'admin'));
drop policy if exists "Vigilante reporta al admin" on public.notificaciones;
create policy "Vigilante reporta al admin" on public.notificaciones
  for insert to authenticated
  with check (creado_por = (select auth.uid()) and destinatario = 'admin');

-- 3) Permisos configurables del vigilante
create or replace function public.permiso_vigilante(p_clave text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when p.rol = 'admin' then true
                else coalesce((c.permisos -> 'vigilante' ->> p_clave)::boolean, false) end
    from public.perfiles p cross join public.configuracion c
    where p.id = (select auth.uid()) limit 1
  ), false);
$$;
revoke all on function public.permiso_vigilante(text) from public, anon;
grant execute on function public.permiso_vigilante(text) to authenticated;

drop policy if exists admin_insert_codigos_qr on public.codigos_qr;
drop policy if exists admin_update_codigos_qr on public.codigos_qr;
drop policy if exists admin_delete_codigos_qr on public.codigos_qr;
create policy gestion_insert_codigos_qr on public.codigos_qr for insert with check (public.permiso_vigilante('gestionar_vehiculos'));
create policy gestion_update_codigos_qr on public.codigos_qr for update using (public.permiso_vigilante('gestionar_vehiculos'));
create policy gestion_delete_codigos_qr on public.codigos_qr for delete using (public.permiso_vigilante('gestionar_vehiculos'));

-- 4) Cuentas de acceso (solo admin): listar con último ingreso y cambiar contraseña
create or replace function public.admin_listar_cuentas()
returns table(id uuid, cedula text, nombre text, rol text, ultimo_acceso timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not exists (select 1 from public.perfiles where perfiles.id = (select auth.uid()) and perfiles.rol = 'admin') then
    raise exception 'No autorizado';
  end if;
  return query select p.id, p.cedula, p.nombre, p.rol, u.last_sign_in_at
               from public.perfiles p left join auth.users u on u.id = p.id order by p.rol, p.nombre;
end; $$;
revoke all on function public.admin_listar_cuentas() from public, anon;
grant execute on function public.admin_listar_cuentas() to authenticated;

create or replace function public.admin_cambiar_password(p_id uuid, p_password text)
returns void language plpgsql security definer set search_path = public, auth, extensions as $$
begin
  if not exists (select 1 from public.perfiles where perfiles.id = (select auth.uid()) and perfiles.rol = 'admin') then
    raise exception 'No autorizado';
  end if;
  if p_password is null or char_length(p_password) < 8 then
    raise exception 'La contraseña debe tener al menos 8 caracteres';
  end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now() where id = p_id;
  if not found then raise exception 'Cuenta no encontrada'; end if;
end; $$;
revoke all on function public.admin_cambiar_password(uuid, text) from public, anon;
grant execute on function public.admin_cambiar_password(uuid, text) to authenticated;
