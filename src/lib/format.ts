// Por ahora todas las fechas se muestran en hora de Chile.
const TIME_ZONE = "America/Santiago";

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("es-CL", {
    timeZone: TIME_ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// "5v5" -> 10 jugadores en total
export function playersNeeded(format: string): number {
  const perSide = parseInt(format, 10);
  return Number.isFinite(perSide) ? perSide * 2 : 0;
}
