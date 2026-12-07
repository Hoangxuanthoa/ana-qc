import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { withErrors } from "@/lib/api-errors";
import { getSessionUser, loadEditableInspection } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/storage/keys";

export const runtime = "nodejs";

// GET /api/photos/links?inspectionId=... → { links: { <photoId>: "<mã>" } }
// Gọi khi dựng PDF: mỗi ảnh đã lên kho có 1 mã bí mật (tạo nếu chưa có) để
// gắn link "xem ảnh gốc" /a/<mã> vào ảnh trong PDF.
async function handleGET(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const inspectionId = new URL(request.url).searchParams.get("inspectionId");
  if (!isUuid(inspectionId)) return NextResponse.json({ error: "Sai mã phiếu." }, { status: 400 });
  const insp = await loadEditableInspection(me, inspectionId);
  if (insp === "missing") return NextResponse.json({ error: "Không tìm thấy phiếu." }, { status: 404 });
  if (insp === "forbidden") return NextResponse.json({ error: "Không có quyền." }, { status: 403 });

  const photos = await prisma.qcPhoto.findMany({ where: { inspectionId }, select: { id: true, shareToken: true } });
  const links: Record<string, string> = {};
  for (const p of photos) {
    let t = p.shareToken;
    if (!t) {
      // 16 byte ngẫu nhiên = 22 ký tự, không thể dò ra.
      t = randomBytes(16).toString("base64url");
      // Chỉ ghi khi vẫn chưa có (2 máy dựng PDF cùng lúc thì giữ mã của máy đầu).
      const r = await prisma.qcPhoto.updateMany({ where: { id: p.id, shareToken: null }, data: { shareToken: t } });
      if (!r.count) t = (await prisma.qcPhoto.findUnique({ where: { id: p.id }, select: { shareToken: true } }))?.shareToken ?? null;
    }
    if (t) links[p.id] = t;
  }
  return NextResponse.json({ links });
}

export const GET = withErrors("GET photos/links", handleGET);
