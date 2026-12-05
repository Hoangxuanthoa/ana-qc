# ANA QC — Tiến độ và việc dở dang

Cập nhật: 05/12/2026 (máy nhà, sau khi làm bước 2).

## Đã xong — Bước 1 (nền móng)

| Bước | Nội dung | Trạng thái |
|---|---|---|
| 1a | App Next.js theo quy ước ANA-RND, chạy trên https://ana-qc.vercel.app | Xong |
| 1b | Supabase `ana-qc` (Singapore), 10 bảng `qc_*`, nạp 21 lỗi mẫu | Xong |
| 1c | Đăng nhập email + mật khẩu; 4 tài khoản (3 QC + Admin) | Xong, anh đã đăng nhập thử trên link thật |
| 1d | Kho ảnh Cloudflare R2 `ana-qc` (riêng tư), link gửi/xem ảnh có thời hạn | Xong, đã thử gửi/xem ảnh cả trên máy lẫn link thật |

Tài khoản:
- Mr. Hong — hongqc@artexnaman.com (QC)
- Mr. Linh — qc2@artexnaman.com (QC)
- Mr. Tuong — qc1@artexnaman.com (QC)
- Henry — henry@artexnaman.com (Admin)
- Cả 4 dùng chung mật khẩu tạm (anh đặt, nằm trong `.env`, dòng `QC_TEMP_PASSWORD`).

## Việc dở dang / cần nhớ

2. **Xoá file `.env.vercel`** trong thư mục dự án — chứa khoá R2, Vercel đã nhận xong.
3. **Nhắc 3 QC đổi mật khẩu** sau lần đăng nhập đầu. App chưa có nút đổi mật khẩu → làm ở bước sau.
4. **Bật bảo mật 2 lớp (2FA) cho Vercel** khi rảnh (Vercel nhắc mỗi ngày).
5. **Tắt bản Apps Script cũ** trên tài khoản henry@artexnaman.com: Apps Script → Deploy → Manage deployments → Archive; xoá Sheet "ANA QC DATA" và thư mục Drive "ANA QC" nếu không cần.
6. Supabase: tổ chức của anh giờ có 2 dự án (ANA-RND, ana-qc) — đã chạm giới hạn gói miễn phí.

## Bước 2 — Luồng kiểm Final (đang làm, máy nhà 05/12/2026)

Đã chuyển từ bản mẫu sang app thật, giữ nguyên cách dùng. Đã chạy thử toàn luồng trên máy (khổ iPhone, camera giả):
tạo phiếu → thêm mã hàng → chụp (tự sang nhóm khi đủ tấm) → chụp lỗi, chọn tên lỗi, +/− SL → hoàn tất → PDF tiếng Việt.
Dữ liệu, ảnh, PDF lên database + R2 đúng. **Chưa thử trên iPhone thật** (cần đưa lên Vercel, camera chỉ chạy trên https).

- Code điện thoại: `src/components/qc/*` (màn hình), `src/lib/qc/*` (AQL, lưu trên máy, đồng bộ, PDF).
- API: `bootstrap` (danh mục), `inspections/[id]` (lưu/xoá cả phiếu), `photos`, `reports`; `upload-url`/`file-url` đã kiểm tra quyền.
- Quyền với phiếu: người tạo, người cùng kiểm, hoặc Quản lý/Admin (`canEditInspection` trong `src/lib/auth.ts`).
- **Dịch tiếng Anh: anh bảo tạm bỏ qua, quyết sau.** Bản EN hiện có tên lỗi/nhóm ảnh/tiêu đề tiếng Anh, phần QC tự gõ giữ tiếng Việt.
- Phiếu thử `F261205-JFL3` (khách TEST-KH, đơn TEST-001) còn trên máy chủ — xoá bằng nút ⋯ trong phiếu khi không cần.
- Ở máy nhà: thư mục `D:\WORK\ana-qc`. Mạng nhà chậm (mỗi truy vấn Supabase 1–3 giây) nên chạy trên máy thấy lưu chậm — không phải lỗi app.

Còn lại của bước 2: thử trên iPhone thật, sửa theo góp ý của anh và QC.

---

## Dùng qua lại 2 máy (công ty ↔ nhà)

Code đồng bộ qua GitHub `Hoangxuanthoa/ana-qc`. **File `.env` KHÔNG lên GitHub** (chứa mật khẩu, khoá bí mật) — phải tự mang sang.

### Trước khi rời một máy
- Bảo Claude: "commit và đẩy lên GitHub" (hoặc chắc chắn không còn thay đổi chưa đẩy).

### Lần đầu ở máy nhà
1. **Mang file `.env`** từ máy công ty sang máy nhà (USB, hoặc nơi anh cất mật khẩu riêng).
   Không gửi qua chat/email thường. Nếu quên mang: mật khẩu database anh nhớ; khoá Supabase lấy lại được trên trang Supabase;
   riêng khoá R2 không xem lại được → tạo khoá mới trên Cloudflare (chỉ cho kho `ana-qc`) rồi cập nhật cả `.env` lẫn Vercel.
2. Cài Node.js và Git nếu máy nhà chưa có (giống lúc làm ANA-RND).
3. Lấy code về (chọn thư mục tuỳ anh, ví dụ `D:\CÁ NHÂN\CLAUDE\ana-qc`):
   ```
   git clone https://github.com/Hoangxuanthoa/ana-qc.git
   ```
4. Đặt file `.env` vào thư mục `ana-qc` vừa tải về (cùng chỗ với `package.json`).
5. Mở Claude Code ở thư mục đó, nói: "đọc CLAUDE.md và PROGRESS.md rồi làm tiếp". Claude sẽ chạy `npm install`.
6. Chạy thử: `npm run dev` → http://localhost:3020

### Mỗi lần bắt đầu làm ở một máy
- Bảo Claude: "lấy code mới nhất từ GitHub" (`git pull`) trước khi sửa gì.

### Ghi chú kỹ thuật cho Claude
- Đọc `CLAUDE.md` (quy ước, quyết định đã chốt) và file này trước khi làm.
- Bí mật: Claude không tự nhập mật khẩu/khoá. Cách đã dùng: Claude thêm dòng trống vào `.env`, mở file trong VS Code, anh tự dán; Claude chỉ kiểm tra độ dài.
- Trang biến môi trường của Vercel bị ẩn trong khung trình duyệt hẹp → dùng nút "Import .env" với một file tạm (`.env.vercel`, đã nằm trong `.gitignore`).
- Commit dùng tên "Mr. Henry" giống ANA-RND.
