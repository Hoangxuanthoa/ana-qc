import Image from "next/image";

// Trang tạm cho bước 1a — chỉ để kiểm tra app đã chạy được trên Vercel.
// Bước 1c thay bằng màn hình đăng nhập, bước 2 bằng danh sách phiếu kiểm.
export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <Image src="/logo.png" alt="Artex Nam An" width={120} height={120} priority />
      <h1 className="text-2xl font-bold text-dark">ANA QC</h1>
      <p className="text-mute">App kiểm hàng QC — đang dựng.</p>
    </main>
  );
}
