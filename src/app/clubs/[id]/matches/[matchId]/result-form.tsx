"use client";

import { useState } from "react";
import { validateResult, type ResultPlayer } from "@/lib/result";

type Props = {
  clubId: string;
  matchId: string;
  played: boolean;
  initialScoreA: number;
  initialScoreB: number;
  players: ResultPlayer[];
  action: (formData: FormData) => void | Promise<void>;
};

const numberInput =
  "rounded-md border border-white/20 bg-white/5 text-center outline-none focus:border-emerald-400";

export function ResultForm({
  clubId,
  matchId,
  played,
  initialScoreA,
  initialScoreB,
  players,
  action,
}: Props) {
  const [scoreA, setScoreA] = useState(String(initialScoreA));
  const [scoreB, setScoreB] = useState(String(initialScoreB));
  const [stats, setStats] = useState<Record<string, { goals: string; assists: string }>>(() =>
    Object.fromEntries(
      players.map((p) => [p.id, { goals: String(p.goals), assists: String(p.assists) }]),
    ),
  );

  const num = (value: string) => (value === "" ? 0 : Number(value));
  const errors = validateResult({
    scoreA: num(scoreA),
    scoreB: num(scoreB),
    players: players.map((p) => ({
      ...p,
      goals: num(stats[p.id].goals),
      assists: num(stats[p.id].assists),
    })),
  });

  function setStat(id: string, field: "goals" | "assists", value: string) {
    setStats((current) => ({ ...current, [id]: { ...current[id], [field]: value } }));
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="clubId" value={clubId} />
      <input type="hidden" name="matchId" value={matchId} />

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Goles equipo A
          <input
            type="number"
            inputMode="numeric"
            name="scoreA"
            min={0}
            max={99}
            required
            value={scoreA}
            onChange={(e) => setScoreA(e.target.value)}
            className={`${numberInput} px-3 py-2 text-lg`}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Goles equipo B
          <input
            type="number"
            inputMode="numeric"
            name="scoreB"
            min={0}
            max={99}
            required
            value={scoreB}
            onChange={(e) => setScoreB(e.target.value)}
            className={`${numberInput} px-3 py-2 text-lg`}
          />
        </label>
      </div>

      <p className="text-sm opacity-60">Goles y asistencias de cada jugador</p>
      {players.map((player) => (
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
                value={stats[player.id].goals}
                onChange={(e) => setStat(player.id, "goals", e.target.value)}
                className={`${numberInput} w-14 px-2 py-1 text-sm`}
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
                value={stats[player.id].assists}
                onChange={(e) => setStat(player.id, "assists", e.target.value)}
                className={`${numberInput} w-14 px-2 py-1 text-sm`}
              />
            </label>
          </span>
        </div>
      ))}

      {errors.length > 0 && (
        <ul className="flex list-disc flex-col gap-1 rounded-lg bg-red-500/15 p-3 pl-7 text-sm text-red-200">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}

      <button
        disabled={errors.length > 0}
        className="rounded-lg bg-emerald-500 px-4 py-3 font-semibold text-emerald-950 disabled:opacity-40"
      >
        {played ? "Actualizar resultado" : "Guardar resultado y cerrar partido"}
      </button>
    </form>
  );
}
