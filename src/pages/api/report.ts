import type { APIRoute } from "astro";
import {
  RESEND_API_KEY,
  RESEND_FROM_EMAIL,
  REPORT_NOTIFY_EMAIL,
  SUPABASE_SERVICE_ROLE_KEY,
} from "astro:env/server";
import { dbAdmin } from "@/lib/supabase.server";

const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const HIDE_THRESHOLD = 3;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function hashIp(ip: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${SUPABASE_SERVICE_ROLE_KEY}:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function notify(subject: string, memory: { id: string; title: string | null; author: string | null }, reports: number) {
  const mail = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: RESEND_FROM_EMAIL,
      to: REPORT_NOTIFY_EMAIL,
      subject,
      text: `ID: ${memory.id}\nTítulo: ${memory.title ?? "Sin título"}\nAutor: ${memory.author ?? "Anónimo"}\nReportes: ${reports} (se oculta con ${HIDE_THRESHOLD})`,
    }),
  }).catch(() => null);

  if (!mail || !mail.ok) {
    console.error("resend", mail?.status, await mail?.text());
  }
}

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const body = await request.json().catch(() => null);
  const id = body?.id;
  if (typeof id !== "string" || !UUID.test(id)) {
    return json({ error: "id inválido" }, 400);
  }

  const ip = await hashIp(clientAddress ?? "desconocido");

  const { count: recent, error: recentError } = await dbAdmin
    .from("reports")
    .select("*", { count: "exact", head: true })
    .eq("ip", ip)
    .gte("created_at", new Date(Date.now() - WINDOW_MS).toISOString());
  if (recentError) return json({ error: "no se pudo registrar el reporte" }, 500);
  if ((recent ?? 0) >= MAX_PER_WINDOW) {
    return json({ error: "demasiados reportes" }, 429);
  }

  const { data: memory, error: memoryError } = await dbAdmin
    .from("memories")
    .select("id, title, author, hidden")
    .eq("id", id)
    .maybeSingle();
  if (memoryError) return json({ error: "no se pudo registrar el reporte" }, 500);
  if (!memory) return json({ error: "memoria no encontrada" }, 404);
  if (memory.hidden) return json({ ok: true }, 200);

  const { error: insertError } = await dbAdmin
    .from("reports")
    .insert({ memory_id: id, ip });
  if (insertError?.code === "23505") return json({ ok: true }, 200);
  if (insertError) return json({ error: "no se pudo registrar el reporte" }, 500);

  const { count: total, error: totalError } = await dbAdmin
    .from("reports")
    .select("*", { count: "exact", head: true })
    .eq("memory_id", id);
  if (totalError) return json({ error: "no se pudo registrar el reporte" }, 500);
  const reports = total ?? 1;

  if (reports >= HIDE_THRESHOLD) {
    const { error: hideError } = await dbAdmin
      .from("memories")
      .update({ hidden: true })
      .eq("id", id);
    if (hideError) return json({ error: "no se pudo ocultar la memoria" }, 500);
    await notify("Memoria ocultada en La Quinta Pata", memory, reports);
  } else if (reports === 1) {
    await notify("Memoria reportada en La Quinta Pata", memory, reports);
  }

  return json({ ok: true }, 200);
};
