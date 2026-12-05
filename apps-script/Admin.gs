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
