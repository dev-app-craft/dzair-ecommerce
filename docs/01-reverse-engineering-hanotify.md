# تحليل هندسي عكسي — Hanotify (hanotify.com)

تاريخ التحليل: 2026-12-09 · حالة: قراءة فقط، لم يُجرَ أي تعديل أو حذف أو إرسال على النظام الأصلي.
كل ما ورد هنا مبني على استجابة فعلية من الموقع أو من واجهة `api.hanotify.com` بجلسة مصرّح بها، أو على قراءة حزمة JavaScript المنشورة. ما لم يُتحقق منه مذكور صراحةً في القسم الأخير.

## 1. الأدلة المستخدمة

| # | الدليل | الطريقة | النتيجة |
|---|--------|---------|---------|
| D1 | الصفحة الرئيسية | `GET https://hanotify.com/` | 200، HTML 265,656 بايت، `Server: nginx/1.26.0`، `X-Frame-Options: DENY`، `Vary: Accept-Language` |
| D2 | التقنية الأمامية | `GET /static/js/main.e23dbffe.js` | 733,937 بايت، React 18 + react-router + webpack (اسم حزمة مُهشّم `main.<hash>.js`) |
| D3 | تقسيم الحزم | خريطة `n.u` داخل الحزمة | 205 حزمة إضافية، حمّلت 206 ملفاً / 6.1 MB |
| D4 | خريطة الـ API | استخراج `y0+"/..."` من كل الحزم | **273 مسار API** فريد |
| D5 | خريطة الواجهة | تعريفات الراوتر + عناصر القائمة الجانبية | 60+ مسار واجهة |
| D6 | الخادم الخلفي | `GET https://api.hanotify.com/` | `{"message":"Home"}`، nginx 1.24، `Vary: Accept-Language` |
| D7 | المصادقة | `POST /user/login` | 200، JWT (access + refresh)، صلاحية منصوصة، `storeId`, `planId`, `store_credit` |
| D8 | بيانات مصرّح بها | قراءات GET/POST للمسارات القرائية | متجر 50919، خطة Basic، 420 DZD، **5 منتجات** (4,000–5,200 DZD)، 0 طلب |
| D9 | صفحة الدخول | متصفح حقيقي (لوحة جانبية) | مؤكدة بصرياً: شعار، Google OAuth، حقول، استعادة كلمة المرور |
| D10 | الصفحة التسويقية | متصفح حقيقي | نص كامل للصفحة: قيمة، ميزات، أسعار، 3 لغات، الوضع الليلي |
| D11 | خطأ مسار خاطئ | `GET /user/your-stores` | 404 بصفحة HTML قياسية بنمط Django |
| D12 | طريقة غير مسموحة | `GET /store/ads-catalog/get-catalogs` | 405 مع `{"detail":"Method \"GET\" not allowed."}` (شكل DRF) |

## 2. البنية التقنية

- **الواجهة:** React 18 (Create React App، مُترجم إلى ES5)، react-router، Context API (`useContext` لكل من userData/storeId/storeCredit/socket)، i18n داخلي بدالة `Tl()` ورؤوس `Accept-Language`، تصميم RTL للعربية، Bootstrap للشبكة، ProseMirror/Tiptap لتحرير صفحات المتجر، WebP/HEIC لمعالجة الصور في المتصفح.
- **الخلفية:** Django + Django REST Framework (شكل الاستجابات والرؤوس)، مصادقة JWT (Bearer + `localStorage.token`)، WebSocket على `wss://api.hanotify.com/ws/store/?store_id=..&token=..` (قناة مباشرة للطلبات الجديدة).
- **التخزين:** ملفات الوسائط على نطاق منفصل `files.hanotify.store/media/users/<uid>/stores/<sid>/...`.
- **الاستضافة:** nginx أمام تطبيق Python؛ الواجهة SPA تُخدم بـ catch-all (كل مسار غير معروف يعيد `index.html` ثم 404 في الراوتر).
- **الموبايل:** تطبيقان منشوران (Sellers على Google Play وApp Store) + `firebase-messaging-sw.js` و`/worker/update-fcm-token` (إشعارات FCM).

> الحدود: اختيار Django/DRF استنتاج قوي من D11/D12/Language headers، لا من ملف إعداد منشور. لا يوجد `openapi.json` (كلا `/docs` و`/redoc` و`/openapi.json` → 404).

## 3. الخريطة الكاملة للواجهة (Sitemap)

**عام:** `/` (تسويقي)، `/login`، `/register`، `/register/:aid` (إحالة)، `/reset-password`، `/privacy-policy`، `/support`، `/pricing`، `/suspended`.

**لوحة التحكم — الطلبات:** `/orders`، `/orders/abandoned-orders`، `/orders/archived-orders` (الطلبات المزعومة/Spam)، `/orders/stats`، `/orders/events-manager` (مدراء الأحداث، يظهر عند تفعيل smart pixels).

**المنتجات:** `/products`، `/store/inventory`، `/store/categories`، `/store/products-stats`، `/store/code-promo`، `/store/customize-form`، `/product/:id/:str`، `/product/:id/storage`.

**الفُنُل (Funnels — بيتا):** `/funnels`، `/split-tests`، صفحات هبوط لكل إعلان بمحرر 12 قسماً، عرض كمية، cross-sell، exit-intent.

**المالية (بيتا):** `/finance/performance`، `/finance/purchase-entries`، `/finance/inventory`، `/finance/suppliers`، `/finance/charges`.

**التطبيقات:** `/apps`.

**الزوار:** `/visitors/visitors`، `/visitors/stats`، `/visitors/blocked-ips`، `/visitors/blocked-numbers`.

**المتجر:** `/user/your-stores`، `/store/settings`، `/store/theme`، `/store/pages`، `/store/components-design` (التنقل)، `/store/socials`، `/store/custom-domain`، `/store/security`، `/store/webhooks`.

**العاملون (Workers — تأكيد الطلبات):** `/workers-settings/plan`، `/workers`، `/workers-settings/settings`، `/workers-settings/statistics`، `/workers-settings/links`. المنصة الفرعية `workers.hanotify.com/login` بواجهة دخول مستقلة.

**إضافات:** `/plans` (الاشتراك)، `/shipping` (شركات التوصيل)، `/affiliate`، `/ai-authorize`، `/facebook-ad-home`، `/test`.

## 4. واجهة الـ API (273 مساراً)

كلها تحت نطاق واحد بلا بادئة إصدار (`/v1` غير موجود)، والمصادقة هيدر `Authorization: Bearer <jwt>`. النمط السائد: `POST` مع `{store_id}` في الجسم حتى للاستعلامات القرائية، وبعض المسارات `GET` مع `?store_id=`.

- `/user/*` (36): `login`, `register`, `refresh-token`, `get-all-stores`, `verify-token`, `logout`, إعدادات الحساب، Google OAuth.
- `/store/*` (174): الإعدادات، الثيم، الصفحات، التنقل، الهيدر/الفوتر، الصفحة الرئيسية، الأسئلة/السياسات، الدومين المخصص (`/check-domain`)، الأمان (`/store/security/get-params`)، Webhooks، كتالوجات الإعلانات، الخطط والفواتير (`/store/plans/*`)، الوسائط (`/upload-store-logo`, `/upload-variant-image` …).
- `/product/*` (40): CRUD، المتغيرات (variants)، المخزون، الاستيراد/التصدير، تحسين الصور.
- `/orders/*` (24): القوائم، الحالات، الإحصائيات، الطلبات المهملة/المزعومة، الحذف والتعديل، `events-manager`.
- `/finance/*` (21)، `/payments/*` (6)، `/shipping/*` (4)، `/category/*` (5)، `/visitors/*` (7)، `/worker/*` (11)، `/workers-settings/*` (6)، `/others/*` (9 — تسجيل الزوار، الدعوات، الترجمة)، `/ai/*` (مساعد + MCP).

أمثلة متحقَّق منها فعلياً:

```
GET  /user/get-all-stores            -> 200 {"stores":[{id,logo,domain}]}
POST /store/get-dashboard-data       -> 200 {steps,banners,stats}
GET  /store/plans/get-cost-ranges    -> 200 {orders,pixels,workers,orderCost,...}
POST /store/visitors/get-visitors    -> 200 {"visitors":[{id,tracker,blocked,visits_count,ips_count,statusList}]}
POST /orders/stats/get-orders-stats  -> 400 {"error":"Invalid time range"}
GET  /store/ads-catalog/get-catalogs -> 405 {"detail":"Method \"GET\" not allowed."}
```

## 5. نموذج البيانات المستنتج (من الاستجابات)

`User` (1‑n) `Store` (1‑n) `Product` → `Variant` → `Inventory`؛ `Category`؛ `Order` (حالات: Nouvelle commande / Confirmée / Expédiée / Livrée / Retournée / Annulée … مع `status__id` وأيقونة)؛ `Visitor` (`tracker` UUID، `visits_count`، `ips_count`، `blocked`) مرتبط بالطلبات والمهملة والمزعومة؛ `Funnel` → أقسام + `SplitTest`؛ `PromoCode`؛ `ShippingAccount` (شركة + ولاية/مكتب + سعر)؛ `Worker` (وكيل تأكيد + مكالمات + عمولة)؛ `Transaction`/`Invoice`/`StoreCredit`؛ `Webhook`؛ `BlockedIP`/`BlockedNumber`؛ `Pixel` (Meta/TikTok/Snapchat/CAPI لكل فنل).

## 6. المصادقة والصلاحيات

- بريد/هاتف/اسم مستخدم + كلمة مرور → JWT، إضافة إلى Google OAuth.
- رموز في `localStorage` (`token`, `storeId`) — لا كوكيز HttpOnly. Refresh token موجود في استجابة الدخول.
- تعدد المتاجر لكل مستخدم (`get-all-stores`)، والسياق يُختار بـ `storeId`.
- صلاحيات على مستوى الحساب/المتجر (`has_smart_pixels`, `inventory`, `aR`) تُخفي أو تُظهر عناصر القائمة.
- كشف: `/user` واجهات تحدد `userSuspended` وتعرض `/suspended`.
- حماية النماذج العامة: Google reCAPTCHA v2/v3 (بمفاتيح لكل متجر/فنل).

## 7. التكاملات الخارجية

Meta Pixel + Conversions API (server-side)، TikTok Pixel + Events API، Snapchat CAPI، Google Ads/Analytics/Tag Manager، Microsoft Clarity، Firebase Cloud Messaging، Google Sheets، Telegram، شركات توصيل جزائرية (مزامنة حالات الطلبات)، بوابات دفع/اشتراك، دومينات مخصصة (CNAME/تحقق DNS)، Webhooks صادرة، Google OAuth.

## 8. تحليل UI/UX

- **الخط:** Rubik لكل الواجهة، مع متغيرات لكل متجر (`--sampleFont`, `--lpFontFamily`, `--funnelFont`) ودعم خطوط عربية.
- **النظام اللوني:** نظام سمات متغير لكل متجر: `primaryColor`, `secondaryColor`, `textColor`, `backgroundColor`، ووضع ليلي (`Toggle dark mode` في الصفحة العامة).
- **الفواتح:** صفحة الدخول بتدرّج بنفسجي/وردي، شعار كيس تسوّق بحرف H، إطار بطاقة مركزي، حقول بحواف مستديرة (~12px) وتسميات عائمة، زر أساسي ممتلئ + زر ثانوي حدودي، زر إظهار كلمة المرور، زر Google كامل العرض.
- **لوحة التحكم:** شريط جانبي هرمي بعناصر قابلة للطي وأيقونات Font Awesome وروابط فيديو لكل قسم (`endLink` يوتيوب)، شارة Beta للميزات الجديدة، وشارة new، وزر وضع الصوت، وإشعارات فورية عبر WebSocket.
- المكونات المتكررة: Sidebar/Collapsible item، Topbar (متجر + رصيد + إشعارات + مستخدم)، جدول بيانات مع فرز/تصفية، بطاقات KPI، Modal، Toast، Empty state، Skeleton.

## 9. نموذج التسعير (من `get-cost-ranges`)

تسعير لكل طلب حسب الحجم: 0–2 طلبات = 2.33 DZD/طلب، ثم 2.0 حتى 1000، 1.3 حتى 2000، 1.0 حتى 4000، 0.5 لما فوق. إضافات: بكسل إضافي 100/60/40/30 DZD، عامل إضافي 500→300، إخفاء شعار المنصة 200، SMS تأكيد 300، مزامنة طلبات 500، إظهار مصدر الإعلان 100. الاشتراك شهري/3/6/12 شهراً بخصم 10/15/20%.

## 10. المخاطر والثغرات المرصودة

1. JWT في `localStorage` → سرقة الرمز عبر أي XSS أو تمديد متصفح.
2. لا بادئة إصدار للـ API ولا OpenAPI منشور → كسر التعاقد عند التحديث.
3. `POST` للقراءة (بدل `GET`) يمنع التخزين المؤقت ويصعّب الحماية والمراقبة.
4. تعدد المتاجر مع `store_id` في الجسم → خطر IDOR إن لم يُتحقق من الملكية على الخادم لكل طلب (يجب افتراض الحاجة إلى تحقق صريح، لم أختبره على متجر لا أملكه).
5. لا هيدرات Rate-Limit أو Idempotency-Key ظاهرة في الاستجابات.
6. الموارد من cdnjs و`connect.facebook.net` مباشرة بلا SRI → سطح هجوم خارجي.
7. `/test` و`/facebook-ad-home` و`/ai-authorize` مسارات مكشوفة في الإنتاج.

## 11. ما لم يُتحقق منه (صراحةً)

- **لوحة التحكم بصرياً:** متصفحي يرفض كتابة كلمة المرور، لكن شاشات لوحة التحكم (الرئيسية، المنتجات، الطلبات، الخطط، وكلاء AI) تحققت بصرياً من لقطات جلسة المستخدم، وأرقامها طابقت API (420 DA، خطة Basique، 5 منتجات).
- **قاعدة البيانات:** لا وصول مباشر؛ النموذج مستنتج من الاستجابات فقط، ولا يوجد دليل على نوع محرك القاعدة نفسها.
- **نطاق المتجر `*.hanotify.store`:** محجوب من شبكة العمل (403 من وسيط الخروج)؛ لم أطلب استثناءه.
- **الـ WebSocket:** لم أفتح اتصالاً مباشراً؛ وجوده مؤكد من الكود فقط.
- **سير عمل الكتابة:** لم أُنشئ/edit/delete أي سجل، التزاماً بقاعدة عدم المساس بالبيانات.
- **إحصاءات الاستخدام الحقيقية:** المتجر لا يحتوي طلبات (0 طلب، 2 زيارة في 24 ساعة، 5 منتجات في الكتالوج)، فلا توجد بيانات تجارية كافية لوصف أحجام الاستخدام.

## 12. الويبهوكس الصادرة (مدمج من تحليل الفريق، ومُتحقَّق منه 2026-12-09)

اعتُمد تقرير الويبهوكس المرفق، وصُحّح بمقارنته بالحزم الحيّة وبنقطة النهاية القرائية:

| الادعاء في التقرير | الحالة بعد التحقق | الدليل |
|---|---|---|
| الويب هوك مسجّل على عنوانك | مؤكد | `GET /store/webhooks/get-webhooks?store_id=50919` → `id: 153`، العنوان هو `http://p01--hanotify-mongodb--bk8f96cfpgqk.code.run/api/webhook/hanotify` |
| الحدث الوحيد `ORDER_CREATED` | مؤكد، مع تصحيح دقيق | الحقل `events` **مصفوفة** في النموذج (`events: ["ORDER_CREATED"]` في حزمة التحرير)، لكن الواجهة لا تتيح اختيار أحداث؛ التفعيل يمرّ عبر `url` و`extra_data` فقط. أي أن الخادم يقبل أكثر من حدث نظرياً والعميل يثبّت واحداً |
| حقل إضافي واحد ثابت | مؤكد | `extra_data: {}` في الإعداد الحيّ، والحزمة تحفظ مفتاحاً/قيمة واحداً فقط |
| لا دعم ترويسات ولا توقيع HMAC | مؤكد في العميل | لا وجود لـ`webhook_secret` أو `X-Webhook-Signature` في أي حزمة؛ غير مثبت على الخادم |
| لا سجل تسليم ولا إعادة محاولة | مؤكد في العميل فقط | لا نصوص/مسارات لـ logs أو retry أو test في حزم الويبهوكس (`3175`, `9212`, `7991`). إعادة المحاولة من الخادم محتملة ولم تُختبر |
| الحقول مستندة: `wilaya`، `commune`، `stop_desk` (0/1)، `shipping_cost`، `total_price`، `products[]`، حقول مخصّصة | مؤكد من صفحة how-to-use | نصوصها داخل `main.e23dbffe.js`؛ نوع `stop_desk` كنص `"0"/"1"` جاء من عيّنة المستخدم فقط |
| تنسيق `order_date` = `YYYY-MM-DD HH:mm` | غير متحقق | من عيّنة المستخدم، لا من الوثائق |
| القيم غير المعروفة تُتجاهَل | مؤكد | نص الوثائق: `read-only` و`unknown keys are ignored` |
| مزامنة ZR Express لا تعمل | لم أعِد إنتاجه | ادعاء ملاحظة مباشرة من المستخدم |
| حساب المزامنة (`get-shipping-companies`) يعيد حساباً واحداً فقط للمتجر | مؤكد | `POST` → `{"accounts":[{"name":"werld aicha","id":3400,"company_name_en":"Ecotrack"}]}`، فلا دليل حيّ على «17 شركة» من هذا المسار |

التوصية للنسخة الجديدة: توقيع HMAC + `event_id` + طابع زمني، اختيار أحداث متعدد، سجل تسليم لكل محاولة، إعادة محاولة بتراجع أسّي مع سقف، وزر «إرسال عيّنة» — كلها بنود مضافة في `docs/02` (§6, §7).
