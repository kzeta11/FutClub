# Hoja de ruta

## Fase 1 — MVP
- [ ] Clubes y jugadores (invitación por link, invitados sin cuenta)
- [ ] Partidos con confirmación de asistencia
- [ ] Armador de equipos balanceados (re-sortear y ajuste manual)
- [ ] Registro de resultado, goles y asistencias
- [ ] Ranking del club

## Fase 2
- [ ] Valoraciones entre jugadores (anónimas, alimentan el armador)
- [ ] MVP del partido, historial por jugador, gráficos
- [ ] Recordatorios (WhatsApp / push)

## Fase 3
- [ ] Alineaciones y tácticas en cancha visual
- [ ] Cuotas de cancha, temporadas
- [ ] Insignias y rachas

## Modelo de datos inicial
Ver `supabase/migrations/0001_init.sql`:
`clubs`, `club_members`, `players`, `matches`, `match_players` (asistencia, equipo, goles y asistencias) y `ratings`.
Las valoraciones son anónimas: cada jugador solo ve las que dio, y el promedio se expone en la vista `player_rating_summary` (mínimo 3 votos).
