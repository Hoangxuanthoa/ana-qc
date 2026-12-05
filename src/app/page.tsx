import { getSessionUser } from "@/lib/auth";
import { LogoutButton } from "@/components/LogoutButton";

const ROLE_LABEL = { QC: "QC", MANAGER: "Quản lý", ADMIN: "Admin" } as const;

// Trang chủ tạm cho bước 1c — chỉ để kiểm tra đăng nhập. Bước 2 thay bằng
// danh sách phiếu kiểm.
export default async function Home() {
  const me = await getSessionUser();

  if (!me) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-xl font-bold text-dark">Tài khoản chưa được cấp quyền QC</h1>
        <p className="text-mute">Anh/chị liên hệ trưởng phòng để được cấp quyền dùng app.</p>
        <LogoutButton className="h-11 rounded-[14px] border border-line bg-card px-5 font-semibold" />
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="Artex Nam An" className="h-10 w-auto" />
      <h1 className="text-2xl font-bold text-dark">Xin chào {me.fullName}</h1>
      <p className="text-mute">
        Vai trò: {ROLE_LABEL[me.role]} · {me.email}
      </p>
      <p className="text-sm text-mute">Màn hình kiểm hàng sẽ có ở bước 2.</p>
      <LogoutButton className="h-11 rounded-[14px] border border-line bg-card px-5 font-semibold" />
    </main>
  );
}
