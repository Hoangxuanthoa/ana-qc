import { NextResponse } from "next/server";
import { withErrors } from "@/lib/api-errors";
import { getSessionUser, loadEditableInspection } from "@/lib/auth";
import { getPresignedUploadUrl } from "@/lib/storage/r2";
import { isUuid, photoKey, reportKey } from "@/lib/storage/keys";

// aws-sdk cần Node runtime, không chạy được ở Edge.
export const runtime = "nodejs";

// Cấp link để điện thoại gửi thẳng 1 file lên R2.
// Body: { inspectionId, kind: "photo", photoId } hoặc { inspectionId, kind: "report", lang: "vi"|"en" }
// Trả về { url, key }. Điện thoại PUT file vào url (kèm đúng Content-Type),
// rồi mới ghi dòng qc_photos / qc_reports với key này.
async function handlePOST(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  if (!isUuid(body.inspectionId)) {
    return NextResponse.json({ error: "Thiếu hoặc sai mã phiếu." }, { status: 400 });
  }

  let key: string;
  let contentType: string;
  if (body.kind === "photo" && isUuid(body.photoId)) {
    key = photoKey(body.inspectionId, body.photoId);
    contentType = "image/jpeg";
  } else if (body.kind === "report" && (body.lang === "vi" || body.lang === "en")) {
    key = reportKey(body.inspectionId, body.lang);
    contentType = "application/pdf";
  } else {
    return NextResponse.json({ error: "Loại file không hợp lệ." }, { status: 400 });
  }

  // Điện thoại luôn lưu phiếu lên trước rồi mới gửi ảnh/báo cáo, nên phiếu
  // phải có sẵn ở đây và người này phải có quyền với nó.
  const insp = await loadEditableInspection(me, body.inspectionId);
  if (insp === "missing") return NextResponse.json({ error: "Phiếu chưa có trên máy chủ." }, { status: 409 });
  if (insp === "forbidden") return NextResponse.json({ error: "Không có quyền." }, { status: 403 });

  const url = await getPresignedUploadUrl({ key, contentType });
  return NextResponse.json({ url, key, contentType });
}

export const POST = withErrors("POST upload-url", handlePOST);
