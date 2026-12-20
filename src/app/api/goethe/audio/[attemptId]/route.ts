// Hören audio for one attempt. RR-420 (GZ-06): every clip is PRE-RENDERED with the free Edge de-DE voices and listen-checked
// offline; this route makes NO paid call and generates nothing. It finds the clip for the attempt's own item (for a Modelltest:
// ?teil=N&text=I), and redirects to the static file only when that clip passed its listen check. The script itself (which carries
// the answers) never reaches the client. Ownership-scoped to the requesting user's attempt.
//
// RR-397: free part kept — Hören is free practice; this route does no AI scoring.

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { clipFor, rr482UrlFor, servedUrl } from "@/lib/rr420/clip-for-item";

export const runtime = "nodejs";

export async function GET(req: Request, ctx: { params: Promise<{ attemptId: string }> }): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
  }
  const { attemptId } = await ctx.params;

  const attempt = await prisma.goetheAttempt.findFirst({
    where: { id: attemptId, userId: user.id },
    include: { item: true },
  });
  if (!attempt || attempt.module !== "HOEREN") {
    return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
  }

  const q = new URL(req.url).searchParams;
  const teil = q.has("teil") ? Number(q.get("teil")) : undefined;
  const text = q.has("text") ? Number(q.get("text")) : undefined;
  // RR-482: a pack-mock text, or a Teil's spoken instruction (?intro=1), is served from its own checked clip
  const own = rr482UrlFor(attempt.item, teil, text, q.get("intro") === "1");
  const url = own === undefined ? servedUrl(clipFor(attempt.item, teil, text)) : own;
  if (!url) {
    return NextResponse.json({ ok: false, error: "Audio unavailable" }, { status: 404 });
  }
  return NextResponse.redirect(new URL(url, req.url), { status: 302, headers: { "Cache-Control": "private, no-store" } });
}
