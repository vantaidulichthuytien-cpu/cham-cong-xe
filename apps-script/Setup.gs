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
