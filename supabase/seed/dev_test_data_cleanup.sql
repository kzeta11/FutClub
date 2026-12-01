-- FutClub: borra los datos de prueba creados por dev_test_data.sql
-- Pegar en Supabase > SQL Editor > New query > Run.

do $$
declare
  v_code  text := 'a02a2e1f';
  v_club  uuid;
  v_names text[] := array['Matías','Sebastián','Nicolás','Felipe','Diego','Cote','Javier','Rafael','Gonzalo','Tomás','Bruno','Luciano'];
begin
  select id into v_club from public.clubs where invite_code = v_code;
  if v_club is null then
    raise exception 'No existe un club con el código %', v_code;
  end if;

  -- Al borrar los partidos y jugadores se borran en cascada asistencia, estadísticas y valoraciones.
  delete from public.matches
  where club_id = v_club and location in ('Cancha de prueba', 'Cancha de prueba (próximo)');

  delete from public.players
  where club_id = v_club and user_id is null and name = any (v_names);
end;
$$;
