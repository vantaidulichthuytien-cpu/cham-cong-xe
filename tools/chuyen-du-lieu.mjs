// Chuyển dữ liệu từ file JSON (xuất từ Google Sheet) vào Supabase. Chạy 1 lần:
//   node --env-file=.env.local tools/chuyen-du-lieu.mjs /đường/dẫn/cc-data.json
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
const d = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const run = async (name, q) => { const { error, count } = await q; if (error) throw new Error(name + ': ' + error.message); console.log('OK', name, count ?? ''); };

await run('xe', sb.from('xe').upsert(d.xe.map(r => ({ ma_xe: r[0], bien_so: r[1], ma_bi_mat: r[2], phien_ban_ma: r[3] }))));
await run('nhan_vien', sb.from('nhan_vien').upsert(d.nhan_vien.map(r => ({
  ma_nv: r[0], ho_ten: r[1], so_dien_thoai: r[2], cong_ty: r[3], bo_phan: r[4], device_id: r[5] || null, ngay_dang_ky: r[6] || null }))));
const { count } = await sb.from('lich_chuyen').select('*', { count: 'exact', head: true });
if (!count) await run('lich_chuyen', sb.from('lich_chuyen').insert(d.lich_chuyen.map(r => ({
  ma_xe: r[0], tuyen: r[1], ca: r[2], gio_bat_dau: r[3], gio_ket_thuc: r[4], cac_ngay: r[5] }))));
await run('cau_hinh', sb.from('cau_hinh').upsert(d.cau_hinh.map(r => ({ khoa: r[0], gia_tri: r[1], mo_ta: r[2] }))));
await run('cham_cong', sb.from('cham_cong').upsert(d.cham_cong, { onConflict: 'ngay,ma_xe,ca,ma_nv' }));
