import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import type { QcRole } from "@prisma/client";

// MỌI việc kiểm tra "ai đang đăng nhập, có quyền gì" của app QC nằm ở file
// này. Khi gộp vào ERP (dùng tài khoản ERP), chỉ cần thay file này.
//
// Trả về dòng QcUser của người đang đăng nhập, hoặc null nếu chưa đăng nhập,
// chưa được cấp tài khoản QC, hoặc tài khoản đã bị khoá. Không bao giờ tin
// vai trò do điện thoại gửi lên — luôn đọc từ database.
export async function getSessionUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const qcUser = await prisma.qcUser.findUnique({ where: { id: user.id } });
  if (!qcUser || !qcUser.isActive) return null;
  return qcUser;
}

// Quản lý (manager) và admin: xem mọi phiếu, sửa danh mục.
export const canViewAllInspections = (role: QcRole) => role === "MANAGER" || role === "ADMIN";
export const canManageCatalog = (role: QcRole) => role === "MANAGER" || role === "ADMIN";
export const canManageUsers = (role: QcRole) => role === "ADMIN";

// Ai được xem và sửa một phiếu: người tạo, người cùng kiểm, hoặc quản lý.
export function canEditInspection(
  me: { id: string; role: QcRole },
  insp: { createdById: string; inspectorIds: string[] },
) {
  return canViewAllInspections(me.role) || insp.createdById === me.id || insp.inspectorIds.includes(me.id);
}

// Đọc phiếu (chỉ các cột cần để xét quyền) và trả về:
//   "missing" nếu phiếu chưa có trên máy chủ, "forbidden" nếu không có quyền,
//   hoặc chính phiếu đó nếu được phép.
export async function loadEditableInspection(me: { id: string; role: QcRole }, inspectionId: string) {
  const insp = await prisma.qcInspection.findUnique({
    where: { id: inspectionId },
    select: { id: true, createdById: true, inspectorIds: true },
  });
  if (!insp) return "missing" as const;
  if (!canEditInspection(me, insp)) return "forbidden" as const;
  return insp;
}
