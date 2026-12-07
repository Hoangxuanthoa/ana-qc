import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPresignedReadUrl } from "@/lib/storage/r2";

export const runtime = "nodejs";

// Link "xem ảnh gốc" gắn trong báo cáo PDF: /a/<mã bí mật>.
// KHÔNG cần đăng nhập (khách nước ngoài mở PDF) — ai có PDF mới có mã.
// Máy chủ tìm ảnh theo mã rồi chuyển sang link đọc thẳng trên R2 (hết hạn
// sau 10 phút, mỗi lần bấm lại tạo link mới) → link trong PDF không bao giờ chết,
// trừ khi ảnh bị xoá hoặc mã bị xoá (khoá link).
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const notFound = () =>
    new NextResponse("Ảnh không còn hoặc link đã bị khoá.\nPhoto not available.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  if (!/^[A-Za-z0-9_-]{22}$/.test(token)) return notFound();
  try {
    const p = await prisma.qcPhoto.findUnique({ where: { shareToken: token }, select: { r2Key: true } });
    if (!p) return notFound();
    const url = await getPresignedReadUrl({ key: p.r2Key, expiresIn: 600 });
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[a/token]", e);
    return new NextResponse("Lỗi máy chủ, thử lại sau. / Server error, please retry.", { status: 500 });
  }
}
