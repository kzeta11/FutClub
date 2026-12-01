import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { formatDate, playersNeeded } from "@/lib/format";
import { generateTeams, saveRatings, saveResult, setAttendance, setTeam } from "../../actions";
import { ResultForm } from "./result-form";

type Attendance = "yes" | "no" | "maybe";

const OPTIONS: { value: Attendance; label: string }[] = [
  { value: "yes", label: "Voy" },
  { value: "maybe", label: "Quizás" },
  { value: "no", label: "No voy" },
];

export default async function MatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; matchId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id, matchId } = await params;
  const { error } = await searchParams;
  const supabase = await createClient();

  const { data: match } = await supabase
    .from("matches")
    .select("id, played_at, location, format, status, score_a, score_b")
    .eq("id", matchId)
    .eq("club_id", id)
    .maybeSingle();
  if (!match) notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ data: players }, { data: rows }, { data: myRatings }] = await Promise.all([
    supabase.from("players").select("id, name, user_id").eq("club_id", id).order("name"),
    supabase
      .from("match_players")
      .select("player_id, attendance, team, goals, assists")
      .eq("match_id", matchId),
    // Por seguridad (RLS) solo devuelve las valoraciones que dio el usuario actual.
    supabase.from("ratings").select("rated_id, score").eq("match_id", matchId),
  ]);

  const byPlayer = new Map((rows ?? []).map((r) => [r.player_id as string, r]));
  const all = (players ?? []).map((p) => ({
    id: p.id as string,
    name: p.name as string,
    userId: (p.user_id ?? null) as string | null,
    attendance: (byPlayer.get(p.id)?.attendance ?? "maybe") as Attendance,
    answered: byPlayer.has(p.id),
    team: (byPlayer.get(p.id)?.team ?? null) as "A" | "B" | null,
    goals: Number(byPlayer.get(p.id)?.goals ?? 0),
    assists: Number(byPlayer.get(p.id)?.assists ?? 0),
  }));

  const confirmed = all.filter((p) => p.attendance === "yes");
  const teamA = confirmed.filter((p) => p.team === "A");
  const teamB = confirmed.filter((p) => p.team === "B");
  const unassigned = confirmed.filter((p) => p.team === null);
  const hasTeams = teamA.length + teamB.length > 0;
  const needed = playersNeeded(match.format);
  const played = match.status === "played";
  const me = user ? all.find((p) => p.userId === user.id) : undefined;
  const myScores = new Map((myRatings ?? []).map((r) => [r.rated_id as string, Number(r.score)]));
  const rateable = confirmed.filter((p) => p.id !== me?.id);

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col gap-8 p-6">
      <header className="flex flex-col gap-1">
        <Link href={`/clubs/${id}`} className="text-sm underline opacity-70">
          ← Volver al club
        </Link>
        <h1 className="text-2xl font-bold capitalize">{formatDate(match.played_at)}</h1>
        <p className="opacity-70">
          {match.format}
          {match.location ? ` · ${match.location}` : ""}
        </p>
        {played && match.score_a !== null && (
          <p className="mt-2 text-3xl font-bold">
            Equipo A {match.score_a} - {match.score_b} Equipo B
          </p>
        )}
      </header>

      {error && <p className="rounded-lg bg-red-500/15 p-3 text-sm text-red-200">{error}</p>}

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">
          Asistencia · {confirmed.length}
          {needed ? ` / ${needed}` : ""} confirmados
        </h2>
        {all.map((player) => (
          <form
            key={player.id}
            action={setAttendance}
            className="flex items-center justify-between gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2"
          >
            <input type="hidden" name="clubId" value={id} />
            <input type="hidden" name="matchId" value={matchId} />
            <input type="hidden" name="playerId" value={player.id} />
            <span className="truncate">{player.name}</span>
            <span className="flex shrink-0 gap-1">
              {OPTIONS.map((option) => {
                const active = player.answered && player.attendance === option.value;
                return (
                  <button
                    key={option.value}
                    name="attendance"
                    value={option.value}
                    className={
                      active
                        ? "rounded-md bg-emerald-500 px-2.5 py-1.5 text-sm font-semibold text-emerald-950"
                        : "rounded-md border border-white/20 px-2.5 py-1.5 text-sm opacity-80"
                    }
                  >
                    {option.label}
                  </button>
                );
              })}
            </span>
          </form>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Equipos</h2>

        {!played && (
          <form action={generateTeams}>
            <input type="hidden" name="clubId" value={id} />
            <input type="hidden" name="matchId" value={matchId} />
            <button
              disabled={confirmed.length < 2}
              className="w-full rounded-lg bg-emerald-500 px-4 py-3 font-semibold text-emerald-950 disabled:opacity-40"
            >
              {hasTeams ? "Re-sortear equipos" : "Armar equipos balanceados"}
            </button>
          </form>
        )}
        {!played && confirmed.length < 2 && (
          <p className="text-sm opacity-60">Confirma al menos 2 jugadores para armar los equipos.</p>
        )}

        {hasTeams && (
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                { key: "A", title: "Equipo A", members: teamA, other: "B" },
                { key: "B", title: "Equipo B", members: teamB, other: "A" },
              ] as const
            ).map((team) => (
              <div key={team.key} className="flex flex-col gap-2 rounded-lg border border-white/15 p-3">
                <h3 className="font-semibold">
                  {team.title} ({team.members.length})
                </h3>
                {team.members.map((player) => (
                  <form key={player.id} action={setTeam} className="flex items-center justify-between gap-1">
                    <input type="hidden" name="clubId" value={id} />
                    <input type="hidden" name="matchId" value={matchId} />
                    <input type="hidden" name="playerId" value={player.id} />
                    <input type="hidden" name="team" value={team.other} />
                    <span className="truncate text-sm">{player.name}</span>
                    {played ? (
                      <span className="text-xs opacity-60">
                        {player.goals > 0 && `⚽ ${player.goals}`}
                        {player.assists > 0 && ` 🅰 ${player.assists}`}
                      </span>
                    ) : (
                      <button
                        title={`Pasar al equipo ${team.other}`}
                        className="rounded-md border border-white/20 px-2 py-0.5 text-xs opacity-80"
                      >
                        → {team.other}
                      </button>
                    )}
                  </form>
                ))}
              </div>
            ))}
          </div>
        )}

        {hasTeams && unassigned.length > 0 && (
          <div className="rounded-lg border border-yellow-400/40 p-3 text-sm">
            <p className="mb-2 opacity-80">Confirmados sin equipo (se unieron después de armar):</p>
            {unassigned.map((player) => (
              <form key={player.id} action={setTeam} className="flex items-center justify-between py-1">
                <input type="hidden" name="clubId" value={id} />
                <input type="hidden" name="matchId" value={matchId} />
                <input type="hidden" name="playerId" value={player.id} />
                <span>{player.name}</span>
                <span className="flex gap-1">
                  <button name="team" value="A" className="rounded-md border border-white/20 px-2 py-0.5 text-xs">
                    A
                  </button>
                  <button name="team" value="B" className="rounded-md border border-white/20 px-2 py-0.5 text-xs">
                    B
                  </button>
                </span>
              </form>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">
          {played ? "Resultado y estadísticas" : "Registrar resultado"}
        </h2>
        {hasTeams ? (
          <ResultForm
            clubId={id}
            matchId={matchId}
            played={played}
            initialScoreA={match.score_a ?? 0}
            initialScoreB={match.score_b ?? 0}
            players={[...teamA, ...teamB].map((p) => ({
              id: p.id,
              name: p.name,
              team: p.team as "A" | "B",
              goals: p.goals,
              assists: p.assists,
            }))}
            action={saveResult}
          />
        ) : (
          <p className="text-sm opacity-60">Arma los equipos para poder registrar el resultado.</p>
        )}
      </section>

      {played && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Valora a tus compañeros</h2>
          {me && me.attendance === "yes" ? (
            <form action={saveRatings} className="flex flex-col gap-2">
              <input type="hidden" name="clubId" value={id} />
              <input type="hidden" name="matchId" value={matchId} />
              <p className="text-sm opacity-60">
                Del 1 al 10. Es anónimo: nadie ve tus notas, solo el promedio (con 3 votos o más). El
                promedio se usa para equilibrar los equipos.
              </p>
              {rateable.map((player) => (
                <label
                  key={player.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/15 bg-white/5 px-3 py-2"
                >
                  <span className="truncate">{player.name}</span>
                  <select
                    name={`rating_${player.id}`}
                    defaultValue={myScores.get(player.id) ?? ""}
                    className="rounded-md border border-white/20 bg-white/5 px-2 py-1.5 outline-none focus:border-emerald-400"
                  >
                    <option value="">Sin valorar</option>
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <button className="mt-1 rounded-lg bg-emerald-500 px-4 py-3 font-semibold text-emerald-950">
                Guardar valoraciones
              </button>
            </form>
          ) : (
            <p className="text-sm opacity-60">
              Solo pueden valorar los jugadores con cuenta que jugaron este partido.
            </p>
          )}
        </section>
      )}
    </main>
  );
}
