#!/usr/bin/env bash
# فحص موقع إن شيلد من برّه — بيتشغّل من GitHub Actions كل ٣٠ دقيقة.
#
# الاستخدام:  bash tools/monitor.sh [base_url]
# من غير عنوان = الموقع الحقيقي. العنوان التاني للتجربة على نسخة قبل النشر.
#
# بيطبع سطر لكل فحص، وفي الآخر خلاصة. الخروج بـ 0 معناه الموقع سليم،
# وأي رقم تاني معناه فيه مشكلة (والوركفلو بيفتح إيشو بالناتج).
#
# قاعدة: الفحص بيسأل الموقع نفسه، مش بيدخل على أي لوحة تحكم ومش محتاج أي كلمة سر.

set -u

BASE="${1:-https://inshieldprotection.com}"
BASE="${BASE%/}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fails=0
checks=0
kv_total=0

ok()  { printf '  سليم  %s\n' "$*"; }
bad() { printf '  خطأ   %s\n' "$*"; fails=$((fails + 1)); }

# fetch <path> <outfile> -> prints http code (follows redirects, 25s timeout)
fetch() {
  local code
  code="$(curl -sS -m 25 -L --retry 1 --retry-delay 2 \
    -A 'InShield monitor (+https://inshieldprotection.com)' \
    -H 'x-monitor: 1' \
    -D "$TMP/head.txt" \
    -o "$2" -w '%{http_code}' "$BASE$1" 2>>"$TMP/curl.err" || echo "000")"
  # كل صفحة بتقرا من التخزين أول مرة. بنجمع الرقم من ترويسة الوركر نفسه
  # (x-kv-gets) عشان الفحص يقولنا هو كلف كام قراءة، مش نخمّن.
  local g
  g="$(grep -i '^x-kv-gets:' "$TMP/head.txt" 2>/dev/null | tail -1 | tr -dc '0-9')"
  [ -n "${g:-}" ] && kv_total=$((kv_total + g))
  echo "$code"
}

# check_page <path> <label> [marker]
check_page() {
  local path="$1" label="$2" marker="${3:-}"
  checks=$((checks + 1))
  local body="$TMP/page.html"
  local code
  code="$(fetch "$path" "$body")"
  if [ "$code" != "200" ]; then
    bad "$label — رد $code على $path"
    return
  fi
  if [ -n "$marker" ] && ! grep -qF -- "$marker" "$body"; then
    bad "$label — الصفحة ردت 200 بس النص \"$marker\" مش موجود فيها"
    return
  fi
  ok "$label"
}

echo "فحص $BASE"
echo "الوقت: $(date -u '+%Y-%m-%d %H:%M UTC')"
echo

echo "الصفحات:"
# عيّنة ذكية: صفحة واحدة من كل نوع. كل صفحة بتكلف ~١٥ قراءة من التخزين
# أول مرة، فالفحص بيغطي الأنواع كلها بدل ما يلف على ٧٨٩ صفحة كل مرة.
check_page "/"                "الرئيسية"            "إن شيلد"
check_page "/models"          "كل الموديلات"        "موديل"
check_page "/warranty"        "الضمان"              "ضمان"

echo
echo "ملفات الموقع:"
checks=$((checks + 1))
code="$(fetch "/assets/data/catalogue.json" "$TMP/cat.json")"
if [ "$code" != "200" ]; then
  bad "الكتالوج (catalogue.json) — رد $code"
else
  if ! jq -e . "$TMP/cat.json" >/dev/null 2>&1; then
    bad "الكتالوج — الملف مش JSON صالح"
  else
    models="$(jq '[.brands[].models[]] | length' "$TMP/cat.json" 2>/dev/null || echo 0)"
    brands="$(jq '.brands | length' "$TMP/cat.json" 2>/dev/null || echo 0)"
    if [ "${models:-0}" -lt 600 ] || [ "${brands:-0}" -lt 60 ]; then
      bad "الكتالوج — $brands ماركة و $models موديل، أقل من المتوقع"
    else
      ok "الكتالوج ($brands ماركة، $models موديل)"
    fi
  fi
fi

checks=$((checks + 1))
code="$(fetch "/assets/js/app.js" "$TMP/app.js")"
if [ "$code" != "200" ]; then
  bad "ملف الموقع app.js — رد $code"
elif ! grep -qF -- "الطقم الكامل" "$TMP/app.js"; then
  bad "ملف الموقع app.js — ناقصه خيارات القطع"
else
  ok "ملف الموقع app.js"
fi

checks=$((checks + 1))
code="$(fetch "/assets/css/styles.css" "$TMP/styles.css")"
size="$(wc -c <"$TMP/styles.css" 2>/dev/null || echo 0)"
if [ "$code" != "200" ] || [ "${size:-0}" -lt 10000 ]; then
  bad "ملف التنسيق styles.css — رد $code وحجم $size"
else
  ok "ملف التنسيق styles.css"
fi

echo
echo "صفحة موديل كاملة:"
checks=$((checks + 1))
code="$(fetch "/brands/bmw/x3-2026-2027" "$TMP/model.html")"
if [ "$code" != "200" ]; then
  bad "صفحة موديل (BMW X3) — رد $code"
else
  missing=""
  # بلوك «اختار القطع» بيتعرف بالـid مش بكلام عربي، عشان أي تغيير في صياغة
  # اللافتات ما يبقاش عطل. والطقم الكامل بيتقبل بالصيغتين.
  grep -qF -- 'id="kitOrder"' "$TMP/model.html" || missing="$missing بلوك-القطع"
  grep -qE -- 'الطقم كامل|الطقم الكامل' "$TMP/model.html" || missing="$missing الطقم-الكامل"
  for word in "الشاشة" "العدادات" "البيانو بلاك"; do
    grep -qF -- "$word" "$TMP/model.html" || missing="$missing $word"
  done
  if [ -n "$missing" ]; then
    bad "صفحة موديل (BMW X3) — خيارات ناقصة:$missing"
  else
    ok "صفحة موديل (BMW X3) — الخيارات الأربعة موجودة"
  fi
fi

echo
echo "لوحة التحكم:"
checks=$((checks + 1))
code="$(fetch "/admin" "$TMP/admin.html")"
case "$code" in
  200|401) ok "لوحة التحكم شغالة (رد $code)" ;;
  *)       bad "لوحة التحكم — رد $code" ;;
esac

echo
echo "قراءات التخزين في الفحص ده: $kv_total"
if [ "$fails" -eq 0 ]; then
  echo "النتيجة: الموقع سليم — $checks فحص، كله تمام."
  exit 0
fi

echo "النتيجة: $fails مشكلة من $checks فحص."
if [ -s "$TMP/curl.err" ]; then
  echo
  echo "أخطاء الاتصال:"
  sort -u "$TMP/curl.err" | head -20
fi
exit 1
