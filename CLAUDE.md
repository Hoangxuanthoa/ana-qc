# ANA QC – App kiểm hàng QC cho Artex Nam An

Người dùng là anh Thỏa (Hoàng Xuân Thỏa), trưởng phòng R&D Artex Nam An, công ty xuất khẩu hàng mây, tre, cói, lục bình. Anh không xuất thân IT.
**Trao đổi bằng tiếng Việt, xưng "em", gọi "anh".** Anh muốn bàn trước khi làm việc lớn: đề xuất, chờ anh đồng ý rồi mới code.

## Mục tiêu
Thay hẳn app AppSheet cũ. **Không dùng lại dữ liệu cũ.**
1. Xuất báo cáo PDF kiểm hàng, dùng cho nội bộ và gửi khách nước ngoài. Có bản tiếng Anh tự dịch.
2. Dùng **dễ và nhanh nhất có thể**, nhất là khâu chụp ảnh. Điểm đau của AppSheet: mỗi ảnh là một cột riêng, phải mở camera và bấm đồng ý từng tấm.
3. Sau này nối với **ERP và TBĐH** (thông báo đơn hàng): chọn số đơn là tự điền mã hàng và số lượng.

Người dùng: QC dùng **iPhone**, gần như luôn có mạng. Hiện có 3 QC: Mr. Hong, Mr. Linh, Mr. Tuong.
Có 3 loại kiểm: Inline, **Final** (dùng nhiều nhất, làm trước), Loading.

## ĐÃ CHỐT 05/12/2026 — đọc trước, ưu tiên hơn các mục bên dưới
Anh nói: **"Nói chung mình cứ làm tương tự như ANA-RND"** (repo `Hoangxuanthoa/ANA-RND`, trước đây tên design-library; máy công ty ở `D:\CÁ NHÂN\CLAUDE\ANA-RND`). Gặp lựa chọn nào thì xem ANA-RND làm thế nào và làm theo; chỉ hỏi anh khi ANA-RND chưa có tiền lệ.
- **Không dùng RLS / hàm RPC Postgres.** Như ANA-RND: mọi dữ liệu đi qua API Next.js + Prisma, kiểm tra quyền trong `src/lib/auth.ts` (`getSessionUser`). Lưu cả phiếu một lần dùng `prisma.$transaction`.
- Prisma: model `QcXxx` + `@@map("qc_xxx")`, cột camelCase (giống ANA-RND), enum cũng có tiền tố `qc_`. Người dùng ở bảng `qc_users` (không phải `profiles`), id = `auth.users.id`, khớp theo email.
- Supabase: dự án riêng `ana-qc` (ref `pzjxpgwjhnwljeutkqwc`, Singapore). Vercel: `ana-qc.vercel.app`, vùng `sin1`.
- R2: **kho riêng tư mới `ana-qc`** (khác ANA-RND có chủ đích — ảnh/báo cáo gửi khách), đọc bằng link có thời hạn. Khoá R2 chỉ được quyền với kho này. Tài khoản Cloudflare còn chứa kho ERP thật `artex-nam-an-prod` — không đụng vào.
- Đăng nhập: email + mật khẩu (như ANA-RND). Tên miền: `*.vercel.app` trước.
- Dịch tiếng Anh: **chưa chốt** (em khuyên Claude API + bảng thuật ngữ). 05/12/2026 anh bảo tạm bỏ qua, làm ổn các phần khác rồi quyết sau.
- Tiến độ và việc dở dang: xem `PROGRESS.md`.

## Stack (đã chốt, giống các dự án khác của anh)
**GitHub + Vercel + Supabase + Cloudflare R2**
- Next.js (App Router, TypeScript), deploy lên Vercel. Repo: `Hoangxuanthoa/ana-qc`.
- Supabase: Postgres và Auth (không dùng RLS — xem mục ĐÃ CHỐT).
- Cloudflare R2: lưu ảnh và PDF. ERP của anh cũng lưu file trên R2.
  - Điện thoại upload thẳng lên R2 bằng presigned URL do API Next.js cấp, không đi qua server.
- Dự án tham khảo cùng stack: `Hoangxuanthoa/design-library` (Next.js, Prisma, Supabase). Xem cách anh đặt cấu trúc và cấu hình ở đó để làm cho thống nhất.

### Câu hỏi cần hỏi anh trước khi dựng
- Supabase: dự án riêng để phát triển; khi gộp sẽ dùng chung database ERP (xem mục Nối ERP).
- Dùng bucket R2 mới hay bucket có sẵn (prefix `qc/`)?
- Đăng nhập: email + mật khẩu hay mã OTP qua email?
  - Không dùng magic link: trên iPhone, PWA mở link sẽ bật Safari chứ không vào app.
- Tên miền: `*.vercel.app` hay tên miền công ty?
- Dịch tiếng Anh: dùng Claude API có bảng thuật ngữ (khuyên dùng, dịch đúng từ chuyên ngành mây tre) hay Google Translate?
  - Google từng dịch "đan lỏng" thành "loosely knitted" thay vì "loosely woven".

## Nối ERP (anh đã chốt 05/12/2026)
Cách bên ERP đã làm với Design Library: anh đưa source code trên GitHub, bên phụ trách ERP **gộp code vào ERP và dùng chung database**. App QC sẽ đi đúng đường đó, nên thiết kế từ đầu sao cho gộp được dễ:
- **Đi theo quy ước của Design Library** (`Hoangxuanthoa/design-library`, dùng Next.js và Prisma). Đọc repo đó trước, làm giống về ORM, cấu trúc thư mục, cách đặt tên. Bên ERP đã quen gộp kiểu đó.
- **Tách riêng phần của QC trong database:** các bảng có tiền tố `qc_`, hoặc nằm trong schema `qc` riêng. Mục đích là khi gộp vào database ERP thì không trùng tên bảng nào.
- **Danh mục:** anh chưa rõ ERP có sẵn API cho đơn hàng (TBĐH), mã hàng, khách hàng, NCC hay không, nhưng nghĩ là làm được. Vì vậy:
  - Trước mắt app QC tự giữ danh mục khách hàng, NCC, lỗi (QC gõ mới là tự thêm).
  - Mỗi bảng danh mục, cùng `qc_inspections` và `qc_inspection_items`, có sẵn cột `erp_ref` (mã bên ERP, tạm để trống).
  - Khi gộp, chỉ cần nối các cột này sang bảng ERP tương ứng.
- **Đăng nhập:** dùng chung tài khoản ERP được. Trước mắt dùng Supabase Auth và khớp người dùng theo email. Gom việc kiểm tra quyền vào một chỗ (`lib/auth.ts`) để khi gộp chỉ thay chỗ đó.
- **Phần ERP cần (theo lời anh: đơn giản trước mắt):** sau khi kiểm xong, trên web ERP **xem được báo cáo và tải file PDF**. Vì vậy làm sẵn:
  - Một trang danh sách phiếu đã hoàn tất, lọc theo khách hàng, số đơn, ngày.
  - Một trang xem một báo cáo: thông tin phiếu, kết quả AQL, lỗi, ảnh, và nút tải PDF tiếng Việt và tiếng Anh. File lấy từ R2 bằng link có thời hạn.
  - Hai trang này viết thành component độc lập, để bên ERP đặt vào menu của họ khi gộp.
- **Giải thích cho anh bằng lời thường, tránh thuật ngữ.** Anh không phải dân IT. Khi cần anh hỏi bên ERP điều gì, viết sẵn câu hỏi để anh chuyển nguyên văn.
- Trước khi đưa vào dùng chính thức: cân nhắc chuyển GitHub, Vercel, Supabase từ tài khoản cá nhân sang tài khoản công ty hoặc hạ tầng ERP.

## Bản mẫu đã chạy được: `prototype/`
Đây là PWA HTML/JS thuần, đã kiểm thử toàn luồng trên trình duyệt giả lập iPhone với camera giả. **Giữ nguyên trải nghiệm người dùng khi chuyển sang Next.js**, chỉ thay phần lưu trữ.
- `prototype/app.js`:
  - IndexedDB (`insp`, `photos`) để mất mạng vẫn chạy
  - các màn hình: chọn người kiểm, danh sách phiếu, phiếu kiểm, hoàn tất, cài đặt
  - **Cap**: màn hình chụp
  - **Sync**: hàng đợi đồng bộ
  - **AQL**
- `prototype/report.js`: tạo PDF song ngữ VI/EN bằng jsPDF **ngay trên máy**, từ ảnh có sẵn trong IndexedDB.
  - Font Be Vietnam Pro TTF nằm trong `prototype/fonts/`.
- `prototype/config.js`:
  - `GROUPS`: các nhóm ảnh và thứ tự chụp cho Final
  - thư viện 21 lỗi mẫu, có tên tiếng Anh và mức Cr/Ma/Mi
- Chạy thử bản mẫu: `cd prototype-test && node server.js`, mở http://localhost:8787 (máy chủ giả, key `K1`).
  - Kịch bản tự động: `python make_cam.py && python run.py` (Playwright, giả lập iPhone 390×844).

### Luồng chụp (cốt lõi, phải giữ)
- Camera `getUserMedia` mở liên tục ở nửa trên màn hình. Nửa dưới là các chip nhóm ảnh và dải ảnh nhỏ.
- **Bấm là chụp, ảnh vào nhóm đang chọn, không có bước xác nhận.** Ảnh được thu về cạnh dài 1600px, JPEG 0.82.
- Nhóm có `shots` báo tấm cần chụp ("Dài 1/4"), đủ tấm thì **tự chuyển sang nhóm sau**:
  - Kích thước carton: Dài, Rộng, Cao, Cân nặng
  - Marka: 4 mặt
  - Barcode: barcode và ảnh quét kiểm tra
  - Kích thước SP: Dài, Rộng, Cao
- Nhóm tự do (Tổng quan, Thùng mở, Xếp chồng, Nhãn, Độ ẩm, Khác): bấm "Tiếp ›" để sang nhóm sau.
- **Lỗi:** chụp ảnh trước, rồi chọn tên lỗi trong bảng (tìm không dấu, có xử lý chữ đ) và bấm +/− số lượng. Ảnh chụp tiếp gắn vào lỗi đang chọn, bấm "+ Lỗi mới" để sang lỗi khác.
- Chạm ảnh nhỏ để xem, xoá hoặc chụp lại. Có nút chọn ảnh có sẵn trong máy, và nút dùng camera iPhone khi `getUserMedia` không chạy.
- **AQL giữ đúng bảng của app cũ:**
  - Cỡ mẫu theo SL lô: ≤8→2, ≤15→3, ≤25→5, ≤50→8, ≤90→13, ≤150→20, ≤280→32, ≤500→50, ≤1200→80, ≤3200→125, ≤10000→200, ≤35000→315, còn lại 500.
  - Cr cho phép 0.
  - Ma cho phép (cỡ mẫu→số lỗi): 20→1, 32→2, 50→3, 80→5, 125→7, 200→10, 315→14, 500→21.
  - Mi cho phép (cỡ mẫu→số lỗi): 8→1, 13→1, 20→2, 32→3, 50→5, 80→7, 125→10, 200→14, 315→21, 500→21.
  - PASS khi không mức nào vượt.
  - Kết luận chung QC sửa tay được: Tự động / PASS / FAIL / Chờ duyệt.
- Khách hàng và NCC: QC chọn trong danh sách hoặc gõ mới, mục mới được tự thêm vào danh mục.

## Kiến trúc đề xuất (bàn với anh trước khi làm)
### Bảng dữ liệu Postgres (Supabase) – khi tạo thật thì thêm tiền tố `qc_` và cột `erp_ref` như mục Nối ERP
- `profiles`: `id` (= `auth.users`), `full_name`, `role` (`qc` | `manager` | `admin`)
- `customers`: `code` (unique), `name`, `sales`
- `suppliers`: `code`, `name`, `address`
- `defect_types`: `code`, `name_vi`, `name_en`, `severity` (`cr` | `ma` | `mi`), `group_name`, `active`
- `inspections`:
  - `id` (uuid do client sinh), `code` (dạng F261205-XXXX), `type` (`inline` | `final` | `loading`)
  - `customer_id`, `order_no`, `pi_no`, `inspection_date`, `inspector_ids` (uuid[]), `total_qty`, `packed_pct`
  - `result_auto`, `result_override`, `remarks_vi`, `remarks_en`
  - `status` (`draft` | `done`), **`tbdh_ref`** (để sẵn nối ERP), `created_by`, `created_at`, `updated_at`
- `inspection_items`:
  - `inspection_id`, `seq`, `item_no`, `description`, `lot_qty`, `supplier_id`, `carton_size`, `sample_cartons`, `note_vi`, `note_en`
  - các cột AQL tính sẵn: `sample_size`, `allow_cr`, `allow_ma`, `allow_mi`, `found_cr`, `found_ma`, `found_mi`, `result`
- `item_defects`: `item_id`, `defect_type_id`, `qty`, `note_vi`, `note_en`
- `photos`:
  - `id` (uuid do client sinh, để gửi lại không bị trùng), `inspection_id`, `item_id`, `defect_id` (null nếu không phải ảnh lỗi)
  - `group_key`, `slot`, `label`, `r2_key`, `width`, `height`, `bytes`, `taken_at`
- `reports`: `inspection_id`, `lang`, `r2_key`, `created_at`
- `glossary`: `vi`, `en`. Bảng thuật ngữ cho phần dịch.
- RLS:
  - QC đọc và ghi được phiếu của mình.
  - manager/admin đọc tất cả, sửa được danh mục.

### Luồng đồng bộ
- Giữ cách làm trước tiên lưu trên máy, như bản mẫu: IndexedDB, rồi hàng đợi Sync.
- Ảnh:
  1. Gọi `POST /api/upload-url` để lấy presigned PUT, kiểm tra quyền bằng phiên đăng nhập Supabase.
  2. PUT ảnh thẳng lên R2, key dạng `qc/<yyyy-MM>/<inspection_id>/<photo_id>.jpg`.
  3. Upsert dòng `photos`.
- Phiếu: upsert theo `id`, ghi đè toàn bộ items và defects của phiếu, nên dùng một hàm RPC Postgres trong transaction.
- PDF: tạo trên điện thoại bằng jsPDF như bản mẫu, rồi upload lên R2 và ghi vào bảng `reports`.
  - Sau này có thể tạo thêm PDF phía server để văn phòng xuất lại báo cáo.
- Dịch: `POST /api/translate`, có cache, dùng thêm bảng `glossary`.

### Cấu trúc gợi ý
- `app/(qc)/...`: các màn hình QC trên điện thoại, PWA có manifest và service worker.
- `components/capture/*`: chuyển từ `Cap` trong bản mẫu.
- `lib/aql.ts`, `lib/report.ts`, `lib/local-db.ts` (dùng thư viện `idb`), `lib/sync.ts`, `lib/r2.ts` (`@aws-sdk/client-s3` và presigner).
- Sau này thêm `app/(office)/...` cho văn phòng: tra cứu phiếu, thống kê lỗi theo NCC, khách hàng, mã hàng, xuất lại báo cáo.

## Lộ trình
1. Dựng Next.js, Supabase (schema, RLS, seed 21 lỗi mẫu từ `prototype/config.js`), R2 và Vercel. Đăng nhập cho QC.
2. Chuyển luồng kiểm Final từ bản mẫu sang (chụp, lỗi, AQL, PDF, đồng bộ). Thử trên iPhone thật.
3. Thêm kiểm Inline và Loading.
   - Loading ở app cũ có: số container, số seal, ảnh độ ẩm cont, kiểm tra cont, ảnh xếp hàng theo dòng 1–30, đóng cửa và niêm phong.
4. Trang xem và tải báo cáo cho văn phòng/ERP (làm sớm, có thể ngay sau bước 2), rồi thống kê lỗi.
5. Nối TBĐH và ERP qua `tbdh_ref`. Anh nói dữ liệu "Tổng hợp doanh thu" hiện chưa chuẩn để lấy, cần nguồn từ ERP.

## Việc cần dọn: bản Apps Script đã triển khai thử (`archive/apps-script/`)
Trước khi chốt stack, đã dựng thử trên tài khoản **henry@artexnaman.com**:
- Apps Script project "ANA QC Server", có Web app đang ở chế độ "Anyone", chặn bằng API key.
- Sheet "ANA QC DATA".
- Thư mục Drive "ANA QC".

Bản này **không dùng nữa**. Nhắc anh:
- vào Apps Script, **Deploy → Manage deployments → Archive** để tắt endpoint
- xoá Sheet và thư mục Drive nếu không cần
