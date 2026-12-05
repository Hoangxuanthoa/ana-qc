// Nạp 21 lỗi mẫu (lấy từ prototype/config.js) vào bảng qc_defect_types.
// Chạy lại an toàn: lỗi đã có (theo mã L01…) thì cập nhật tên/mức, không tạo trùng.
//
// Cách chạy: npm run db:seed
import { PrismaClient } from "@prisma/client";

const DEFECTS = [
  ["L01", "Mốc", "Mold", "CR", "Vật liệu"],
  ["L02", "Mọt, lỗ côn trùng", "Insect / borer holes", "CR", "Vật liệu"],
  ["L03", "Vật sắc nhọn, ghim/đinh lòi", "Sharp point / exposed staple or nail", "CR", "An toàn"],
  ["L04", "Độ ẩm vượt mức", "Moisture over limit", "MA", "Vật liệu"],
  ["L05", "Sai kích thước ngoài dung sai", "Dimension out of tolerance", "MA", "Kích thước"],
  ["L06", "Méo, cong vênh", "Deformed / warped", "MA", "Kết cấu"],
  ["L07", "Gãy nan, nứt khung", "Broken cane / cracked frame", "MA", "Kết cấu"],
  ["L08", "Mối nối lỏng, không chắc", "Loose joint", "MA", "Kết cấu"],
  ["L09", "Đan lỏng, hở nan", "Loose weaving / gaps", "MA", "Đan"],
  ["L10", "Đan sai mẫu", "Weaving pattern differs from sample", "MA", "Đan"],
  ["L11", "Lệch màu so với mẫu", "Color differs from approved sample", "MA", "Màu"],
  ["L12", "Loang màu nhẹ", "Slight color unevenness", "MI", "Màu"],
  ["L13", "Xơ, sợi thừa", "Loose fibers / hairs", "MI", "Hoàn thiện"],
  ["L14", "Bẩn, vết keo", "Dirt / glue marks", "MI", "Hoàn thiện"],
  ["L15", "Vết xước nhẹ", "Minor scratches", "MI", "Hoàn thiện"],
  ["L16", "Đầu nan chưa giấu", "Visible cane ends", "MI", "Hoàn thiện"],
  ["L17", "Sai nhãn, sai barcode", "Wrong label / barcode", "MA", "Đóng gói"],
  ["L18", "Thiếu nhãn, thiếu phụ kiện", "Missing label / accessory", "MA", "Đóng gói"],
  ["L19", "Sai marka thùng", "Wrong shipping marks", "MA", "Đóng gói"],
  ["L20", "Thùng carton móp, rách", "Damaged carton", "MI", "Đóng gói"],
  ["L21", "Đóng gói sai quy cách", "Packing not as specification", "MA", "Đóng gói"],
];

const prisma = new PrismaClient();
try {
  for (const [code, nameVi, nameEn, severity, groupName] of DEFECTS) {
    await prisma.qcDefectType.upsert({
      where: { code },
      create: { code, nameVi, nameEn, severity, groupName },
      update: { nameVi, nameEn, severity, groupName },
    });
  }
  console.log(`Đã nạp ${DEFECTS.length} lỗi mẫu. Tổng trong bảng: ${await prisma.qcDefectType.count()}`);
} finally {
  await prisma.$disconnect();
}
