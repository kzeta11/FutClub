"use client";

type Props = {
  clubId: string;
  action: (formData: FormData) => void | Promise<void>;
};

const inputClass =
  "rounded-lg border border-white/20 bg-white/5 px-4 py-3 outline-none focus:border-emerald-400";

// La fecha se convierte a ISO en el navegador para respetar la zona horaria del usuario.
export function MatchForm({ clubId, action }: Props) {
  return (
    <form
      action={(formData) => {
        const local = String(formData.get("localDate") ?? "");
        formData.set("playedAt", local ? new Date(local).toISOString() : "");
        return action(formData);
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="clubId" value={clubId} />
      <input type="datetime-local" name="localDate" required className={inputClass} />
      <input name="location" maxLength={80} placeholder="Lugar (opcional)" className={inputClass} />
      <select name="format" defaultValue="5v5" className={inputClass}>
        <option value="5v5">5 vs 5</option>
        <option value="6v6">6 vs 6</option>
        <option value="7v7">7 vs 7</option>
        <option value="8v8">8 vs 8</option>
        <option value="11v11">11 vs 11</option>
      </select>
      <button className="rounded-lg bg-emerald-500 px-4 py-3 font-semibold text-emerald-950">
        Crear partido
      </button>
    </form>
  );
}
