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
