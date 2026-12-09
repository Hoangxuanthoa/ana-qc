// Tiện ích chạy trên điện thoại.

export const pad = (n: number) => String(n).padStart(2, "0");

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fmtDate(s: string | null | undefined) {
  if (!s) return "";
  const [y, m, d] = s.split("-");
  return `${d}/${m}/${y}`;
}

// crypto.randomUUID chỉ có trên https/localhost — dự phòng cho trường hợp khác.
export function uuid(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// Mã phiếu dễ đọc: F + yyMMdd + "-" + 4 ký tự.
export function inspectionCode(date = new Date()) {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const rnd = [...crypto.getRandomValues(new Uint8Array(4))].map((x) => abc[x % abc.length]).join("");
  return `F${date.getFullYear() % 100}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${rnd}`;
}

// Bỏ dấu tiếng Việt để tìm kiếm ("dan long" tìm ra "Đan lỏng").
export const fold = (t: string) =>
  String(t)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d");

// Tìm theo từng từ, không dấu: "ho dan" khớp "Hở đường đan".
export const matches = (text: string, q: string) => {
  const t = fold(text);
  return fold(q)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => t.includes(w));
};

export function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

export async function resizeTo(src: CanvasImageSource, w: number, h: number, max: number, q: number) {
  const s = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * s);
  c.height = Math.round(h * s);
  c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob>((r, rej) =>
    c.toBlob((b) => (b ? r(b) : rej(new Error("Không tạo được ảnh"))), "image/jpeg", q),
  );
  return { blob, w: c.width, h: c.height };
}

export function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((r) => {
    const f = new FileReader();
    f.onload = () => r(String(f.result));
    f.readAsDataURL(blob);
  });
}

// Gọi API của app; lỗi thì ném Error kèm mã HTTP.
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

// Tín hiệu huỷ sau ms mili-giây (AbortSignal.timeout chỉ có từ iOS 16).
export function timeoutSignal(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  const c = new AbortController();
  setTimeout(() => c.abort(new DOMException("timeout", "TimeoutError")), ms);
  return c.signal;
}
export const isTimeout = (e: unknown) => ["TimeoutError", "AbortError"].includes((e as Error)?.name);

// Mặc định chờ tối đa 45 giây — mạng yếu thì báo lỗi rồi tự thử lại, không treo mãi.
export async function api<T = Record<string, unknown>>(
  path: string,
  init: RequestInit & { json?: unknown; timeoutMs?: number } = {},
) {
  const { json, timeoutMs = 45000, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(path, {
      ...rest,
      headers: json !== undefined ? { "Content-Type": "application/json", ...rest.headers } : rest.headers,
      body: json !== undefined ? JSON.stringify(json) : rest.body,
      signal: rest.signal ?? timeoutSignal(timeoutMs),
    });
  } catch (e) {
    throw new ApiError(isTimeout(e) ? "Máy chủ không trả lời (quá thời gian chờ)" : "Không kết nối được máy chủ", 0);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = res.status === 401 ? "Phiên đăng nhập đã hết, hãy đăng nhập lại" : body.error || `Lỗi máy chủ (${res.status})`;
    throw new ApiError(msg, res.status, body);
  }
  return body as T;
}
