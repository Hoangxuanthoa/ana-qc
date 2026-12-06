// Cloudflare R2 qua giao thức S3 chuẩn (giống ANA-RND) — đổi sang nhà cung
// cấp S3 khác sau này chỉ cần đổi cấu hình, không viết lại code.
// Chỉ dùng ở máy chủ, không bao giờ import từ code chạy trên điện thoại.
//
// Khác ANA-RND một điểm có chủ đích: kho ana-qc là RIÊNG TƯ (ảnh và báo cáo
// gửi khách nước ngoài). Không có link công khai; muốn xem file thì xin link
// có thời hạn bằng getPresignedReadUrl().
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

let client: S3Client | null = null;

function getClient(): S3Client {
  if (client) return client;
  client = new S3Client({
    region: "auto",
    endpoint: `https://${requiredEnv("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: requiredEnv("R2_ACCESS_KEY_ID"),
      secretAccessKey: requiredEnv("R2_SECRET_ACCESS_KEY"),
    },
    forcePathStyle: true,
    // Không thêm checksum tự động vào link ký sẵn — trình duyệt Safari
    // không gửi kèm checksum nên link sẽ bị R2 từ chối.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
}

// Link để điện thoại PUT file thẳng lên R2 (không đi qua máy chủ Vercel).
export async function getPresignedUploadUrl(input: { key: string; contentType: string }): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: requiredEnv("R2_BUCKET_NAME"),
    Key: input.key,
    ContentType: input.contentType,
  });
  return getSignedUrl(getClient(), command, { expiresIn: 300 });
}

// Link xem/tải file có thời hạn (mặc định 1 giờ).
export async function getPresignedReadUrl(input: {
  key: string;
  expiresIn?: number;
  downloadName?: string;
}): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: requiredEnv("R2_BUCKET_NAME"),
    Key: input.key,
    ResponseContentDisposition: input.downloadName
      ? `attachment; filename*=UTF-8''${encodeURIComponent(input.downloadName)}`
      : undefined,
  });
  return getSignedUrl(getClient(), command, { expiresIn: input.expiresIn ?? 3600 });
}

export async function deleteFile(key: string): Promise<void> {
  await getClient().send(new DeleteObjectCommand({ Bucket: requiredEnv("R2_BUCKET_NAME"), Key: key }));
}

// Đọc nguyên file (để máy chủ chuyển ảnh cho điện thoại khi dựng PDF).
export async function getFile(key: string) {
  const r = await getClient().send(new GetObjectCommand({ Bucket: requiredEnv("R2_BUCKET_NAME"), Key: key }));
  return { body: r.Body, contentType: r.ContentType ?? "application/octet-stream", length: r.ContentLength };
}
