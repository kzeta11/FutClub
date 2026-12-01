"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { balanceTeams } from "@/lib/teams";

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

function intField(formData: FormData, key: string): number {
  const value = parseInt(text(formData, key), 10);
  if (!Number.isFinite(value)) return 0;
  return Math.min(99, Math.max(0, value));
}

export async function saveResult(formData: FormData) {
  const clubId = text(formData, "clubId");
  const matchId = text(formData, "matchId");
  const path = matchPath(clubId, matchId);
  const supabase = await createClient();

  const { error: matchError } = await supabase
    .from("matches")
    .update({
      status: "played",
      score_a: intField(formData, "scoreA"),
      score_b: intField(formData, "scoreB"),
    })
    .eq("id", matchId)
    .eq("club_id", clubId);
  if (matchError) fail(path, matchError.message);

  const { data: confirmed, error } = await supabase
    .from("match_players")
    .select("player_id")
    .eq("match_id", matchId)
    .eq("attendance", "yes");
  if (error) fail(path, error.message);

  for (const row of confirmed ?? []) {
    const playerId = row.player_id as string;
    const { error: statsError } = await supabase
      .from("match_players")
      .update({
        goals: intField(formData, `goals_${playerId}`),
        assists: intField(formData, `assists_${playerId}`),
      })
      .eq("match_id", matchId)
      .eq("player_id", playerId);
    if (statsError) fail(path, statsError.message);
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
