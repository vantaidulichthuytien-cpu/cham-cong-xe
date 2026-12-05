-- Mỗi xe đón nhiều điểm; mỗi điểm có giờ đón riêng. Thêm số điện thoại tài xế.
alter table xe add column if not exists sdt_tai_xe text not null default '';
create table if not exists xe_diem_don (
  id bigserial primary key,
  ma_xe text not null references xe(ma_xe) on update cascade on delete cascade,
  thu_tu int not null default 0,
  ten text not null,
  quan text not null default '',
  gio_don text not null default ''
);
alter table xe_diem_don enable row level security;
