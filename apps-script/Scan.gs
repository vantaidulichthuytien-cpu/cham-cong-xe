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
