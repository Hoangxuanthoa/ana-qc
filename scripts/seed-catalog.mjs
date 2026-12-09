// Nạp danh mục chuẩn (khách hàng, NCC, thư viện lỗi) từ data/danh-muc.json vào database.
// Chạy lại an toàn: có rồi (theo mã) thì cập nhật, không tạo trùng.
//   - Khách hàng: khớp theo mã.
//   - NCC: khớp theo mã, chưa có mã thì khớp theo tên (không phân biệt hoa thường).
//   - Lỗi: khớp theo mã L01…; lỗi cũ không còn trong danh sách thì ẩn (active = false), không xoá.
//   - Khách/NCC thử (removeTest…) chỉ xoá khi chưa phiếu nào dùng.
// Thêm --csv để xuất kèm 3 file CSV (mở bằng Excel / tải lên Google Sheet) vào thư mục data/.
//
// data/danh-muc.json KHÔNG đưa lên GitHub (có tên khách, NCC) — sau này lấy từ ERP.
// Cách chạy: npm run db:seed   (hoặc: node --env-file=.env scripts/seed-catalog.mjs --csv)
import { readFileSync, writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const file = new URL("../data/danh-muc.json", import.meta.url);
const D = JSON.parse(readFileSync(file, "utf8"));

if (process.argv.includes("--csv")) {
  const SEV = { CR: "Cr - Nghiêm trọng", MA: "Ma - Nặng", MI: "Mi - Nhẹ" };
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const out = (name, head, rows) =>
    writeFileSync(new URL(`../data/${name}`, import.meta.url), "﻿" + [head, ...rows].map((r) => r.map(q).join(",")).join("\r\n"));
  out("KhachHang-chuan.csv", ["Mã", "Tên khách", "Sales"], D.customers);
  out("NCC-chuan.csv", ["Mã", "Tên NCC", "Địa chỉ"], D.suppliers);
  out("ThuVienLoi-chuan.csv", ["Mã", "Tên lỗi", "Tiếng Anh", "Mức", "Nhóm"],
    D.defects.map(([c, vi, en, s, g]) => [c, vi, en, SEV[s], g]));
  console.log("Đã xuất 3 file CSV vào data/");
}

const prisma = new PrismaClient();
try {
  for (const [code, name, sales] of D.customers) {
    await prisma.qcCustomer.upsert({ where: { code }, create: { code, name, sales }, update: { name, sales } });
  }
  for (const [code, name, address] of D.suppliers) {
    const cur =
      (await prisma.qcSupplier.findUnique({ where: { code } })) ??
      (await prisma.qcSupplier.findFirst({ where: { code: null, name: { equals: name, mode: "insensitive" } } }));
    if (cur) await prisma.qcSupplier.update({ where: { id: cur.id }, data: { code, name, address } });
    else await prisma.qcSupplier.create({ data: { code, name, address } });
  }
  const codes = D.defects.map((d) => d[0]);
  for (const [code, nameVi, nameEn, severity, groupName] of D.defects) {
    await prisma.qcDefectType.upsert({
      where: { code },
      create: { code, nameVi, nameEn, severity, groupName },
      update: { nameVi, nameEn, severity, groupName, active: true },
    });
  }
  const hidden = await prisma.qcDefectType.updateMany({ where: { code: { notIn: codes } }, data: { active: false } });

  const rc = await prisma.qcCustomer.deleteMany({
    where: { code: { in: D.removeTestCustomers ?? [] }, inspections: { none: {} } },
  });
  const rs = await prisma.qcSupplier.deleteMany({
    where: { code: null, name: { in: D.removeTestSuppliers ?? [] }, items: { none: {} } },
  });

  console.log(
    `Khách hàng: ${await prisma.qcCustomer.count()} (xoá thử ${rc.count}) · ` +
      `NCC: ${await prisma.qcSupplier.count()} (xoá thử ${rs.count}) · ` +
      `Lỗi đang dùng: ${await prisma.qcDefectType.count({ where: { active: true } })} (ẩn ${hidden.count})`,
  );
} finally {
  await prisma.$disconnect();
}
