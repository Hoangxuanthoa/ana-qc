import { NextResponse } from "next/server";
import { withErrors } from "@/lib/api-errors";
import { getSessionUser, loadEditableInspection } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/storage/keys";
import { deleteFile } from "@/lib/storage/r2";

export const runtime = "nodejs";

// Xoá 1 ảnh (dòng trong database và file trên R2).
async function handleDELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Sai mã ảnh." }, { status: 400 });

  const photo = await prisma.qcPhoto.findUnique({ where: { id }, select: { inspectionId: true, r2Key: true } });
  if (!photo) return NextResponse.json({ ok: true }); // đã xoá rồi
  const insp = await loadEditableInspection(me, photo.inspectionId);
  if (insp === "forbidden") return NextResponse.json({ error: "Không có quyền." }, { status: 403 });

  await prisma.qcPhoto.delete({ where: { id } });
  await deleteFile(photo.r2Key).catch(() => {});
  return NextResponse.json({ ok: true });
}

export const DELETE = withErrors("DELETE photos/[id]", handleDELETE);
