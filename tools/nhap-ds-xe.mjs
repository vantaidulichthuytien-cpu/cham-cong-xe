// Nhập danh sách nhân viên + xe + lịch chạy từ file đi xe thực tế (đã chuyển thành /tmp/ds-xe.json). Chạy lại nhiều lần vẫn an toàn.
// node --env-file=.env.local tools/nhap-ds-xe.mjs
import fs from 'node:fs';
import crypto from 'node:crypto';
import { sb } from '../api/_lib.js';

const ds = JSON.parse(fs.readFileSync(process.argv[2] || '/tmp/ds-xe.json', 'utf8')).filter(x => x.ma && x.ma !== 'None');
// Cùng một điểm đón nhưng file ghi hai tên → gộp lại
const GOP = { 'Cây xăng Comeco': 'Cây xăng Comeco (Ngã tư Hàng Xanh)', 'Ngã 4 Hàng Xanh': 'Cây xăng Comeco (Ngã tư Hàng Xanh)' };
ds.forEach(x => { if (GOP[x.diem]) x.diem = GOP[x.diem]; });
const PLATE = { XE01: '60H-29751', XE02: '50E-17400', XE03: '60LD-035.44' };
const TUYEN = { XE01: 'Biên Hòa', XE02: 'Thủ Đức', XE03: 'Phú Nhuận – Bình Thạnh' };
const addMin = (hhmm, m) => { const [h, mi] = hhmm.split(':').map(Number); const t = h * 60 + mi + m; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

// 1) xe: giữ XE01, XE02 (mã QR cũ vẫn dùng được), thêm xe còn thiếu
const { data: xes } = await sb.from('xe').select('ma_xe');
const have = new Set((xes || []).map(x => x.ma_xe));
for (const [ma, bs] of Object.entries(PLATE)) {
  if (!have.has(ma)) { const { error } = await sb.from('xe').insert({ ma_xe: ma, bien_so: bs, ma_bi_mat: crypto.randomBytes(16).toString('hex'), phien_ban_ma: 1 }); if (error) throw error; console.log('thêm xe', ma, bs); }
}

// 2) lịch chạy: sáng theo giờ đón sớm nhất → muộn nhất + 60 phút; chiều T2-T5 16:30, T6-CN 15:30
for (const ma of Object.keys(PLATE)) {
  const gio = ds.filter(x => x.xe === ma && x.gio).map(x => x.gio).sort();
  const t = TUYEN[ma];
  await sb.from('lich_chuyen').delete().eq('ma_xe', ma);
  const rows = [
    { ma_xe: ma, tuyen: `${t} – KCN Long Thành`, ca: 'Sáng', gio_bat_dau: gio[0], gio_ket_thuc: addMin(gio.at(-1), 60), cac_ngay: 'T2-CN' },
    { ma_xe: ma, tuyen: `KCN Long Thành – ${t}`, ca: 'Chiều', gio_bat_dau: '16:30', gio_ket_thuc: '18:30', cac_ngay: 'T2-T5' },
    { ma_xe: ma, tuyen: `KCN Long Thành – ${t}`, ca: 'Chiều', gio_bat_dau: '15:30', gio_ket_thuc: '17:30', cac_ngay: 'T6-CN' }
  ];
  const { error } = await sb.from('lich_chuyen').insert(rows); if (error) throw error;
  console.log(ma, PLATE[ma], 'sáng', rows[0].gio_bat_dau + '–' + rows[0].gio_ket_thuc);
}

// 3) nhân viên: thêm mới hoặc cập nhật thông tin, KHÔNG đụng tới số điện thoại / điện thoại đã đăng ký
const { data: cur } = await sb.from('nhan_vien').select('ma_nv');
const exist = new Set((cur || []).map(e => e.ma_nv));
let add = 0, upd = 0;
for (const x of ds) {
  const f = { ho_ten: x.ten, cong_ty: 'Công ty TNHH Zeder Việt Nam', bo_phan: x.chucNang, chuc_nang: x.chucNang, xe_mac_dinh: x.xe, diem_don_ten: [x.diem, x.quan].filter(Boolean).join(', '), gio_don: x.gio };
  if (exist.has(x.ma)) { await sb.from('nhan_vien').update(f).eq('ma_nv', x.ma); upd++; }
  else { const { error } = await sb.from('nhan_vien').insert({ ma_nv: x.ma, so_dien_thoai: '', trang_thai: 'Đang đi', ...f }); if (error) throw error; add++; }
}
console.log(`nhân viên: thêm ${add}, cập nhật ${upd}`);

// 4) nhân viên mẫu NV001–NV009, NV011 → Nghỉ (không xoá, bật lại được). NV010 là tài khoản thử của chủ xe, giữ nguyên.
const mau = ['NV001', 'NV002', 'NV003', 'NV004', 'NV005', 'NV006', 'NV007', 'NV008', 'NV009', 'NV011'];
const { data: m } = await sb.from('nhan_vien').update({ trang_thai: 'Nghỉ' }).in('ma_nv', mau).select('ma_nv');
console.log('đã chuyển nhân viên mẫu sang Nghỉ:', (m || []).length);

// 5) điểm đón của từng xe (gom từ danh sách nhân viên, xếp theo giờ đón) + SĐT tài xế (sheet "DS điểm đón")
const TAI_XE = { XE01: '0869284684', XE02: '0888589909', XE03: '0934156596' };
for (const ma of Object.keys(PLATE)) {
  const pts = {};
  for (const x of ds.filter(v => v.xe === ma && v.diem)) {
    const k = x.diem; // cùng một điểm đón thì gộp, lấy giờ sớm nhất
    if (!pts[k] || (x.gio && x.gio < pts[k].gio)) pts[k] = { ten: x.diem, quan: x.quan, gio: x.gio || '' };
  }
  const list = Object.values(pts).sort((a, b) => (a.gio || '99').localeCompare(b.gio || '99') || a.ten.localeCompare(b.ten)).map((p, i) => ({ ma_xe: ma, thu_tu: i + 1, ten: p.ten, quan: p.quan, gio_don: p.gio }));
  await sb.from('xe_diem_don').delete().eq('ma_xe', ma);
  if (list.length) { const { error } = await sb.from('xe_diem_don').insert(list); if (error) throw error; }
  await sb.from('xe').update({ sdt_tai_xe: TAI_XE[ma] }).eq('ma_xe', ma);
  console.log(ma, list.map(p => `${p.gio_don} ${p.ten}`).join(' → '));
}
