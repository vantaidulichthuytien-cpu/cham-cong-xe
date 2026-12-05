// Tạo tài khoản Chủ xe đầu tiên:  node --env-file=.env.local tools/tao-chu-xe.mjs <tên_đăng_nhập> "<Họ tên>" <file_chứa_mật_khẩu>
import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
const [ten, hoTen, pwFile] = process.argv.slice(2);
const pw = readFileSync(pwFile, 'utf8').trim();
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
const muoi = crypto.randomBytes(16).toString('hex');
const bam = await new Promise((res, rej) => crypto.scrypt(pw, muoi, 32, { N: 16384 }, (e, k) => e ? rej(e) : res(k.toString('hex'))));
const { error } = await sb.from('tai_khoan').upsert({ ten_dang_nhap: ten.toLowerCase(), ho_ten: hoTen, vai_tro: 'chu', muoi, mat_khau_bam: bam, hoat_dong: true }, { onConflict: 'ten_dang_nhap' });
if (error) { console.error(error.message); process.exit(1); }
console.log('Đã tạo/cập nhật Chủ xe:', ten.toLowerCase());
