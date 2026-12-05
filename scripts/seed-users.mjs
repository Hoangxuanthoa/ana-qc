// Tạo tài khoản đăng nhập (Supabase Auth) + dòng qc_users cho từng người,
// giống scripts/seed-users.mjs của ANA-RND. Chạy lại an toàn: ai đã có tài
// khoản thì giữ nguyên mật khẩu, chỉ cập nhật tên/vai trò.
//
// Mật khẩu tạm KHÔNG ghi trong file này: lấy từ biến QC_TEMP_PASSWORD trong
// .env (anh tự đặt). Mỗi người đăng nhập xong nên đổi mật khẩu riêng.
//
// Cách chạy: npm run db:seed-users
import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "@prisma/client";
import nextEnv from "@next/env";

// Đọc .env giống cách Next.js đọc (hiểu được ${DB_PASSWORD} trong DATABASE_URL).
nextEnv.loadEnvConfig(process.cwd());

const STAFF = [
  // { name, email, role: "QC" | "MANAGER" | "ADMIN" }
  { name: "Mr. Hong", email: "hongqc@artexnaman.com", role: "QC" },
  { name: "Mr. Linh", email: "qc2@artexnaman.com", role: "QC" },
  { name: "Mr. Tuong", email: "qc1@artexnaman.com", role: "QC" },
  { name: "Henry", email: "henry@artexnaman.com", role: "ADMIN" },
];

const TEMP_PASSWORD = process.env.QC_TEMP_PASSWORD;
if (!TEMP_PASSWORD || TEMP_PASSWORD.length < 8) {
  console.error("Chưa đặt QC_TEMP_PASSWORD trong .env (ít nhất 8 ký tự).");
  process.exit(1);
}
const missing = STAFF.filter((s) => !s.email);
if (missing.length) {
  console.error("Chưa có email cho: " + missing.map((s) => s.name).join(", "));
  process.exit(1);
}

const supabaseAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const prisma = new PrismaClient();

async function findExistingAuthUser(email) {
  for (let page = 1; ; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const match = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (match) return match;
    if (data.users.length < 200) return null;
  }
}

try {
  for (const s of STAFF) {
    const email = s.email.trim().toLowerCase();
    let id;
    const existing = await findExistingAuthUser(email);
    if (existing) {
      id = existing.id;
      console.log(`= ${s.name} (${email}) — đã có tài khoản, giữ nguyên mật khẩu`);
    } else {
      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email,
        password: TEMP_PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: s.name },
      });
      if (error) {
        console.error(`✗ ${s.name} (${email}): ${error.message}`);
        continue;
      }
      id = data.user.id;
      console.log(`+ ${s.name} (${email}) — đã tạo tài khoản`);
    }
    await prisma.qcUser.upsert({
      where: { id },
      update: { fullName: s.name, email, role: s.role },
      create: { id, fullName: s.name, email, role: s.role },
    });
  }
  console.log(`\nXong. Tổng số người dùng QC: ${await prisma.qcUser.count()}`);
} finally {
  await prisma.$disconnect();
}
