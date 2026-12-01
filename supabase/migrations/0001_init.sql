-- FutClub: esquema inicial
-- Pegar completo en Supabase > SQL Editor > New query > Run.
--
-- Modelo:
--   clubs           grupo de amigos (con código de invitación)
--   club_members    cuentas que pertenecen a un club (admin / member)
--   players         jugadores del club (con cuenta o "invitados" sin cuenta)
--   matches         partidos
--   match_players   asistencia, equipo, goles y asistencias de cada jugador en un partido
--   ratings         valoraciones entre jugadores (anónimas, solo se ven promedios)

-- ============================================================
-- Tablas
-- ============================================================

create table public.clubs (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 60),
  invite_code text not null unique default substr(md5(gen_random_uuid()::text), 1, 8),
  created_by  uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table public.club_members (
  club_id   uuid not null references public.clubs(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  role      text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (club_id, user_id)
);
create index club_members_user_idx on public.club_members (user_id);

create table public.players (
  id                 uuid primary key default gen_random_uuid(),
  club_id            uuid not null references public.clubs(id) on delete cascade,
  user_id            uuid references auth.users(id) on delete set null,
  name               text not null check (char_length(name) between 1 and 40),
  preferred_position text check (preferred_position in ('arquero', 'defensa', 'mediocampo', 'delantero')),
  created_at         timestamptz not null default now(),
  unique (club_id, user_id)
);
create index players_club_idx on public.players (club_id);

create table public.matches (
  id         uuid primary key default gen_random_uuid(),
  club_id    uuid not null references public.clubs(id) on delete cascade,
  played_at  timestamptz not null,
  location   text,
  format     text not null default '5v5' check (format in ('5v5', '6v6', '7v7', '8v8', '11v11')),
  status     text not null default 'scheduled' check (status in ('scheduled', 'played', 'cancelled')),
  score_a    smallint check (score_a >= 0),
  score_b    smallint check (score_b >= 0),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index matches_club_date_idx on public.matches (club_id, played_at desc);

create table public.match_players (
  match_id   uuid not null references public.matches(id) on delete cascade,
  player_id  uuid not null references public.players(id) on delete cascade,
  attendance text not null default 'maybe' check (attendance in ('yes', 'no', 'maybe')),
  team       text check (team in ('A', 'B')),
  goals      smallint not null default 0 check (goals >= 0),
  assists    smallint not null default 0 check (assists >= 0),
  primary key (match_id, player_id)
);
create index match_players_player_idx on public.match_players (player_id);

create table public.ratings (
  id         uuid primary key default gen_random_uuid(),
  match_id   uuid not null references public.matches(id) on delete cascade,
  rater_id   uuid not null references public.players(id) on delete cascade,
  rated_id   uuid not null references public.players(id) on delete cascade,
  score      smallint not null check (score between 1 and 10),
  created_at timestamptz not null default now(),
  unique (match_id, rater_id, rated_id),
  check (rater_id <> rated_id)
);
create index ratings_rated_idx on public.ratings (rated_id);

-- ============================================================
-- Funciones auxiliares (security definer para evitar recursión en RLS)
-- ============================================================

create function public.is_club_member(p_club uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.club_members
    where club_id = p_club and user_id = (select auth.uid())
  );
$$;

create function public.is_club_admin(p_club uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.club_members
    where club_id = p_club and user_id = (select auth.uid()) and role = 'admin'
  );
$$;

create function public.match_club(p_match uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select club_id from public.matches where id = p_match;
$$;

-- Crea un club, te deja como admin y crea tu jugador.
create function public.create_club(p_name text, p_player_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_club uuid;
begin
  if v_uid is null then
    raise exception 'No autenticado';
  end if;

  insert into public.clubs (name, created_by)
  values (trim(p_name), v_uid)
  returning id into v_club;

  insert into public.club_members (club_id, user_id, role)
  values (v_club, v_uid, 'admin');

  insert into public.players (club_id, user_id, name)
  values (v_club, v_uid, trim(p_player_name));

  return v_club;
end;
$$;

-- Unirse a un club con el código de invitación.
create function public.join_club(p_code text, p_player_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_club uuid;
begin
  if v_uid is null then
    raise exception 'No autenticado';
  end if;

  select id into v_club from public.clubs
  where invite_code = lower(trim(p_code));

  if v_club is null then
    raise exception 'Código de invitación inválido';
  end if;

  insert into public.club_members (club_id, user_id)
  values (v_club, v_uid)
  on conflict do nothing;

  insert into public.players (club_id, user_id, name)
  values (v_club, v_uid, trim(p_player_name))
  on conflict (club_id, user_id) do nothing;

  return v_club;
end;
$$;

-- ============================================================
-- Promedio de valoraciones (anónimo: nadie ve votos individuales)
-- Se muestra solo con 3 votos o más. Ajustable en "having".
-- ============================================================

create view public.player_rating_summary as
select
  p.id    as player_id,
  p.club_id,
  round(avg(r.score)::numeric, 2) as avg_score,
  count(*) as votes
from public.players p
join public.ratings r on r.rated_id = p.id
where public.is_club_member(p.club_id)
group by p.id, p.club_id
having count(*) >= 3;

-- ============================================================
-- Seguridad por filas (RLS)
-- ============================================================

alter table public.clubs         enable row level security;
alter table public.club_members  enable row level security;
alter table public.players       enable row level security;
alter table public.matches       enable row level security;
alter table public.match_players enable row level security;
alter table public.ratings       enable row level security;

-- clubs
create policy clubs_select on public.clubs for select to authenticated
  using (public.is_club_member(id));
create policy clubs_update on public.clubs for update to authenticated
  using (public.is_club_admin(id)) with check (public.is_club_admin(id));
create policy clubs_delete on public.clubs for delete to authenticated
  using (public.is_club_admin(id));

-- club_members (las altas se hacen solo con create_club / join_club)
create policy members_select on public.club_members for select to authenticated
  using (public.is_club_member(club_id));
create policy members_update on public.club_members for update to authenticated
  using (public.is_club_admin(club_id)) with check (public.is_club_admin(club_id));
create policy members_delete on public.club_members for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_club_admin(club_id));

-- players (los miembros pueden agregar invitados sin cuenta)
create policy players_select on public.players for select to authenticated
  using (public.is_club_member(club_id));
create policy players_insert on public.players for insert to authenticated
  with check (public.is_club_member(club_id));
create policy players_update on public.players for update to authenticated
  using (public.is_club_member(club_id)) with check (public.is_club_member(club_id));
create policy players_delete on public.players for delete to authenticated
  using (public.is_club_admin(club_id));

-- matches
create policy matches_select on public.matches for select to authenticated
  using (public.is_club_member(club_id));
create policy matches_insert on public.matches for insert to authenticated
  with check (public.is_club_member(club_id));
create policy matches_update on public.matches for update to authenticated
  using (public.is_club_member(club_id)) with check (public.is_club_member(club_id));
create policy matches_delete on public.matches for delete to authenticated
  using (public.is_club_admin(club_id));

-- match_players (el jugador debe ser del mismo club que el partido)
create policy match_players_select on public.match_players for select to authenticated
  using (public.is_club_member(public.match_club(match_id)));
create policy match_players_insert on public.match_players for insert to authenticated
  with check (
    public.is_club_member(public.match_club(match_id))
    and exists (
      select 1 from public.players p
      where p.id = match_players.player_id and p.club_id = public.match_club(match_players.match_id)
    )
  );
create policy match_players_update on public.match_players for update to authenticated
  using (public.is_club_member(public.match_club(match_id)))
  with check (public.is_club_member(public.match_club(match_id)));
create policy match_players_delete on public.match_players for delete to authenticated
  using (public.is_club_member(public.match_club(match_id)));

-- ratings: solo ves y editas las que tú diste; califica únicamente en partidos jugados
create policy ratings_select on public.ratings for select to authenticated
  using (exists (
    select 1 from public.players r
    where r.id = ratings.rater_id and r.user_id = (select auth.uid())
  ));
create policy ratings_insert on public.ratings for insert to authenticated
  with check (exists (
    select 1
    from public.matches m
    join public.players r on r.id = ratings.rater_id
                         and r.club_id = m.club_id
                         and r.user_id = (select auth.uid())
    join public.players d on d.id = ratings.rated_id
                         and d.club_id = m.club_id
    where m.id = ratings.match_id and m.status = 'played'
  ));
create policy ratings_update on public.ratings for update to authenticated
  using (exists (
    select 1 from public.players r
    where r.id = ratings.rater_id and r.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.players r
    where r.id = ratings.rater_id and r.user_id = (select auth.uid())
  ));
create policy ratings_delete on public.ratings for delete to authenticated
  using (exists (
    select 1 from public.players r
    where r.id = ratings.rater_id and r.user_id = (select auth.uid())
  ));

-- ============================================================
-- Permisos (la API solo ve lo que se concede aquí)
-- ============================================================

revoke all on all tables    in schema public from anon;
revoke all on all functions in schema public from public, anon;

grant usage on schema public to authenticated;

grant select, delete          on public.clubs to authenticated;
grant update (name)           on public.clubs to authenticated;

grant select, delete          on public.club_members to authenticated;
grant update (role)           on public.club_members to authenticated;

grant select, delete          on public.players to authenticated;
grant insert (club_id, name, preferred_position) on public.players to authenticated;
grant update (name, preferred_position)          on public.players to authenticated;

grant select, delete          on public.matches to authenticated;
grant insert (club_id, played_at, location, format) on public.matches to authenticated;
grant update (played_at, location, format, status, score_a, score_b) on public.matches to authenticated;

grant select, delete          on public.match_players to authenticated;
grant insert (match_id, player_id, attendance, team, goals, assists) on public.match_players to authenticated;
grant update (attendance, team, goals, assists)  on public.match_players to authenticated;

grant select, delete          on public.ratings to authenticated;
grant insert (match_id, rater_id, rated_id, score) on public.ratings to authenticated;
grant update (score)          on public.ratings to authenticated;

grant select on public.player_rating_summary to authenticated;

grant execute on function public.is_club_member(uuid)   to authenticated;
grant execute on function public.is_club_admin(uuid)    to authenticated;
grant execute on function public.match_club(uuid)       to authenticated;
grant execute on function public.create_club(text, text) to authenticated;
grant execute on function public.join_club(text, text)   to authenticated;
