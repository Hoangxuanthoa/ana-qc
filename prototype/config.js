/* Cấu hình app kiểm hàng – Artex Nam An
 * API_URL: link Web App của Apps Script (kết thúc bằng /exec). Có thể để trống và nhập trong phần Cài đặt của app.
 * Các nhóm ảnh (GROUPS) quyết định thứ tự chụp. "shots" = các tấm bắt buộc theo thứ tự; null = chụp tự do bao nhiêu tấm cũng được.
 */
window.QC_CONFIG = {
  API_URL: '',
  COMPANY: 'ARTEX NAM AN',
  PHOTO_MAX: 1600,      // cạnh dài tối đa của ảnh lưu (px)
  PHOTO_QUALITY: 0.82,
  PDF_PHOTO_MAX: 1100,  // cạnh dài ảnh khi đưa vào PDF
  PDF_PHOTO_QUALITY: 0.72,

  GROUPS: {
    Final: [
      { k: 'overview',    vi: 'Tổng quan',        en: 'Overview',             shots: null, min: 1 },
      { k: 'carton_dim',  vi: 'Kích thước carton', en: 'Carton measurement',  shots: [['Dài','Length'],['Rộng','Width'],['Cao','Height'],['Cân nặng','Weight']] },
      { k: 'carton_open', vi: 'Thùng mở',          en: 'Opened carton',        shots: null, min: 1 },
      { k: 'stack',       vi: 'Xếp chồng',         en: 'Stacking',             shots: null },
      { k: 'marka',       vi: 'Marka',             en: 'Shipping marks',       shots: [['Mặt 1','Side 1'],['Mặt 2','Side 2'],['Mặt 3','Side 3'],['Mặt 4','Side 4']] },
      { k: 'barcode',     vi: 'Barcode',           en: 'Barcode',              shots: [['Barcode','Barcode'],['Quét kiểm tra','Scan check']] },
      { k: 'product_dim', vi: 'Kích thước SP',     en: 'Product measurement',  shots: [['Dài','Length'],['Rộng','Width'],['Cao','Height']] },
      { k: 'label',       vi: 'Nhãn',              en: 'Labels',               shots: null },
      { k: 'moisture',    vi: 'Độ ẩm',             en: 'Moisture',             shots: null, min: 1 },
      { k: 'other',       vi: 'Khác',              en: 'Others',               shots: null }
    ]
  },

  /* Danh mục mặc định – chỉ dùng khi chưa kết nối máy chủ */
  DEMO: {
    customers: [],
    suppliers: [],
    defects: [
      { code: 'L01', name: 'Mốc', en: 'Mold', cls: 'Cr', group: 'Vật liệu' },
      { code: 'L02', name: 'Mọt, lỗ côn trùng', en: 'Insect / borer holes', cls: 'Cr', group: 'Vật liệu' },
      { code: 'L03', name: 'Vật sắc nhọn, ghim/đinh lòi', en: 'Sharp point / exposed staple or nail', cls: 'Cr', group: 'An toàn' },
      { code: 'L04', name: 'Độ ẩm vượt mức', en: 'Moisture over limit', cls: 'Ma', group: 'Vật liệu' },
      { code: 'L05', name: 'Sai kích thước ngoài dung sai', en: 'Dimension out of tolerance', cls: 'Ma', group: 'Kích thước' },
      { code: 'L06', name: 'Méo, cong vênh', en: 'Deformed / warped', cls: 'Ma', group: 'Kết cấu' },
      { code: 'L07', name: 'Gãy nan, nứt khung', en: 'Broken cane / cracked frame', cls: 'Ma', group: 'Kết cấu' },
      { code: 'L08', name: 'Mối nối lỏng, không chắc', en: 'Loose joint', cls: 'Ma', group: 'Kết cấu' },
      { code: 'L09', name: 'Đan lỏng, hở nan', en: 'Loose weaving / gaps', cls: 'Ma', group: 'Đan' },
      { code: 'L10', name: 'Đan sai mẫu', en: 'Weaving pattern differs from sample', cls: 'Ma', group: 'Đan' },
      { code: 'L11', name: 'Lệch màu so với mẫu', en: 'Color differs from approved sample', cls: 'Ma', group: 'Màu' },
      { code: 'L12', name: 'Loang màu nhẹ', en: 'Slight color unevenness', cls: 'Mi', group: 'Màu' },
      { code: 'L13', name: 'Xơ, sợi thừa', en: 'Loose fibers / hairs', cls: 'Mi', group: 'Hoàn thiện' },
      { code: 'L14', name: 'Bẩn, vết keo', en: 'Dirt / glue marks', cls: 'Mi', group: 'Hoàn thiện' },
      { code: 'L15', name: 'Vết xước nhẹ', en: 'Minor scratches', cls: 'Mi', group: 'Hoàn thiện' },
      { code: 'L16', name: 'Đầu nan chưa giấu', en: 'Visible cane ends', cls: 'Mi', group: 'Hoàn thiện' },
      { code: 'L17', name: 'Sai nhãn, sai barcode', en: 'Wrong label / barcode', cls: 'Ma', group: 'Đóng gói' },
      { code: 'L18', name: 'Thiếu nhãn, thiếu phụ kiện', en: 'Missing label / accessory', cls: 'Ma', group: 'Đóng gói' },
      { code: 'L19', name: 'Sai marka thùng', en: 'Wrong shipping marks', cls: 'Ma', group: 'Đóng gói' },
      { code: 'L20', name: 'Thùng carton móp, rách', en: 'Damaged carton', cls: 'Mi', group: 'Đóng gói' },
      { code: 'L21', name: 'Đóng gói sai quy cách', en: 'Packing not as specification', cls: 'Ma', group: 'Đóng gói' }
    ],
    users: [{ email: '', name: 'Mr. Hong' }, { email: '', name: 'Mr. Linh' }, { email: '', name: 'Mr. Tuong' }]
  }
};
