# Antigravity Connection Check — Issue #122

## الملخص والمرجع
- **التكليف (Issue):** [#122 — Antigravity — اختبار الربط الفعلي مع سنابل الوحي (staging only)](https://github.com/edu-halaqat/edu-halaqat.github.io/issues/122)
- **وكيل التنفيذ:** Google Antigravity (جلسة تنفيذ فعلية على المستودع المحلي + GitHub)
- **الفرع المرجعي (Base):** `origin/agents/staging`
- **SHA المرجع (Base SHA):** `c3a593dd309858f68520e3817d4c25abaa722c12`
- **فرع المهمة (Head Branch):** `agents/antigravity/connection-check`
- **الهدف (Target PR Base):** `agents/staging` (مسودة — Draft PR فقط)
- **التحقق من البروتوكول:** تمت قراءة `AGENTS.md` (blob SHA `3cd7086a7ba9511e178fc53a731f5f985ffaa243`) و`docs/agents-staging-guide.md` من `agents/staging` قبل إجراء أي تعديل.

## بيئة التنفيذ
- نظام التشغيل: Windows (PowerShell + Git Bash)
- `git`: `git version 2.56.1.windows.2`
- `bash`: `GNU bash, version 5.3.20(1)-release (x86_64-pc-cygwin)`
- `node`: `v24.18.0`
- ملاحظة: `git` و`bash` أُضيفا إلى `PATH` أثناء الجلسة من مسار Git for Windows القياسي؛ جميع الاختبارات نُفِّذت محليًا بدون اتصال بقاعدة بيانات الإنتاج.

## أوامر الاختبار ونتائجها الفعلية

### الأمر المنفّذ
```bash
bash tests/agent-review-gate.sh
```

### الحالة الفعلية
- **رمز الخروج (Exit Code):** `1` (**فشل جزئي معروف في المرجع قبل إصلاح سباق الحفظ**)
- `node --check sanabil-live-v12.js`: **PASS**
- اختبارات الوحدات والانحدار (8 ملفات في `tests/`): **8/8 PASS**
- `node tests/verify-agent-save-race.cjs`: **FAIL (`TOTAL 7/9 | FAILED 2`)** — فشل `T02` و`T06`، وهو الخلل القائم الموثق في `docs/agents-staging-guide.md` قبل دمج إصلاح سباق الحفظ. لم يتم تعديل كود التطبيق أو الاختبارات ولم يتم تجاوز أو إضعاف أي تحقق التزامًا بحدود التكليف #122 و`AGENTS.md`.

### المخرجات الفعلية الكاملة
```text
PASS: fast Quran grading, daily-session integration, one-tap excellent, per-plan ratings, excluded absences, and guarded existing persistence
PASS: contiguous plans, existing plan edit, atomic revision, daily skip, localized regional calendar, safe summer, mobile layout, guarded RPC
PASS: plan lists are circle-specific, teacher choices are assigned, archived plans stay scoped, and dark modal styles are versioned.
PASS: first check-in authoritative; retry cannot fabricate 22 late minutes; legitimate late remains intact
PASS: attendance failure reasons, circle selection and acceptance safeguards
PASS: default attendance is nonpersisted, autosave gates unverified grades, atomic group actions, live metric confidentiality, and strict Quran scoring
PASS: strict memorization, supervisor-adjustable categories, date-versioned points, group-safe ranking, guardian numbers and frontend syntax
PASS: fresh background snapshots, account isolation, expired/future/missing/unavailable snapshots, live authorization, forced/manual refresh
PASS T01 normal online save
FAIL T02 edit while permission check is pending (online)
  latest grade, note and counter lost: {"server":{"studentId":"s1","ratings":{"memorization":"ممتاز","recentReview":"ممتاز","reviewPlans":{"major":"جيد"}},"notes":"أول","attendanceStatus":"present","attendanceNote":"أول","absenceReason":null,"recitationMetrics":{"recentReview":{"errors":0,"doubts":0,"tajweed":0}}},"draft":{},"status":"saved"}
PASS T03 edit while RPC is pending (online)
PASS T04 rejected write retains draft
PASS T05 queued write not confirmed until server acknowledgement
FAIL T06 edit during permission check then queued/confirmed
  latest grade, note and counter lost: {"server":{"studentId":"s1","ratings":{"memorization":"ممتاز","recentReview":"ممتاز","reviewPlans":{"major":"جيد"}},"notes":"أول","attendanceStatus":"present","attendanceNote":"أول","absenceReason":null,"recitationMetrics":{"recentReview":{"errors":0,"doubts":0,"tajweed":0}}},"draft":{},"status":"saved"}
PASS T07 edit after enqueue, before old acknowledgement
PASS T08 duplicate manual save of same unchanged student
PASS T09 latest edit can be saved after earlier write
TOTAL 7/9 | FAILED 2
```

## نطاق التعديل وحدود التنفيذ وسلامة البيانات
- **نطاق التعديل:** إضافة هذا الملف التوثيقي فقط (`docs/agent-handoffs/antigravity-connection-check.md`). لم يُعدَّل أي ملف من ملفات تطبيق سنابل الوحي، أو تطبيقات تعلّم (`tallam*`)، أو الاختبارات، أو ملفات CI، أو `AGENTS.md`.
- **حدود الفروع والنشر:**
  - لم يتم التعديل على `main` أو الدفع إليه.
  - لم يتم الدمج أو تفعيل الدمج التلقائي أو الموافقة نيابةً عن المالك.
  - لم يتم النشر على المنصة الحية أو تعديل إعدادات النشر.
  - يبقى طلب المراجعة في حالة مسودة (**Draft PR**) موجَّهًا إلى `agents/staging` فقط حتى مراجعة Codex وقرار المالك.
- **سلامة البيانات:**
  - لم يتم الاتصال بقاعدة بيانات الإنتاج أو استخدام أي بيانات طلاب حقيقية أو مفاتيح أو أسرار.
  - الاختبارات المنفذة تعتمد كليًا على بيانات اصطناعية محلية ضمن مستودع الاختبارات.
- **نطاق الإثبات:** يثبت هذا التسليم قدرة جلسة Antigravity الفعلية على قراءة المستودع، تشغيل بوابة الاختبارات المحلية، وتقديم فرع وطلب مراجعة مسودة عبر GitHub، ولا يثبت وحده اكتمال التشغيل التلقائي الشامل أو جاهزية `agents/staging` للنشر.

## المخاطر وخطة التراجع (Risks & Rollback)
- **المخاطر:** منخفضة جدًا؛ التغيير يقتصر على ملف Markdown توثيقي واحد ولا يمس أي مسار تشغيلي. يُتوقع فشل فحص بوابة `verify-agent-save-race.cjs` (`T02`/`T06`) في CI على هذا الطلب المسودة لأنه يبني على المرجع `c3a593dd309858f68520e3817d4c25abaa722c12` دون تعديل الكود كما نص التكليف #122.
- **التراجع (Rollback):** إغلاق طلب المراجعة المسودة وحذف الفرع `agents/antigravity/connection-check`، أو تنفيذ `git revert` على الالتزام الوحيد لحذف `docs/agent-handoffs/antigravity-connection-check.md`.
