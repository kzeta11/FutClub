import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-5 p-6 text-center">
      <h1 className="text-4xl font-bold">⚽ FutClub</h1>
      <p className="text-lg opacity-80">
        Arma tu club, equilibra los equipos y lleva las estadísticas de cada partido.
      </p>
      <Link
        href="/clubs"
        className="rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-emerald-950"
      >
        Entrar
      </Link>
    </main>
  );
}
