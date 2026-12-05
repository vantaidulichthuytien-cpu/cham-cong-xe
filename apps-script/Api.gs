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
