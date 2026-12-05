# Chấm công xe đưa rước nhân viên (quét QR bằng Zalo → Google Sheet)

Nhân viên lên xe → mở Zalo → quét QR dán trên xe → hệ thống ghi giờ, vị trí vào Google Sheet.
Tài xế không phải làm gì. Chi phí 0đ (Google Sheet + Apps Script + GitHub Pages).

**Chống gian lận:** người thật sự trên xe sẽ quét gần nhau về cả **vị trí** lẫn **thời gian**. Ai chụp QR về nhà quét sẽ không có ai ngồi gần → bị đánh dấu "NGHI VAN".

---

## Có gì trong thư mục này

| File / thư mục | Dùng để làm gì |
|---|---|
| `index.html`, `config.js` | Trang chấm công (nhân viên mở khi quét QR) |
| `test-gps.html` | Trang thử định vị GPS bằng Zalo |
| `apps-script/` | Code Google Apps Script chia theo chức năng (để đọc / bảo trì) |
| `apps-script-dan-1-lan/Code.gs` | **Cùng code đó nhưng gộp thành 1 file** – dùng để dán vào Apps Script cho nhanh |
| `tools/gop-file.sh` | Tạo lại file gộp sau khi sửa code trong `apps-script/` |

> Trang web nằm ở thư mục gốc (không phải thư mục `web/`) vì GitHub Pages chỉ phục vụ thư mục gốc của kho.

---

## Bước 1. Tạo Google Sheet và dán code

1. Vào **sheets.google.com**, bấm **Trống** (Blank) để tạo bảng tính mới. Đặt tên: `Chấm công xe`.
2. Menu **Tệp → Cài đặt**: ô **Múi giờ** chọn **(GMT+07:00) Bangkok, Hanoi, Jakarta**, bấm **Lưu cài đặt**.
3. Menu **Tiện ích mở rộng → Apps Script**. Một tab mới mở ra.
4. Trong tab Apps Script, cột bên trái có file **Code.gs** (nội dung `function myFunction() {}`).
   - Bấm vào khung code, bấm **Cmd + A** (chọn hết) rồi **Delete** (xoá hết).
5. Mở file `apps-script-dan-1-lan/Code.gs` (trong VS Code hoặc TextEdit), bấm **Cmd + A**, **Cmd + C**.
6. Quay lại Apps Script, bấm vào khung code, bấm **Cmd + V** để dán.
7. Bấm biểu tượng **💾 Lưu dự án** (hoặc **Cmd + S**). Đổi tên dự án ở góc trên trái thành `ChamCongXe`.

## Bước 2. Chạy "Cài đặt lần đầu" và cấp quyền

1. Quay lại tab Google Sheet và **tải lại trang** (F5 hoặc Cmd + R). Chờ vài giây, trên thanh menu sẽ xuất hiện menu **🚌 Chấm công xe**.
2. Bấm **🚌 Chấm công xe → Cài đặt lần đầu**.
3. Lần đầu, Google hỏi quyền. Làm theo thứ tự:
   - Bấm **Tiếp tục** / **Xem xét quyền**.
   - Chọn tài khoản Google của bạn.
   - Nếu thấy "Google chưa xác minh ứng dụng này": bấm **Nâng cao** → **Đi tới ChamCongXe (không an toàn)**. Đây là code của chính bạn nên yên tâm.
   - Bấm **Cho phép**.
4. Chạy lại **🚌 Chấm công xe → Cài đặt lần đầu** lần nữa nếu lần trước chỉ hiện hộp xin quyền. Khi xong sẽ có thông báo "Đã cài đặt xong".
5. Bạn sẽ thấy các tab: `NhanVien`, `Xe`, `LichChuyen`, `ChamCong`, `NghiVan`, `BaoCaoThang`, `CauHinh`, `NhatKy`, đã có **dữ liệu mẫu** (2 xe, 4 chuyến, 10 nhân viên).

### Chạy thử bộ kiểm tra (nên làm 1 lần)
1. Trong Apps Script, ở thanh trên có ô chọn hàm. Chọn **runAllTests** rồi bấm **▶ Chạy**.
2. Chờ 1–2 phút, hộp thoại hiện kết quả. Phải thấy **"17 đạt, 0 lỗi"**. Các test dùng tab tạm `TEST_...` và tự xoá, không đụng dữ liệu thật.

## Bước 3. Triển khai thành Web App (lấy link API)

1. Trong Apps Script, bấm nút xanh **Triển khai** (góc trên phải) → **Tùy chọn triển khai mới**.
2. Bấm biểu tượng **bánh răng** cạnh "Chọn loại" → chọn **Ứng dụng web**.
3. Điền:
   - **Mô tả**: `v1`
   - **Thực thi dưới tên**: **Tôi (email của bạn)**
   - **Ai có quyền truy cập**: **Bất kỳ ai**
4. Bấm **Triển khai**. Nếu hỏi quyền thì cấp quyền như bước 2.
5. **Sao chép "URL ứng dụng web"** (dạng `https://script.google.com/macros/s/AKfy.../exec`). Giữ lại để dùng ở bước 4.
6. Kiểm tra: dán URL đó vào thanh địa chỉ trình duyệt, phải thấy chữ `{"ok":true,...}`.

## Bước 4. Đưa trang web lên GitHub Pages

1. Mở file `config.js` trong thư mục `cham-cong-xe`. Thay `DAN_LINK_APPS_SCRIPT_VAO_DAY` bằng URL ở bước 3 (giữ dấu nháy `'`). Lưu file.
2. Mở **GitHub Desktop**. Chọn kho `cham-cong-xe`. Cột trái hiện các file đã đổi.
3. Ô **Summary** gõ `cập nhật`, bấm **Commit to main**, rồi bấm **Push origin**.
4. Chờ 1–2 phút. Địa chỉ trang chấm công là:
   `https://vantaidulichthuytien-cpu.github.io/cham-cong-xe/`
   (Trang chỉ hoạt động khi có `?xe=...&k=...` trong địa chỉ, tức là khi quét từ QR.)
5. Nếu địa chỉ GitHub của bạn khác, vào tab `CauHinh` trong Sheet, sửa ô **GiaTri** của dòng `UrlTrangWeb`.

## Bước 5. Thử GPS bằng Zalo trên vài máy

Mở `https://vantaidulichthuytien-cpu.github.io/cham-cong-xe/test-gps.html`, tạo QR cho link này, quét bằng Zalo trên 3–5 điện thoại (iPhone và Android), bấm **Lấy vị trí**. Nếu máy nào báo lỗi, làm theo hướng dẫn hiện trên màn hình (bật quyền vị trí cho Zalo) hoặc dùng nút **Mở bằng Chrome/Safari**.

## Bước 6. Nhập dữ liệu thật và in QR

1. **Tab `Xe`**: xoá dữ liệu mẫu, nhập xe thật: `MaXe` (ví dụ XE01), `BienSo`. Cột `MaBiMat` điền một chuỗi bất kỳ dài, khó đoán (hoặc giữ chuỗi mẫu); `PhienBanMa` để `1`.
2. **Tab `LichChuyen`**: mỗi dòng là một ca của một xe. `Ca` chọn Sáng hoặc Chiều. `GioBatDau`, `GioKetThuc` gõ dạng `05:30`. `CacNgay` gõ `T2-T7` (hoặc `T2,T4,T6`, `CN`).
3. **Tab `NhanVien`**: nhập `MaNV`, `HoTen` (tên thật), `SoDienThoai`, `CongTy`. Để trống `DeviceID`. `TrangThai` chọn "Đang đi".
4. Bấm **🚌 Chấm công xe → Tạo QR in decal**. Hộp thoại hiện link file Google Docs (mỗi xe 1 trang A6). Mở link, **in**, dán lên xe.
5. Thử 1 xe thật trước khi dán cho cả đội.

## Bước 7. Bật kiểm tra tự động

Bấm **🚌 Chấm công xe → Bật trigger tự động**. Hệ thống sẽ tự kiểm tra lại mỗi 30 phút: lượt nào đến hết chuyến vẫn không có người ngồi gần sẽ chuyển thành **NGHI VAN**.

---

## Cách dùng hằng ngày

**Xem lượt nghi vấn:** vào tab **NghiVan** (tự lọc các lượt NGHI VAN / CHO KIEM TRA chưa duyệt). Mỗi dòng có:
- `LyDo` – vì sao nghi vấn (ví dụ "Chỉ 0 người quét gần trong ±3 phút", "Cách điểm đón 4,2 km");
- `LinkMaps` – bấm để xem vị trí trên Google Maps;
- `AnhSelfie` – ảnh chụp trong xe (nếu có);
- `DongTrongChamCong` – số dòng tương ứng ở tab `ChamCong`.

Nếu cần đối chiếu thêm, xem hành trình xe trên dinhvi.adsun.vn.

**Duyệt:** vào tab `ChamCong`, đến đúng dòng, cột **AdminDuyet** chọn **Chấp nhận** hoặc **Từ chối**.
- Chấp nhận → lượt được tính công.
- Từ chối → trạng thái thành `TU CHOI`, không tính công.

**Màu trạng thái trong `ChamCong`:** 🟩 OK · ⬜ CHO KIEM TRA · 🟨 NGHI VAN · 🟥 TU CHOI.

**Nhân viên đổi điện thoại / mất dữ liệu:** vào tab `NhanVien`, tick ô **ChoPhepDangKyLai** của người đó. Nhân viên mở lại trang và đăng ký lại bằng Mã NV + số điện thoại. Hệ thống tự bỏ tick sau khi đăng ký xong.

**Mất / lộ QR trên xe:** **🚌 Chấm công xe → Đổi mã xe** → nhập mã xe. QR cũ hết hiệu lực ngay. Sau đó **Tạo QR in decal** để in lại.

**Báo cáo:** tab **BaoCaoThang**, chọn tháng ở ô **B1** (dạng `2026-12`). Có 3 bảng: số lượt hợp lệ theo nhân viên · số người theo xe/ngày/ca · tổng theo công ty khách. Muốn gửi đi: **🚌 Chấm công xe → Xuất báo cáo tháng**, mở file mới tạo rồi **Tệp → Tải xuống** (Excel hoặc PDF).

**Cách tính công:** chỉ đếm lượt `OK`, hoặc lượt `NGHI VAN` / `CHO KIEM TRA` mà AdminDuyet = "Chấp nhận".

### Chỉnh các ngưỡng (tab `CauHinh`)
| Khoá | Ý nghĩa | Mặc định |
|---|---|---|
| BanKinhHangXom | Hai người ngồi "gần nhau" nếu cách ≤ số mét này | 300 |
| SoPhutHangXom | Quét trong ± số phút này mới tính là cùng lúc | 3 |
| SoHangXomToiThieu | Số người quét gần tối thiểu để OK | 2 |
| DoChinhXacToiDa | GPS sai số lớn hơn mét này → NGHI VAN | 200 |
| TiLeSelfie | % lượt bị yêu cầu chụp ảnh ngẫu nhiên | 20 |
| ViTriCuToiDa | Vị trí GPS cũ hơn số giây này → NGHI VAN | 120 |
| BanKinhDiemDonMacDinh | Ca sáng cách điểm đón xa hơn số mét này → NGHI VAN | 1000 |
| SoPhutDungSai | Cho quét sớm/muộn so với giờ chuyến (phút) | 10 |
| UrlTrangWeb | Địa chỉ trang chấm công | (GitHub Pages) |

> Xe ít người (ví dụ chỉ 3–4 người)? Hạ `SoHangXomToiThieu` xuống 1 để bớt báo nghi vấn nhầm.
> Điểm đón (cột `DiemDon` tab NhanVien, dạng `10.95,106.82`): để trống thì hệ thống tự điền sau 5 lượt OK ca sáng.

---

## Khi sửa code Apps Script

Sửa code xong **chưa có tác dụng cho trang web** cho đến khi tạo phiên bản mới:
**Triển khai → Quản lý triển khai → bấm biểu tượng ✏️ (Chỉnh sửa) → mục Phiên bản chọn "Phiên bản mới" → Triển khai.**
URL giữ nguyên, không phải sửa lại `config.js`.

(Nếu sửa trong thư mục `apps-script/`, chạy `./tools/gop-file.sh` để cập nhật file gộp trước khi dán.)

## Xử lý sự cố nhanh

| Hiện tượng | Cách xử lý |
|---|---|
| Nhân viên báo "Chưa cho phép vị trí" | Làm theo hướng dẫn trên màn hình: bật quyền Vị trí cho Zalo. Hoặc bấm "Mở bằng Chrome/Safari" |
| "Mã QR không hợp lệ hoặc đã hết hạn" | QR cũ sau khi Đổi mã xe, hoặc QR bị cắt/hỏng. In lại QR mới |
| "Ngoài giờ chuyến xe" | Kiểm tra tab `LichChuyen` (giờ, `CacNgay`) |
| "Chưa cài đặt xong" trên điện thoại | `config.js` chưa dán URL Apps Script, hoặc chưa Push lên GitHub |
| Có lỗi lạ | Xem tab `NhatKy` (có dòng `LOI`) |
