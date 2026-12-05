// Thư viện dùng chung cho API chấm công (chạy trên Vercel, dữ liệu ở Supabase).
import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';

export const TZ = 'Asia/Ho_Chi_Minh';
export const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });

export const ST_OK = 'OK', ST_WAIT = 'CHO KIEM TRA', ST_SUS = 'NGHI VAN', ST_REJECT = 'TU CHOI';

export const DEFAULT_CONFIG = {
  BanKinhHangXom: 300, SoPhutHangXom: 3, SoHangXomToiThieu: 2, DoChinhXacToiDa: 200, TiLeSelfie: 20,
  ViTriCuToiDa: 120, BanKinhDiemDonMacDinh: 1000, SoPhutDungSai: 10, UrlTrangWeb: 'https://cham-cong-xe.vercel.app/'
};

export const fail = (code, message) => ({ ok: false, code, message });
export const normId = v => String(v ?? '').trim().toUpperCase();
export const toNum = (v, fb) => { const n = Number(v); return (v === '' || v == null || Number.isNaN(n)) ? fb : n; };

export function normalizePhone(v) {
  let s = String(v ?? '').replace(/[\s.\-()]/g, '');
  if (!s) return '';
  const plus = s[0] === '+';
  s = s.replace(/\D/g, '');
  if (!s) return '';
  if (s.startsWith('0084')) s = '0' + s.slice(4);
  else if (s.startsWith('84') && (plus || s.length >= 11)) s = '0' + s.slice(2);
  else if (s[0] !== '0' && s.length === 9) s = '0' + s;
  return s;
}

// ---------- Thời gian (giờ Việt Nam) ----------
export function vn(date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(date).map(x => [x.type, x.value]));
  const day = `${p.year}-${p.month}-${p.day}`;
  return { day, hhmm: `${p.hour}:${p.minute}`, full: `${day} ${p.hour}:${p.minute}:${p.second}`, wd: new Date(`${day}T00:00:00Z`).getUTCDay() };
}
export function parseHHmm(v) {
  const m = String(v ?? '').trim().match(/^(\d{1,2})[:h.](\d{2})/);
  return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : NaN;
}
const DAY_ORDER = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const DAY_TO_JS = { T2: 1, T3: 2, T4: 3, T5: 4, T6: 5, T7: 6, CN: 0 };
export function parseDays(text) {
  const out = [];
  String(text ?? '').toUpperCase().replace(/\s+/g, '').split(/[,;]/).forEach(part => {
    if (!part) return;
    const ends = part.split('-');
    if (ends.length === 2) {
      const a = DAY_ORDER.indexOf(ends[0]), b = DAY_ORDER.indexOf(ends[1]);
      if (a < 0 || b < 0) return;
      for (let i = a; ; i = (i + 1) % 7) { out.push(DAY_TO_JS[DAY_ORDER[i]]); if (i === b) break; }
    } else if (DAY_ORDER.includes(part)) out.push(DAY_TO_JS[part]);
  });
  return out;
}
export function weekdayOf(day) { return new Date(`${day}T00:00:00Z`).getUTCDay(); }

export function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371000, rad = Math.PI / 180, dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
export const formatDistance = m => m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m) + ' m';
export function median(arr) {
  const a = [...arr].sort((x, y) => x - y), n = a.length;
  return !n ? NaN : n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
}

// ---------- Chữ ký QR (giữ nguyên thuật toán cũ để QR đang dán trên xe vẫn dùng được) ----------
export const makeSignature = (maXe, phienBan, maBiMat) =>
  crypto.createHmac('sha256', String(maBiMat)).update(`${maXe}.${phienBan}`).digest('hex').slice(0, 16);

// ---------- Cấu hình, nhật ký, giới hạn lần ----------
export async function readConfig() {
  const cfg = { ...DEFAULT_CONFIG };
  const { data } = await sb.from('cau_hinh').select('khoa,gia_tri');
  (data || []).forEach(r => {
    if (!(r.khoa in DEFAULT_CONFIG)) return;
    cfg[r.khoa] = r.khoa === 'UrlTrangWeb' ? (String(r.gia_tri).trim() || DEFAULT_CONFIG.UrlTrangWeb) : toNum(r.gia_tri, DEFAULT_CONFIG[r.khoa]);
  });
  return cfg;
}
export async function logNhatKy(hanhDong, chiTiet = '') {
  try { await sb.from('nhat_ky').insert({ hanh_dong: hanhDong, chi_tiet: String(chiTiet).slice(0, 1000) }); } catch { /* bỏ qua */ }
}
export async function rateCount(key) {
  const { data } = await sb.from('gioi_han_lan').select('so_lan,het_han').eq('khoa', key).maybeSingle();
  return data && new Date(data.het_han) > new Date() ? data.so_lan : 0;
}
export async function rateAdd(key) {
  const n = (await rateCount(key)) + 1;
  await sb.from('gioi_han_lan').upsert({ khoa: key, so_lan: n, het_han: new Date(Date.now() + 3600e3).toISOString() });
}

// ---------- Đánh giá chuyến (chống gian lận) – chuyển từ AntiFraud.gs ----------
export function evaluateTripRows(rows, ctx) {
  const cfg = ctx.cfg, windowMs = cfg.SoPhutHangXom * 60000, out = {};
  const active = rows.filter(r => r.admin !== 'Từ chối');
  const tripSmall = active.length < 3;
  rows.forEach(r => {
    const reasons = []; let suspicious = false;
    if (!(r.acc > 0)) { suspicious = true; reasons.push('Độ chính xác vị trí bằng 0 hoặc không có'); }
    else if (r.acc > cfg.DoChinhXacToiDa) { suspicious = true; reasons.push(`Độ chính xác kém (${Math.round(r.acc)} m)`); }
    if (!(r.age >= 0) || r.age > cfg.ViTriCuToiDa) {
      suspicious = true;
      reasons.push(Number.isFinite(r.age) ? `Vị trí đã cũ (${Math.round(r.age)} giây)` : 'Không có thời điểm của vị trí');
    }
    let neighbors = 0;
    active.forEach(o => {
      if (o.key === r.key) return;
      if (Math.abs(o.time - r.time) <= windowMs && haversine(r.lat, r.lng, o.lat, o.lng) <= cfg.BanKinhHangXom) neighbors++;
    });
    // Một điện thoại quét cho nhiều người: hai lượt của hai mã NV khác nhau cách nhau ≤ 2 phút, cùng độ chính xác, cách nhau ≤ 5 m
    const twin = active.find(o => o.key !== r.key && o.maNV !== r.maNV && r.acc > 0 && Math.abs(o.acc - r.acc) < 0.01 && Math.abs(o.time - r.time) <= 120000 && haversine(r.lat, r.lng, o.lat, o.lng) <= 5);
    if (twin) { suspicious = true; reasons.push(`Trùng vị trí và độ chính xác với ${twin.maNV} (nghi một điện thoại quét cho nhiều người)`); }
    const enough = neighbors >= cfg.SoHangXomToiThieu;
    if (!enough) {
      const txt = `${neighbors} người quét gần trong ±${cfg.SoPhutHangXom} phút (cần ${cfg.SoHangXomToiThieu})`;
      if (ctx.finalized) { suspicious = true; reasons.push('Chỉ ' + txt); } else reasons.push('Chờ thêm người: ' + txt);
    }
    if (ctx.finalized && tripSmall) { suspicious = true; reasons.push(`Cả chuyến chỉ có ${active.length} người quét`); }
    if (ctx.isMorning) {
      const dd = ctx.diemDon && ctx.diemDon[r.maNV];
      if (dd) {
        const d = haversine(r.lat, r.lng, dd.lat, dd.lng);
        if (d > dd.radius) { suspicious = true; reasons.push('Cách điểm đón ' + formatDistance(d)); }
      }
    }
    if (ctx.finalized && r.canSelfie && !r.hasSelfie) { suspicious = true; reasons.push('Không chụp ảnh selfie'); }
    let status = suspicious ? ST_SUS : (enough ? ST_OK : ST_WAIT);
    if (r.admin === 'Từ chối') { status = ST_REJECT; reasons.push('Admin từ chối'); }
    const tinhCong = status === ST_OK || ((status === ST_SUS || status === ST_WAIT) && r.admin === 'Chấp nhận');
    out[r.key] = { status, reason: reasons.join('; '), neighbors, tinhCong: tinhCong ? 1 : 0 };
  });
  return out;
}

export function isTripFinalized(ngay, endMin, now) {
  const t = vn(now);
  if (ngay < t.day) return true;
  if (ngay > t.day) return false;
  return parseHHmm(t.hhmm) > endMin;
}

async function buildDiemDonMap(maNVs, cfg) {
  const map = {};
  const { data: emps } = await sb.from('nhan_vien').select('ma_nv,diem_don,ban_kinh_diem_don').in('ma_nv', maNVs);
  for (const emp of emps || []) {
    const parts = String(emp.diem_don || '').split(',');
    let lat = parseFloat(parts[0]), lng = parseFloat(parts[1]);
    if (!(Number.isFinite(lat) && Number.isFinite(lng))) {
      const { data: oks } = await sb.from('cham_cong').select('lat,lng').eq('ma_nv', emp.ma_nv).eq('ca', 'Sáng').eq('trang_thai', ST_OK).order('id').limit(5);
      if (!oks || oks.length < 5) continue;
      lat = median(oks.map(h => h.lat)); lng = median(oks.map(h => h.lng));
      await sb.from('nhan_vien').update({ diem_don: `${lat.toFixed(6)},${lng.toFixed(6)}` }).eq('ma_nv', emp.ma_nv);
      await logNhatKy('TU_DIEN_DIEM_DON', `${emp.ma_nv} → ${lat.toFixed(6)},${lng.toFixed(6)}`);
    }
    let radius = toNum(emp.ban_kinh_diem_don, cfg.BanKinhDiemDonMacDinh);
    if (!(radius > 0)) radius = cfg.BanKinhDiemDonMacDinh;
    map[emp.ma_nv] = { lat, lng, radius };
  }
  return map;
}

/** Tính lại cả chuyến rồi ghi vào DB. Trả về {id: ketqua}. */
export async function reevaluateTrip(maXe, ngay, ca, cfgIn) {
  const cfg = cfgIn || await readConfig();
  const now = new Date();
  const { data: all } = await sb.from('cham_cong').select('*').eq('ma_xe', maXe).eq('ngay', ngay).eq('ca', ca);
  if (!all || !all.length) return {};
  const { data: shifts } = await sb.from('lich_chuyen').select('gio_ket_thuc').eq('ma_xe', maXe).eq('ca', ca).limit(1);
  const endMin = shifts && shifts[0] ? parseHHmm(shifts[0].gio_ket_thuc) : NaN;
  const finalized = Number.isNaN(endMin) ? false : isTripFinalized(ngay, endMin, now);
  const items = all.map(r => ({
    key: r.id, time: new Date(r.thoi_gian).getTime(), lat: Number(r.lat), lng: Number(r.lng),
    acc: toNum(r.do_chinh_xac, 0), age: r.tuoi_vi_tri == null ? Infinity : Number(r.tuoi_vi_tri),
    maNV: normId(r.ma_nv), admin: String(r.admin_duyet || '').trim(), canSelfie: !!r.can_selfie, hasSelfie: String(r.anh_selfie || '').trim() !== ''
  }));
  const isMorning = ca === 'Sáng';
  const diemDon = isMorning ? await buildDiemDonMap(items.map(i => i.maNV), cfg) : {};
  const res = evaluateTripRows(items, { cfg, finalized, isMorning, diemDon });
  for (const r of all) {
    const x = res[r.id];
    if (!x) continue;
    if (r.so_hang_xom !== x.neighbors || r.trang_thai !== x.status || r.ly_do !== x.reason || r.tinh_cong !== x.tinhCong) {
      await sb.from('cham_cong').update({ so_hang_xom: x.neighbors, trang_thai: x.status, ly_do: x.reason, tinh_cong: x.tinhCong }).eq('id', r.id);
    }
  }
  return res;
}

/** Tính lại các chuyến của hôm nay và 2 ngày trước. */
export async function danhGiaLai() {
  const cfg = await readConfig();
  const minDay = vn(new Date(Date.now() - 2 * 86400000)).day;
  const { data } = await sb.from('cham_cong').select('ma_xe,ngay,ca').gte('ngay', minDay);
  const seen = new Map();
  (data || []).forEach(r => seen.set(`${r.ma_xe}|${r.ngay}|${r.ca}`, r));
  for (const r of seen.values()) await reevaluateTrip(r.ma_xe, r.ngay, r.ca, cfg);
  await logNhatKy('DANH_GIA_LAI', `Đã tính lại ${seen.size} chuyến`);
  return seen.size;
}
