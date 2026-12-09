import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { withErrors } from "@/lib/api-errors";
import { canManageCatalog, getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  KINDS,
  nextCode,
  parseCustomer,
  parseDefect,
  parseSupplier,
  toCustomer,
  toDefect,
  toSupplier,
  type Kind,
} from "@/lib/catalog";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ kind: string }> };

const conflict = (error: string) => NextResponse.json({ error }, { status: 409 });

// Thêm một mục danh mục. QC thêm thì gắn nhãn "Mới" để quản lý rà lại.
// Mã NCC (NCC23…) và mã lỗi (L49…) do máy chủ tự cấp.
async function handlePOST(request: Request, { params }: Ctx) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { kind } = await params;
  if (!KINDS.includes(kind as Kind)) return NextResponse.json({ error: "Sai loại danh mục." }, { status: 404 });
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return NextResponse.json({ error: "Dữ liệu trống." }, { status: 400 });
  const isNew = !canManageCatalog(me.role);

  if (kind === "customers") {
    const d = parseCustomer(b);
    if (typeof d === "string") return NextResponse.json({ error: d }, { status: 400 });
    try {
      const row = await prisma.qcCustomer.create({ data: { ...d, isNew } });
      return NextResponse.json({ item: toCustomer(row) });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return conflict(`Đã có khách mã ${d.code}.`);
      throw e;
    }
  }

  if (kind === "suppliers") {
    const d = parseSupplier(b);
    if (typeof d === "string") return NextResponse.json({ error: d }, { status: 400 });
    const dup = await prisma.qcSupplier.findFirst({ where: { name: { equals: d.name, mode: "insensitive" } } });
    if (dup) return conflict(`Đã có NCC "${dup.name}"${dup.code ? ` (${dup.code})` : ""}.`);
    for (let attempt = 0; ; attempt++) {
      const codes = (await prisma.qcSupplier.findMany({ select: { code: true } })).map((x) => x.code);
      try {
        const row = await prisma.qcSupplier.create({ data: { ...d, code: nextCode("NCC", codes, 2), isNew } });
        return NextResponse.json({ item: toSupplier(row) });
      } catch (e) {
        // Hai người cùng thêm một lúc → trùng mã, cấp mã khác.
        if (attempt < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue;
        throw e;
      }
    }
  }

  const d = parseDefect(b);
  if (typeof d === "string") return NextResponse.json({ error: d }, { status: 400 });
  const dup = await prisma.qcDefectType.findFirst({ where: { nameVi: { equals: d.nameVi, mode: "insensitive" } } });
  if (dup) return conflict(`Đã có lỗi "${dup.nameVi}" (${dup.code})${dup.active ? "" : " — đang ngừng dùng"}.`);
  for (let attempt = 0; ; attempt++) {
    const codes = (await prisma.qcDefectType.findMany({ select: { code: true } })).map((x) => x.code);
    try {
      const row = await prisma.qcDefectType.create({ data: { ...d, code: nextCode("L", codes, 2), isNew } });
      return NextResponse.json({ item: toDefect(row) });
    } catch (e) {
      if (attempt < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue;
      throw e;
    }
  }
}

export const POST = withErrors("POST catalog", handlePOST);
