import { createClient } from "@supabase/supabase-js";
import {
  PUBLIC_SUPABASE_ANON_KEY,
  PUBLIC_SUPABASE_URL,
} from "astro:env/client";
import type { Chair, NewChair } from "@/lib/types";

export const db = createClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY);

const MEDIA_BUCKET = "media";

export async function uploadMedia(file: File): Promise<string> {
  const ext = file.name.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toLowerCase();
  const path = ext ? `${crypto.randomUUID()}.${ext}` : crypto.randomUUID();
  const { error } = await db.storage.from(MEDIA_BUCKET).upload(path, file);
  if (error) throw error;
  const { data } = db.storage.from(MEDIA_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

export async function insertChair(chair: NewChair): Promise<Chair> {
  const { data, error } = await db
    .from("memories")
    .insert(chair)
    .select()
    .single();
  if (error) throw error;
  return data as Chair;
}
