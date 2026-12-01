-- FutClub: datos de prueba SOLO PARA DESARROLLO
-- Pegar en Supabase > SQL Editor > New query > Run.
--
-- Agrega al club 12 jugadores invitados (sin cuenta), un partido ya jugado con
-- goles, asistencias y valoraciones, y un partido programado con los 12 invitados
-- confirmados para probar el armador de equipos.
--
-- Cambia el código de invitación si tu club es otro.

do $$
declare
  v_code  text := 'a02a2e1f';
  v_club  uuid;
  v_past  uuid;
  v_next  uuid;
  v_names text[]    := array['Matías','Sebastián','Nicolás','Felipe','Diego','Cote','Javier','Rafael','Gonzalo','Tomás','Bruno','Luciano'];
  v_pos   text[]    := array['arquero','defensa','defensa','defensa','mediocampo','mediocampo','mediocampo','delantero','delantero','delantero','mediocampo','defensa'];
  v_skill numeric[] := array[6,7,5,4,8,6,5,9,7,8,3,5];
begin
  select id into v_club from public.clubs where invite_code = v_code;
  if v_club is null then
    raise exception 'No existe un club con el código %', v_code;
  end if;

  if exists (
    select 1 from public.players
    where club_id = v_club and user_id is null and name = v_names[1]
  ) then
    raise exception 'Los datos de prueba ya están cargados en este club.';
  end if;

  -- 1) Jugadores invitados
  insert into public.players (club_id, name, preferred_position)
  select v_club, v_names[i], v_pos[i]
  from generate_subscripts(v_names, 1) as i;

  -- Nivel "real" de cada jugador (los invitados valoran en torno a este número)
  create temp table _seed_skill on commit drop as
  select
    p.id as player_id,
    (p.user_id is null) as is_guest,
    coalesce(v_skill[array_position(v_names, p.name)], 6) as skill
  from public.players p
  where p.club_id = v_club;

  -- 2) Partido ya jugado
  insert into public.matches (club_id, played_at, location, format, status, score_a, score_b)
  values (v_club, now() - interval '7 days', 'Cancha de prueba', '7v7', 'played', 0, 0)
  returning id into v_past;

  insert into public.match_players (match_id, player_id, attendance, team, goals, assists)
  select
    v_past,
    x.id,
    'yes',
    case when x.rn % 2 = 1 then 'A' else 'B' end,
    case when x.rn % 5 = 0 then 2 when x.rn % 3 = 0 or x.rn = 1 then 1 else 0 end,
    case when x.rn % 4 = 1 then 1 else 0 end
  from (
    select id, row_number() over (order by name) as rn
    from public.players
    where club_id = v_club
  ) x;

  update public.matches m
  set score_a = coalesce((select sum(goals) from public.match_players where match_id = m.id and team = 'A'), 0),
      score_b = coalesce((select sum(goals) from public.match_players where match_id = m.id and team = 'B'), 0)
  where m.id = v_past;

  -- 3) Valoraciones: cada invitado valora a todos los demás
  insert into public.ratings (match_id, rater_id, rated_id, score)
  select
    v_past,
    r.player_id,
    d.player_id,
    greatest(1, least(10, round(d.skill + (random() * 2 - 1))))::smallint
  from _seed_skill r
  join _seed_skill d on d.player_id <> r.player_id
  where r.is_guest;

  -- 4) Partido programado con los invitados confirmados
  insert into public.matches (club_id, played_at, location, format, status)
  values (v_club, now() + interval '3 days', 'Cancha de prueba (próximo)', '7v7', 'scheduled')
  returning id into v_next;

  insert into public.match_players (match_id, player_id, attendance)
  select v_next, id, 'yes'
  from public.players
  where club_id = v_club and user_id is null and name = any (v_names);

  raise notice 'Listo: 12 invitados, 1 partido jugado y 1 programado en el club %', v_club;
end;
$$;
