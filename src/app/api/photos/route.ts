import { NextResponse } from "next/server";
import { withErrors } from "@/lib/api-errors";
import { getSessionUser, loadEditableInspection } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isQcKey, isUuid } from "@/lib/storage/keys";

export const runtime = "nodejs";

const optInt = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);
const optStr = (v: unknown, max = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

// Ghi thông tin 1 ảnh, SAU KHI điện thoại đã gửi file lên R2.
// Gọi lại với cùng id thì chỉ cập nhật, không sinh bản trùng.
async function handlePOST(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const b = await request.json().catch(() => ({}));
  if (!isUuid(b.id) || !isUuid(b.inspectionId) || !isUuid(b.itemId)) {
    return NextResponse.json({ error: "Thiếu thông tin ảnh." }, { status: 400 });
  }
  if (!isQcKey(b.r2Key) || !b.r2Key.endsWith(`/${b.inspectionId}/${b.id}.jpg`)) {
    return NextResponse.json({ error: "Sai đường dẫn ảnh." }, { status: 400 });
  }
  const groupKey = optStr(b.groupKey, 40);
  if (!groupKey) return NextResponse.json({ error: "Thiếu nhóm ảnh." }, { status: 400 });

  const insp = await loadEditableInspection(me, b.inspectionId);
  if (insp === "missing") return NextResponse.json({ error: "Phiếu chưa có trên máy chủ." }, { status: 409 });
  if (insp === "forbidden") return NextResponse.json({ error: "Không có quyền." }, { status: 403 });

  // Mã hàng / lỗi có thể đã bị xoá trên điện thoại trước khi ảnh kịp gửi.
  const item = await prisma.qcInspectionItem.findFirst({ where: { id: b.itemId, inspectionId: b.inspectionId } });
  if (!item) return NextResponse.json({ error: "Mã hàng không còn.", gone: true }, { status: 410 });
  const defectId = isUuid(b.defectId) ? b.defectId : null;
  if (defectId && !(await prisma.qcItemDefect.findFirst({ where: { id: defectId, itemId: b.itemId } }))) {
    return NextResponse.json({ error: "Lỗi không còn.", gone: true }, { status: 410 });
  }

  const row = {
    itemId: b.itemId,
    defectId,
    groupKey,
    slot: optInt(b.slot),
    labelVi: optStr(b.labelVi),
    labelEn: optStr(b.labelEn),
    r2Key: b.r2Key,
    width: optInt(b.width),
    height: optInt(b.height),
    bytes: optInt(b.bytes),
    takenAt: typeof b.takenAt === "number" ? new Date(b.takenAt) : null,
  };
  await prisma.qcPhoto.upsert({
    where: { id: b.id },
    create: { id: b.id, inspectionId: b.inspectionId, ...row },
    update: row,
  });
  return NextResponse.json({ ok: true });
}

export const POST = withErrors("POST photos", handlePOST);
