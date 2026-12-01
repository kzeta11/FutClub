export type ResultPlayer = {
  id: string;
  name: string;
  team: "A" | "B";
  goals: number;
  assists: number;
};

/**
 * Valida que el resultado y las estadísticas sean coherentes.
 * Se usa en el formulario (aviso inmediato) y en el servidor (la validación que cuenta).
 * Devuelve la lista de problemas; vacía si todo está bien.
 */
export function validateResult(input: {
  scoreA: number;
  scoreB: number;
  players: ResultPlayer[];
}): string[] {
  const errors: string[] = [];
  const scores = { A: input.scoreA, B: input.scoreB };

  const isCount = (n: number) => Number.isInteger(n) && n >= 0 && n <= 99;
  if (!isCount(input.scoreA) || !isCount(input.scoreB)) {
    errors.push("Los goles de cada equipo deben ser números enteros entre 0 y 99.");
  }
  if (input.players.some((p) => !isCount(p.goals) || !isCount(p.assists))) {
    errors.push("Los goles y asistencias deben ser números enteros entre 0 y 99.");
  }
  if (errors.length > 0) return errors;

  for (const team of ["A", "B"] as const) {
    const members = input.players.filter((p) => p.team === team);
    const teamScore = scores[team];
    let playerProblem = false;

    for (const p of members) {
      if (p.goals > teamScore) {
        playerProblem = true;
        errors.push(`${p.name} tiene ${p.goals} gol(es), pero el equipo ${team} solo marcó ${teamScore}.`);
      } else if (p.goals + p.assists > teamScore) {
        // Un gol no puede ser a la vez gol y asistencia del mismo jugador.
        playerProblem = true;
        errors.push(
          `${p.name}: ${p.goals} gol(es) + ${p.assists} asistencia(s) superan los ${teamScore} gol(es) del equipo ${team}.`,
        );
      }
    }

    if (playerProblem) continue;

    const goals = members.reduce((sum, p) => sum + p.goals, 0);
    const assists = members.reduce((sum, p) => sum + p.assists, 0);
    if (goals > teamScore) {
      errors.push(`Equipo ${team}: los jugadores suman ${goals} gol(es), pero el equipo marcó ${teamScore}.`);
    }
    if (assists > teamScore) {
      errors.push(
        `Equipo ${team}: las asistencias (${assists}) no pueden superar los goles del equipo (${teamScore}).`,
      );
    }
  }

  return errors;
}
