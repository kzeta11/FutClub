import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { formatDate, playersNeeded } from "@/lib/format";
import { generateTeams, saveResult, setAttendance, setTeam } from "../../actions";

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

  const [{ data: players }, { data: rows }] = await Promise.all([
    supabase.from("players").select("id, name").eq("club_id", id).order("name"),
    supabase
      .from("match_players")
      .select("player_id, attendance, team, goals, assists")
      .eq("match_id", matchId),
  ]);

  const byPlayer = new Map((rows ?? []).map((r) => [r.player_id as string, r]));
  const all = (players ?? []).map((p) => ({
    id: p.id as string,
    name: p.name as string,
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
        <h2 className="text-lg font-semibold">{played ? "Resultado y estadísticas" : "Registrar resultado"}</h2>
        {hasTeams ? (
          <form action={saveResult} className="flex flex-col gap-3">
            <input type="hidden" name="clubId" value={id} />
            <input type="hidden" name="matchId" value={matchId} />

            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { name: "scoreA", label: "Goles equipo A", value: match.score_a },
                  { name: "scoreB", label: "Goles equipo B", value: match.score_b },
                ] as const
              ).map((field) => (
                <label key={field.name} className="flex flex-col gap-1 text-sm">
                  {field.label}
                  <input
                    type="number"
                    inputMode="numeric"
                    name={field.name}
                    min={0}
                    max={99}
                    required
                    defaultValue={field.value ?? 0}
                    className="rounded-lg border border-white/20 bg-white/5 px-3 py-2 text-lg outline-none focus:border-emerald-400"
                  />
                </label>
              ))}
            </div>

            <p className="text-sm opacity-60">Goles y asistencias de cada jugador</p>
            {[...teamA, ...teamB].map((player) => (
              <div
                key={player.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2"
              >
                <span className="truncate">
                  {player.name} <span className="text-xs opacity-50">({player.team})</span>
                </span>
                <span className="flex shrink-0 gap-2">
                  <label className="flex flex-col items-center text-[10px] opacity-80">
                    Goles
                    <input
                      type="number"
                      inputMode="numeric"
                      name={`goals_${player.id}`}
                      min={0}
                      max={99}
                      defaultValue={player.goals}
                      className="w-14 rounded-md border border-white/20 bg-white/5 px-2 py-1 text-center text-sm outline-none focus:border-emerald-400"
                    />
                  </label>
                  <label className="flex flex-col items-center text-[10px] opacity-80">
                    Asist.
                    <input
                      type="number"
                      inputMode="numeric"
                      name={`assists_${player.id}`}
                      min={0}
                      max={99}
                      defaultValue={player.assists}
                      className="w-14 rounded-md border border-white/20 bg-white/5 px-2 py-1 text-center text-sm outline-none focus:border-emerald-400"
                    />
                  </label>
                </span>
              </div>
            ))}

            <button className="rounded-lg bg-emerald-500 px-4 py-3 font-semibold text-emerald-950">
              {played ? "Actualizar resultado" : "Guardar resultado y cerrar partido"}
            </button>
          </form>
        ) : (
          <p className="text-sm opacity-60">Arma los equipos para poder registrar el resultado.</p>
        )}
      </section>
    </main>
  );
}
