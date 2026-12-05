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
