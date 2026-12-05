// Vercel Cron gọi mỗi ngày để tính lại các chuyến gần đây (admin mở trang cũng tự tính lại).
import { danhGiaLai } from './_lib.js';
export default async function handler(req, res) {
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).end();
  const n = await danhGiaLai();
  res.status(200).json({ ok: true, chuyen: n });
}
