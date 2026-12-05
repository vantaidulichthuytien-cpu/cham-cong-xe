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
