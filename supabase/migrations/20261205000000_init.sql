-- Cơ sở dữ liệu chấm công xe. Mọi bảng bật RLS và KHÔNG có policy:
-- chỉ máy chủ (service key trên Vercel) đọc/ghi được, trình duyệt không truy cập trực tiếp.

create table nhan_vien (
  ma_nv text primary key,
  ho_ten text not null default '',
  so_dien_thoai text not null default '',
  cong_ty text not null default '',
  bo_phan text not null default '',
  device_id text unique,
  ngay_dang_ky timestamptz,
  cho_phep_dang_ky_lai boolean not null default false,
  diem_don text not null default '',
  ban_kinh_diem_don numeric,
  trang_thai text not null default 'Đang đi'
);

create table xe (
  ma_xe text primary key,
  bien_so text not null default '',
  ma_bi_mat text not null,
  phien_ban_ma int not null default 1
);

create table lich_chuyen (
  id bigserial primary key,
  ma_xe text not null references xe(ma_xe) on update cascade on delete cascade,
  tuyen text not null default '',
  ca text not null check (ca in ('Sáng','Chiều')),
  gio_bat_dau text not null,
  gio_ket_thuc text not null,
  cac_ngay text not null default 'T2-T7'
);

create table cham_cong (
  id bigserial primary key,
  thoi_gian timestamptz not null default now(),
  ngay date not null,
  ma_xe text not null,
  bien_so text not null default '',
  ca text not null,
  ma_nv text not null,
  ho_ten text not null default '',
  cong_ty text not null default '',
  lat double precision,
  lng double precision,
  do_chinh_xac double precision not null default 0,
  toc_do double precision,
  so_hang_xom int not null default 0,
  trang_thai text not null default 'CHO KIEM TRA',
  ly_do text not null default '',
  anh_selfie text not null default '',
  admin_duyet text not null default '',
  link_maps text not null default '',
  tuoi_vi_tri double precision,
  can_selfie boolean not null default false,
  tinh_cong int not null default 0,
  unique (ngay, ma_xe, ca, ma_nv)
);
create index cham_cong_ngay_idx on cham_cong (ngay);
create index cham_cong_chuyen_idx on cham_cong (ma_xe, ngay, ca);

create table cau_hinh (
  khoa text primary key,
  gia_tri text not null,
  mo_ta text not null default ''
);

create table nhat_ky (
  id bigserial primary key,
  thoi_gian timestamptz not null default now(),
  hanh_dong text not null,
  chi_tiet text not null default ''
);

create table gioi_han_lan (
  khoa text primary key,
  so_lan int not null default 0,
  het_han timestamptz not null
);

alter table nhan_vien enable row level security;
alter table xe enable row level security;
alter table lich_chuyen enable row level security;
alter table cham_cong enable row level security;
alter table cau_hinh enable row level security;
alter table nhat_ky enable row level security;
alter table gioi_han_lan enable row level security;

-- Kho ảnh selfie (riêng tư; admin xem qua đường dẫn tạm có chữ ký)
insert into storage.buckets (id, name, public) values ('anh-selfie', 'anh-selfie', false)
on conflict (id) do nothing;
