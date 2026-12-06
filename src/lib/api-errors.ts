import { NextResponse } from "next/server";

// Bọc một API: lỗi bất ngờ thì ghi vào nhật ký (Vercel → Logs) và trả về
// JSON có nội dung lỗi, để điện thoại hiện được nguyên nhân thay vì "lỗi 500".
export function withErrors<A extends unknown[]>(name: string, handler: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await handler(...args);
    } catch (e) {
      console.error(`[api ${name}]`, e);
      const msg = e instanceof Error ? e.message.split("\n").filter(Boolean).slice(-1)[0] : String(e);
      return NextResponse.json({ error: `Lỗi máy chủ: ${msg}`.slice(0, 300) }, { status: 500 });
    }
  };
}
