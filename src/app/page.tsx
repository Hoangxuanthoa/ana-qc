import { getSessionUser } from "@/lib/auth";
import { LogoutButton } from "@/components/LogoutButton";
import { QcApp } from "@/components/qc/QcApp";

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

  return <QcApp me={{ id: me.id, fullName: me.fullName, email: me.email, role: me.role }} />;
}
