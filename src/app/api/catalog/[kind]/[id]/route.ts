import { NextResponse } from "next/server";
import { withErrors } from "@/lib/api-errors";
import { canManageCatalog, getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/storage/keys";
import { KINDS, parseCustomer, parseDefect, parseSupplier, toCustomer, toDefect, toSupplier, type Kind } from "@/lib/catalog";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ kind: string; id: string }> };

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function load(kind: string, id: string) {
  if (!KINDS.includes(kind as Kind) || !isUuid(id)) return null;
  if (kind === "customers") return prisma.qcCustomer.findUnique({ where: { id } });
  if (kind === "suppliers") return prisma.qcSupplier.findUnique({ where: { id } });
  return prisma.qcDefectType.findUnique({ where: { id } });
}

// Sửa một mục. QC sửa được thông tin; "Ngừng dùng / dùng lại" chỉ quản lý.
// Quản lý lưu thì bỏ nhãn "Mới" (coi như đã rà). Mã không đổi được — phiếu
// đang khớp khách theo mã.
async function handlePATCH(request: Request, { params }: Ctx) {
  const me = await getSessionUser();
  if (!me) return bad("Unauthorized", 401);
  const { kind, id } = await params;
  const cur = await load(kind, id);
  if (!cur) return bad("Không tìm thấy mục này.", 404);
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return bad("Dữ liệu trống.");

  const manager = canManageCatalog(me.role);
  if (typeof b.active === "boolean" && b.active !== cur.active && !manager)
    return bad("Chỉ quản lý được ngừng dùng / dùng lại.", 403);
  const flags = {
    ...(typeof b.active === "boolean" && manager ? { active: b.active } : {}),
    ...(manager ? { isNew: false } : {}),
  };

  if (kind === "customers") {
    const d = parseCustomer({ ...b, code: (cur as { code: string | null }).code ?? b.code });
    if (typeof d === "string") return bad(d);
    const { code: _code, ...rest } = d;
    void _code;
    const row = await prisma.qcCustomer.update({ where: { id }, data: { ...rest, ...flags } });
    return NextResponse.json({ item: toCustomer(row) });
  }
  if (kind === "suppliers") {
    const d = parseSupplier(b);
    if (typeof d === "string") return bad(d);
    const dup = await prisma.qcSupplier.findFirst({ where: { id: { not: id }, name: { equals: d.name, mode: "insensitive" } } });
    if (dup) return bad(`Đã có NCC "${dup.name}".`, 409);
    const row = await prisma.qcSupplier.update({ where: { id }, data: { ...d, ...flags } });
    return NextResponse.json({ item: toSupplier(row) });
  }
  const d = parseDefect(b);
  if (typeof d === "string") return bad(d);
  const dup = await prisma.qcDefectType.findFirst({ where: { id: { not: id }, nameVi: { equals: d.nameVi, mode: "insensitive" } } });
  if (dup) return bad(`Đã có lỗi "${dup.nameVi}" (${dup.code}).`, 409);
  const row = await prisma.qcDefectType.update({ where: { id }, data: { ...d, ...flags } });
  return NextResponse.json({ item: toDefect(row) });
}

// Xoá hẳn — chỉ quản lý, và chỉ khi chưa phiếu nào dùng (đã dùng thì Ngừng dùng).
async function handleDELETE(_request: Request, { params }: Ctx) {
  const me = await getSessionUser();
  if (!me) return bad("Unauthorized", 401);
  if (!canManageCatalog(me.role)) return bad("Chỉ quản lý được xoá.", 403);
  const { kind, id } = await params;
  if (!(await load(kind, id))) return NextResponse.json({ ok: true });
  const used =
    kind === "customers"
      ? await prisma.qcInspection.count({ where: { customerId: id } })
      : kind === "suppliers"
        ? await prisma.qcInspectionItem.count({ where: { supplierId: id } })
        : await prisma.qcItemDefect.count({ where: { defectTypeId: id } });
  if (used) return bad(`Đã có ${used} phiếu dùng mục này — chỉ ngừng dùng được, không xoá.`, 409);
  if (kind === "customers") await prisma.qcCustomer.delete({ where: { id } });
  else if (kind === "suppliers") await prisma.qcSupplier.delete({ where: { id } });
  else await prisma.qcDefectType.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}

export const PATCH = withErrors("PATCH catalog", handlePATCH);
export const DELETE = withErrors("DELETE catalog", handleDELETE);
