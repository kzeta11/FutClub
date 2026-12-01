import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { formatDate } from "@/lib/format";
import { createMatch } from "./actions";
import { MatchForm } from "./match-form";

const STATUS_LABEL: Record<string, string> = {
  scheduled: "Programado",
  played: "Jugado",
  cancelled: "Cancelado",
};

export default async function ClubPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const supabase = await createClient();

  const { data: club } = await supabase
    .from("clubs")
    .select("id, name, invite_code")
    .eq("id", id)
    .maybeSingle();
  if (!club) notFound();

  const [{ data: players }, { data: matches }, { data: statRows }, { data: ratings }] =
    await Promise.all([
      supabase.from("players").select("id, name, user_id").eq("club_id", id).order("name"),
      supabase
        .from("matches")
        .select("id, played_at, location, format, status, score_a, score_b")
        .eq("club_id", id)
        .order("played_at", { ascending: false }),
      supabase
        .from("match_players")
        .select("player_id, team, goals, assists, matches!inner(status, score_a, score_b, club_id)")
        .eq("matches.club_id", id)
        .eq("matches.status", "played")
        .eq("attendance", "yes"),
      supabase.from("player_rating_summary").select("player_id, avg_score").eq("club_id", id),
    ]);

  // Ranking: victoria = 3 puntos, empate = 1
  type Stat = {
    id: string;
    name: string;
    played: number;
    wins: number;
    draws: number;
    losses: number;
    goals: number;
    assists: number;
    points: number;
  };
  const stats = new Map<string, Stat>(
    (players ?? []).map((p) => [
      p.id as string,
      { id: p.id, name: p.name, played: 0, wins: 0, draws: 0, losses: 0, goals: 0, assists: 0, points: 0 },
    ]),
  );
  for (const row of statRows ?? []) {
    const m = Array.isArray(row.matches) ? row.matches[0] : row.matches;
    const stat = stats.get(row.player_id as string);
    if (!stat || !m || m.score_a === null || m.score_b === null) continue;
    stat.played++;
    stat.goals += Number(row.goals);
    stat.assists += Number(row.assists);
    if (row.team) {
      const mine = row.team === "A" ? m.score_a : m.score_b;
      const theirs = row.team === "A" ? m.score_b : m.score_a;
      if (mine > theirs) {
        stat.wins++;
        stat.points += 3;
      } else if (mine === theirs) {
        stat.draws++;
        stat.points += 1;
      } else {
        stat.losses++;
      }
    }
  }
  const ranking = [...stats.values()]
    .filter((s) => s.played > 0)
    .sort((a, b) => b.points - a.points || b.goals - a.goals || a.name.localeCompare(b.name));
  const ratingById = new Map((ratings ?? []).map((r) => [r.player_id as string, Number(r.avg_score)]));

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col gap-8 p-6">
      <header className="flex flex-col gap-1">
        <Link href="/clubs" className="text-sm underline opacity-70">
          ← Mis clubes
        </Link>
        <h1 className="text-3xl font-bold">{club.name}</h1>
      </header>

      {error && <p className="rounded-lg bg-red-500/15 p-3 text-sm text-red-200">{error}</p>}

      <section className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 p-4">
        <p className="text-sm opacity-80">Código para invitar a tus amigos</p>
        <p className="mt-1 font-mono text-2xl tracking-widest">{club.invite_code}</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Partidos</h2>
        {matches && matches.length > 0 ? (
          matches.map((match) => (
            <Link
              key={match.id}
              href={`/clubs/${id}/matches/${match.id}`}
              className="flex items-center justify-between rounded-lg border border-white/15 bg-white/5 px-4 py-3 hover:border-emerald-400"
            >
              <span className="flex flex-col">
                <span className="capitalize">{formatDate(match.played_at)}</span>
                <span className="text-xs opacity-60">
                  {match.format}
                  {match.location ? ` · ${match.location}` : ""}
                </span>
              </span>
              <span className="text-sm opacity-80">
                {match.status === "played" && match.score_a !== null
                  ? `${match.score_a} - ${match.score_b}`
                  : STATUS_LABEL[match.status] ?? match.status}
              </span>
            </Link>
          ))
        ) : (
          <p className="opacity-70">Todavía no hay partidos. Crea el primero.</p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Nuevo partido</h2>
        <MatchForm clubId={id} action={createMatch} />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Ranking</h2>
        {ranking.length > 0 ? (
          <div className="overflow-x-auto rounded-lg border border-white/15">
            <table className="w-full text-sm">
              <thead className="bg-white/5 text-xs opacity-70">
                <tr>
                  <th className="px-2 py-2 text-left">#</th>
                  <th className="px-2 py-2 text-left">Jugador</th>
                  <th className="px-2 py-2" title="Partidos jugados">PJ</th>
                  <th className="px-2 py-2" title="Ganados">G</th>
                  <th className="px-2 py-2" title="Empatados">E</th>
                  <th className="px-2 py-2" title="Perdidos">P</th>
                  <th className="px-2 py-2" title="Puntos">Pts</th>
                  <th className="px-2 py-2" title="Goles">⚽</th>
                  <th className="px-2 py-2" title="Asistencias">🅰</th>
                  <th className="px-2 py-2" title="Valoración promedio">★</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((s, i) => (
                  <tr key={s.id} className="border-t border-white/10 text-center">
                    <td className="px-2 py-2 text-left opacity-60">{i + 1}</td>
                    <td className="px-2 py-2 text-left">{s.name}</td>
                    <td className="px-2 py-2">{s.played}</td>
                    <td className="px-2 py-2">{s.wins}</td>
                    <td className="px-2 py-2">{s.draws}</td>
                    <td className="px-2 py-2">{s.losses}</td>
                    <td className="px-2 py-2 font-semibold">{s.points}</td>
                    <td className="px-2 py-2">{s.goals}</td>
                    <td className="px-2 py-2">{s.assists}</td>
                    <td className="px-2 py-2">{ratingById.get(s.id)?.toFixed(1) ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="opacity-70">El ranking aparece cuando registres el resultado de un partido.</p>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Jugadores ({players?.length ?? 0})</h2>
        {players?.map((player) => (
          <div
            key={player.id}
            className="flex items-center justify-between rounded-lg border border-white/15 bg-white/5 px-4 py-3"
          >
            <span>{player.name}</span>
            {!player.user_id && <span className="text-xs opacity-60">invitado</span>}
          </div>
        ))}
      </section>
    </main>
  );
}
