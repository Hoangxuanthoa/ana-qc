import { NextResponse } from "next/server";
import { withErrors } from "@/lib/api-errors";
import { canViewAllInspections, getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// Danh sách phiếu trên máy chủ mà người này xem được (mới nhất trước):
// phiếu mình tạo hoặc cùng kiểm; Quản lý/Admin thấy tất cả.
// Điện thoại dùng để hiện phiếu chưa có trên máy (làm ở máy khác / Safari).
async function handleGET() {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rows = await prisma.qcInspection.findMany({
    where: canViewAllInspections(me.role)
      ? {}
      : { OR: [{ createdById: me.id }, { inspectorIds: { has: me.id } }] },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      id: true,
      code: true,
      status: true,
      orderNo: true,
      inspectionDate: true,
      inspectorIds: true,
      resultAuto: true,
      resultOverride: true,
      updatedAt: true,
      customer: { select: { code: true } },
      _count: { select: { items: true, photos: true } },
    },
  });

  return NextResponse.json({
    inspections: rows.map((r) => ({
      id: r.id,
      code: r.code,
      status: r.status,
      customerCode: r.customer?.code ?? "",
      orderNo: r.orderNo ?? "",
      inspectionDate: r.inspectionDate.toISOString().slice(0, 10),
      inspectorIds: r.inspectorIds,
      result: r.resultOverride ?? r.resultAuto,
      items: r._count.items,
      photos: r._count.photos,
      updatedAt: r.updatedAt.toISOString(),
    })),
  });
}

export const GET = withErrors("GET inspections", handleGET);
