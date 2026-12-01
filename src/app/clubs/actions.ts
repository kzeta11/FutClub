"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";

function fail(message: string): never {
  redirect(`/clubs?error=${encodeURIComponent(message)}`);
}

export async function createClub(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const playerName = String(formData.get("playerName") ?? "").trim();
  if (name.length < 2) fail("El nombre del club debe tener al menos 2 caracteres.");
  if (!playerName) fail("Escribe tu nombre de jugador.");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_club", {
    p_name: name,
    p_player_name: playerName,
  });
  if (error || !data) fail(error?.message ?? "No se pudo crear el club.");

  redirect(`/clubs/${data}`);
}

export async function joinClub(formData: FormData) {
  const code = String(formData.get("code") ?? "").trim();
  const playerName = String(formData.get("playerName") ?? "").trim();
  if (!code) fail("Escribe el código de invitación.");
  if (!playerName) fail("Escribe tu nombre de jugador.");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_club", {
    p_code: code,
    p_player_name: playerName,
  });
  if (error || !data) fail(error?.message ?? "No se pudo unir al club.");

  redirect(`/clubs/${data}`);
}
