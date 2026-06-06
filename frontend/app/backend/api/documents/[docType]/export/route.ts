import { NextRequest, NextResponse } from "next/server";

const BACKEND = process.env.BACKEND_URL ?? "http://localhost:8000";

/**
 * Route handler explicite pour l'export .docx.
 * Remplace le rewrite Next.js/Turbopack qui échoue à forwarder
 * les réponses binaires (application/vnd.openxmlformats...) en mode dev.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ docType: string }> }
) {
  const { docType } = await params;
  const body = await request.arrayBuffer();

  let upstream: Response;
  try {
    upstream = await fetch(`${BACKEND}/api/documents/${docType}/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
  } catch {
    return NextResponse.json(
      { detail: "Backend inaccessible" },
      { status: 502 }
    );
  }

  const bytes = await upstream.arrayBuffer();
  const headers = new Headers();

  const ct = upstream.headers.get("Content-Type");
  if (ct) headers.set("Content-Type", ct);

  const cd = upstream.headers.get("Content-Disposition");
  if (cd) headers.set("Content-Disposition", cd);

  return new NextResponse(bytes, { status: upstream.status, headers });
}
