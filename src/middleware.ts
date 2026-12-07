import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Mọi trang trừ file nội bộ của Next.js, file tĩnh (ảnh, manifest) và link
    // xem ảnh gốc /a/<mã> trong PDF gửi khách (không cần đăng nhập).
    "/((?!_next/static|_next/image|a/|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
