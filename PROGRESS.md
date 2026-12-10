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

Anh đã thử trên iPhone (05/12): **màn hình chụp ổn, nhanh**; còn nhiều chỗ khác cần sửa (anh sẽ gửi danh sách).

## Bản thử "phiếu theo mục kiểm" (06/12/2026, máy nhà — CHƯA đẩy lên Vercel nếu chưa commit)

Anh bảo làm thử, thiết kế lại UI/UX cho chuyên nghiệp, bỏ kiểu AppSheet. Đã làm và chạy thử trên máy (khổ iPhone, camera giả):
- **Màn hình phiếu:** thẻ tóm tắt đơn (khách, số đơn, QC, SL, cảnh báo đóng gói <80%) + 3 ô thống kê; thông tin đơn sửa trong bảng riêng
  (tự mở khi tạo phiếu); mỗi mã hàng có thanh tiến độ mục kiểm.
- **Màn hình chi tiết mã hàng (mới, `ItemView.tsx`):** danh sách mục kiểm, mỗi mục có trạng thái ✓/✕/–, số đo tóm tắt (số lệch tô đỏ), số ảnh;
  chạm mục → camera mở đúng mục; nút "Kiểm tiếp · [mục còn thiếu]"; "Đánh dấu các mục ảnh còn lại là Đạt".
- **Chụp kèm nhập số:** kích thước carton/SP (chụp → bàn phím số riêng → OK → tấm sau; so chuẩn ± dung sai), độ ẩm (mỗi ảnh 1 số,
  cao nhất/TB so ngưỡng). Mục chỉ có ảnh: Đạt/Không đạt/Không áp dụng; có ảnh mà bấm Tiếp → tự Đạt.
- Dung sai mặc định trong `src/lib/qc/config.ts`: ±1 cm, cân nặng ±5%, độ ẩm ≤14% — sau này theo mẫu kiểm của khách.
- Kết quả mã hàng = FAIL nếu vượt AQL **hoặc** có mục kiểm Không đạt (`src/lib/qc/checklist.ts`, dùng chung điện thoại/PDF/máy chủ).
- PDF: mỗi mã hàng thêm bảng Mục kiểm (kết quả + thực tế/chuẩn), chú thích ảnh đo kèm con số.
- Database: thêm cột `checklist` (JSON) ở `qc_inspection_items` — migration `20261206054834_item_checklist` đã chạy trên Supabase. Bản thử; khi chốt sẽ tách bảng.
- Trang đăng nhập: "Ghi nhớ email trên máy này" (chỉ lưu email); ô nhập có name/autocomplete để iPhone gợi ý lưu mật khẩu vào Keychain.
- Phiếu thử: `F261206-A23W` (TEST-KH / TEST-002) trên máy chủ.

## Hướng làm mới (đề xuất 05/12/2026 — anh đang suy nghĩ, CHƯA chốt, chưa sửa code)

Bản hiện tại bê nguyên logic AppSheet (phiếu = nhóm ảnh + lỗi). Đề xuất chuyển sang **phiếu theo mục kiểm (checkpoint)**
như báo cáo QIMA/SGS/Intertek: mỗi mục có kết quả Đạt / Không đạt / Không áp dụng + số đo + ảnh + ghi chú. Anh thấy hướng đi sáng.

- **Mục kiểm Final:** số lượng (% đóng gói, cảnh báo dưới 80%), đóng gói/marka/nhãn, barcode (quét thật), kích thước/trọng lượng,
  độ ẩm, tay nghề (AQL Cr/Ma/Mi), thử tại chỗ (thả rơi, chịu tải, mùi mốc), so mẫu duyệt.
- **Nhập số đo:** kích thước so thông số ± dung sai (tự tô đỏ); độ ẩm nhập từng mẫu, tự tính cao nhất/trung bình so ngưỡng khách.
- **Mẫu kiểm (template) theo khách/loại hàng**, Admin tự soạn trên web: mục nào, ngưỡng bao nhiêu, AQL bao nhiêu.
- **AQL ISO 2859-1 chỉnh theo khách** (mức I/II/III, S; Ma/Mi riêng). Lô nhỏ: phải tăng cỡ mẫu theo bảng (app cũ cho 2–13 sp, 0 lỗi — chưa đúng chuẩn).
- **Dữ liệu đầu vào:** Admin nạp đơn + mã hàng từ Excel kèm thông số và ảnh mẫu duyệt; sau này lấy từ TBĐH/ERP.
- **Duyệt:** QC gửi duyệt → trưởng QC/anh duyệt trên web → khoá phiếu; ký tên trên điện thoại; tái kiểm nối với phiếu cũ.
- **Báo cáo:** trang 1 tóm tắt mục kiểm; ảnh lỗi lên trước; khoanh lỗi trên ảnh; in giờ chụp (và vị trí) lên ảnh.
- **Thống kê:** tỉ lệ không đạt theo NCC, lỗi theo mã hàng, độ ẩm theo mùa.
- **Kỹ thuật:** xem phiếu trên mọi máy, nhiều QC cùng một phiếu, đổi mật khẩu trong app.

Thứ tự đề xuất: **Đợt 1** cấu trúc theo mục kiểm + số đo + mẫu kiểm theo khách (giữ màn hình chụp) → **Đợt 2** duyệt/khoá,
báo cáo tóm tắt, xem phiếu mọi máy → **Đợt 3** nạp đơn từ Excel, thống kê, nối ERP. Đợt 1 sửa cấu trúc dữ liệu — làm trước khi có dữ liệu thật.

**Chờ anh gửi trước khi viết thiết kế đợt 1:** danh sách chỗ cần sửa sau khi thử; 1–2 báo cáo mẫu khách yêu cầu (hoặc của bên kiểm
thứ ba); yêu cầu kiểm riêng của các khách chính (AQL, ngưỡng độ ẩm, thử thả rơi); những gì QC đo/thử tại xưởng ngoài chụp ảnh.
Viết thiết kế cho anh duyệt rồi mới sửa code.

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

## 07/12/2026 (máy công ty) — Mục kiểm chỉ chụp ảnh, bỏ gõ số

Anh đã trao đổi với các QC: **ở mỗi mục kiểm chỉ chụp ảnh, không gõ thông tin** cho nhanh.
- Tắt nhập số đo ở Kích thước carton, Kích thước SP, Độ ẩm (`MEASURE_INPUT = false` trong `src/lib/qc/config.ts`).
  Hết bàn phím số sau khi chụp, hết ô "Chuẩn" khi thêm mã hàng; 3 mục này giờ giống mục ảnh thường
  (chụp đủ tấm theo thứ tự → tự Đạt; vẫn bấm được Đạt / Không đạt / Không áp dụng).
- Code đo/so chuẩn/bảng PDF vẫn giữ — muốn bật lại (VD khách yêu cầu) chỉ cần đổi `MEASURE_INPUT` thành `true`.
- Số đo đã nhập ở các phiếu thử cũ vẫn nằm trong database, chỉ không hiện nữa.
- Cùng ngày: **bỏ số tấm cố định ở mọi mục** (`FIXED_SHOTS = false` trong `config.ts`). QC chụp thoải mái, thấy đủ bấm "Tiếp", sau rà lại xoá ảnh thừa.
  Hết nhãn "Dài 1/4", "Mặt 2/4"; ảnh đặt tên theo mục + số thứ tự. Bật lại cờ là có lại chụp theo thứ tự.
- ĐÃ LÀM (anh chốt 07/12): màn hình chụp cho người cầm máy tay trái — cột trái từ trên xuống **Xong / ‹ Trước / Tiếp ›** (Tiếp dưới cùng), nút chụp giữa, bên phải là ô ảnh vừa chụp (có số ảnh) → mở màn hình **Tất cả ảnh**. Bỏ nút ✕ trên cùng (trùng Xong).
- Màn hình **Tất cả ảnh** (`src/components/qc/Gallery.tsx`): ảnh chia theo mục + theo từng lỗi; chạm ảnh → xem to, vuốt/‹ › sang ảnh khác, **Xoá** (có hỏi lại), **Chuyển mục** (sang mục kiểm khác hoặc 1 lỗi có sẵn). Mở thêm từ nút **Rà ảnh · n ảnh** ở chi tiết mã hàng. Chuyển mục ảnh đã gửi → gửi lại thông tin ảnh (`patchPhoto` + `metaDirty`).
- Tỷ lệ ảnh: cố định 4:3, không có cài đặt. Chất lượng: không có cài đặt cho QC; xin camera 4032×3024, lưu cạnh dài 3200 px, JPEG 85% (`config.ts`). Không để to hơn vì dựng lại PDF ảnh đi qua Vercel, mỗi lần tối đa ~4,5 MB. **Cần thử trên iPhone thật**: ảnh lưu ra bao nhiêu px (Safari có thể chỉ cho 1920×1440), máy có nóng/chậm không.
- Link **xem ảnh gốc** trong PDF: mỗi ảnh trong PDF bấm được → `/a/<mã bí mật 22 ký tự>` (cột `qc_photos.shareToken`, migration `20261207100000_photo_share_token`, đã chạy lên database). Máy chủ chuyển sang link R2 10 phút → link trong PDF không chết, khách không cần đăng nhập. Mã tạo lúc dựng PDF (`/api/photos/links`). Ảnh chưa gửi lên kho thì chưa có link. Khoá link sau này: xoá shareToken.
- CHỐT 09/12, CHƯA CODE (anh còn gom thêm chỉnh sửa rồi làm 1 thể): **Tiêu chuẩn AQL chọn được theo phiếu** — dòng "Tiêu chuẩn AQL" trong thông tin phiếu, mặc định Mức II · Cr 0 · Ma 2.5 · Mi 4.0; chạm để đổi Mức I/II/III và AQL Nặng/Nhẹ chọn từ danh sách giá trị chuẩn ISO 2859-1 (không gõ tay). App tra bảng ISO đầy đủ thay bảng cố định trong `aql.ts`; PDF in đúng chuẩn đã dùng. Đặt 1 lần cho cả phiếu. Sau này có thể nhớ chuẩn theo khách. Form kiểm giữ tối giản (form Bestchoice chỉ để tham khảo).
- CHỐT 09/12, CHƯA CODE: **PDF luôn dùng tiêu đề/nhãn tiếng Anh** (kể cả bản "tiếng Việt"); tên lỗi, tên mục kiểm lấy tiếng Anh từ danh mục. Chỉ phần QC tự gõ (mô tả, ghi chú lỗi, nhận xét chung) để nguyên tiếng Việt; sau này làm tính năng dịch. Giao diện app trên điện thoại vẫn tiếng Việt. Anh chốt **gộp còn 1 bản PDF duy nhất** (bỏ chọn VI/EN; bảng qc_reports hiện có cột lang VI/EN — khi làm thì lưu 1 bản, xem lại unique [inspectionId, lang]). Khi có tính năng dịch, bản đó tự kèm phần dịch.
- ĐÃ NHẬP 09/12 (anh bảo làm thủ công trước, sau này lấy từ ERP): **danh mục chuẩn hoá** từ Google Sheet app cũ — 23 khách, 22 NCC (có mã NCC01–22), 48 lỗi (giữ L01–L21, thêm L22–L48). Đã xoá khách/NCC thử chưa phiếu nào dùng (TEST-KH, HD, Aa, Hhh, Kk, NCC Thử Nghiệm).
  - Dữ liệu nằm ở `data/danh-muc.json` (**không lên GitHub** — có tên khách, NCC; máy nhà không có file này, dữ liệu đã nằm trong database). Sửa file rồi `npm run db:seed` để nhập lại (upsert theo mã, lỗi bỏ khỏi danh sách thì ẩn chứ không xoá). Thêm `--csv` để xuất 3 file CSV.
  - Bản đề xuất có giải thích gộp từ dòng cũ nào: `data/danh-muc-chuan-hoa.md`.
  - Tạm chọn khi chưa có ý anh: giữ mã ADE (tên ADEO), FWCC (tên FWC); 7 mức lỗi theo đề xuất của em (L02 Cr, L04 Ma, L29 Mi, L35 Ma, L41 Ma, L42 Ma, L45 Ma). Còn thiếu: tên đầy đủ khách, địa chỉ NCC18/19/22.
  - Không ghi được vào Google Sheet cũ (tài khoản em dùng không có quyền sửa) → bản sao là 3 file CSV trong `data/`.
  - Chưa có màn hình sửa danh mục trong app; QC gõ khách/NCC mới vẫn tự thêm như cũ.
- ĐỀ XUẤT 09/12, CHỜ ANH DUYỆT, CHƯA CODE: **màn hình Danh mục trong app** (giống AppSheet: Thư viện lỗi / List KH / List NCC, nhưng gọn hơn). Anh cần: QC chọn từ các danh mục này khi làm phiếu, và thêm mới được ngay trong từng mục.
  - Thanh tab dưới ở màn hình chính: **Phiếu kiểm · Lỗi · Khách hàng · NCC** (ẩn khi đang trong phiếu / đang chụp).
  - Mỗi danh sách: ô tìm không dấu trên cùng (theo mã hoặc tên), số lượng, nút **+ Thêm**. Mỗi dòng 1 hàng gọn: mã + tên (+ huy hiệu Cr/Ma/Mi cho lỗi, + sales cho khách, + tỉnh cho NCC). Lỗi có chip lọc theo nhóm.
  - **Không đặt nút xoá trên từng dòng** như AppSheet (dễ bấm nhầm). Chạm dòng → bảng sửa trượt từ dưới lên; trong đó có **Lưu** và **Ngừng dùng** (ẩn khỏi danh sách chọn, phiếu cũ vẫn giữ tên). Chỉ xoá hẳn được khi chưa phiếu nào dùng.
  - Trường: Khách = Mã (tự viết HOA, báo nếu trùng), Tên, Sales (chọn sales có sẵn hoặc gõ). NCC = Mã tự cấp (NCC23…), Tên, Tỉnh/địa chỉ. Lỗi = Mã tự cấp (L49…), Tên VI, **Tên EN bắt buộc** (PDF in tiếng Anh), Mức Cr/Ma/Mi (3 nút), Nhóm (chọn).
  - Trong phiếu: ô chọn khách/NCC/lỗi giữ như cũ, gõ tên chưa có thì hiện "+ Thêm '…' vào danh mục" (lỗi mới thì mở bảng thêm lỗi để điền tên EN + mức).
  - Cần mạng khi lưu danh mục (QC gần như luôn có mạng). Sửa xong máy khác tự cập nhật lần mở app sau.
  - Anh chốt 09/12: **tab Phiếu kiểm luôn là trang chủ.**
  - Hướng cho Inline/Loading sau này (đề xuất 09/12, mockup đã gửi): KHÔNG thêm tab mới. Một danh sách phiếu chung, chia theo ngày, mỗi phiếu có ô chữ màu I/F/L; chip lọc Tất cả / Inline / Final / Loading (app nhớ lựa chọn). Nút "+ Phiếu kiểm mới" mở bảng chọn loại (loại dùng gần nhất lên đầu; khi mới chỉ có Final thì bấm là tạo luôn). Mã phiếu theo loại: I…/F…/L…. Bên trong mỗi loại dùng chung màn hình chụp, chỉ khác bộ mục kiểm: Inline nhẹ hơn (NCC, % đã sản xuất, lỗi), Loading theo container (số cont, seal, mã hàng xếp, ảnh xếp hàng). Ô tìm trên trang chủ: theo khách, số đơn, số cont.
  - Xem phiếu theo khách (đề xuất 09/12, anh hỏi "sort theo khách"): **lọc, không sắp xếp/nhóm** — trang chủ vẫn xếp theo ngày. (1) Chip "Khách hàng" cạnh chip loại kiểm → chọn khách (khách kiểm gần đây lên đầu) → chip thành "TRP ✕", kết hợp được với lọc loại. (2) Ô tìm: khách, số đơn, số cont. (3) Tab Khách hàng: chạm 1 khách → trang khách (sales, số phiếu, PASS/FAIL, danh sách phiếu của khách, nút Sửa). Không chia trang chủ thành nhóm theo khách (20+ khách → chậm). Điện thoại giữ phiếu gần đây (~1–2 tháng); lịch sử đầy đủ + sắp xếp theo cột + thống kê lỗi theo khách/NCC để ở trang văn phòng/ERP (Lộ trình bước 4).
  - SỬA ĐỀ XUẤT 09/12 (em tự soát lại): **tên EN của lỗi KHÔNG bắt buộc** (QC không sành tiếng Anh) — QC gõ tên VI + mức; EN quản lý điền sau hoặc dịch tự động sau này; PDF thiếu EN thì tạm in tên VI. **Chống danh mục bẩn lại:** mục do QC thêm có nhãn "Mới" để quản lý rà; khi gõ, gợi ý mục gần giống để không tạo trùng.
  - Thứ tự khi "Bắt đầu code" (em khuyên): làm các mục đã chốt (danh mục, PDF EN 1 bản, AQL, lọc khách) → cho QC dùng thử phiếu thật trên iPhone → rồi mới Inline/Loading.
  - CHỐT 09/12: **tạm thời QC được thêm/sửa danh mục** (anh chấp nhận rủi ro; lên ERP sẽ có quy định chặt). Vẫn giữ nhãn "Mới" + gợi ý chống trùng.
  - CHỐT 09/12: **gửi báo cáo giữ như hiện tại**. Hướng ERP: kiểm xong → duyệt báo cáo → đẩy ngược vào luồng TBĐH.
  - CHỐT 09/12: **AQL theo khách nằm trong danh mục khách hàng.** Trang sửa khách có mục "Tiêu chuẩn AQL": mặc định "Theo chuẩn công ty (II · 0 · 2.5 · 4.0)", hoặc đặt riêng (chọn từ giá trị chuẩn ISO). Tạo phiếu, chọn khách → AQL tự điền theo khách; QC vẫn đổi được cho riêng phiếu. Phiếu lưu tiêu chuẩn đã dùng (sửa AQL khách không đổi kết quả phiếu cũ). Chuẩn công ty đặt 1 chỗ. Cần thêm cột: qc_customers (mức, AQL Ma, AQL Mi; trống = theo chuẩn công ty), qc_inspections (mức, Cr, Ma, Mi đã dùng).
  - Còn để sau: ai duyệt phiếu "Chờ duyệt".
- Việc để sau: ảnh của phiếu tải từ máy chủ về đang hiện ô nhỏ bằng ảnh to (giờ ảnh ~2 MB) → nên gửi kèm ảnh nhỏ lên kho; nút khoá link ảnh của 1 phiếu.

## 09/12/2026 (máy công ty) — ĐÃ CODE đợt "Bắt đầu code"
- **AQL chọn được theo phiếu** (`src/lib/qc/aql.ts`, bảng ISO 2859-1 đầy đủ: bảng I chữ mã + bảng II-A, đi theo mũi tên). Chuẩn công ty `COMPANY_AQL` = II · Cr 0 · Ma 2.5 · Mi 4.0 (đổi 1 chỗ đó). Cỡ mẫu mã hàng = cỡ mẫu lớn nhất của phương án Ma/Mi (khi mũi tên đổi cỡ mẫu), không vượt SL lô.
  - Khác bảng cũ ở lô nhỏ: lô ≤ 8 giờ lấy mẫu 5 (cũ 2), lô 26–50 mẫu 13 (cũ 8) — đúng ISO.
  - Thông tin đơn hàng có nhóm "Tiêu chuẩn AQL" (`AqlField.tsx`); chọn khách → tự điền AQL của khách. Thẻ phiếu hiện dòng AQL.
  - Database: migration `20261209100000_catalog_aql` (đã chạy): cột aql* ở qc_inspections và qc_customers; active/isNew ở danh mục. Phiếu cũ không có AQL → tính theo chuẩn công ty, lần lưu sau ghi chuẩn vào.
- **PDF 1 bản** nhãn tiếng Anh (`report.ts`); dòng "Inspection standard: ISO 2859-1, general level II…" in dưới bảng tổng hợp. Tên lỗi tiếng Anh lấy mới nhất từ danh mục, thiếu thì in tiếng Việt. Màn Hoàn tất còn 1 nút "Tạo báo cáo PDF" (lưu ở ô "en" của qc_reports; phiếu cũ chỉ có bản vi vẫn mở được).
- **Thanh tab dưới** ở trang chủ: Phiếu kiểm (trang chủ) · Lỗi · Khách hàng · NCC (`HomeView.tsx`, `Catalog.tsx`). Nhớ tab khi quay lại từ phiếu.
  - Danh mục: tìm theo từng từ không dấu; lỗi có chip lọc nhóm + chip "Mới"; mục ngừng dùng gom cuối danh sách. Chạm → bảng sửa; "+ Thêm". Mã NCC/mã lỗi máy chủ tự cấp. Gợi ý "Có thể trùng với" khi thêm. Tên EN của lỗi không bắt buộc.
  - Quyền: QC thêm/sửa (gắn nhãn Mới); quản lý (MANAGER/ADMIN) lưu là bỏ nhãn Mới, Ngừng dùng / Dùng lại / Xoá hẳn (xoá chỉ khi chưa phiếu nào dùng). API: `/api/catalog/[kind]` (POST), `/api/catalog/[kind]/[id]` (PATCH, DELETE).
  - Khách hàng: chạm → trang khách (tên, sales, AQL, số phiếu PASS/FAIL, danh sách phiếu) → "Sửa thông tin". Mã khách không sửa được sau khi tạo (phiếu khớp khách theo mã).
  - Chọn tên lỗi khi chụp: chỉ hiện lỗi đang dùng, có nút "+ Thêm lỗi mới" (thêm xong tự chọn luôn).
- **Trang chủ**: ô tìm (khách, số đơn, mã phiếu) + nút "Khách ▾" lọc theo khách (khách có phiếu gần đây lên đầu). Chưa làm chip Inline/Final/Loading (mới có Final).
- Đã thử trên trình duyệt giả lập iPhone: các tab, tìm, gợi ý trùng, trang khách, bảng sửa, AQL trong thông tin đơn, lọc khách. **Chưa thử** (không được ghi dữ liệu thử vào database thật): bấm Lưu/Thêm danh mục thật, lưu phiếu với AQL mới, tạo PDF mới. Cần anh thử trên điện thoại.
- Biết trước: đổi tên NCC thì phiếu nháp cũ còn giữ tên cũ trên máy, lần lưu sau sẽ tạo lại NCC tên cũ (hiếm, để sau).

## 10/12/2026 — anh thử trên iPhone, 4 điểm cần sửa (ĐỀ XUẤT, CHƯA CODE)
1. Bảng trượt dài (VD Thông tin đơn hàng khi tạo phiếu mới) bị thanh trạng thái iPhone che mất tiêu đề + nút Đóng → giới hạn chiều cao sheet chừa vùng an toàn trên (`.sheet` max-height theo 100dvh − safe-top), áp dụng mọi sheet.
2. Không thấy nút sửa mã hàng (đang là icon ✎ nhỏ góc trên) → thêm nút "Sửa" rõ trên thẻ mã hàng (giống nút Sửa ở thẻ phiếu).
3. Muốn xem lại PDF phải bấm Hoàn tất lại → màn hình phiếu đã xuất có thẻ "Báo cáo PDF": Mở / Chia sẻ (bản đã lưu, không dựng lại); phiếu sửa sau lần xuất thì báo "đã sửa sau khi xuất — Tạo lại"; trang chủ hiện dấu PDF ở phiếu đã có báo cáo. Cần lưu thời điểm xuất để so với lần sửa.
4. PDF trông không chuyên nghiệp → làm lại dạng biểu mẫu kẻ ô (mockup gửi anh 10/12): trang đầu bảng thông tin (ô nhãn nền xám), dòng tiêu chuẩn AQL, bảng tổng hợp, ô nhận xét + ký tên có khung; trang mã hàng: bảng thông tin + bảng lỗi kẻ ô; **bỏ bảng checkpoint riêng**, kết quả từng mục (PASS/FAIL + số đo) nằm trên thanh tiêu đề nhóm ảnh; mục Không áp dụng không ảnh thì không in.
   - Bổ sung (em đề xuất 10/12): bảng tổng hợp trang đầu thêm cột "Remarks" chỉ ghi lý do không đạt (mục kiểm FAIL, lỗi vượt AQL — VD "Shipping marks: FAIL · Major 6/5"); mã đạt hết để trống. Để khách chỉ đọc trang đầu vẫn biết vì sao FAIL.
- ĐÃ SỬA 10/12 (anh bảo "Sửa luôn"):
  1. Bảng trượt chừa vùng thanh trạng thái (`.scrim` padding-top = safe-top + 12px, `.sheet` max-height 100%) — áp dụng mọi bảng. Chưa thử trên iPhone thật.
  2. Nút "Sửa" trên thẻ mã hàng (bỏ icon ✎ góc trên).
  3. Thẻ "Báo cáo PDF" (`ReportCard.tsx`) ở màn hình phiếu (phiếu đã hoàn tất / đã có báo cáo) và màn Hoàn tất: Mở / Chia sẻ bản xuất gần nhất (giữ trên máy ở kv `report:<id>`), nhắc "đã sửa sau lần xuất" khi phiếu/ảnh mới hơn; máy khác thì "Mở báo cáo đã lưu" từ máy chủ. Trang chủ có nhãn PDF đỏ ở phiếu đã lưu báo cáo.
  4. PDF kẻ ô (`report.ts`, hàm `drawRow`): bảng thông tin, dòng AQL, ô Overall result tô màu, bảng tổng hợp có cột Remarks (lỗi vượt AQL + mục kiểm FAIL), khung nhận xét + ký tên; trang mã hàng: bảng thông tin, ô Cr/Ma/Mi tô đỏ khi vượt, bảng lỗi, mỗi mục kiểm là thanh tiêu đề (tên · số đo · PASS/FAIL) + lưới ảnh; bỏ bảng checkpoint riêng; mục không ảnh và không FAIL thì không in. Đã dựng thử trên máy từ phiếu HDM (không lưu lên máy chủ) — hiển thị đúng.
