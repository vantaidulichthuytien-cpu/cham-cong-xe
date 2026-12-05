-- Hồ sơ công ty khách (hiện ở trang quản lý và đầu bản in báo cáo).
-- ten_ngan: chữ dùng để khớp với cột "cong_ty" của nhân viên (không phân biệt hoa thường, chỉ cần chứa chữ này).
create table cong_ty (
  id bigserial primary key,
  ten text not null,
  ten_ngan text not null,
  dia_chi text not null default '',
  quy_mo text not null default '',
  loai_hinh text not null default '',
  website text not null default '',
  logo_url text not null default ''
);
alter table cong_ty enable row level security;

insert into cong_ty (ten, ten_ngan, dia_chi, quy_mo, loai_hinh, website, logo_url) values (
  'CÔNG TY TNHH ZEDER VIỆT NAM', 'zeder',
  'Đường số 10, KCN Long Thành, xã Tam An, huyện Long Thành, tỉnh Đồng Nai.',
  '100-499', '100% vốn nước ngoài', 'https://zedercorp.com/', '/logos/zeder.png'
);
