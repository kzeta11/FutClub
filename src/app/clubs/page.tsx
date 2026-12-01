import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { createClub, joinClub } from "./actions";

const inputClass =
  "rounded-lg border border-white/20 bg-white/5 px-4 py-3 outline-none focus:border-emerald-400";
const buttonClass = "rounded-lg bg-emerald-500 px-4 py-3 font-semibold text-emerald-950";

export default async function ClubsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: clubs } = await supabase
    .from("clubs")
    .select("id, name")
    .order("created_at", { ascending: false });

  const defaultName = user.email?.split("@")[0] ?? "";

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col gap-8 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">⚽ Mis clubes</h1>
        <form action="/auth/signout" method="post">
          <button className="text-sm underline opacity-70">Cerrar sesión</button>
        </form>
      </header>

      {error && <p className="rounded-lg bg-red-500/15 p-3 text-sm text-red-200">{error}</p>}

      <section className="flex flex-col gap-2">
        {clubs && clubs.length > 0 ? (
          clubs.map((club) => (
            <Link
              key={club.id}
              href={`/clubs/${club.id}`}
              className="rounded-lg border border-white/15 bg-white/5 px-4 py-3 hover:border-emerald-400"
            >
              {club.name}
            </Link>
          ))
        ) : (
          <p className="opacity-70">Aún no perteneces a ningún club. Crea uno o únete con un código.</p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Crear un club</h2>
        <form action={createClub} className="flex flex-col gap-3">
          <input name="name" required minLength={2} maxLength={60} placeholder="Nombre del club" className={inputClass} />
          <input name="playerName" required maxLength={40} defaultValue={defaultName} placeholder="Tu nombre de jugador" className={inputClass} />
          <button className={buttonClass}>Crear club</button>
        </form>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Unirme con un código</h2>
        <form action={joinClub} className="flex flex-col gap-3">
          <input name="code" required placeholder="Código de invitación" className={inputClass} />
          <input name="playerName" required maxLength={40} defaultValue={defaultName} placeholder="Tu nombre de jugador" className={inputClass} />
          <button className={buttonClass}>Unirme</button>
        </form>
      </section>
    </main>
  );
}
