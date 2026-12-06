import { NextResponse } from "next/server";
import { withErrors } from "@/lib/api-errors";
import { getSessionUser, loadEditableInspection } from "@/lib/auth";
import { getPresignedReadUrl } from "@/lib/storage/r2";
import { isQcKey } from "@/lib/storage/keys";

export const runtime = "nodejs";

// Cấp link xem/tải 1 file trên R2, hết hạn sau 1 giờ.
// GET /api/file-url?key=qc/...&download=Ten-file.pdf
async function handleGET(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const key = params.get("key");
  if (!isQcKey(key)) return NextResponse.json({ error: "Sai đường dẫn file." }, { status: 400 });

  // Đường dẫn dạng qc/<tháng>/<mã phiếu>/<file> → người này phải có quyền với phiếu đó.
  const insp = await loadEditableInspection(me, key.split("/")[2]);
  if (insp === "missing") return NextResponse.json({ error: "Không tìm thấy phiếu." }, { status: 404 });
  if (insp === "forbidden") return NextResponse.json({ error: "Không có quyền." }, { status: 403 });

  const url = await getPresignedReadUrl({ key, downloadName: params.get("download") ?? undefined });
  return NextResponse.json({ url });
}

export const GET = withErrors("GET file-url", handleGET);
