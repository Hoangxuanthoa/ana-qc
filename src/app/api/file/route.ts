import { NextResponse } from "next/server";
import { withErrors } from "@/lib/api-errors";
import { getSessionUser, loadEditableInspection } from "@/lib/auth";
import { getFile } from "@/lib/storage/r2";
import { isQcKey } from "@/lib/storage/keys";

export const runtime = "nodejs";

// Tải 1 file trên R2 THÔNG QUA máy chủ (GET /api/file?key=qc/...).
// Dùng khi điện thoại cần chính dữ liệu ảnh (dựng PDF) mà ảnh không còn trên máy:
// đọc thẳng từ R2 bằng link có thời hạn sẽ bị trình duyệt chặn (CORS).
async function handleGET(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const key = new URL(request.url).searchParams.get("key");
  if (!isQcKey(key)) return NextResponse.json({ error: "Sai đường dẫn file." }, { status: 400 });
  const insp = await loadEditableInspection(me, key.split("/")[2]);
  if (insp === "missing") return NextResponse.json({ error: "Không tìm thấy phiếu." }, { status: 404 });
  if (insp === "forbidden") return NextResponse.json({ error: "Không có quyền." }, { status: 403 });

  const f = await getFile(key);
  const bytes = await (f.body as { transformToByteArray(): Promise<Uint8Array> }).transformToByteArray();
  return new Response(Buffer.from(bytes), {
    headers: { "Content-Type": f.contentType, "Cache-Control": "private, max-age=3600" },
  });
}

export const GET = withErrors("GET file", handleGET);
