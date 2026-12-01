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

  const [{ data: players }, { data: matches }] = await Promise.all([
    supabase.from("players").select("id, name, user_id").eq("club_id", id).order("name"),
    supabase
      .from("matches")
      .select("id, played_at, location, format, status, score_a, score_b")
      .eq("club_id", id)
      .order("played_at", { ascending: false }),
  ]);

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
