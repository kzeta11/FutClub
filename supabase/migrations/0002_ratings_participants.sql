-- FutClub: solo quienes jugaron el partido pueden valorar, y solo a quienes jugaron.
-- Pegar en Supabase > SQL Editor > New query > Run (después de 0001_init.sql).

drop policy ratings_insert on public.ratings;

create policy ratings_insert on public.ratings for insert to authenticated
  with check (exists (
    select 1
    from public.matches m
    join public.players r on r.id = ratings.rater_id
                         and r.club_id = m.club_id
                         and r.user_id = (select auth.uid())
    join public.players d on d.id = ratings.rated_id
                         and d.club_id = m.club_id
    join public.match_players mr on mr.match_id = m.id
                                and mr.player_id = r.id
                                and mr.attendance = 'yes'
    join public.match_players md on md.match_id = m.id
                                and md.player_id = d.id
                                and md.attendance = 'yes'
    where m.id = ratings.match_id and m.status = 'played'
  ));
