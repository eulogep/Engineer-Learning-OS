import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { readLearnerDocument, unavailable, writeLearnerDocument, type ApiResult } from "@/main/learner-documents";
import { prismaLearnerDocuments } from "@/main/prisma-learner-store";

type Context = { params: Promise<{ key: string }> };

const respond = (result: ApiResult) => NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });

/** GET /api/learner-store/:key — latest stored version of a learner document. */
export async function GET(_request: NextRequest, { params }: Context) {
  const { key } = await params;
  try {
    return respond(await readLearnerDocument(prismaLearnerDocuments(db), key));
  } catch (cause) {
    return respond(unavailable(cause));
  }
}

/** PUT /api/learner-store/:key — `{ expectedRevision, document }`; 409 when stale. */
export async function PUT(request: NextRequest, { params }: Context) {
  const { key } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return respond({ status: 400, body: { code: "INVALID_JSON", error: "JSON invalide." } });
  }
  try {
    return respond(await writeLearnerDocument(prismaLearnerDocuments(db), key, body));
  } catch (cause) {
    return respond(unavailable(cause));
  }
}
