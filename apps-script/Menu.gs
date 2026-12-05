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
