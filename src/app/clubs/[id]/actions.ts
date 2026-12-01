"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { balanceTeams } from "@/lib/teams";
import { validateResult, type ResultPlayer } from "@/lib/result";

const FORMATS = ["5v5", "6v6", "7v7", "8v8", "11v11"];
const DEFAULT_RATING = 5; // jugadores aún sin suficientes votos

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function matchPath(clubId: string, matchId: string) {
  return `/clubs/${clubId}/matches/${matchId}`;
}

function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

export async function createMatch(formData: FormData) {
  const clubId = text(formData, "clubId");
  const playedAt = new Date(text(formData, "playedAt"));
  const location = text(formData, "location") || null;
  const format = text(formData, "format");
  const clubPath = `/clubs/${clubId}`;

  if (Number.isNaN(playedAt.getTime())) fail(clubPath, "La fecha del partido no es válida.");
  if (!FORMATS.includes(format)) fail(clubPath, "Formato de partido no válido.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("matches")
    .insert({ club_id: clubId, played_at: playedAt.toISOString(), location, format })
    .select("id")
    .single();
  if (error || !data) fail(clubPath, error?.message ?? "No se pudo crear el partido.");

  redirect(matchPath(clubId, data.id));
}

export async function setAttendance(formData: FormData) {
  const clubId = text(formData, "clubId");
  const matchId = text(formData, "matchId");
  const playerId = text(formData, "playerId");
  const attendance = text(formData, "attendance");
  const path = matchPath(clubId, matchId);

  if (!["yes", "no", "maybe"].includes(attendance)) fail(path, "Respuesta no válida.");

  const supabase = await createClient();
  // Si cambia a "no" o "quizás", deja de pertenecer a un equipo.
  const patch = attendance === "yes" ? { attendance } : { attendance, team: null };

  const { data: updated, error } = await supabase
    .from("match_players")
    .update(patch)
    .eq("match_id", matchId)
    .eq("player_id", playerId)
    .select("player_id");
  if (error) fail(path, error.message);

  if (!updated || updated.length === 0) {
    const { error: insertError } = await supabase
      .from("match_players")
      .insert({ match_id: matchId, player_id: playerId, attendance });
    if (insertError) fail(path, insertError.message);
  }

  revalidatePath(path);
}

export async function generateTeams(formData: FormData) {
  const clubId = text(formData, "clubId");
  const matchId = text(formData, "matchId");
  const path = matchPath(clubId, matchId);
  const supabase = await createClient();

  const { data: confirmed, error } = await supabase
    .from("match_players")
    .select("player_id")
    .eq("match_id", matchId)
    .eq("attendance", "yes");
  if (error) fail(path, error.message);
  if (!confirmed || confirmed.length < 2) fail(path, "Se necesitan al menos 2 jugadores confirmados.");

  const ids = confirmed.map((c) => c.player_id as string);
  const { data: summary } = await supabase
    .from("player_rating_summary")
    .select("player_id, avg_score")
    .in("player_id", ids);
  const ratingById = new Map((summary ?? []).map((s) => [s.player_id as string, Number(s.avg_score)]));

  let teams;
  try {
    teams = balanceTeams(ids.map((id) => ({ id, rating: ratingById.get(id) ?? DEFAULT_RATING })));
  } catch (e) {
    fail(path, e instanceof Error ? e.message : "No se pudieron armar los equipos.");
  }

  const assign = async (team: "A" | "B", playerIds: string[]) => {
    if (playerIds.length === 0) return null;
    const { error: updateError } = await supabase
      .from("match_players")
      .update({ team })
      .eq("match_id", matchId)
      .in("player_id", playerIds);
    return updateError;
  };

  const errA = await assign("A", teams.a);
  const errB = await assign("B", teams.b);
  if (errA || errB) fail(path, (errA ?? errB)!.message);

  revalidatePath(path);
}

function num(formData: FormData, key: string): number {
  const raw = text(formData, key);
  return raw === "" ? 0 : Number(raw);
}

export async function saveResult(formData: FormData) {
  const clubId = text(formData, "clubId");
  const matchId = text(formData, "matchId");
  const path = matchPath(clubId, matchId);
  const supabase = await createClient();

  const { data: match } = await supabase
    .from("matches")
    .select("id")
    .eq("id", matchId)
    .eq("club_id", clubId)
    .maybeSingle();
  if (!match) fail(path, "No se encontró el partido.");

  const [{ data: confirmed, error }, { data: clubPlayers }] = await Promise.all([
    supabase
      .from("match_players")
      .select("player_id, team")
      .eq("match_id", matchId)
      .eq("attendance", "yes")
      .not("team", "is", null),
    supabase.from("players").select("id, name").eq("club_id", clubId),
  ]);
  if (error) fail(path, error.message);

  const nameById = new Map((clubPlayers ?? []).map((p) => [p.id as string, p.name as string]));
  const players: ResultPlayer[] = (confirmed ?? []).map((row) => ({
    id: row.player_id as string,
    name: nameById.get(row.player_id as string) ?? "Jugador",
    team: row.team as "A" | "B",
    goals: num(formData, `goals_${row.player_id}`),
    assists: num(formData, `assists_${row.player_id}`),
  }));

  const scoreA = num(formData, "scoreA");
  const scoreB = num(formData, "scoreB");

  // La validación que cuenta: el formulario avisa, pero el servidor decide.
  const problems = validateResult({ scoreA, scoreB, players });
  if (problems.length > 0) fail(path, problems.join(" "));

  const { error: matchError } = await supabase
    .from("matches")
    .update({ status: "played", score_a: scoreA, score_b: scoreB })
    .eq("id", matchId)
    .eq("club_id", clubId);
  if (matchError) fail(path, matchError.message);

  for (const player of players) {
    const { error: statsError } = await supabase
      .from("match_players")
      .update({ goals: player.goals, assists: player.assists })
      .eq("match_id", matchId)
      .eq("player_id", player.id);
    if (statsError) fail(path, statsError.message);
  }

  revalidatePath(path);
  revalidatePath(`/clubs/${clubId}`);
}

export async function saveRatings(formData: FormData) {
  const clubId = text(formData, "clubId");
  const matchId = text(formData, "matchId");
  const path = matchPath(clubId, matchId);
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: match } = await supabase
    .from("matches")
    .select("status")
    .eq("id", matchId)
    .eq("club_id", clubId)
    .maybeSingle();
  if (!match) fail(path, "No se encontró el partido.");
  if (match.status !== "played") fail(path, "Solo se puede valorar cuando el partido ya se jugó.");

  const { data: me } = await supabase
    .from("players")
    .select("id")
    .eq("club_id", clubId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!me) fail(path, "No eres jugador de este club.");

  const { data: participants, error } = await supabase
    .from("match_players")
    .select("player_id")
    .eq("match_id", matchId)
    .eq("attendance", "yes");
  if (error) fail(path, error.message);

  const playedIds = new Set((participants ?? []).map((p) => p.player_id as string));
  if (!playedIds.has(me.id)) fail(path, "Solo quienes jugaron el partido pueden valorar.");

  for (const ratedId of playedIds) {
    if (ratedId === me.id) continue;
    const raw = text(formData, `rating_${ratedId}`);
    if (raw === "") continue;

    const score = Number(raw);
    if (!Number.isInteger(score) || score < 1 || score > 10) {
      fail(path, "Las valoraciones van de 1 a 10.");
    }

    const { data: updated, error: updateError } = await supabase
      .from("ratings")
      .update({ score })
      .eq("match_id", matchId)
      .eq("rater_id", me.id)
      .eq("rated_id", ratedId)
      .select("id");
    if (updateError) fail(path, updateError.message);

    if (!updated || updated.length === 0) {
      const { error: insertError } = await supabase
        .from("ratings")
        .insert({ match_id: matchId, rater_id: me.id, rated_id: ratedId, score });
      if (insertError) fail(path, insertError.message);
    }
  }

  revalidatePath(path);
  revalidatePath(`/clubs/${clubId}`);
}

export async function setTeam(formData: FormData) {
  const clubId = text(formData, "clubId");
  const matchId = text(formData, "matchId");
  const playerId = text(formData, "playerId");
  const team = text(formData, "team");
  const path = matchPath(clubId, matchId);

  if (!["A", "B"].includes(team)) fail(path, "Equipo no válido.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("match_players")
    .update({ team })
    .eq("match_id", matchId)
    .eq("player_id", playerId);
  if (error) fail(path, error.message);

  revalidatePath(path);
}
