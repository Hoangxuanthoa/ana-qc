import { NextResponse } from "next/server";
import { withErrors } from "@/lib/api-errors";
import { getSessionUser, loadEditableInspection } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isQcKey, isUuid } from "@/lib/storage/keys";

export const runtime = "nodejs";

// Ghi lại báo cáo PDF đã gửi lên R2 (mỗi phiếu 1 bản VI, 1 bản EN).
async function handlePOST(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const b = await request.json().catch(() => ({}));
  const lang = b.lang === "vi" ? "VI" : b.lang === "en" ? "EN" : null;
  if (!isUuid(b.inspectionId) || !lang || !isQcKey(b.r2Key) || !b.r2Key.includes(`/${b.inspectionId}/report-`)) {
    return NextResponse.json({ error: "Thiếu thông tin báo cáo." }, { status: 400 });
  }
  const insp = await loadEditableInspection(me, b.inspectionId);
  if (insp === "missing") return NextResponse.json({ error: "Phiếu chưa có trên máy chủ." }, { status: 409 });
  if (insp === "forbidden") return NextResponse.json({ error: "Không có quyền." }, { status: 403 });

  await prisma.qcReport.upsert({
    where: { inspectionId_lang: { inspectionId: b.inspectionId, lang } },
    create: { inspectionId: b.inspectionId, lang, r2Key: b.r2Key },
    update: { r2Key: b.r2Key, createdAt: new Date() },
  });
  return NextResponse.json({ ok: true });
}

export const POST = withErrors("POST reports", handlePOST);
