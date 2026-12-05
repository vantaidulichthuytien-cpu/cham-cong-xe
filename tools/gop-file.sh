#!/bin/bash
# Gộp tất cả file .gs thành 1 file duy nhất để dán 1 lần vào Apps Script.
cd "$(dirname "$0")/.."
OUT="apps-script-dan-1-lan/Code.gs"
echo "// ===== FILE GỘP TỰ ĐỘNG từ thư mục apps-script/ – đừng sửa tay, hãy chạy lại tools/gop-file.sh =====" > "$OUT"
for f in Utils Setup Menu Api Scan AntiFraud Report Diag Qrcode Admin TESTS; do
  printf '\n\n// ################ %s.gs ################\n' "$f" >> "$OUT"
  cat "apps-script/$f.gs" >> "$OUT"
done
echo "Đã tạo $OUT ($(wc -l < "$OUT") dòng)"
