// ===== FILE GỘP TỰ ĐỘNG từ thư mục apps-script/ – đừng sửa tay, hãy chạy lại tools/gop-file.sh =====


// ################ Utils.gs ################
/**
 * Utils.gs – hằng số, đọc/ghi Sheet, hàm tiện ích dùng chung.
 */

var TZ = 'Asia/Ho_Chi_Minh';
var DEFAULT_WEB_URL = 'https://vantaidulichthuytien-cpu.github.io/cham-cong-xe/';

// Chỉ TESTS.gs được phép đổi 2 biến này.
var SHEET_PREFIX = '';     // vd 'TEST_' → dùng các tab TEST_NhanVien...
var NOW_OVERRIDE = null;   // thời điểm giả lập khi test

var HEADERS = {
  NhanVien: ['MaNV', 'HoTen', 'SoDienThoai', 'CongTy', 'BoPhan', 'DeviceID', 'NgayDangKy',
             'ChoPhepDangKyLai', 'DiemDon', 'BanKinhDiemDon', 'TrangThai'],
  Xe: ['MaXe', 'BienSo', 'MaBiMat', 'PhienBanMa'],
  LichChuyen: ['MaXe', 'Tuyen', 'Ca', 'GioBatDau', 'GioKetThuc', 'CacNgay'],
  ChamCong: ['ThoiGian', 'Ngay', 'MaXe', 'BienSo', 'Ca', 'MaNV', 'HoTen', 'CongTy', 'Lat', 'Lng',
             'DoChinhXac', 'TocDo', 'SoHangXom', 'TrangThai', 'LyDo', 'AnhSelfie', 'AdminDuyet',
             'LinkMaps', 'TuoiViTri', 'CanSelfie', 'TinhCong'],
  CauHinh: ['Khoa', 'GiaTri', 'MoTa'],
  NhatKy: ['ThoiGian', 'HanhDong', 'ChiTiet']
};


/**
 * Tiêu đề hiển thị (tiếng Việt có dấu) cho dòng 1 mỗi tab. Code đọc cột theo VỊ TRÍ,
 * nên đổi chữ ở đây không ảnh hưởng hoạt động. Đừng đổi thứ tự cột.
 */
var HEADERS_VI = {
  NhanVien: ['Mã NV', 'Họ tên', 'Số điện thoại', 'Công ty', 'Bộ phận', 'Mã máy (tự điền)', 'Ngày đăng ký',
             'Cho phép đăng ký lại', 'Điểm đón (vĩ độ,kinh độ)', 'Bán kính điểm đón (m)', 'Trạng thái'],
  Xe: ['Mã xe', 'Biển số', 'Mã bí mật (QR)', 'Phiên bản mã'],
  LichChuyen: ['Mã xe', 'Tuyến', 'Ca', 'Giờ bắt đầu', 'Giờ kết thúc', 'Các ngày chạy'],
  ChamCong: ['Thời gian quét', 'Ngày', 'Mã xe', 'Biển số', 'Ca', 'Mã NV', 'Họ tên', 'Công ty', 'Vĩ độ', 'Kinh độ',
             'Sai số GPS (m)', 'Tốc độ', 'Số người ngồi gần', 'Trạng thái', 'Lý do', 'Ảnh selfie', 'Admin duyệt',
             'Xem trên bản đồ', 'Tuổi vị trí (giây)', 'Yêu cầu selfie', 'Tính công (1 = có)'],
  CauHinh: ['Tên cài đặt', 'Giá trị', 'Giải thích'],
  NhatKy: ['Thời gian', 'Hành động', 'Chi tiết']
};
var NGHIVAN_EXTRA_VI = 'Dòng trong tab ChamCong';

var DEFAULT_CONFIG = {
  BanKinhHangXom: 300,
  SoPhutHangXom: 3,
  SoHangXomToiThieu: 2,
  DoChinhXacToiDa: 200,
  TiLeSelfie: 20,
  ViTriCuToiDa: 120,
  BanKinhDiemDonMacDinh: 1000,
  SoPhutDungSai: 10,
  UrlTrangWeb: DEFAULT_WEB_URL
};

var CONFIG_DESC = {
  BanKinhHangXom: 'Mét. Hai người được coi là "ngồi gần nhau" nếu cách nhau không quá số này',
  SoPhutHangXom: 'Phút. Quét trong khoảng ± số phút này thì mới tính là cùng lúc',
  SoHangXomToiThieu: 'Số người quét gần tối thiểu để lượt được tính OK (nếu xe ít người, hạ xuống 1)',
  DoChinhXacToiDa: 'Mét. GPS sai số lớn hơn số này → NGHI VAN',
  TiLeSelfie: 'Phần trăm lượt bị yêu cầu chụp ảnh ngẫu nhiên (0-100)',
  ViTriCuToiDa: 'Giây. Vị trí GPS cũ hơn số này → NGHI VAN',
  BanKinhDiemDonMacDinh: 'Mét. Ca sáng cách điểm đón xa hơn số này → NGHI VAN',
  SoPhutDungSai: 'Phút. Cho phép quét sớm hơn giờ bắt đầu / muộn hơn giờ kết thúc',
  UrlTrangWeb: 'Địa chỉ trang web chấm công (GitHub Pages), có dấu / ở cuối'
};

// ---------- Thời gian ----------

function getNow() {
  return NOW_OVERRIDE ? new Date(NOW_OVERRIDE) : new Date();
}

function fmt(date, pattern) {
  return Utilities.formatDate(date, TZ, pattern);
}

/** Chuyển giá trị ô (Date hoặc text) thành chuỗi yyyy-MM-dd. */
function toDayString(v) {
  if (v instanceof Date) return fmt(v, 'yyyy-MM-dd');
  return String(v == null ? '' : v).trim();
}

/** 'HH:mm' (hoặc Date) → số phút từ 0h. Trả về NaN nếu sai. */
function parseHHmm(v) {
  if (v instanceof Date) v = fmt(v, 'HH:mm');
  var m = String(v == null ? '' : v).trim().match(/^(\d{1,2})[:h.](\d{2})/);
  if (!m) return NaN;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

var DAY_ORDER = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
var DAY_TO_JS = { T2: 1, T3: 2, T4: 3, T5: 4, T6: 5, T7: 6, CN: 0 };

/** 'T2-T7' / 'T2,T4,T6' / 'T2-T6,CN' → mảng thứ theo JS (0=CN..6=T7). */
function parseDays(text) {
  var out = [];
  String(text == null ? '' : text).toUpperCase().replace(/\s+/g, '').split(/[,;]/).forEach(function (part) {
    if (!part) return;
    var ends = part.split('-');
    if (ends.length === 2) {
      var a = DAY_ORDER.indexOf(ends[0]), b = DAY_ORDER.indexOf(ends[1]);
      if (a < 0 || b < 0) return;
      for (var i = a; ; i = (i + 1) % 7) {
        out.push(DAY_TO_JS[DAY_ORDER[i]]);
        if (i === b) break;
      }
    } else if (DAY_ORDER.indexOf(part) >= 0) {
      out.push(DAY_TO_JS[part]);
    }
  });
  return out;
}

/** Thứ (0=CN..6=T7) của một chuỗi yyyy-MM-dd. */
function weekdayOf(dayString) {
  var p = dayString.split('-');
  return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10)).getDay();
}

// ---------- Chuỗi / số ----------

function normalizePhone(v) {
  var s = String(v == null ? '' : v).replace(/[\s.\-()]/g, '');
  if (!s) return '';
  var plus = s.charAt(0) === '+';
  s = s.replace(/\D/g, '');
  if (!s) return '';
  if (s.indexOf('0084') === 0) s = '0' + s.substring(4);
  else if (s.indexOf('84') === 0 && (plus || s.length >= 11)) s = '0' + s.substring(2);
  else if (s.charAt(0) !== '0' && s.length === 9) s = '0' + s; // Sheet lỡ cắt mất số 0 đầu
  return s;
}

function normId(v) {
  return String(v == null ? '' : v).trim().toUpperCase();
}

function toNum(v, fallback) {
  var n = Number(v);
  return (v === '' || v == null || isNaN(n)) ? fallback : n;
}

function toBool(v) {
  return v === true || String(v).toUpperCase() === 'TRUE';
}

function median(arr) {
  var a = arr.slice().sort(function (x, y) { return x - y; });
  var n = a.length;
  if (!n) return NaN;
  return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
}

/** Khoảng cách (mét) giữa 2 toạ độ. */
function haversine(lat1, lng1, lat2, lng2) {
  var R = 6371000, rad = Math.PI / 180;
  var dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistance(m) {
  return m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m) + ' m';
}

// ---------- Chữ ký QR ----------

function bytesToHex(bytes) {
  return bytes.map(function (b) {
    var h = (b < 0 ? b + 256 : b).toString(16);
    return h.length === 1 ? '0' + h : h;
  }).join('');
}

/** 16 ký tự đầu của HMAC_SHA256(MaXe + "." + PhienBanMa, MaBiMat). */
function makeSignature(maXe, phienBan, maBiMat) {
  var sig = Utilities.computeHmacSha256Signature(String(maXe) + '.' + String(phienBan), String(maBiMat));
  return bytesToHex(sig).substring(0, 16);
}

// ---------- Sheet ----------

function getSS() {
  var ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { ss = null; }
  if (ss) return ss;
  // Web App không có "Sheet đang mở" → mở theo ID đã lưu lúc cài đặt
  var id = PropertiesService.getScriptProperties().getProperty('SS_ID');
  if (!id) throw new Error('Chưa cài đặt. Hãy chạy menu "Cài đặt lần đầu" trong Google Sheet.');
  return SpreadsheetApp.openById(id);
}

function getSheet(name) {
  var sh = getSS().getSheetByName(SHEET_PREFIX + name);
  if (!sh) throw new Error('Không thấy tab "' + SHEET_PREFIX + name + '". Hãy chạy menu "Cài đặt lần đầu".');
  return sh;
}

function colIndex(sheetName, header) {
  var i = HEADERS[sheetName].indexOf(header);
  if (i < 0) throw new Error('Cột không tồn tại: ' + sheetName + '.' + header);
  return i + 1;
}

/**
 * Đọc bảng thành mảng object. lastN: chỉ đọc N dòng cuối (để nhanh).
 * Mỗi object có _row = số dòng thật trong Sheet.
 */
function readTable(name, lastN) {
  var sh = getSheet(name);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var first = lastN ? Math.max(2, last - lastN + 1) : 2;
  var heads = HEADERS[name];
  var vals = sh.getRange(first, 1, last - first + 1, heads.length).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).trim() === '') continue; // bỏ dòng trống (vd ô tick FALSE ở dòng không có dữ liệu)
    var o = { _row: first + i };
    for (var j = 0; j < heads.length; j++) o[heads[j]] = vals[i][j];
    out.push(o);
  }
  return out;
}

function setCell(sheetName, row, header, value) {
  getSheet(sheetName).getRange(row, colIndex(sheetName, header)).setValue(value);
}

var _cfgCache = null;
function readConfig(forceReload) {
  if (_cfgCache && !forceReload) return _cfgCache;
  var cfg = {};
  Object.keys(DEFAULT_CONFIG).forEach(function (k) { cfg[k] = DEFAULT_CONFIG[k]; });
  readTable('CauHinh').forEach(function (r) {
    var k = String(r.Khoa).trim();
    if (!k || !(k in DEFAULT_CONFIG)) return;
    cfg[k] = (k === 'UrlTrangWeb') ? String(r.GiaTri).trim() || DEFAULT_CONFIG[k] : toNum(r.GiaTri, DEFAULT_CONFIG[k]);
  });
  _cfgCache = cfg;
  return cfg;
}

function resetConfigCache() { _cfgCache = null; }

function logNhatKy(action, detail) {
  try {
    getSheet('NhatKy').appendRow([getNow(), action, String(detail).substring(0, 1000)]);
  } catch (e) { /* ghi nhật ký lỗi thì bỏ qua */ }
}

function withLock(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function fail(code, message) {
  return { ok: false, code: code, message: message };
}


// ################ Setup.gs ################
/**
 * Setup.gs – tạo các tab, định dạng, dữ liệu mẫu.
 * Chạy lại nhiều lần vẫn an toàn: không xoá dữ liệu có sẵn.
 */

function setupSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty('SS_ID', ss.getId());

  // Công thức tab NghiVan/BaoCaoThang viết theo cú pháp Mỹ; vùng Việt Nam (dấu phẩy thập phân)
  // làm hỏng {a, b} và đối số → #ERROR "Lỗi phân tích cú pháp". Đặt vùng en_US để công thức chạy.
  ss.setSpreadsheetLocale('en_US');

  createCoreSheets(ss, '');
  formatSheets(ss);
  seedSampleData(ss);
  setupBaoCaoSheets(ss);

  // Xoá tab trống mặc định ("Sheet1" / "Trang tính1"...): tab nào không thuộc hệ thống và hoàn toàn trống
  var mine = Object.keys(HEADERS).concat(['NghiVan', 'BaoCaoThang']);
  ss.getSheets().forEach(function (s) {
    if (mine.indexOf(s.getName()) >= 0 || ss.getSheets().length <= 1) return;
    if (s.getLastRow() === 0 && s.getLastColumn() === 0) ss.deleteSheet(s);
  });

  logNhatKy('CAI_DAT', 'Chạy setupSheet');
  try { SpreadsheetApp.getUi().alert('Đã cài đặt xong.\n\nCác tab đã được tạo kèm dữ liệu mẫu (2 xe, 10 nhân viên). ' +
    'Hãy thay bằng dữ liệu thật của bạn.'); } catch (e) {}
}

/** Tạo các tab dữ liệu lõi (có tiền tố khi chạy test). */
function createCoreSheets(ss, prefix) {
  Object.keys(HEADERS).forEach(function (name) {
    var sh = ss.getSheetByName(prefix + name) || ss.insertSheet(prefix + name);
    var h = HEADERS_VI[name];
    sh.getRange(1, 1, 1, h.length).setValues([h]);
    // Các cột này luôn là CHỮ, để Google không tự đổi "05:30" thành giờ, "0912..." thành số
    (TEXT_COLUMNS[name] || []).forEach(function (c) {
      sh.getRange(1, c, sh.getMaxRows(), 1).setNumberFormat('@');
    });
  });
}

var TEXT_COLUMNS = { NhanVien: [1, 3, 9], LichChuyen: [4, 5, 6], ChamCong: [2] };

function formatSheets(ss) {
  var cfg = {
    NhanVien: [140, 160, 130, 150, 120, 260, 150, 130, 160, 130, 110],
    Xe: [90, 120, 280, 110],
    LichChuyen: [90, 220, 90, 100, 100, 110],
    ChamCong: [150, 100, 80, 100, 80, 90, 160, 150, 100, 100, 90, 70, 90, 120, 360, 260, 110, 260, 90, 90, 80],
    CauHinh: [220, 140, 560],
    NhatKy: [160, 160, 700]
  };
  Object.keys(HEADERS).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    var h = HEADERS[name];
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, h.length).setFontWeight('bold').setBackground('#1f4e79').setFontColor('#ffffff');
    cfg[name].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
    if (!sh.getFilter()) sh.getRange(1, 1, Math.max(sh.getMaxRows(), 2), h.length).createFilter();
  });

  var rule;
  ensureRows(ss.getSheetByName('NhanVien'), 2000);
  ensureRows(ss.getSheetByName('LichChuyen'), 1000);
  ensureRows(ss.getSheetByName('ChamCong'), 20001);

  // NhanVien
  var nv = ss.getSheetByName('NhanVien');
  [1, 3, 9].forEach(function (c) { nv.getRange(2, c, 1998, 1).setNumberFormat('@'); }); // MaNV, SĐT, DiemDon là text
  nv.getRange(2, 8, 1998, 1).insertCheckboxes();
  rule = SpreadsheetApp.newDataValidation().requireValueInList(['Đang đi', 'Nghỉ'], true).setAllowInvalid(false).build();
  nv.getRange(2, 11, 1998, 1).setDataValidation(rule);

  // LichChuyen: giờ và ngày nhập dạng chữ để Google khỏi tự đổi kiểu
  var lc = ss.getSheetByName('LichChuyen');
  [4, 5, 6].forEach(function (c) { lc.getRange(2, c, 998, 1).setNumberFormat('@'); });
  rule = SpreadsheetApp.newDataValidation().requireValueInList(['Sáng', 'Chiều'], true).setAllowInvalid(false).build();
  lc.getRange(2, 3, 998, 1).setDataValidation(rule);

  // ChamCong
  var cc = ss.getSheetByName('ChamCong');
  cc.getRange(2, 1, 20000, 1).setNumberFormat('dd/mm/yyyy hh:mm:ss');
  cc.getRange(2, 2, 20000, 1).setNumberFormat('@'); // Ngay là text yyyy-MM-dd
  rule = SpreadsheetApp.newDataValidation().requireValueInList(['Chấp nhận', 'Từ chối'], true).setAllowInvalid(false).build();
  cc.getRange(2, 17, 20000, 1).setDataValidation(rule);
  var all = cc.getRange(2, 1, 20000, HEADERS.ChamCong.length);
  var colors = { 'OK': '#d9f2dc', 'CHO KIEM TRA': '#e6e6e6', 'NGHI VAN': '#fff2b3', 'TU CHOI': '#f6c6c6' };
  var rules = Object.keys(colors).map(function (k) {
    return SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$N2="' + k + '"').setBackground(colors[k]).setRanges([all]).build();
  });
  cc.setConditionalFormatRules(rules);

  // CauHinh
  var ch = ss.getSheetByName('CauHinh');
  if (isTableEmpty(ch)) {
    var rows = Object.keys(DEFAULT_CONFIG).map(function (k) { return [k, DEFAULT_CONFIG[k], CONFIG_DESC[k]]; });
    ch.getRange(2, 1, rows.length, 3).setValues(rows);
  }
}

function ensureRows(sh, n) {
  var have = sh.getMaxRows();
  if (have < n) sh.insertRowsAfter(have, n - have);
}

/** Tab chưa có dòng dữ liệu nào? (xét cột A, vì ô tick/định dạng làm getLastRow sai) */
function isTableEmpty(sh) {
  var n = Math.min(sh.getMaxRows() - 1, 2000);
  if (n < 1) return true;
  return sh.getRange(2, 1, n, 1).getValues().every(function (r) { return String(r[0]).trim() === ''; });
}

function seedSampleData(ss) {
  var xe = ss.getSheetByName('Xe');
  if (isTableEmpty(xe)) {
    xe.getRange(2, 1, 2, 4).setValues([
      ['XE01', '51B-123.45', Utilities.getUuid().replace(/-/g, ''), 1],
      ['XE02', '60A-678.90', Utilities.getUuid().replace(/-/g, ''), 1]
    ]);
  }
  var lc = ss.getSheetByName('LichChuyen');
  if (isTableEmpty(lc)) {
    lc.getRange(2, 1, 4, 6).setValues([
      ['XE01', 'Biên Hòa – KCN Amata', 'Sáng', '05:30', '07:30', 'T2-T7'],
      ['XE01', 'KCN Amata – Biên Hòa', 'Chiều', '16:30', '18:30', 'T2-T7'],
      ['XE02', 'Long Thành – KCN Long Đức', 'Sáng', '05:00', '07:00', 'T2-T7'],
      ['XE02', 'KCN Long Đức – Long Thành', 'Chiều', '16:00', '18:00', 'T2-T7']
    ]);
  }
  var nv = ss.getSheetByName('NhanVien');
  if (isTableEmpty(nv)) {
    var names = ['Nguyễn Văn An', 'Trần Thị Bình', 'Lê Văn Cường', 'Phạm Thị Dung', 'Hoàng Văn Em',
                 'Võ Thị Phượng', 'Đặng Văn Giang', 'Bùi Thị Hoa', 'Đỗ Văn Inh', 'Ngô Thị Kim'];
    var rows = names.map(function (n, i) {
      var id = 'NV' + ('00' + (i + 1)).slice(-3);
      return [id, n, '09000000' + ('0' + (i + 1)).slice(-2), i < 5 ? 'Công ty ABC' : 'Công ty XYZ',
              i % 2 ? 'Đóng gói' : 'Sản xuất', '', '', false, '', '', 'Đang đi'];
    });
    nv.getRange(2, 1, rows.length, 11).setValues(rows);
  }
}

/** Tạo tab NghiVan và BaoCaoThang (toàn bộ bằng công thức, tự cập nhật). */
function setupBaoCaoSheets(ss) {
  var cc = ss.getSheetByName('ChamCong');

  // ----- NghiVan -----
  var nvn = ss.getSheetByName('NghiVan') || ss.insertSheet('NghiVan');
  var heads = HEADERS_VI.ChamCong.concat([NGHIVAN_EXTRA_VI]);
  nvn.getRange(1, 1, 1, heads.length).setValues([heads])
    .setFontWeight('bold').setBackground('#7f6000').setFontColor('#ffffff');
  nvn.setFrozenRows(1);
  nvn.getRange('A2').setFormula(
    '=IFERROR(FILTER({ChamCong!A2:U, ROW(ChamCong!A2:A)},' +
    '((ChamCong!N2:N="NGHI VAN")+(ChamCong!N2:N="CHO KIEM TRA"))*(ChamCong!Q2:Q="")),"")');
  ensureRows(nvn, 2001);
  nvn.getRange(2, 1, 2000, 1).setNumberFormat('dd/mm/yyyy hh:mm:ss');
  nvn.getRange(2, 2, 2000, 1).setNumberFormat('@');
  [150, 100, 80, 100, 80, 90, 160, 150, 100, 100, 90, 70, 90, 120, 360, 260, 110, 260, 90, 90, 80, 120]
    .forEach(function (w, i) { nvn.setColumnWidth(i + 1, w); });
  nvn.getRange('W1').setValue('Cách duyệt: mở tab ChamCong, tìm đúng dòng (cột DongTrongChamCong), ' +
    'chọn "Chấp nhận" hoặc "Từ chối" ở cột AdminDuyet. Dòng sẽ tự biến mất khỏi tab này.').setWrap(false);

  // ----- BaoCaoThang -----
  var bc = ss.getSheetByName('BaoCaoThang') || ss.insertSheet('BaoCaoThang');
  bc.getRange('A1').setValue('Chọn tháng (yyyy-MM):').setFontWeight('bold');
  var b1 = bc.getRange('B1');
  if (b1.getValue() === '') { b1.setNumberFormat('@'); b1.setValue(fmt(new Date(), 'yyyy-MM')); }
  var months = [];
  var d = new Date();
  for (var i = 0; i < 24; i++) {
    months.push(fmt(new Date(d.getFullYear(), d.getMonth() - i, 1), 'yyyy-MM'));
  }
  b1.setNumberFormat('@').setBackground('#fff2cc').setFontWeight('bold')
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(months, true).setAllowInvalid(false).build());

  var where = 'where B starts with \'"&$B$1&"\' and F is not null';
  bc.getRange('A3').setValue('1) Số lượt đi hợp lệ theo nhân viên').setFontWeight('bold');
  bc.getRange('A4').setFormula('=IFERROR(QUERY(ChamCong!A:U,"select F, G, H, sum(U) ' + where +
    ' group by F, G, H order by F label F \'Mã NV\', G \'Họ tên\', H \'Công ty\', sum(U) \'Số lượt\'",1),"Chưa có dữ liệu")');

  bc.getRange('G3').setValue('2) Số người hợp lệ theo xe / ngày / ca').setFontWeight('bold');
  bc.getRange('G4').setFormula('=IFERROR(QUERY(ChamCong!A:U,"select C, B, E, sum(U) ' + where +
    ' group by C, B, E order by B, C, E label C \'Xe\', B \'Ngày\', E \'Ca\', sum(U) \'Số người\'",1),"Chưa có dữ liệu")');

  bc.getRange('M3').setValue('3) Tổng lượt theo công ty khách (đối chiếu tiền thuê xe)').setFontWeight('bold');
  bc.getRange('M4').setFormula('=IFERROR(QUERY(ChamCong!A:U,"select H, sum(U) ' + where +
    ' group by H order by H label H \'Công ty\', sum(U) \'Tổng lượt\'",1),"Chưa có dữ liệu")');

  // QUERY trả cột Ngày dạng ngày thật → cần định dạng, nếu không sẽ hiện số (vd 46361)
  bc.getRange('H5:H2000').setNumberFormat('dd/mm/yyyy');

  [120, 180, 150, 90, 30, 30, 90, 110, 80, 90, 30, 30, 200, 110].forEach(function (w, i) { bc.setColumnWidth(i + 1, w); });
  bc.getRange(1, 1, 1, 2).setVerticalAlignment('middle');
}


/**
 * Sửa nhanh định dạng cho Sheet ĐÃ có dữ liệu (không xoá gì): múi giờ Việt Nam,
 * ngày giờ dạng dd/mm/yyyy. Cột "Ngay" trong ChamCong giữ nguyên yyyy-MM-dd vì là khoá để báo cáo lọc theo tháng.
 */
function suaDinhDangVietNam() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetLocale('en_US');          // để công thức chạy (xem setupSheet)
  ss.setSpreadsheetTimeZone(TZ);             // giờ Việt Nam
  var cc = ss.getSheetByName('ChamCong');
  var nvn = ss.getSheetByName('NghiVan');
  var bc = ss.getSheetByName('BaoCaoThang');
  if (cc) cc.getRange(2, 1, Math.max(cc.getMaxRows() - 1, 1), 1).setNumberFormat('dd/mm/yyyy hh:mm:ss');
  if (nvn) nvn.getRange(2, 1, Math.max(nvn.getMaxRows() - 1, 1), 1).setNumberFormat('dd/mm/yyyy hh:mm:ss');
  if (bc) bc.getRange('H5:H2000').setNumberFormat('dd/mm/yyyy');
  // Tiêu đề cột tiếng Việt có dấu (không ảnh hưởng hoạt động vì code đọc theo vị trí cột)
  Object.keys(HEADERS_VI).forEach(function (t) {
    var sh = ss.getSheetByName(t);
    if (sh) sh.getRange(1, 1, 1, HEADERS_VI[t].length).setValues([HEADERS_VI[t]]);
  });
  if (nvn) nvn.getRange(1, 1, 1, HEADERS_VI.ChamCong.length + 1).setValues([HEADERS_VI.ChamCong.concat([NGHIVAN_EXTRA_VI])]);
  try { SpreadsheetApp.getUi().alert('Đã đặt múi giờ ' + TZ + ', định dạng ngày giờ dd/mm/yyyy và tiêu đề cột tiếng Việt.'); } catch (e) {}
}


// ################ Menu.gs ################
/**
 * Menu.gs – menu "🚌 Chấm công xe" và các thao tác của admin.
 */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('🚌 Chấm công xe')
    .addItem('Cài đặt lần đầu', 'setupSheet')
    .addItem('Sửa định dạng ngày giờ VN', 'suaDinhDangVietNam')
    .addSeparator()
    .addItem('Tạo QR in decal', 'taoQrDecal')
    .addItem('Đổi mã xe', 'doiMaXe')
    .addSeparator()
    .addItem('Đặt mật khẩu admin (xem web)', 'datMatKhauAdmin')
    .addItem('Kiểm tra hệ thống', 'hienKiemTraHeThong')
    .addItem('Kiểm tra lại hôm nay', 'kiemTraLaiHomNay')
    .addItem('Xuất báo cáo tháng', 'xuatBaoCaoThang')
    .addItem('Bật trigger tự động', 'batTriggerTuDong')
    .addToUi();
}

/**
 * Chạy tự động khi admin sửa ô trong tab ChamCong:
 * đổi AdminDuyet → cập nhật TrangThai / TinhCong ngay.
 */
function onEdit(e) {
  try {
    if (!e || !e.range) return;
    var sh = e.range.getSheet();
    if (sh.getName() !== 'ChamCong') return;
    if (e.range.getColumn() > colIndex('ChamCong', 'AdminDuyet') ||
        e.range.getLastColumn() < colIndex('ChamCong', 'AdminDuyet')) return;
    var r1 = e.range.getRow(), r2 = e.range.getLastRow();
    if (r2 < 2) return;
    var trips = {};
    var vals = sh.getRange(Math.max(2, r1), 1, r2 - Math.max(2, r1) + 1, HEADERS.ChamCong.length).getValues();
    vals.forEach(function (v) {
      var maXe = v[2], ngay = toDayString(v[1]), ca = v[4];
      if (maXe && ngay && ca) trips[maXe + '|' + ngay + '|' + ca] = [maXe, ngay, ca];
    });
    withLock(function () {
      Object.keys(trips).forEach(function (k) { reevaluateTrip(trips[k][0], trips[k][1], trips[k][2]); });
    });
  } catch (err) {
    logNhatKy('LOI_ONEDIT', String(err));
  }
}

function taoQrDecal() {
  var ui = SpreadsheetApp.getUi();
  var cfg = readConfig(true);
  var base = cfg.UrlTrangWeb;
  if (!/^https:\/\//.test(base)) {
    ui.alert('Chưa có địa chỉ trang web', 'Hãy điền địa chỉ GitHub Pages (bắt đầu bằng https://) vào tab CauHinh, dòng UrlTrangWeb.', ui.ButtonSet.OK);
    return;
  }
  if (base.charAt(base.length - 1) !== '/') base += '/';
  var xes = readTable('Xe').filter(function (x) { return String(x.MaXe).trim() && String(x.MaBiMat).trim(); });
  if (!xes.length) { ui.alert('Tab Xe đang trống.'); return; }

  var doc = DocumentApp.create('QR decal xe – ' + fmt(getNow(), 'yyyy-MM-dd HH:mm'));
  var body = doc.getBody();
  body.setPageWidth(297.64);     // A6 (105 x 148 mm)
  body.setPageHeight(419.53);
  body.setMarginTop(24); body.setMarginBottom(24); body.setMarginLeft(24); body.setMarginRight(24);
  var CENTER = DocumentApp.HorizontalAlignment.CENTER;

  // Viết từng lệnh riêng (không nối chuỗi) cho chắc chắn với Google Docs
  function addCentered(text, size, bold, color) {
    var p = body.appendParagraph(text);
    p.setAlignment(CENTER);
    var t = p.editAsText();
    t.setFontSize(size);
    t.setBold(bold);
    if (color) t.setForegroundColor(color);
    return p;
  }

  xes.forEach(function (x, i) {
    var url = base + '?xe=' + encodeURIComponent(x.MaXe) + '&k=' + makeSignature(x.MaXe, x.PhienBanMa, x.MaBiMat);
    if (i > 0) body.appendPageBreak();
    addCentered(String(x.BienSo), 30, true);
    var ip = body.appendParagraph('');
    ip.setAlignment(CENTER);
    var img = ip.appendInlineImage(qrBlob(url));
    img.setWidth(240);
    img.setHeight(240);
    addCentered('Mở Zalo → Quét mã khi lên xe', 16, true);
    addCentered('Mã xe: ' + x.MaXe + '  •  Bản mã: ' + x.PhienBanMa, 9, false, '#888888');
  });
  // Xoá đoạn trống đầu file do Google tự tạo
  var first = body.getChild(0);
  if (first.getType() === DocumentApp.ElementType.PARAGRAPH && first.asParagraph().getText() === '' && body.getNumChildren() > 1) {
    body.removeChild(first);
  }
  doc.saveAndClose();
  logNhatKy('TAO_QR', xes.length + ' xe → ' + doc.getUrl());
  ui.alert('Đã tạo file QR (' + xes.length + ' xe, mỗi xe 1 trang A6).\n\nMở link này rồi in:\n' + doc.getUrl());
}

function doiMaXe() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Đổi mã xe', 'Nhập Mã xe cần đổi mã (ví dụ XE01). Mã QR cũ sẽ HẾT HIỆU LỰC ngay.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var xe = findXe(r.getResponseText());
  if (!xe) { ui.alert('Không tìm thấy xe "' + r.getResponseText() + '".'); return; }
  var v = toNum(xe.PhienBanMa, 1) + 1;
  setCell('Xe', xe._row, 'PhienBanMa', v);
  logNhatKy('DOI_MA_XE', xe.MaXe + ' → phiên bản ' + v);
  ui.alert('Đã đổi mã xe ' + xe.MaXe + ' (phiên bản ' + v + ').\n\nQR đã dán trên xe KHÔNG còn dùng được. ' +
    'Hãy chọn menu "Tạo QR in decal" để in lại và dán lại.');
}

function kiemTraLaiHomNay() {
  var n = danhGiaLai();
  SpreadsheetApp.getUi().alert('Đã kiểm tra lại ' + n + ' chuyến (hôm nay và 2 ngày trước). Xem tab NghiVan.');
}

function batTriggerTuDong() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'danhGiaLai') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('danhGiaLai').timeBased().everyMinutes(30).create();
  logNhatKy('BAT_TRIGGER', 'danhGiaLai mỗi 30 phút');
  SpreadsheetApp.getUi().alert('Đã bật: hệ thống tự kiểm tra lại mỗi 30 phút.');
}


// ################ Api.gs ################
/**
 * Api.gs – cổng vào của Web App: doGet / doPost, đăng ký máy, nhận ảnh selfie.
 */

function doGet(e) {
  return jsonOut({ ok: true, message: 'Cham cong xe API dang chay', time: fmt(getNow(), 'yyyy-MM-dd HH:mm:ss') });
}

function doPost(e) {
  var res;
  try {
    var req = JSON.parse(e.postData.contents);
    switch (req.action) {
      case 'register': res = handleRegister(req); break;
      case 'me':       res = handleMe(req); break;
      case 'scan':     res = handleScan(req); break;
      case 'selfie':   res = handleSelfie(req); break;
      case 'admin_login': res = handleAdminLogin(req); break;
      case 'admin_data':  res = handleAdminData(req); break;
      default:         res = fail('ACTION_SAI', 'Yêu cầu không hợp lệ.');
    }
  } catch (err) {
    logNhatKy('LOI', (err && err.stack) ? err.stack : String(err));
    res = fail('LOI_HE_THONG', 'Hệ thống đang bận hoặc gặp lỗi. Vui lòng thử lại sau ít giây.');
  }
  return jsonOut(res);
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- Giới hạn số lần sai ----------

function rateCount(key) {
  return parseInt(CacheService.getScriptCache().get(key) || '0', 10);
}
function rateAdd(key) {
  CacheService.getScriptCache().put(key, String(rateCount(key) + 1), 3600);
}

// ---------- Đăng ký máy ----------

function handleRegister(req) {
  var clientId = String(req.clientId || '').substring(0, 64);
  var maNV = normId(req.maNV);
  var phone = normalizePhone(req.phone);
  if (!clientId || !maNV || !phone) return fail('THIEU_THONG_TIN', 'Vui lòng nhập Mã nhân viên và số điện thoại.');

  var kClient = 'rl_c_' + clientId, kNV = 'rl_n_' + maNV;
  if (rateCount(kClient) >= 5 || rateCount(kNV) >= 10) {
    logNhatKy('DANG_KY_BI_KHOA', maNV + ' client=' + clientId.substring(0, 8));
    return fail('QUA_NHIEU_LAN', 'Bạn nhập sai quá nhiều lần. Vui lòng thử lại sau 1 giờ hoặc liên hệ nhà xe.');
  }

  return withLock(function () {
    var list = readTable('NhanVien').filter(function (e) {
      return normId(e.MaNV) === maNV && normalizePhone(e.SoDienThoai) === phone;
    });
    if (!list.length) {
      rateAdd(kClient); rateAdd(kNV);
      logNhatKy('DANG_KY_SAI', maNV + ' client=' + clientId.substring(0, 8));
      return fail('SAI_THONG_TIN', 'Mã NV hoặc số điện thoại không đúng.');
    }
    var emp = list[0];
    if (String(emp.TrangThai).trim() === 'Nghỉ') {
      return fail('NGHI_VIEC', 'Nhân viên này đang ở trạng thái nghỉ. Vui lòng liên hệ nhà xe.');
    }
    var hasDevice = String(emp.DeviceID || '').trim() !== '';
    if (hasDevice && !toBool(emp.ChoPhepDangKyLai)) {
      logNhatKy('DANG_KY_MAY_KHAC', maNV + ' đã có máy, bị từ chối. client=' + clientId.substring(0, 8));
      return fail('MAY_KHAC', 'Mã nhân viên này đã đăng ký trên điện thoại khác. Vui lòng liên hệ nhà xe.');
    }
    var deviceId = Utilities.getUuid();
    var sh = getSheet('NhanVien');
    sh.getRange(emp._row, colIndex('NhanVien', 'DeviceID')).setValue(deviceId);
    sh.getRange(emp._row, colIndex('NhanVien', 'NgayDangKy')).setValue(getNow());
    sh.getRange(emp._row, colIndex('NhanVien', 'ChoPhepDangKyLai')).setValue(false);
    logNhatKy('DANG_KY', maNV + (hasDevice ? ' (đăng ký lại theo cho phép của admin)' : ''));
    return { ok: true, deviceId: deviceId, hoTen: emp.HoTen, maNV: emp.MaNV };
  });
}

/** Trang gọi khi mở lên để biết máy này là ai. */
function handleMe(req) {
  var emp = findEmployeeByDevice(req.deviceId);
  if (!emp) {
    if (req.deviceId) logNhatKy('DEVICE_LA', 'me: ' + String(req.deviceId).substring(0, 12));
    return fail('CHUA_DANG_KY', 'Máy này chưa đăng ký.');
  }
  return { ok: true, hoTen: emp.HoTen, maNV: emp.MaNV };
}

// ---------- Ảnh selfie ----------

function getPhotoFolder() {
  var it = DriveApp.getFoldersByName('AnhChamCong');
  return it.hasNext() ? it.next() : DriveApp.createFolder('AnhChamCong');
}

function handleSelfie(req) {
  var emp = findEmployeeByDevice(req.deviceId);
  if (!emp) return fail('CHUA_DANG_KY', 'Máy này chưa đăng ký.');
  var parts = String(req.scanId || '').split('|');
  var ms = Number(parts[0]);
  if (parts.length !== 2 || !isFinite(ms) || normId(parts[1]) !== normId(emp.MaNV)) {
    return fail('SCAN_SAI', 'Không tìm thấy lượt chấm công.');
  }
  var b64 = String(req.image || '').replace(/^data:image\/\w+;base64,/, '');
  if (!b64 || b64.length > 900000) return fail('ANH_SAI', 'Ảnh không hợp lệ hoặc quá lớn.');

  return withLock(function () {
    var rows = readTable('ChamCong', 4000).filter(function (r) {
      var t = r.ThoiGian instanceof Date ? r.ThoiGian.getTime() : new Date(r.ThoiGian).getTime();
      return t === ms && normId(r.MaNV) === normId(emp.MaNV);
    });
    if (!rows.length) return fail('SCAN_SAI', 'Không tìm thấy lượt chấm công.');
    var r = rows[0];
    if (String(r.AnhSelfie || '').trim()) return { ok: true, trangThai: r.TrangThai, daCo: true };
    if (getNow().getTime() - ms > 3 * 3600 * 1000) return fail('QUA_HAN', 'Đã quá hạn gửi ảnh cho lượt này.');

    var name = toDayString(r.Ngay) + '_' + r.MaXe + '_' + r.Ca + '_' + normId(emp.MaNV) + '.jpg';
    var blob = Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', name);
    var file = getPhotoFolder().createFile(blob);
    setCell('ChamCong', r._row, 'AnhSelfie', file.getUrl());
    var res = reevaluateTrip(r.MaXe, toDayString(r.Ngay), r.Ca);
    logNhatKy('SELFIE', normId(emp.MaNV) + ' ' + name);
    return { ok: true, trangThai: (res[r._row] || {}).status || r.TrangThai };
  });
}


// ################ Scan.gs ################
/**
 * Scan.gs – xử lý một lượt quét QR (action: scan).
 */

function findXe(maXe) {
  var id = normId(maXe);
  if (!id) return null;
  var list = readTable('Xe').filter(function (x) { return normId(x.MaXe) === id; });
  return list.length ? list[0] : null;
}

function findShiftByCa(maXe, ca) {
  var rows = readTable('LichChuyen').filter(function (l) { return normId(l.MaXe) === normId(maXe) && l.Ca === ca; });
  return rows.length ? rows[0] : null;
}

/** Ca của xe đang nằm trong khung giờ lúc `now` (có dung sai). Không có → null. */
function findShift(maXe, now, cfg) {
  var day = fmt(now, 'yyyy-MM-dd');
  var wd = weekdayOf(day);
  var nowMin = parseHHmm(fmt(now, 'HH:mm'));
  var tol = cfg.SoPhutDungSai;
  var list = readTable('LichChuyen').filter(function (l) {
    if (normId(l.MaXe) !== normId(maXe)) return false;
    if (parseDays(l.CacNgay).indexOf(wd) < 0) return false;
    var s = parseHHmm(l.GioBatDau), e = parseHHmm(l.GioKetThuc);
    if (isNaN(s) || isNaN(e)) return false;
    return nowMin >= s - tol && nowMin <= e + tol;
  });
  return list.length ? list[0] : null;
}

function findEmployeeByDevice(deviceId) {
  var id = String(deviceId || '').trim();
  if (id.length < 16) return null;
  var list = readTable('NhanVien').filter(function (e) { return String(e.DeviceID).trim() === id; });
  return list.length ? list[0] : null;
}

function handleScan(req) {
  var cfg = readConfig(true);
  var now = getNow();

  // 1) Mã QR
  var xe = findXe(req.xe);
  if (!xe || String(req.k || '') !== makeSignature(xe.MaXe, xe.PhienBanMa, xe.MaBiMat)) {
    logNhatKy('QR_SAI', 'xe=' + req.xe + ' dev=' + String(req.deviceId || '').substring(0, 8));
    return fail('QR_SAI', 'Mã QR không hợp lệ hoặc đã hết hạn.');
  }

  // 2) Nhân viên
  var emp = findEmployeeByDevice(req.deviceId);
  if (!emp) {
    if (req.deviceId) logNhatKy('DEVICE_LA', 'DeviceID không có trong hệ thống: ' + String(req.deviceId).substring(0, 12));
    return fail('CHUA_DANG_KY', 'Máy này chưa đăng ký. Vui lòng đăng ký bằng Mã NV và số điện thoại.');
  }
  if (String(emp.TrangThai).trim() === 'Nghỉ') {
    return fail('NGHI_VIEC', 'Nhân viên này đang ở trạng thái nghỉ. Vui lòng liên hệ nhà xe.');
  }

  // 3) Vị trí
  var lat = Number(req.lat), lng = Number(req.lng);
  if (req.lat == null || req.lng == null || !isFinite(lat) || !isFinite(lng) ||
      Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return fail('KHONG_CO_VI_TRI', 'Không lấy được vị trí. Chưa thể chấm công.');
  }
  var acc = Number(req.accuracy);
  var speed = (req.speed == null || !isFinite(Number(req.speed))) ? '' : Number(req.speed);
  var posTs = Number(req.posTimestamp);
  var age = isFinite(posTs) && posTs > 0 ? Math.max(0, (now.getTime() - posTs) / 1000) : Infinity;

  // 4) Ca đang chạy
  var shift = findShift(xe.MaXe, now, cfg);
  if (!shift) return fail('NGOAI_GIO', 'Ngoài giờ chuyến xe.');

  return withLock(function () {
    var ngay = fmt(now, 'yyyy-MM-dd');
    var maNV = normId(emp.MaNV);

    // 5) Mỗi người 1 lượt / xe / ca / ngày
    var dup = readTable('ChamCong', 4000).filter(function (r) {
      return toDayString(r.Ngay) === ngay && r.MaXe === xe.MaXe && r.Ca === shift.Ca && normId(r.MaNV) === maNV;
    });
    if (dup.length) {
      var t = dup[0].ThoiGian instanceof Date ? dup[0].ThoiGian : new Date(dup[0].ThoiGian);
      var f = fail('DA_CHAM', 'Bạn đã chấm công lúc ' + fmt(t, 'HH:mm') + '.');
      f.gio = fmt(t, 'HH:mm'); f.hoTen = emp.HoTen; f.bienSo = xe.BienSo; f.ca = shift.Ca;
      return f;
    }

    // 6) Ghi dòng mới, rồi tính lại cả chuyến (các lượt trước đó có thể đổi sang OK)
    var h = HEADERS.ChamCong;
    var rowObj = {
      ThoiGian: now, Ngay: ngay, MaXe: xe.MaXe, BienSo: xe.BienSo, Ca: shift.Ca, MaNV: emp.MaNV,
      HoTen: emp.HoTen, CongTy: emp.CongTy, Lat: lat, Lng: lng, DoChinhXac: isFinite(acc) ? acc : 0,
      TocDo: speed, SoHangXom: 0, TrangThai: ST_WAIT, LyDo: '', AnhSelfie: '', AdminDuyet: '',
      LinkMaps: 'https://www.google.com/maps?q=' + lat + ',' + lng,
      TuoiViTri: isFinite(age) ? Math.round(age) : '', CanSelfie: false, TinhCong: 0
    };
    var sh = getSheet('ChamCong');
    sh.appendRow(h.map(function (k) { return rowObj[k]; }));
    var newRow = sh.getLastRow();

    var res = reevaluateTrip(xe.MaXe, ngay, shift.Ca);
    var mine = res[newRow] || { status: ST_WAIT, reason: '' };

    // 7) Có yêu cầu selfie không?
    var canSelfie = mine.status === ST_SUS || (Math.random() * 100 < cfg.TiLeSelfie);
    if (canSelfie) setCell('ChamCong', newRow, 'CanSelfie', true);

    logNhatKy('QUET', maNV + ' ' + xe.MaXe + ' ' + shift.Ca + ' → ' + mine.status);
    return {
      ok: true, hoTen: emp.HoTen, bienSo: xe.BienSo, ca: shift.Ca, gio: fmt(now, 'HH:mm'),
      trangThai: mine.status, canSelfie: canSelfie, scanId: now.getTime() + '|' + maNV
    };
  });
}


// ################ AntiFraud.gs ################
/**
 * AntiFraud.gs – thuật toán chống chấm công từ xa / quét hộ.
 *
 * evaluateTripRows(): hàm THUẦN (không đụng Sheet) → dễ kiểm thử.
 * reevaluateTrip(): đọc Sheet, gọi hàm thuần, ghi kết quả lại.
 * danhGiaLai(): chạy theo trigger 30 phút / menu.
 */

var ST_OK = 'OK';
var ST_WAIT = 'CHO KIEM TRA';
var ST_SUS = 'NGHI VAN';
var ST_REJECT = 'TU CHOI';

/**
 * rows: các lượt của MỘT chuyến (cùng xe, ngày, ca). Mỗi phần tử:
 *   {key, time(ms), lat, lng, acc, age, maNV, admin, canSelfie, hasSelfie}
 * ctx: {cfg, finalized, isMorning, diemDon: {maNV: {lat,lng,radius}}}
 * Trả về: {key: {status, reason, neighbors, tinhCong}}
 */
function evaluateTripRows(rows, ctx) {
  var cfg = ctx.cfg;
  var windowMs = cfg.SoPhutHangXom * 60000;
  var out = {};
  var activeRows = rows.filter(function (r) { return r.admin !== 'Từ chối'; });
  var tripSmall = activeRows.length < 3;

  rows.forEach(function (r) {
    var reasons = [];
    var suspicious = false;

    // 2) Độ tin cậy của vị trí
    if (!(r.acc > 0)) { suspicious = true; reasons.push('Độ chính xác vị trí bằng 0 hoặc không có'); }
    else if (r.acc > cfg.DoChinhXacToiDa) {
      suspicious = true; reasons.push('Độ chính xác kém (' + Math.round(r.acc) + ' m)');
    }
    if (!(r.age >= 0) || r.age > cfg.ViTriCuToiDa) {
      suspicious = true;
      reasons.push(isFinite(r.age) ? 'Vị trí đã cũ (' + Math.round(r.age) + ' giây)' : 'Không có thời điểm của vị trí');
    }

    // 1) Hàng xóm không gian – thời gian
    var neighbors = 0;
    activeRows.forEach(function (o) {
      if (o.key === r.key) return;
      if (Math.abs(o.time - r.time) <= windowMs &&
          haversine(r.lat, r.lng, o.lat, o.lng) <= cfg.BanKinhHangXom) neighbors++;
    });
    var enough = neighbors >= cfg.SoHangXomToiThieu;
    if (!enough) {
      var txt = neighbors + ' người quét gần trong ±' + cfg.SoPhutHangXom + ' phút (cần ' + cfg.SoHangXomToiThieu + ')';
      if (ctx.finalized) { suspicious = true; reasons.push('Chỉ ' + txt); }
      else reasons.push('Chờ thêm người: ' + txt);
    }
    if (ctx.finalized && tripSmall) { suspicious = true; reasons.push('Cả chuyến chỉ có ' + activeRows.length + ' người quét'); }

    // 3) Điểm đón (ca sáng)
    if (ctx.isMorning) {
      var dd = ctx.diemDon && ctx.diemDon[r.maNV];
      if (dd) {
        var d = haversine(r.lat, r.lng, dd.lat, dd.lng);
        if (d > dd.radius) { suspicious = true; reasons.push('Cách điểm đón ' + formatDistance(d)); }
      }
    }

    // 4) Selfie bị yêu cầu mà không chụp (chỉ kết luận khi chuyến đã kết thúc)
    if (ctx.finalized && r.canSelfie && !r.hasSelfie) { suspicious = true; reasons.push('Không chụp ảnh selfie'); }

    var status = suspicious ? ST_SUS : (enough ? ST_OK : ST_WAIT);
    if (r.admin === 'Từ chối') { status = ST_REJECT; reasons.push('Admin từ chối'); }
    var tinhCong = (status === ST_OK) || ((status === ST_SUS || status === ST_WAIT) && r.admin === 'Chấp nhận');

    out[r.key] = { status: status, reason: reasons.join('; '), neighbors: neighbors, tinhCong: tinhCong ? 1 : 0 };
  });
  return out;
}

/** Chuyến đã kết thúc chưa? (ngày < hôm nay, hoặc hôm nay và quá giờ kết thúc). */
function isTripFinalized(ngay, endMin, now) {
  var today = fmt(now, 'yyyy-MM-dd');
  if (ngay < today) return true;
  if (ngay > today) return false;
  var nowMin = parseHHmm(fmt(now, 'HH:mm'));
  return nowMin > endMin;
}

function rowToTripItem(r, now) {
  var t = r.ThoiGian instanceof Date ? r.ThoiGian.getTime() : new Date(r.ThoiGian).getTime();
  return {
    key: r._row,
    time: t,
    lat: Number(r.Lat), lng: Number(r.Lng),
    acc: toNum(r.DoChinhXac, 0),
    age: toNum(r.TuoiViTri, Infinity),
    maNV: normId(r.MaNV),
    admin: String(r.AdminDuyet || '').trim(),
    canSelfie: toBool(r.CanSelfie),
    hasSelfie: String(r.AnhSelfie || '').trim() !== ''
  };
}

/**
 * Chuẩn bị điểm đón cho các nhân viên trong chuyến; tự điền DiemDon (trung vị
 * 5 lượt OK ca sáng đầu tiên) nếu còn trống.
 */
function buildDiemDonMap(maNVs, cfg) {
  var map = {};
  var emps = readTable('NhanVien');
  var history = null;
  maNVs.forEach(function (id) {
    var emp = emps.filter(function (e) { return normId(e.MaNV) === id; })[0];
    if (!emp) return;
    var parts = String(emp.DiemDon || '').split(',');
    var lat = parseFloat(parts[0]), lng = parseFloat(parts[1]);
    if (!(isFinite(lat) && isFinite(lng))) {
      if (!history) history = readTable('ChamCong');
      var oks = history.filter(function (h) {
        return normId(h.MaNV) === id && h.Ca === 'Sáng' && h.TrangThai === ST_OK;
      }).sort(function (a, b) { return a._row - b._row; }).slice(0, 5);
      if (oks.length < 5) return;
      lat = median(oks.map(function (h) { return Number(h.Lat); }));
      lng = median(oks.map(function (h) { return Number(h.Lng); }));
      setCell('NhanVien', emp._row, 'DiemDon', lat.toFixed(6) + ',' + lng.toFixed(6));
      logNhatKy('TU_DIEN_DIEM_DON', id + ' → ' + lat.toFixed(6) + ',' + lng.toFixed(6));
    }
    var radius = toNum(emp.BanKinhDiemDon, cfg.BanKinhDiemDonMacDinh);
    if (!(radius > 0)) radius = cfg.BanKinhDiemDonMacDinh;
    map[id] = { lat: lat, lng: lng, radius: radius };
  });
  return map;
}

/**
 * Tính lại cho cả chuyến rồi ghi vào Sheet. PHẢI được gọi khi đã giữ khoá.
 * Trả về object {rowNumber: ketqua}.
 */
function reevaluateTrip(maXe, ngay, ca) {
  var cfg = readConfig();
  var now = getNow();
  var all = readTable('ChamCong', 4000).filter(function (r) {
    return r.MaXe === maXe && toDayString(r.Ngay) === ngay && r.Ca === ca;
  });
  if (!all.length) return {};

  var shift = findShiftByCa(maXe, ca);
  var endMin = shift ? parseHHmm(shift.GioKetThuc) : NaN;
  var finalized = isNaN(endMin) ? false : isTripFinalized(ngay, endMin, now);

  var items = all.map(function (r) { return rowToTripItem(r, now); });
  var isMorning = ca === 'Sáng';
  var diemDon = isMorning ? buildDiemDonMap(items.map(function (i) { return i.maNV; }), cfg) : {};
  var res = evaluateTripRows(items, { cfg: cfg, finalized: finalized, isMorning: isMorning, diemDon: diemDon });

  var sh = getSheet('ChamCong');
  var cSo = colIndex('ChamCong', 'SoHangXom');
  var cTc = colIndex('ChamCong', 'TinhCong');
  all.forEach(function (r) {
    var x = res[r._row];
    if (!x) return;
    if (r.SoHangXom !== x.neighbors || r.TrangThai !== x.status || r.LyDo !== x.reason) {
      sh.getRange(r._row, cSo, 1, 3).setValues([[x.neighbors, x.status, x.reason]]); // M, N, O liền nhau
    }
    if (r.TinhCong !== x.tinhCong) sh.getRange(r._row, cTc).setValue(x.tinhCong);
  });
  return res;
}

/** Chạy lại cho các chuyến của hôm nay và 2 ngày trước (trigger 30 phút + menu). */
function danhGiaLai() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) { logNhatKy('DANH_GIA_LAI', 'Bỏ qua: hệ thống đang bận'); return 0; }
  var n = 0;
  try {
    resetConfigCache();
    var now = getNow();
    var minDay = fmt(new Date(now.getTime() - 2 * 86400000), 'yyyy-MM-dd');
    var seen = {};
    readTable('ChamCong', 4000).forEach(function (r) {
      var ngay = toDayString(r.Ngay);
      if (ngay < minDay || !r.MaXe || !r.Ca) return;
      var k = r.MaXe + '|' + ngay + '|' + r.Ca;
      if (seen[k]) return;
      seen[k] = [r.MaXe, ngay, r.Ca];
    });
    Object.keys(seen).forEach(function (k) { reevaluateTrip(seen[k][0], seen[k][1], seen[k][2]); n++; });
    logNhatKy('DANH_GIA_LAI', 'Đã tính lại ' + n + ' chuyến');
  } finally { lock.releaseLock(); }
  return n;
}


// ################ Report.gs ################
/**
 * Report.gs – xuất báo cáo tháng ra file Google Sheet riêng.
 * (Báo cáo "sống" nằm ở tab BaoCaoThang, tự cập nhật bằng công thức.)
 */

function xuatBaoCaoThang() {
  var ui = SpreadsheetApp.getUi();
  var ss = getSS();
  var bc = ss.getSheetByName('BaoCaoThang');
  var def = String(bc.getRange('B1').getValue() || fmt(getNow(), 'yyyy-MM'));
  var r = ui.prompt('Xuất báo cáo tháng', 'Nhập tháng cần xuất, dạng yyyy-MM (ví dụ 2026-12):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var month = (r.getResponseText() || def).trim();
  if (!/^\d{4}-\d{2}$/.test(month)) { ui.alert('Tháng không đúng dạng yyyy-MM.'); return; }

  bc.getRange('B1').setNumberFormat('@').setValue(month);
  SpreadsheetApp.flush();

  var out = SpreadsheetApp.create('Báo cáo chấm công xe – ' + month);
  // Tab 1: bảng tổng hợp (chép GIÁ TRỊ, không chép công thức)
  var t1 = out.getSheets()[0].setName('TongHop');
  var data = bc.getDataRange().getValues();
  t1.getRange(1, 1, data.length, data[0].length).setValues(data);
  t1.getRange(1, 1, 3, 20).setFontWeight('bold');

  // Tab 2: chi tiết các lượt hợp lệ trong tháng
  var t2 = out.insertSheet('ChiTietLuot');
  var heads = HEADERS.ChamCong.filter(function (h) { return h !== 'CanSelfie'; });
  var headsVi = HEADERS.ChamCong.map(function (h, i) { return [h, HEADERS_VI.ChamCong[i]]; })
    .filter(function (p) { return p[0] !== 'CanSelfie'; }).map(function (p) { return p[1]; });
  var rows = readTable('ChamCong').filter(function (x) {
    return toDayString(x.Ngay).indexOf(month) === 0;
  }).map(function (x) {
    return heads.map(function (h) {
      var v = x[h];
      return h === 'ThoiGian' && v instanceof Date ? fmt(v, 'dd/MM/yyyy HH:mm:ss') : v;
    });
  });
  t2.getRange(1, 1, 1, heads.length).setValues([headsVi]).setFontWeight('bold');
  if (rows.length) t2.getRange(2, 1, rows.length, heads.length).setValues(rows);
  t2.setFrozenRows(1);

  logNhatKy('XUAT_BAO_CAO', month + ' → ' + out.getUrl());
  ui.alert('Đã tạo file báo cáo tháng ' + month + '.\n\nMở link, rồi chọn Tệp → Tải xuống để lấy Excel hoặc PDF:\n' + out.getUrl());
}


// ################ Diag.gs ################
/**
 * Diag.gs – tự kiểm tra hệ thống. Chỉ chạy từ menu "Kiểm tra hệ thống"
 * trong Google Sheet (KHÔNG công khai qua Web App).
 */

function kiemTraHeThong() {
  var out = { loi: [], canhBao: [], thongTin: {} };
  function err(m) { out.loi.push(m); }
  function warn(m) { out.canhBao.push(m); }

  var ss = getSS();
  out.thongTin.mui_gio_sheet = ss.getSpreadsheetTimeZone();
  if (ss.getSpreadsheetTimeZone() !== TZ) warn('Múi giờ Sheet là ' + ss.getSpreadsheetTimeZone() + ' (nên đặt ' + TZ + ' ở Tệp → Cài đặt)');

  // 1) Các tab và tiêu đề cột
  var tabs = Object.keys(HEADERS).concat(['NghiVan', 'BaoCaoThang']);
  var names = ss.getSheets().map(function (s) { return s.getName(); });
  tabs.forEach(function (t) { if (names.indexOf(t) < 0) err('Thiếu tab ' + t); });
  names.forEach(function (n) { if (tabs.indexOf(n) < 0) warn('Tab thừa/trống: "' + n + '"'); });
  Object.keys(HEADERS).forEach(function (t) {
    var sh = ss.getSheetByName(t);
    if (!sh) return;
    var h = sh.getRange(1, 1, 1, HEADERS[t].length).getValues()[0].map(String);
    HEADERS[t].forEach(function (x, i) { if (h[i] !== x && h[i] !== HEADERS_VI[t][i]) err('Tab ' + t + ' cột ' + (i + 1) + ' phải là "' + HEADERS_VI[t][i] + '" nhưng đang là "' + h[i] + '"'); });
  });
  if (out.loi.length) return out;

  // 2) Xe
  var xe = readTable('Xe');
  out.thongTin.so_xe = xe.length;
  if (!xe.length) err('Tab Xe chưa có xe nào');
  var seen = {};
  xe.forEach(function (x) {
    var id = normId(x.MaXe);
    if (seen[id]) err('Trùng MaXe ' + id);
    seen[id] = 1;
    if (!String(x.MaBiMat).trim()) err('Xe ' + id + ' thiếu MaBiMat');
    if (!(toNum(x.PhienBanMa, 0) >= 1)) err('Xe ' + id + ': PhienBanMa phải là số ≥ 1');
    if (!String(x.BienSo).trim()) warn('Xe ' + id + ' thiếu BienSo');
  });

  // 3) Lịch chuyến
  var lc = readTable('LichChuyen');
  out.thongTin.so_chuyen = lc.length;
  if (!lc.length) err('Tab LichChuyen chưa có chuyến nào');
  lc.forEach(function (l) {
    var tag = 'LichChuyen dòng ' + l._row + ' (' + l.MaXe + ' ' + l.Ca + ')';
    if (!seen[normId(l.MaXe)]) err(tag + ': MaXe không có trong tab Xe');
    if (l.Ca !== 'Sáng' && l.Ca !== 'Chiều') err(tag + ': Ca phải là "Sáng" hoặc "Chiều"');
    var s = parseHHmm(l.GioBatDau), e = parseHHmm(l.GioKetThuc);
    if (isNaN(s) || isNaN(e)) err(tag + ': giờ không đọc được (gõ dạng 05:30)');
    else if (e <= s) err(tag + ': GioKetThuc phải sau GioBatDau');
    if (l.GioBatDau instanceof Date || l.GioKetThuc instanceof Date) warn(tag + ': giờ đang là kiểu Giờ của Google, nên đặt dạng chữ 05:30');
    if (!parseDays(l.CacNgay).length) err(tag + ': CacNgay không hiểu được (ví dụ T2-T7)');
  });
  var now = getNow();
  var today = fmt(now, 'yyyy-MM-dd');
  out.thongTin.gio_he_thong = today + ' ' + fmt(now, 'HH:mm') + ' (thứ ' + weekdayOf(today) + ', 0=CN)';
  var cur = findCurrentShifts(lc, now);
  out.thongTin.chuyen_dang_mo_luc_nay = cur.length ? cur.join('; ') : 'KHÔNG có chuyến nào đang trong khung giờ (quét sẽ báo "Ngoài giờ")';

  // 4) Nhân viên
  var nv = readTable('NhanVien');
  out.thongTin.so_nhan_vien = nv.length;
  out.thongTin.so_nv_da_dang_ky_may = nv.filter(function (e) { return String(e.DeviceID).trim(); }).length;
  var ids = {}, phones = {};
  nv.forEach(function (e) {
    var id = normId(e.MaNV), ph = normalizePhone(e.SoDienThoai);
    if (ids[id]) err('Trùng MaNV ' + id);
    ids[id] = 1;
    if (!ph || ph.length < 9 || ph.length > 11) err('Nhân viên ' + id + ': số điện thoại không hợp lệ');
    else if (phones[ph]) warn('Trùng số điện thoại giữa ' + id + ' và ' + phones[ph]);
    else phones[ph] = id;
    if (!String(e.HoTen).trim()) err('Nhân viên ' + id + ' thiếu HoTen');
    var tt = String(e.TrangThai).trim();
    if (tt !== 'Đang đi' && tt !== 'Nghỉ') warn('Nhân viên ' + id + ': TrangThai nên là "Đang đi" hoặc "Nghỉ" (đang là "' + tt + '")');
    var dd = String(e.DiemDon || '').trim();
    if (dd && !/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(dd)) err('Nhân viên ' + id + ': DiemDon phải dạng "10.95,106.82"');
  });

  // 5) Cấu hình
  var cfgRows = readTable('CauHinh');
  var keys = cfgRows.map(function (r) { return String(r.Khoa).trim(); });
  Object.keys(DEFAULT_CONFIG).forEach(function (k) { if (keys.indexOf(k) < 0) warn('CauHinh thiếu "' + k + '" (đang dùng giá trị mặc định)'); });
  cfgRows.forEach(function (r) {
    var k = String(r.Khoa).trim();
    if (k && k !== 'UrlTrangWeb' && k in DEFAULT_CONFIG && isNaN(Number(r.GiaTri))) err('CauHinh "' + k + '" phải là số');
  });
  out.thongTin.url_trang_web = readConfig(true).UrlTrangWeb;

  // 6) Công thức báo cáo có đang lỗi không
  [['NghiVan', 'A2'], ['BaoCaoThang', 'A4'], ['BaoCaoThang', 'G4'], ['BaoCaoThang', 'M4']].forEach(function (p) {
    var cell = ss.getSheetByName(p[0]).getRange(p[1]);
    var v = String(cell.getDisplayValue());
    if (!cell.getFormula()) err(p[0] + '!' + p[1] + ' mất công thức');
    else if (/^#|Err:/.test(v)) err(p[0] + '!' + p[1] + ' đang báo lỗi: ' + v);
  });
  var m = String(ss.getSheetByName('BaoCaoThang').getRange('B1').getDisplayValue());
  if (!/^\d{4}-\d{2}$/.test(m)) err('BaoCaoThang!B1 phải là tháng dạng yyyy-MM (đang là "' + m + '")');

  // 7) Trigger tự động
  var trg = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'danhGiaLai'; });
  out.thongTin.trigger_tu_dong = trg.length ? 'đã bật' : 'CHƯA bật';
  if (!trg.length) warn('Chưa bật trigger tự động (menu "Bật trigger tự động")');

  // 8) Chữ ký QR
  if (xe.length && String(xe[0].MaBiMat).trim()) {
    var k = makeSignature(xe[0].MaXe, xe[0].PhienBanMa, xe[0].MaBiMat);
    if (k.length !== 16) err('Không tạo được chữ ký QR');
  }
  return out;
}

function findCurrentShifts(lc, now) {
  var cfg = readConfig();
  var wd = weekdayOf(fmt(now, 'yyyy-MM-dd')), nowMin = parseHHmm(fmt(now, 'HH:mm'));
  return lc.filter(function (l) {
    var s = parseHHmm(l.GioBatDau), e = parseHHmm(l.GioKetThuc);
    return parseDays(l.CacNgay).indexOf(wd) >= 0 && nowMin >= s - cfg.SoPhutDungSai && nowMin <= e + cfg.SoPhutDungSai;
  }).map(function (l) { return l.MaXe + ' ' + l.Ca; });
}

/** Menu: hiện báo cáo kiểm tra cho admin. */
function hienKiemTraHeThong() {
  var r = kiemTraHeThong();
  var t = (r.loi.length ? '❌ ' + r.loi.length + ' LỖI:\n- ' + r.loi.join('\n- ') : '✅ Không có lỗi.') +
          (r.canhBao.length ? '\n\n⚠️ Cảnh báo:\n- ' + r.canhBao.join('\n- ') : '') +
          '\n\nThông tin:\n' + Object.keys(r.thongTin).map(function (k) { return '• ' + k + ': ' + JSON.stringify(r.thongTin[k]); }).join('\n');
  SpreadsheetApp.getUi().alert(t);
}


// ################ Qrcode.gs ################
//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();


// ---------------------------------------------------------------------
// Phần trên là thư viện qrcode-generator (MIT, Kazuhiko Arase) – tạo QR ngay
// trong Apps Script, KHÔNG gọi dịch vụ bên ngoài.
// ---------------------------------------------------------------------

/** Tạo ảnh QR (GIF) từ chuỗi text, trả về Blob để chèn vào Google Docs. */
function qrBlob(text) {
  var qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  var dataUrl = qr.createDataURL(8, 16); // mỗi ô 8px, viền trắng 16px
  var b64 = dataUrl.split(',')[1];
  return Utilities.newBlob(Utilities.base64Decode(b64), 'image/gif', 'qr.gif');
}


// ################ Admin.gs ################
/**
 * Admin.gs – trang quản trị xem chấm công trên web (admin.html).
 * Chỉ ĐỌC dữ liệu. Bảo vệ bằng mật khẩu admin (lưu dạng băm trong Script Properties,
 * KHÔNG nằm trong Sheet hay trong code). Đặt mật khẩu bằng menu "Đặt mật khẩu admin (xem web)".
 */

var ADMIN_TOKEN_SECONDS = 6 * 3600; // phiên đăng nhập tối đa của Cache là 6 giờ

function adminHash(salt, pass) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pass, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

/** Menu: đặt / đổi mật khẩu admin. */
function datMatKhauAdmin() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Đặt mật khẩu admin', 'Nhập mật khẩu mới (ít nhất 8 ký tự). Dùng để đăng nhập trang xem chấm công trên web:', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var pass = String(r.getResponseText() || '');
  if (pass.length < 8) { ui.alert('Mật khẩu phải có ít nhất 8 ký tự.'); return; }
  var props = PropertiesService.getScriptProperties();
  var salt = Utilities.getUuid();
  props.setProperty('ADMIN_SALT', salt);
  props.setProperty('ADMIN_HASH', adminHash(salt, pass));
  CacheService.getScriptCache().remove('rl_admin');
  logNhatKy('ADMIN_DAT_MAT_KHAU', 'Đã đặt/đổi mật khẩu admin');
  var base = String(readConfig(true).UrlTrangWeb || '');
  ui.alert('Đã đặt mật khẩu admin.\n\nTrang xem chấm công: ' + base + 'admin\n\n(Các phiên đăng nhập cũ vẫn còn hiệu lực tối đa 6 giờ.)');
}

function handleAdminLogin(req) {
  var props = PropertiesService.getScriptProperties();
  var hash = props.getProperty('ADMIN_HASH'), salt = props.getProperty('ADMIN_SALT');
  if (!hash || !salt) {
    return fail('CHUA_DAT_MAT_KHAU', 'Chưa đặt mật khẩu admin. Trong Google Sheet chọn menu "Chấm công xe → Đặt mật khẩu admin (xem web)".');
  }
  if (rateCount('rl_admin') >= 8) {
    return fail('QUA_NHIEU_LAN', 'Nhập sai quá nhiều lần. Vui lòng thử lại sau 1 giờ.');
  }
  if (adminHash(salt, String(req.password || '')) !== hash) {
    rateAdd('rl_admin');
    logNhatKy('ADMIN_SAI_MAT_KHAU', 'Đăng nhập trang quản trị sai mật khẩu');
    return fail('SAI_MAT_KHAU', 'Mật khẩu không đúng.');
  }
  var token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('adm_' + token, '1', ADMIN_TOKEN_SECONDS);
  logNhatKy('ADMIN_DANG_NHAP', 'Đăng nhập trang quản trị');
  return { ok: true, token: token };
}

function adminTokenOk(token) {
  token = String(token || '');
  if (token.length < 40) return false;
  return CacheService.getScriptCache().get('adm_' + token) === '1';
}

/** Trả các lượt chấm công của một tháng (yyyy-MM) cho trang quản trị. */
function handleAdminData(req) {
  if (!adminTokenOk(req.token)) return fail('HET_PHIEN', 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.');
  var month = String(req.month || fmt(getNow(), 'yyyy-MM'));
  if (!/^\d{4}-\d{2}$/.test(month)) return fail('THANG_SAI', 'Tháng không đúng dạng yyyy-MM.');

  var rows = readTable('ChamCong').filter(function (r) { return toDayString(r.Ngay).indexOf(month) === 0; });
  var out = rows.map(function (r) {
    return {
      row: r._row,
      thoiGian: r.ThoiGian instanceof Date ? fmt(r.ThoiGian, 'yyyy-MM-dd HH:mm:ss') : String(r.ThoiGian),
      ngay: toDayString(r.Ngay),
      maXe: r.MaXe, bienSo: r.BienSo, ca: r.Ca,
      maNV: r.MaNV, hoTen: r.HoTen, congTy: r.CongTy,
      trangThai: r.TrangThai, lyDo: r.LyDo,
      anh: String(r.AnhSelfie || ''), admin: String(r.AdminDuyet || ''),
      mapUrl: String(r.LinkMaps || ''), tinhCong: Number(r.TinhCong) === 1 ? 1 : 0,
      hangXom: Number(r.SoHangXom) || 0
    };
  });
  return { ok: true, month: month, rows: out, capNhat: fmt(getNow(), 'dd/MM/yyyy HH:mm:ss') };
}


// ################ TESTS.gs ################
/**
 * TESTS.gs – bộ kiểm thử. Cách chạy: mở file này trong Apps Script,
 * chọn hàm `runAllTests` ở thanh trên rồi bấm ▶ Chạy, xem kết quả ở "Nhật ký thực thi".
 *
 * Các test dùng các tab tạm có tên bắt đầu bằng TEST_ (tự tạo, tự xoá),
 * KHÔNG đụng đến dữ liệu thật của bạn.
 */

var T_LAT = 10.9500, T_LNG = 106.8200;   // vị trí giả lập trên xe
var T_FAR_LAT = T_LAT + 0.045;           // cách ~5 km
var T_SECRET = 'S3CRET-FOR-TEST';

function T_assert(cond, msg) { if (!cond) throw new Error('SAI: ' + msg); }
function T_eq(actual, expected, msg) {
  if (actual !== expected) throw new Error('SAI: ' + msg + ' (mong đợi ' + JSON.stringify(expected) + ', thực tế ' + JSON.stringify(actual) + ')');
}

// Thứ Hai 07/12/2026, giờ Việt Nam
function T_at(hhmm, day) {
  return new Date((day || '2026-12-07') + 'T' + hhmm + ':00+07:00').getTime();
}

function T_writeRows(name, rows) {
  if (!rows.length) return;
  getSheet(name).getRange(2, 1, rows.length, HEADERS[name].length).setValues(rows);
}

function T_clear(name) {
  var sh = getSheet(name);
  if (sh.getLastRow() >= 2) sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS[name].length).clearContent();
}

function T_deviceOf(i) { return 'DEVICE_NV00' + i + '_0123456789ABCDEF'; }

function T_reset() {
  resetConfigCache();
  NOW_OVERRIDE = T_at('06:00');
  ['NhanVien', 'Xe', 'LichChuyen', 'ChamCong', 'CauHinh', 'NhatKy'].forEach(T_clear);
  var cfg = Object.keys(DEFAULT_CONFIG).map(function (k) {
    return [k, k === 'TiLeSelfie' ? 0 : DEFAULT_CONFIG[k], ''];
  });
  T_writeRows('CauHinh', cfg);
  T_writeRows('Xe', [['XE01', '51B-123.45', T_SECRET, 1]]);
  T_writeRows('LichChuyen', [
    ['XE01', 'Tuyến thử', 'Sáng', '05:30', '07:30', 'T2-T7'],
    ['XE01', 'Tuyến thử', 'Chiều', '16:30', '18:30', 'T2-T7']
  ]);
  var emps = [];
  for (var i = 1; i <= 6; i++) {
    emps.push(['NV00' + i, 'Nhân viên ' + i, '090000000' + i, 'Công ty ABC', 'SX', T_deviceOf(i), new Date(), false, '', '', 'Đang đi']);
  }
  T_writeRows('NhanVien', emps);
}

/** Dựng yêu cầu quét hợp lệ cho nhân viên số i. Có thể ghi đè bằng o. */
function T_scanReq(i, hhmm, o) {
  o = o || {};
  var t = T_at(hhmm, o.day);
  NOW_OVERRIDE = t;
  var req = {
    action: 'scan', xe: 'XE01', k: makeSignature('XE01', 1, T_SECRET), deviceId: T_deviceOf(i),
    lat: T_LAT, lng: T_LNG, accuracy: 10, speed: 0, posTimestamp: t - 3000, userAgent: 'test'
  };
  Object.keys(o).forEach(function (k) { if (k !== 'day') req[k] = o[k]; });
  return req;
}

function T_scan(i, hhmm, o) { return handleScan(T_scanReq(i, hhmm, o)); }

function T_cc() { return readTable('ChamCong'); }
function T_ccOf(maNV) { return T_cc().filter(function (r) { return r.MaNV === maNV; })[0]; }

// ======================= CÁC TEST =======================

var TESTS = {

  'Chuẩn hóa số điện thoại': function () {
    T_eq(normalizePhone('0912 345 678'), '0912345678', 'bỏ khoảng trắng');
    T_eq(normalizePhone('+84 912.345.678'), '0912345678', '+84 và dấu chấm');
    T_eq(normalizePhone('84912345678'), '0912345678', '84xxxxxxxxx');
    T_eq(normalizePhone('0912-345-678'), '0912345678', 'dấu gạch');
    T_eq(normalizePhone(912345678), '0912345678', 'Sheet làm mất số 0 đầu');
    T_eq(normalizePhone(''), '', 'rỗng');
  },

  'Chữ ký QR đúng / sai / cũ': function () {
    var ok = T_scan(1, '06:00');
    T_eq(ok.ok, true, 'QR đúng phải được nhận');
    var bad = T_scan(2, '06:01', { k: '0000000000000000' });
    T_eq(bad.code, 'QR_SAI', 'chữ ký sai');
    T_eq(bad.message, 'Mã QR không hợp lệ hoặc đã hết hạn.', 'thông báo QR sai');
    var oldK = makeSignature('XE01', 1, T_SECRET);
    setCell('Xe', 2, 'PhienBanMa', 2); // admin đổi mã xe
    var old = T_scan(3, '06:02', { k: oldK });
    T_eq(old.code, 'QR_SAI', 'QR cũ phải hết hiệu lực sau khi đổi mã');
    var nu = T_scan(3, '06:02', { k: makeSignature('XE01', 2, T_SECRET) });
    T_eq(nu.ok, true, 'QR mới phải dùng được');
  },

  'Ngoài khung giờ chuyến xe': function () {
    T_eq(T_scan(1, '12:00').code, 'NGOAI_GIO', '12h trưa');
    T_eq(T_scan(1, '06:00', { day: '2026-12-06' }).code, 'NGOAI_GIO', 'Chủ nhật không chạy');
    T_eq(T_scan(1, '05:25').ok, true, 'sớm 5 phút vẫn trong dung sai');
  },

  'Không có vị trí thì không cho chấm': function () {
    var r = T_scan(1, '06:00', { lat: null, lng: null });
    T_eq(r.code, 'KHONG_CO_VI_TRI', 'thiếu toạ độ');
  },

  'Quét 2 lần cùng ca': function () {
    T_eq(T_scan(1, '06:00').ok, true, 'lần 1');
    var r = T_scan(1, '06:05');
    T_eq(r.ok, false, 'lần 2 bị chặn');
    T_eq(r.code, 'DA_CHAM', 'mã lỗi');
    T_eq(r.message, 'Bạn đã chấm công lúc 06:00.', 'thông báo');
    T_eq(T_cc().length, 1, 'chỉ có 1 dòng trong ChamCong');
  },

  'Máy lạ (DeviceID không có trong hệ thống)': function () {
    var r = T_scan(1, '06:00', { deviceId: 'DEVICE_LA_0123456789ABCDEF' });
    T_eq(r.code, 'CHUA_DANG_KY', 'yêu cầu đăng ký');
    var nk = readTable('NhatKy').filter(function (x) { return x.HanhDong === 'DEVICE_LA'; });
    T_assert(nk.length === 1, 'phải ghi NhatKy DEVICE_LA');
  },

  'Đăng ký máy lần 2': function () {
    // Xoá DeviceID của NV001 để đăng ký mới
    setCell('NhanVien', 2, 'DeviceID', '');
    var c1 = 'client-' + Utilities.getUuid(), c2 = 'client-' + Utilities.getUuid();
    var bad = handleRegister({ clientId: c1, maNV: 'NV001', phone: '0999999999' });
    T_eq(bad.code, 'SAI_THONG_TIN', 'sai số điện thoại');
    T_eq(bad.message, 'Mã NV hoặc số điện thoại không đúng.', 'thông báo sai');
    var a = handleRegister({ clientId: c1, maNV: 'nv001', phone: '+84 900 000 001' });
    T_eq(a.ok, true, 'đăng ký lần đầu (SĐT +84, MaNV viết thường)');
    T_assert(String(a.deviceId).length >= 16, 'có DeviceID');
    var b = handleRegister({ clientId: c2, maNV: 'NV001', phone: '0900000001' });
    T_eq(b.code, 'MAY_KHAC', 'máy thứ 2 bị từ chối');
    T_eq(b.message, 'Mã nhân viên này đã đăng ký trên điện thoại khác. Vui lòng liên hệ nhà xe.', 'thông báo máy khác');
    setCell('NhanVien', 2, 'ChoPhepDangKyLai', true);
    var c = handleRegister({ clientId: c2, maNV: 'NV001', phone: '0900000001' });
    T_eq(c.ok, true, 'được phép đăng ký lại');
    T_assert(c.deviceId !== a.deviceId, 'DeviceID mới khác DeviceID cũ');
    T_eq(readTable('NhanVien')[0].ChoPhepDangKyLai, false, 'tự bỏ tick ChoPhepDangKyLai');
    T_eq(handleMe({ deviceId: a.deviceId }).code, 'CHUA_DANG_KY', 'máy cũ không còn nhận diện được');
    T_eq(handleMe({ deviceId: c.deviceId }).hoTen, 'Nhân viên 1', 'máy mới nhận ra tên thật');
  },

  'Giới hạn 5 lần sai / giờ / máy': function () {
    var c = 'client-' + Utilities.getUuid();
    for (var i = 0; i < 5; i++) {
      T_eq(handleRegister({ clientId: c, maNV: 'ZZ' + i + Utilities.getUuid().substring(0, 6), phone: '0911111111' }).code, 'SAI_THONG_TIN', 'lần sai ' + (i + 1));
    }
    T_eq(handleRegister({ clientId: c, maNV: 'NV002', phone: '0900000002' }).code, 'QUA_NHIEU_LAN', 'lần thứ 6 bị khoá');
  },

  'Hàng xóm: đủ người quét gần nhau → OK': function () {
    var r1 = T_scan(1, '06:00');
    T_eq(r1.trangThai, 'CHO KIEM TRA', 'người đầu tiên: chưa đủ dữ liệu');
    T_scan(2, '06:01', { lat: T_LAT + 0.0005 });
    var r3 = T_scan(3, '06:02', { lng: T_LNG + 0.0005 });
    T_eq(r3.trangThai, 'OK', 'người thứ 3 đủ 2 hàng xóm');
    T_cc().forEach(function (r) {
      T_eq(r.TrangThai, 'OK', r.MaNV + ' phải OK');
      T_eq(r.TinhCong, 1, r.MaNV + ' được tính công');
    });
  },

  'Hàng xóm: 1 người ở xa → NGHI VAN sau khi hết chuyến': function () {
    T_scan(1, '06:00'); T_scan(2, '06:01'); T_scan(3, '06:02');
    var far = T_scan(4, '06:03', { lat: T_FAR_LAT });
    T_eq(far.trangThai, 'CHO KIEM TRA', 'lúc quét: chờ kiểm tra');
    NOW_OVERRIDE = T_at('08:00');
    danhGiaLai();
    T_eq(T_ccOf('NV004').TrangThai, 'NGHI VAN', 'người ở xa bị nghi vấn');
    T_assert(String(T_ccOf('NV004').LyDo).indexOf('Chỉ 0 người quét gần') >= 0, 'lý do ghi rõ: ' + T_ccOf('NV004').LyDo);
    T_eq(T_ccOf('NV004').TinhCong, 0, 'không tính công');
    ['NV001', 'NV002', 'NV003'].forEach(function (m) { T_eq(T_ccOf(m).TrangThai, 'OK', m + ' vẫn OK'); });
  },

  'Cả chuyến dưới 3 người → tất cả NGHI VAN': function () {
    T_scan(1, '06:00'); T_scan(2, '06:01');
    NOW_OVERRIDE = T_at('08:00');
    danhGiaLai();
    T_cc().forEach(function (r) {
      T_eq(r.TrangThai, 'NGHI VAN', r.MaNV);
      T_assert(String(r.LyDo).indexOf('Cả chuyến chỉ có 2 người quét') >= 0, 'lý do: ' + r.LyDo);
    });
  },

  'Admin chấp nhận / từ chối': function () {
    T_scan(1, '06:00'); T_scan(2, '06:01');
    NOW_OVERRIDE = T_at('08:00');
    danhGiaLai();
    var rows = T_cc();
    setCell('ChamCong', rows[0]._row, 'AdminDuyet', 'Chấp nhận');
    setCell('ChamCong', rows[1]._row, 'AdminDuyet', 'Từ chối');
    danhGiaLai();
    rows = T_cc();
    T_eq(rows[0].TrangThai, 'NGHI VAN', 'giữ nguyên trạng thái');
    T_eq(rows[0].TinhCong, 1, 'chấp nhận → được tính công');
    T_eq(rows[1].TrangThai, 'TU CHOI', 'từ chối → TU CHOI');
    T_eq(rows[1].TinhCong, 0, 'từ chối → không tính công');
  },

  'Điểm đón: ca sáng cách điểm đón quá xa → NGHI VAN': function () {
    setCell('NhanVien', 2, 'DiemDon', (T_LAT - 0.05) + ',' + T_LNG); // cách ~5,5 km
    T_scan(2, '06:00'); T_scan(3, '06:01');
    var r = T_scan(1, '06:02');
    T_eq(r.trangThai, 'NGHI VAN', 'NV001 cách điểm đón');
    T_eq(r.canSelfie, true, 'NGHI VAN thì bắt buộc selfie');
    T_assert(String(T_ccOf('NV001').LyDo).indexOf('Cách điểm đón') >= 0, 'lý do: ' + T_ccOf('NV001').LyDo);
    T_eq(T_ccOf('NV002').TrangThai, 'OK', 'NV002 không có điểm đón → OK');
  },

  'Điểm đón: tự điền bằng trung vị 5 lượt OK': function () {
    for (var d = 0; d < 5; d++) {
      var day = '2026-11-' + (16 + d); // T2..T6 của tuần trước
      T_scan(1, '06:00', { day: day }); T_scan(2, '06:01', { day: day }); T_scan(3, '06:02', { day: day });
    }
    NOW_OVERRIDE = T_at('06:00', '2026-11-21');
    danhGiaLai();
    var dd = String(readTable('NhanVien')[0].DiemDon);
    T_assert(dd.indexOf('10.95') === 0, 'DiemDon được tự điền, thực tế: ' + dd);
  },

  'Vị trí cũ → NGHI VAN': function () {
    var t = T_at('06:00');
    var r = T_scan(1, '06:00', { posTimestamp: t - 200 * 1000 });
    T_eq(r.trangThai, 'NGHI VAN', 'vị trí cũ 200 giây');
    T_assert(String(T_ccOf('NV001').LyDo).indexOf('Vị trí đã cũ') >= 0, 'lý do: ' + T_ccOf('NV001').LyDo);
  },

  'Độ chính xác kém hoặc bằng 0 → NGHI VAN': function () {
    T_eq(T_scan(1, '06:00', { accuracy: 500 }).trangThai, 'NGHI VAN', 'accuracy 500 m');
    T_eq(T_scan(2, '06:01', { accuracy: 0 }).trangThai, 'NGHI VAN', 'accuracy 0');
  },

  'Selfie: bắt buộc mà không chụp → NGHI VAN khi hết chuyến': function () {
    T_scan(1, '06:00'); T_scan(2, '06:01'); T_scan(3, '06:02');
    setCell('ChamCong', T_ccOf('NV001')._row, 'CanSelfie', true);
    NOW_OVERRIDE = T_at('08:00');
    danhGiaLai();
    T_eq(T_ccOf('NV001').TrangThai, 'NGHI VAN', 'không chụp selfie');
    setCell('ChamCong', T_ccOf('NV001')._row, 'AnhSelfie', 'https://drive.google.com/file/d/xxx');
    danhGiaLai();
    T_eq(T_ccOf('NV001').TrangThai, 'OK', 'có ảnh → OK trở lại');
  }
};

// ======================= CHẠY =======================

function runAllTests() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var results = [], passed = 0, failed = 0;
  var oldPrefix = SHEET_PREFIX;
  try {
    SHEET_PREFIX = 'TEST_';
    createCoreSheets(ss, 'TEST_');
    Object.keys(TESTS).forEach(function (name) {
      try {
        T_reset();
        TESTS[name]();
        results.push('✅ ' + name); passed++;
      } catch (e) {
        results.push('❌ ' + name + '\n      → ' + e.message); failed++;
      }
    });
  } finally {
    NOW_OVERRIDE = null;
    SHEET_PREFIX = oldPrefix;
    resetConfigCache();
    Object.keys(HEADERS).forEach(function (n) {
      var s = ss.getSheetByName('TEST_' + n);
      if (s) ss.deleteSheet(s);
    });
  }
  var summary = 'KẾT QUẢ: ' + passed + ' đạt, ' + failed + ' lỗi\n' + results.join('\n');
  Logger.log(summary);
  try { SpreadsheetApp.getUi().alert(summary); } catch (e) {}
  return { passed: passed, failed: failed, report: summary };
}
