import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getPresignedReadUrl } from "@/lib/storage/r2";
import { isQcKey } from "@/lib/storage/keys";

export const runtime = "nodejs";

// Cấp link xem/tải 1 file trên R2, hết hạn sau 1 giờ.
// GET /api/file-url?key=qc/...&download=Ten-file.pdf
export async function GET(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const key = params.get("key");
  if (!isQcKey(key)) return NextResponse.json({ error: "Sai đường dẫn file." }, { status: 400 });

  // TODO bước 2/4: kiểm tra người này được xem phiếu chứa file này.
  const url = await getPresignedReadUrl({ key, downloadName: params.get("download") ?? undefined });
  return NextResponse.json({ url });
}
