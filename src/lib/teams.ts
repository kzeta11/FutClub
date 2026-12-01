export type RatedPlayer = { id: string; rating: number };

const MAX_PLAYERS = 22;
// Margen: entre las divisiones casi igual de parejas se elige una al azar,
// así "re-sortear" da combinaciones distintas pero siempre equilibradas.
const TOLERANCE = 0.5;

function popcount(n: number): number {
  let count = 0;
  while (n) {
    n &= n - 1;
    count++;
  }
  return count;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Divide a los jugadores en dos equipos del mismo tamaño (o con 1 de diferencia)
 * minimizando la diferencia entre la suma de sus valoraciones.
 */
export function balanceTeams(input: RatedPlayer[]): { a: string[]; b: string[] } {
  const n = input.length;
  if (n > MAX_PLAYERS) throw new Error(`Máximo ${MAX_PLAYERS} jugadores por partido.`);
  if (n < 2) return { a: input.map((p) => p.id), b: [] };

  const players = shuffle(input);
  const total = players.reduce((sum, p) => sum + p.rating, 0);
  const size = Math.floor(n / 2);
  const even = n % 2 === 0;

  let best = Infinity;
  let candidates: { mask: number; diff: number }[] = [];

  for (let mask = 0; mask < 1 << n; mask++) {
    if (popcount(mask) !== size) continue;
    if (even && !(mask & 1)) continue; // evita contar cada división dos veces

    let sum = 0;
    for (let i = 0; i < n; i++) if (mask & (1 << i)) sum += players[i].rating;
    const diff = Math.abs(total - 2 * sum);

    if (diff <= best + TOLERANCE) {
      if (diff < best) best = diff;
      candidates.push({ mask, diff });
    }
  }

  candidates = candidates.filter((c) => c.diff <= best + TOLERANCE);
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];

  const inMask = players.filter((_, i) => chosen.mask & (1 << i)).map((p) => p.id);
  const outMask = players.filter((_, i) => !(chosen.mask & (1 << i))).map((p) => p.id);

  return Math.random() < 0.5 ? { a: inMask, b: outMask } : { a: outMask, b: inMask };
}
