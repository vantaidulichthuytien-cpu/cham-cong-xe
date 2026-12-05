// Cổng API duy nhất: POST /api  { action: ... } (nhân viên: register/me/scan/selfie · quản lý: admin_* / tk_* / doi_mk)
import crypto from 'node:crypto';
import {
  sb, fail, normId, normalizePhone, toNum, vn, parseHHmm, parseDays, makeSignature, readConfig, logNhatKy, rateCount, rateAdd,
  reevaluateTrip, danhGiaLai, ST_WAIT, ST_SUS, TZ
} from './_lib.js';

// ---------- Nhân viên ----------
async function findEmployeeByDevice(deviceId) {
  const id = String(deviceId || '').trim();
  if (id.length < 16) return null;
  const { data } = await sb.from('nhan_vien').select('*').eq('device_id', id).maybeSingle();
  return data;
}

async function handleRegister(req) {
  const clientId = String(req.clientId || '').slice(0, 64);
  const maNV = normId(req.maNV), phone = normalizePhone(req.phone);
  if (!clientId || !maNV || !phone) return fail('THIEU_THONG_TIN', 'Vui lòng nhập Mã nhân viên và số điện thoại.');
  const kClient = 'rl_c_' + clientId, kNV = 'rl_n_' + maNV;
  if ((await rateCount(kClient)) >= 5 || (await rateCount(kNV)) >= 10) {
    await logNhatKy('DANG_KY_BI_KHOA', `${maNV} client=${clientId.slice(0, 8)}`);
    return fail('QUA_NHIEU_LAN', 'Bạn nhập sai quá nhiều lần. Vui lòng thử lại sau 1 giờ hoặc liên hệ nhà xe.');
  }
  const { data: list } = await sb.from('nhan_vien').select('*').eq('ma_nv', maNV);
  // Mã NV là khóa. Lần đầu chưa có số điện thoại thì lưu luôn số vừa nhập; đã có số thì số nhập phải trùng.
  const emp = (list || [])[0];
  const stored = emp ? normalizePhone(emp.so_dien_thoai) : '';
  if (!emp || (stored && stored !== phone)) {
    await rateAdd(kClient); await rateAdd(kNV);
    await logNhatKy('DANG_KY_SAI', `${maNV} client=${clientId.slice(0, 8)}`);
    return fail('SAI_THONG_TIN', 'Mã NV hoặc số điện thoại không đúng.');
  }
  if (!stored) {
    if (!/^0\d{9,10}$/.test(phone)) return fail('SDT_SAI', 'Số điện thoại chưa đúng. Vui lòng nhập 10 số, ví dụ 0912345678.');
    const { data: dupPhone } = await sb.from('nhan_vien').select('ma_nv').eq('so_dien_thoai', phone).neq('ma_nv', maNV).limit(1);
    if (dupPhone && dupPhone.length) {
      await logNhatKy('DANG_KY_SDT_TRUNG', `${maNV} dùng số đã có ở ${dupPhone[0].ma_nv}`);
      return fail('SDT_TRUNG', 'Số điện thoại này đã được dùng cho một mã nhân viên khác. Vui lòng liên hệ nhà xe.');
    }
  }
  if (String(emp.trang_thai).trim() === 'Nghỉ') return fail('NGHI_VIEC', 'Nhân viên này đang ở trạng thái nghỉ. Vui lòng liên hệ nhà xe.');
  const hasDevice = String(emp.device_id || '').trim() !== '';
  if (hasDevice && !emp.cho_phep_dang_ky_lai) {
    await logNhatKy('DANG_KY_MAY_KHAC', `${maNV} đã có máy, bị từ chối. client=${clientId.slice(0, 8)}`);
    return fail('MAY_KHAC', 'Mã nhân viên này đã đăng ký trên điện thoại khác. Vui lòng liên hệ nhà xe.');
  }
  const deviceId = crypto.randomUUID();
  // Cập nhật có điều kiện để 2 máy không đăng ký cùng lúc
  let q = sb.from('nhan_vien').update({ device_id: deviceId, ngay_dang_ky: new Date().toISOString(), cho_phep_dang_ky_lai: false, ...(stored ? {} : { so_dien_thoai: phone }) }).eq('ma_nv', emp.ma_nv);
  q = hasDevice ? q.eq('device_id', emp.device_id) : q.is('device_id', null);
  const { data: upd } = await q.select('ma_nv');
  if (!upd || !upd.length) return fail('LOI_HE_THONG', 'Hệ thống đang bận. Vui lòng thử lại.');
  await logNhatKy('DANG_KY', emp.ma_nv + (stored ? '' : ' (lưu số điện thoại lần đầu)') + (hasDevice ? ' (đăng ký lại theo cho phép của admin)' : ''));
  return { ok: true, deviceId, hoTen: emp.ho_ten, maNV: emp.ma_nv };
}

async function handleMe(req) {
  const emp = await findEmployeeByDevice(req.deviceId);
  if (!emp) {
    if (req.deviceId) await logNhatKy('DEVICE_LA', 'me: ' + String(req.deviceId).slice(0, 12));
    return fail('CHUA_DANG_KY', 'Máy này chưa đăng ký.');
  }
  return { ok: true, hoTen: emp.ho_ten, maNV: emp.ma_nv };
}

// ---------- Quét QR ----------
async function findShift(maXe, now, cfg) {
  const t = vn(now), nowMin = parseHHmm(t.hhmm), tol = cfg.SoPhutDungSai;
  const { data } = await sb.from('lich_chuyen').select('*').eq('ma_xe', maXe);
  return (data || []).find(l => {
    if (!parseDays(l.cac_ngay).includes(t.wd)) return false;
    const s = parseHHmm(l.gio_bat_dau), e = parseHHmm(l.gio_ket_thuc);
    return !Number.isNaN(s) && !Number.isNaN(e) && nowMin >= s - tol && nowMin <= e + tol;
  }) || null;
}

async function handleScan(req) {
  const cfg = await readConfig();
  const now = new Date();
  const { data: xe } = await sb.from('xe').select('*').ilike('ma_xe', normId(req.xe) || '-').maybeSingle();
  if (!xe || String(req.k || '') !== makeSignature(xe.ma_xe, xe.phien_ban_ma, xe.ma_bi_mat)) {
    await logNhatKy('QR_SAI', `xe=${req.xe} dev=${String(req.deviceId || '').slice(0, 8)}`);
    return fail('QR_SAI', 'Mã QR không hợp lệ hoặc đã hết hạn.');
  }
  const emp = await findEmployeeByDevice(req.deviceId);
  if (!emp) {
    if (req.deviceId) await logNhatKy('DEVICE_LA', 'DeviceID không có trong hệ thống: ' + String(req.deviceId).slice(0, 12));
    return fail('CHUA_DANG_KY', 'Máy này chưa đăng ký. Vui lòng đăng ký bằng Mã NV và số điện thoại.');
  }
  if (String(emp.trang_thai).trim() === 'Nghỉ') return fail('NGHI_VIEC', 'Nhân viên này đang ở trạng thái nghỉ. Vui lòng liên hệ nhà xe.');

  const lat = Number(req.lat), lng = Number(req.lng);
  if (req.lat == null || req.lng == null || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return fail('KHONG_CO_VI_TRI', 'Không lấy được vị trí. Chưa thể chấm công.');
  }
  const acc = Number(req.accuracy);
  const speed = (req.speed == null || !Number.isFinite(Number(req.speed))) ? null : Number(req.speed);
  const posTs = Number(req.posTimestamp);
  const age = Number.isFinite(posTs) && posTs > 0 ? Math.max(0, (now.getTime() - posTs) / 1000) : null;

  const shift = await findShift(xe.ma_xe, now, cfg);
  if (!shift) return fail('NGOAI_GIO', 'Ngoài giờ chuyến xe.');

  const ngay = vn(now).day, maNV = normId(emp.ma_nv);
  const row = {
    thoi_gian: now.toISOString(), ngay, ma_xe: xe.ma_xe, bien_so: xe.bien_so, ca: shift.ca, ma_nv: maNV,
    ho_ten: emp.ho_ten, cong_ty: emp.cong_ty, lat, lng, do_chinh_xac: Number.isFinite(acc) ? acc : 0, toc_do: speed,
    so_hang_xom: 0, trang_thai: ST_WAIT, ly_do: '', link_maps: `https://www.google.com/maps?q=${lat},${lng}`,
    tuoi_vi_tri: age == null ? null : Math.round(age), can_selfie: false, tinh_cong: 0
  };
  const { data: other } = await sb.from('cham_cong').select('ma_xe,thoi_gian').eq('ngay', ngay).eq('ca', shift.ca).eq('ma_nv', maNV).neq('ma_xe', xe.ma_xe).limit(1);
  if (other && other.length) {
    await logNhatKy('QUET_2_XE', `${maNV} đã chấm ${other[0].ma_xe}, quét thêm ${xe.ma_xe} ca ${shift.ca}`);
    return fail('DA_CHAM_XE_KHAC', `Bạn đã chấm công ca ${shift.ca} hôm nay trên xe ${other[0].ma_xe} lúc ${vn(new Date(other[0].thoi_gian)).hhmm}. Nếu quét nhầm xe, vui lòng báo nhà xe.`);
  }
  const { data: ins, error } = await sb.from('cham_cong').insert(row).select('id').single();
  if (error) {
    if (error.code === '23505') {
      const { data: dup } = await sb.from('cham_cong').select('thoi_gian').eq('ngay', ngay).eq('ma_xe', xe.ma_xe).eq('ca', shift.ca).eq('ma_nv', maNV).maybeSingle();
      const f = fail('DA_CHAM', `Bạn đã chấm công lúc ${dup ? vn(new Date(dup.thoi_gian)).hhmm : ''}.`);
      return { ...f, gio: dup ? vn(new Date(dup.thoi_gian)).hhmm : '', hoTen: emp.ho_ten, bienSo: xe.bien_so, ca: shift.ca };
    }
    throw error;
  }
  const res = await reevaluateTrip(xe.ma_xe, ngay, shift.ca, cfg);
  const mine = res[ins.id] || { status: ST_WAIT, reason: '' };
  const canSelfie = mine.status === ST_SUS || (Math.random() * 100 < cfg.TiLeSelfie);
  if (canSelfie) await sb.from('cham_cong').update({ can_selfie: true }).eq('id', ins.id);
  await logNhatKy('QUET', `${maNV} ${xe.ma_xe} ${shift.ca} → ${mine.status}`);
  return { ok: true, hoTen: emp.ho_ten, bienSo: xe.bien_so, ca: shift.ca, gio: vn(now).hhmm, trangThai: mine.status, canSelfie, scanId: `${now.getTime()}|${maNV}` };
}

// ---------- Selfie ----------
async function handleSelfie(req) {
  const emp = await findEmployeeByDevice(req.deviceId);
  if (!emp) return fail('CHUA_DANG_KY', 'Máy này chưa đăng ký.');
  const parts = String(req.scanId || '').split('|'), ms = Number(parts[0]);
  if (parts.length !== 2 || !Number.isFinite(ms) || normId(parts[1]) !== normId(emp.ma_nv)) return fail('SCAN_SAI', 'Không tìm thấy lượt chấm công.');
  const b64 = String(req.image || '').replace(/^data:image\/\w+;base64,/, '');
  if (!b64 || b64.length > 900000) return fail('ANH_SAI', 'Ảnh không hợp lệ hoặc quá lớn.');
  const { data: r } = await sb.from('cham_cong').select('*').eq('thoi_gian', new Date(ms).toISOString()).eq('ma_nv', normId(emp.ma_nv)).maybeSingle();
  if (!r) return fail('SCAN_SAI', 'Không tìm thấy lượt chấm công.');
  if (String(r.anh_selfie || '').trim()) return { ok: true, trangThai: r.trang_thai, daCo: true };
  if (Date.now() - ms > 3 * 3600 * 1000) return fail('QUA_HAN', 'Đã quá hạn gửi ảnh cho lượt này.');
  const path = `${r.ngay}/${r.ma_xe}_${r.ca}_${normId(emp.ma_nv)}.jpg`;
  const { error } = await sb.storage.from('anh-selfie').upload(path, Buffer.from(b64, 'base64'), { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
  await sb.from('cham_cong').update({ anh_selfie: path }).eq('id', r.id);
  const res = await reevaluateTrip(r.ma_xe, r.ngay, r.ca);
  await logNhatKy('SELFIE', `${normId(emp.ma_nv)} ${path}`);
  return { ok: true, trangThai: (res[r.id] || {}).status || r.trang_thai };
}

// ---------- Quản trị: tài khoản & phân quyền ----------
// Vai trò: chu (toàn quyền) · quanly (xem + duyệt) · ketoan (chỉ xem, không thấy ảnh/vị trí)
const ROLE_LABEL = { chu: 'Chủ xe', quanly: 'Quản lý', ketoan: 'Kế toán' };
const hashPw = (pw, salt) => new Promise((res, rej) => crypto.scrypt(String(pw), salt, 32, { N: 16384 }, (e, k) => (e ? rej(e) : res(k.toString('hex')))));
const sign = payload => crypto.createHmac('sha256', process.env.ADMIN_TOKEN_SECRET).update(payload).digest('hex');
const userView = u => ({ id: u.id, tenDangNhap: u.ten_dang_nhap, hoTen: u.ho_ten, vaiTro: u.vai_tro, vaiTroTen: ROLE_LABEL[u.vai_tro], hoatDong: u.hoat_dong, dangNhapCuoi: u.dang_nhap_cuoi ? vn(new Date(u.dang_nhap_cuoi)).full : '' });

function makeToken(user) {
  const p = Buffer.from(JSON.stringify({ u: user.ten_dang_nhap, e: Date.now() + 12 * 3600e3 })).toString('base64url');
  return `${p}.${sign(p)}`;
}
/** Kiểm tra phiên + quyền. Trả {ok:true,user} hoặc lỗi để trả thẳng cho trình duyệt. */
async function auth(req, roles) {
  const [p, sig] = String(req.token || '').split('.');
  if (!p || !sig) return fail('HET_PHIEN', 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.');
  const good = sign(p);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return fail('HET_PHIEN', 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.');
  let info; try { info = JSON.parse(Buffer.from(p, 'base64url').toString()); } catch { return fail('HET_PHIEN', 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.'); }
  if (!info.e || info.e < Date.now()) return fail('HET_PHIEN', 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.');
  const { data: user } = await sb.from('tai_khoan').select('*').eq('ten_dang_nhap', info.u).maybeSingle();
  if (!user || !user.hoat_dong) return fail('HET_PHIEN', 'Tài khoản đã bị khóa hoặc không còn tồn tại.');
  if (roles && !roles.includes(user.vai_tro)) return fail('KHONG_CO_QUYEN', 'Tài khoản của bạn không có quyền thực hiện thao tác này.');
  return { ok: true, user };
}

async function handleAdminLogin(req) {
  if (!process.env.ADMIN_TOKEN_SECRET) return fail('LOI_HE_THONG', 'Hệ thống chưa cấu hình đăng nhập.');
  const name = String(req.username || '').trim().toLowerCase(), key = 'rl_adm_' + name;
  if ((await rateCount(key)) >= 8 || (await rateCount('rl_adm_all')) >= 60) return fail('QUA_NHIEU_LAN', 'Nhập sai quá nhiều lần. Vui lòng thử lại sau 1 giờ.');
  const { data: user } = await sb.from('tai_khoan').select('*').eq('ten_dang_nhap', name).maybeSingle();
  // luôn băm 1 lần để thời gian phản hồi không lộ tên đăng nhập có tồn tại hay không
  const calc = await hashPw(req.password || '', user ? user.muoi : 'khong-ton-tai');
  const ok = user && user.hoat_dong && user.mat_khau_bam.length === calc.length && crypto.timingSafeEqual(Buffer.from(user.mat_khau_bam), Buffer.from(calc));
  if (!ok) {
    await rateAdd(key); await rateAdd('rl_adm_all');
    await logNhatKy('ADMIN_SAI_MAT_KHAU', `Đăng nhập sai: ${name.slice(0, 30)}`);
    return fail('SAI_MAT_KHAU', 'Tên đăng nhập hoặc mật khẩu không đúng.');
  }
  await sb.from('tai_khoan').update({ dang_nhap_cuoi: new Date().toISOString() }).eq('id', user.id);
  await logNhatKy('ADMIN_DANG_NHAP', `${user.ten_dang_nhap} (${ROLE_LABEL[user.vai_tro]})`);
  return { ok: true, token: makeToken(user), user: userView(user) };
}

async function handleAdminData(req) {
  const a = await auth(req, ['chu', 'quanly', 'ketoan']); if (!a.ok) return a;
  const hideSensitive = a.user.vai_tro === 'ketoan'; // kế toán không cần ảnh và vị trí của nhân viên
  const today = vn(new Date()).day;
  let from = String(req.from || ''), to = String(req.to || '');
  if (!from || !to) {
    const month = String(req.month || today.slice(0, 7));
    if (!/^\d{4}-\d{2}$/.test(month)) return fail('THANG_SAI', 'Tháng không đúng dạng yyyy-MM.');
    const [y, m] = month.split('-').map(Number);
    from = `${month}-01`; to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  }
  const okDay = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  if (!okDay(from) || !okDay(to) || from > to) return fail('NGAY_SAI', 'Khoảng ngày không hợp lệ.');
  if ((Date.parse(to) - Date.parse(from)) / 86400000 > 400) return fail('NGAY_SAI', 'Chỉ xem tối đa khoảng 13 tháng mỗi lần.');
  if (from <= today && today <= to) await danhGiaLai();
  const { data } = await sb.from('cham_cong').select('*').gte('ngay', from).lte('ngay', to).order('thoi_gian', { ascending: false }).limit(10000);
  const rows = data || [];
  const urls = {};
  const paths = hideSensitive ? [] : rows.map(r => r.anh_selfie).filter(Boolean);
  if (paths.length) {
    const { data: signed } = await sb.storage.from('anh-selfie').createSignedUrls(paths, 3600);
    (signed || []).forEach(x => { if (x.signedUrl) urls[x.path] = x.signedUrl; });
  }
  const { data: emps } = await sb.from('nhan_vien').select('ma_nv,ho_ten,cong_ty,trang_thai,so_dien_thoai,bo_phan,diem_don,ngay_dang_ky,device_id,cho_phep_dang_ky_lai,xe_mac_dinh,diem_don_ten,gio_don,chuc_nang').order('ma_nv');
  const { data: dsXe } = await sb.from('xe').select('ma_xe,bien_so,sdt_tai_xe').order('ma_xe');
  const { data: diemDon } = await sb.from('xe_diem_don').select('id,ma_xe,thu_tu,ten,quan,gio_don').order('gio_don').order('thu_tu');
  const { data: lich } = await sb.from('lich_chuyen').select('id,ma_xe,tuyen,ca,gio_bat_dau,gio_ket_thuc,cac_ngay').order('ma_xe').order('gio_bat_dau');
  const { data: cts } = await sb.from('cong_ty').select('*').order('ten');
  return {
    ok: true, from, to, capNhat: vn(new Date()).full, user: userView(a.user),
    congTy: (cts || []).map(c => ({ ten: c.ten, tenNgan: c.ten_ngan, diaChi: c.dia_chi, quyMo: c.quy_mo, loaiHinh: c.loai_hinh, website: c.website, logo: c.logo_url })),
    nhanVien: (emps || []).filter(e => String(e.trang_thai).trim() !== 'Nghỉ').map(e => ({ maNV: e.ma_nv, hoTen: e.ho_ten, congTy: e.cong_ty })),
    danhSachXe: (dsXe || []).map(x => ({ maXe: x.ma_xe, bienSo: x.bien_so, sdtTaiXe: hideSensitive ? '' : (x.sdt_tai_xe || ''),
      diemDon: (diemDon || []).filter(d => d.ma_xe === x.ma_xe).map(d => ({ id: d.id, ten: d.ten, quan: d.quan, gio: d.gio_don, soNguoi: (emps || []).filter(e => e.xe_mac_dinh === x.ma_xe && String(e.trang_thai).trim() !== 'Nghỉ' && String(e.diem_don_ten || '').startsWith(d.ten)).length })), lich: (lich || []).filter(l => l.ma_xe === x.ma_xe).map(l => ({ id: l.id, tuyen: l.tuyen, ca: l.ca, batDau: l.gio_bat_dau, ketThuc: l.gio_ket_thuc, ngay: l.cac_ngay })) })),
    danhSachNhanVien: (emps || []).map(e => ({ maNV: e.ma_nv, hoTen: e.ho_ten, congTy: e.cong_ty, boPhan: e.bo_phan, trangThai: e.trang_thai, daDangKy: !!e.device_id, choDangKyLai: !!e.cho_phep_dang_ky_lai, xeMacDinh: e.xe_mac_dinh || '', gioDon: e.gio_don || '', chucNang: e.chuc_nang || '',
      sdt: hideSensitive ? '' : e.so_dien_thoai, diemDon: hideSensitive ? '' : (e.diem_don_ten || '') })),
    rows: rows.map(r => ({
      row: r.id, thoiGian: vn(new Date(r.thoi_gian)).full, ngay: r.ngay, maXe: r.ma_xe, bienSo: r.bien_so, ca: r.ca,
      maNV: r.ma_nv, hoTen: r.ho_ten, congTy: r.cong_ty, trangThai: r.trang_thai, lyDo: r.ly_do,
      anh: hideSensitive ? '' : (r.anh_selfie ? (urls[r.anh_selfie] || '') : ''), admin: r.admin_duyet,
      mapUrl: hideSensitive ? '' : r.link_maps, tinhCong: r.tinh_cong === 1 ? 1 : 0, hangXom: r.so_hang_xom
    }))
  };
}

async function handleAdminDuyet(req) {
  const a = await auth(req, ['chu', 'quanly']); if (!a.ok) return a;
  const value = String(req.value || '');
  if (!['Chấp nhận', 'Từ chối', ''].includes(value)) return fail('GIA_TRI_SAI', 'Giá trị duyệt không hợp lệ.');
  const { data: r } = await sb.from('cham_cong').update({ admin_duyet: value }).eq('id', Number(req.id)).select('*').maybeSingle();
  if (!r) return fail('KHONG_THAY', 'Không tìm thấy lượt chấm công.');
  const res = await reevaluateTrip(r.ma_xe, r.ngay, r.ca);
  await logNhatKy('ADMIN_DUYET', `${a.user.ten_dang_nhap}: ${r.ma_nv} ${r.ngay} ${r.ma_xe} ${r.ca} → ${value || '(bỏ duyệt)'}`);
  const x = res[r.id] || {};
  return { ok: true, trangThai: x.status || r.trang_thai, tinhCong: x.tinhCong ?? r.tinh_cong, lyDo: x.reason ?? r.ly_do, admin: value };
}

async function handleAdminQr(req) {
  const a = await auth(req, ['chu']); if (!a.ok) return a;
  const cfg = await readConfig();
  const { data } = await sb.from('xe').select('*').order('ma_xe');
  return { ok: true, xe: (data || []).map(x => ({ maXe: x.ma_xe, bienSo: x.bien_so, url: `${cfg.UrlTrangWeb}?xe=${encodeURIComponent(x.ma_xe)}&k=${makeSignature(x.ma_xe, x.phien_ban_ma, x.ma_bi_mat)}` })) };
}

// ---------- Quản lý tài khoản (chỉ Chủ xe) ----------
const okName = n => /^[a-z0-9._-]{3,30}$/.test(n);
const okPass = p => typeof p === 'string' && p.length >= 8 && p.length <= 100;

async function otherActiveOwners(exceptId) {
  const { data } = await sb.from('tai_khoan').select('id').eq('vai_tro', 'chu').eq('hoat_dong', true).neq('id', exceptId);
  return (data || []).length;
}

async function handleTkList(req) {
  const a = await auth(req, ['chu']); if (!a.ok) return a;
  const { data } = await sb.from('tai_khoan').select('*').order('id');
  return { ok: true, taiKhoan: (data || []).map(userView), vaiTro: ROLE_LABEL };
}
async function handleTkCreate(req) {
  const a = await auth(req, ['chu']); if (!a.ok) return a;
  const name = String(req.tenDangNhap || '').trim().toLowerCase(), role = String(req.vaiTro || '');
  if (!okName(name)) return fail('TEN_SAI', 'Tên đăng nhập gồm 3–30 ký tự: chữ thường không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới.');
  if (!ROLE_LABEL[role]) return fail('VAI_TRO_SAI', 'Vai trò không hợp lệ.');
  if (!okPass(req.matKhau)) return fail('MAT_KHAU_YEU', 'Mật khẩu cần ít nhất 8 ký tự.');
  const muoi = crypto.randomBytes(16).toString('hex');
  const { error } = await sb.from('tai_khoan').insert({ ten_dang_nhap: name, ho_ten: String(req.hoTen || '').trim().slice(0, 80), vai_tro: role, muoi, mat_khau_bam: await hashPw(req.matKhau, muoi) });
  if (error) return error.code === '23505' ? fail('TRUNG_TEN', 'Tên đăng nhập này đã có người dùng.') : fail('LOI_HE_THONG', 'Không tạo được tài khoản.');
  await logNhatKy('TK_TAO', `${a.user.ten_dang_nhap} tạo ${name} (${ROLE_LABEL[role]})`);
  return { ok: true };
}
async function handleTkUpdate(req) {
  const a = await auth(req, ['chu']); if (!a.ok) return a;
  const { data: u } = await sb.from('tai_khoan').select('*').eq('id', Number(req.id)).maybeSingle();
  if (!u) return fail('KHONG_THAY', 'Không tìm thấy tài khoản.');
  const role = req.vaiTro == null ? u.vai_tro : String(req.vaiTro), active = req.hoatDong == null ? u.hoat_dong : !!req.hoatDong;
  if (!ROLE_LABEL[role]) return fail('VAI_TRO_SAI', 'Vai trò không hợp lệ.');
  if (u.vai_tro === 'chu' && u.hoat_dong && (role !== 'chu' || !active) && (await otherActiveOwners(u.id)) < 1) {
    return fail('CAN_CHU_XE', 'Phải còn ít nhất một Chủ xe đang hoạt động. Hãy tạo Chủ xe khác trước.');
  }
  const patch = { vai_tro: role, hoat_dong: active };
  if (req.hoTen != null) patch.ho_ten = String(req.hoTen).trim().slice(0, 80);
  await sb.from('tai_khoan').update(patch).eq('id', u.id);
  await logNhatKy('TK_SUA', `${a.user.ten_dang_nhap} sửa ${u.ten_dang_nhap}: vai trò ${ROLE_LABEL[role]}, ${active ? 'hoạt động' : 'đã khóa'}`);
  return { ok: true };
}
async function handleTkReset(req) {
  const a = await auth(req, ['chu']); if (!a.ok) return a;
  if (!okPass(req.matKhau)) return fail('MAT_KHAU_YEU', 'Mật khẩu cần ít nhất 8 ký tự.');
  const { data: u } = await sb.from('tai_khoan').select('id,ten_dang_nhap').eq('id', Number(req.id)).maybeSingle();
  if (!u) return fail('KHONG_THAY', 'Không tìm thấy tài khoản.');
  const muoi = crypto.randomBytes(16).toString('hex');
  await sb.from('tai_khoan').update({ muoi, mat_khau_bam: await hashPw(req.matKhau, muoi) }).eq('id', u.id);
  await logNhatKy('TK_DAT_LAI_MK', `${a.user.ten_dang_nhap} đặt lại mật khẩu cho ${u.ten_dang_nhap}`);
  return { ok: true };
}
async function handleDoiMk(req) {
  const a = await auth(req); if (!a.ok) return a;
  if (!okPass(req.matKhauMoi)) return fail('MAT_KHAU_YEU', 'Mật khẩu mới cần ít nhất 8 ký tự.');
  const calc = await hashPw(req.matKhauCu || '', a.user.muoi);
  if (calc.length !== a.user.mat_khau_bam.length || !crypto.timingSafeEqual(Buffer.from(calc), Buffer.from(a.user.mat_khau_bam))) return fail('SAI_MAT_KHAU', 'Mật khẩu hiện tại không đúng.');
  const muoi = crypto.randomBytes(16).toString('hex');
  await sb.from('tai_khoan').update({ muoi, mat_khau_bam: await hashPw(req.matKhauMoi, muoi) }).eq('id', a.user.id);
  await logNhatKy('TK_DOI_MK', a.user.ten_dang_nhap);
  return { ok: true };
}

// ---------- Quản lý nhân viên / xe / lịch chạy ----------
const ID_RE = /^[A-Z0-9._-]{2,20}$/;
const txt = (v, n) => String(v ?? '').trim().slice(0, n);

async function handleNvSave(req) {
  const a = await auth(req, ['chu', 'quanly']); if (!a.ok) return a;
  const maNV = normId(req.maNV);
  if (!ID_RE.test(maNV)) return fail('MA_SAI', 'Mã nhân viên gồm 2–20 ký tự: chữ, số, dấu chấm, gạch ngang hoặc gạch dưới (vd: NV012).');
  const { data: cur } = await sb.from('nhan_vien').select('ma_nv').eq('ma_nv', maNV).maybeSingle();
  const trangThai = req.trangThai == null ? undefined : String(req.trangThai).trim();
  if (trangThai !== undefined && !['Đang đi', 'Nghỉ'].includes(trangThai)) return fail('TRANG_THAI_SAI', 'Trạng thái chỉ là "Đang đi" hoặc "Nghỉ".');
  const f = {};
  if (req.hoTen != null) f.ho_ten = txt(req.hoTen, 80);
  if (req.sdt != null) f.so_dien_thoai = normalizePhone(req.sdt);
  if (req.congTy != null) f.cong_ty = txt(req.congTy, 120);
  if (req.boPhan != null) f.bo_phan = txt(req.boPhan, 80);
  if (req.diemDon != null) f.diem_don_ten = txt(req.diemDon, 160);
  if (req.gioDon != null) f.gio_don = txt(req.gioDon, 5);
  if (req.xeMacDinh != null) {
    const mx = normId(req.xeMacDinh);
    if (mx) { const { data: okx } = await sb.from('xe').select('ma_xe').eq('ma_xe', mx).maybeSingle(); if (!okx) return fail('XE_SAI', 'Xe này không có trong danh sách xe.'); }
    f.xe_mac_dinh = mx;
  }
  if (trangThai !== undefined) f.trang_thai = trangThai;
  if (req.choDangKyLai != null) f.cho_phep_dang_ky_lai = !!req.choDangKyLai;
  if (req.tao) {
    if (cur) return fail('TRUNG_MA', 'Mã nhân viên này đã có.');
    if (!f.ho_ten) return fail('THIEU_TEN', 'Vui lòng nhập họ tên.');
    if (f.so_dien_thoai === undefined || !/^0\d{9,10}$/.test(f.so_dien_thoai)) return fail('SDT_SAI', 'Số điện thoại chưa đúng (10–11 số). Nhân viên dùng số này để đăng ký điện thoại.');
    const { error } = await sb.from('nhan_vien').insert({ ma_nv: maNV, trang_thai: 'Đang đi', ...f });
    if (error) return fail('LOI_HE_THONG', 'Không thêm được nhân viên.');
    await logNhatKy('NV_THEM', `${a.user.ten_dang_nhap} thêm ${maNV} ${f.ho_ten}`);
    return { ok: true };
  }
  if (!cur) return fail('KHONG_THAY', 'Không tìm thấy nhân viên.');
  if (f.ho_ten === '') return fail('THIEU_TEN', 'Họ tên không được để trống.');
  if (f.so_dien_thoai && !/^0\d{9,10}$/.test(f.so_dien_thoai)) return fail('SDT_SAI', 'Số điện thoại chưa đúng (10–11 số).');
  if (Object.keys(f).length) await sb.from('nhan_vien').update(f).eq('ma_nv', maNV);
  await logNhatKy('NV_SUA', `${a.user.ten_dang_nhap} sửa ${maNV}: ${Object.keys(f).join(', ')}`);
  return { ok: true };
}

async function handleXeSave(req) {
  const a = await auth(req, ['chu']); if (!a.ok) return a;
  const maXe = normId(req.maXe);
  if (!ID_RE.test(maXe)) return fail('MA_SAI', 'Mã xe gồm 2–20 ký tự: chữ, số, dấu chấm, gạch ngang hoặc gạch dưới (vd: XE03).');
  const bienSo = txt(req.bienSo, 20).toUpperCase();
  const { data: cur } = await sb.from('xe').select('ma_xe').eq('ma_xe', maXe).maybeSingle();
  if (req.tao) {
    if (cur) return fail('TRUNG_MA', 'Mã xe này đã có.');
    if (!bienSo) return fail('THIEU_BIEN_SO', 'Vui lòng nhập biển số xe.');
    const { error } = await sb.from('xe').insert({ ma_xe: maXe, bien_so: bienSo, ma_bi_mat: crypto.randomBytes(16).toString('hex'), phien_ban_ma: 1 });
    if (error) return fail('LOI_HE_THONG', 'Không thêm được xe.');
    await logNhatKy('XE_THEM', `${a.user.ten_dang_nhap} thêm ${maXe} ${bienSo}`);
    return { ok: true };
  }
  if (!cur) return fail('KHONG_THAY', 'Không tìm thấy xe.');
  if (!bienSo) return fail('THIEU_BIEN_SO', 'Biển số không được để trống.');
  await sb.from('xe').update({ bien_so: bienSo }).eq('ma_xe', maXe);
  await logNhatKy('XE_SUA', `${a.user.ten_dang_nhap} sửa ${maXe}: biển số ${bienSo}`);
  return { ok: true };
}

async function handleLichSave(req) {
  const a = await auth(req, ['chu']); if (!a.ok) return a;
  const maXe = normId(req.maXe), ca = String(req.ca || '');
  const { data: xe } = await sb.from('xe').select('ma_xe').eq('ma_xe', maXe).maybeSingle();
  if (!xe) return fail('KHONG_THAY', 'Không tìm thấy xe.');
  if (!['Sáng', 'Chiều'].includes(ca)) return fail('CA_SAI', 'Ca phải là Sáng hoặc Chiều.');
  const s0 = parseHHmm(req.batDau), e0 = parseHHmm(req.ketThuc);
  if (Number.isNaN(s0) || Number.isNaN(e0) || s0 >= e0 || s0 > 1439 || e0 > 1439) return fail('GIO_SAI', 'Giờ không đúng. Giờ bắt đầu phải trước giờ kết thúc (vd: 05:00 và 07:00).');
  const ngay = txt(req.ngay, 40) || 'T2-T7';
  if (!parseDays(ngay).length) return fail('NGAY_SAI', 'Ngày chạy không đúng. Ví dụ: T2-T7, T2-CN hoặc T2,T4,T6.');
  const hh = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const row = { ma_xe: maXe, tuyen: txt(req.tuyen, 120), ca, gio_bat_dau: hh(s0), gio_ket_thuc: hh(e0), cac_ngay: ngay };
  if (req.id) { const { error } = await sb.from('lich_chuyen').update(row).eq('id', Number(req.id)); if (error) return fail('LOI_HE_THONG', 'Không lưu được.'); }
  else { const { error } = await sb.from('lich_chuyen').insert(row); if (error) return fail('LOI_HE_THONG', 'Không lưu được.'); }
  await logNhatKy('LICH_LUU', `${a.user.ten_dang_nhap}: ${maXe} ${ca} ${row.gio_bat_dau}-${row.gio_ket_thuc} ${ngay}`);
  return { ok: true };
}
async function handleLichXoa(req) {
  const a = await auth(req, ['chu']); if (!a.ok) return a;
  await sb.from('lich_chuyen').delete().eq('id', Number(req.id));
  await logNhatKy('LICH_XOA', `${a.user.ten_dang_nhap} xóa lịch #${Number(req.id)}`);
  return { ok: true };
}

async function handleDiemDonSave(req) {
  const a = await auth(req, ['chu']); if (!a.ok) return a;
  const maXe = normId(req.maXe), ten = txt(req.ten, 120), quan = txt(req.quan, 60), gio = txt(req.gio, 5);
  const { data: xe } = await sb.from('xe').select('ma_xe').eq('ma_xe', maXe).maybeSingle();
  if (!xe) return fail('KHONG_THAY', 'Không tìm thấy xe.');
  if (!ten) return fail('THIEU_TEN', 'Vui lòng nhập tên điểm đón.');
  if (gio && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(gio)) return fail('GIO_SAI', 'Giờ đón không đúng (ví dụ 06:10).');
  if (req.id) {
    const { error } = await sb.from('xe_diem_don').update({ ten, quan, gio_don: gio }).eq('id', Number(req.id)).eq('ma_xe', maXe);
    if (error) return fail('LOI_HE_THONG', 'Không lưu được.');
  } else {
    const { data: last } = await sb.from('xe_diem_don').select('thu_tu').eq('ma_xe', maXe).order('thu_tu', { ascending: false }).limit(1);
    const { error } = await sb.from('xe_diem_don').insert({ ma_xe: maXe, thu_tu: ((last && last[0] && last[0].thu_tu) || 0) + 1, ten, quan, gio_don: gio });
    if (error) return fail('LOI_HE_THONG', 'Không lưu được.');
  }
  await logNhatKy('DIEM_DON_LUU', `${a.user.ten_dang_nhap}: ${maXe} ${gio} ${ten}`);
  return { ok: true };
}
async function handleDiemDonXoa(req) {
  const a = await auth(req, ['chu']); if (!a.ok) return a;
  await sb.from('xe_diem_don').delete().eq('id', Number(req.id));
  await logNhatKy('DIEM_DON_XOA', `${a.user.ten_dang_nhap} xóa điểm đón #${Number(req.id)}`);
  return { ok: true };
}

const ACTIONS = {
  diemdon_save: handleDiemDonSave, diemdon_xoa: handleDiemDonXoa,
  nv_save: handleNvSave, xe_save: handleXeSave, lich_save: handleLichSave, lich_xoa: handleLichXoa,
  register: handleRegister, me: handleMe, scan: handleScan, selfie: handleSelfie,
  admin_login: handleAdminLogin, admin_data: handleAdminData, admin_duyet: handleAdminDuyet, admin_qr: handleAdminQr,
  tk_list: handleTkList, tk_create: handleTkCreate, tk_update: handleTkUpdate, tk_reset: handleTkReset, doi_mk: handleDoiMk
};

export default async function handler(request, response) {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  response.setHeader('Cache-Control', 'no-store');
  if (request.method === 'OPTIONS') return response.status(204).end();
  if (request.method === 'GET') return response.status(200).json({ ok: true, message: 'Cham cong xe API dang chay', time: vn(new Date()).full, tz: TZ });
  let res;
  try {
    const body = typeof request.body === 'string' ? JSON.parse(request.body) : (request.body || {});
    const fn = ACTIONS[body.action];
    res = fn ? await fn(body) : fail('ACTION_SAI', 'Yêu cầu không hợp lệ.');
  } catch (err) {
    console.error(err);
    try { await logNhatKy('LOI', err && err.stack ? err.stack : String(err)); } catch { /* bỏ qua */ }
    res = fail('LOI_HE_THONG', 'Hệ thống đang bận hoặc gặp lỗi. Vui lòng thử lại sau ít giây.');
  }
  return response.status(200).json(res);
}
