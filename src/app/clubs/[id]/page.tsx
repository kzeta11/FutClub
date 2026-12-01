import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";

export default async function ClubPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: club } = await supabase
    .from("clubs")
    .select("id, name, invite_code")
    .eq("id", id)
    .maybeSingle();
  if (!club) notFound();

  const { data: players } = await supabase
    .from("players")
    .select("id, name, user_id")
    .eq("club_id", id)
    .order("name");

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col gap-8 p-6">
      <header className="flex flex-col gap-1">
        <Link href="/clubs" className="text-sm underline opacity-70">
          ← Mis clubes
        </Link>
        <h1 className="text-3xl font-bold">{club.name}</h1>
      </header>

      <section className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 p-4">
        <p className="text-sm opacity-80">Código para invitar a tus amigos</p>
        <p className="mt-1 font-mono text-2xl tracking-widest">{club.invite_code}</p>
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

      <p className="text-sm opacity-60">Próximamente: partidos, equipos y estadísticas.</p>
    </main>
  );
}
