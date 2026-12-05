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
