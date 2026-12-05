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
