import { NextResponse } from "next/server";
import { withErrors } from "@/lib/api-errors";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Danh mục cho điện thoại: người kiểm, khách hàng, NCC, thư viện lỗi.
// Điện thoại lưu lại bản này để mất mạng vẫn chọn được.
async function handleGET() {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [users, customers, suppliers, defects] = await Promise.all([
    prisma.qcUser.findMany({
      where: { isActive: true },
      select: { id: true, fullName: true, role: true },
      orderBy: { fullName: "asc" },
    }),
    prisma.qcCustomer.findMany({
      select: { id: true, code: true, name: true, sales: true },
      orderBy: { code: "asc" },
    }),
    prisma.qcSupplier.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.qcDefectType.findMany({
      where: { active: true },
      select: { id: true, code: true, nameVi: true, nameEn: true, severity: true, groupName: true },
      orderBy: { code: "asc" },
    }),
  ]);

  return NextResponse.json({
    me: { id: me.id, fullName: me.fullName, email: me.email, role: me.role },
    catalog: { users, customers, suppliers, defects },
  });
}

export const GET = withErrors("GET bootstrap", handleGET);
