import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";

// Người đang đăng nhập: tên, email, vai trò.
export async function GET() {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ id: me.id, fullName: me.fullName, email: me.email, role: me.role });
}
