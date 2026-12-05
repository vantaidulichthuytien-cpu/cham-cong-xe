-- Gắn xe mặc định, tên điểm đón và giờ đón cho nhân viên (theo danh sách đi xe thực tế của công ty).
alter table nhan_vien add column if not exists xe_mac_dinh text not null default '';
alter table nhan_vien add column if not exists diem_don_ten text not null default '';
alter table nhan_vien add column if not exists gio_don text not null default '';
alter table nhan_vien add column if not exists chuc_nang text not null default '';
