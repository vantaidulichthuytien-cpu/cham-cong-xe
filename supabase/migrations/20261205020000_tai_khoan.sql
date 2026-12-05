-- Tài khoản đăng nhập trang quản lý. Mật khẩu chỉ lưu dạng băm (scrypt + muối riêng từng người).
create table tai_khoan (
  id bigserial primary key,
  ten_dang_nhap text not null unique check (ten_dang_nhap = lower(ten_dang_nhap)),
  ho_ten text not null default '',
  vai_tro text not null check (vai_tro in ('chu','quanly','ketoan')),
  muoi text not null,
  mat_khau_bam text not null,
  hoat_dong boolean not null default true,
  tao_luc timestamptz not null default now(),
  dang_nhap_cuoi timestamptz
);
alter table tai_khoan enable row level security;
