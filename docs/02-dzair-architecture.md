# Dzair Ecommerce — الأساس الهندسي للنسخة الجديدة

نطاق هذه الوثيقة: القرارات والبنية والمراحل. **لا يوجد كود بعد** — التنفيذ يبدأ بعد اعتماد هذا الأساس وقائمة الميزات الإضافية.

## 1. المبادئ

بناء مستقل تماماً: قاعدة بيانات جديدة، هوية بصرية جديدة، مستخدمون جدد، لا أي بيانات عملاء أو أسرار أو جلسات من Hanotify. المراسلة الوحيدة مع الأصل هي ما وثّقته `01-reverse-engineering-hanotify.md` كمرجع وظيفي.

## 2. المكدّس التقني

| الطبقة | الاختيار | السبب |
|--------|----------|-------|
| Frontend | Next.js 15 (App Router) + TypeScript + Tailwind + shadcn/ui | SSR لمتاجر العملاء (SEO)، RTL جاهز، App Router للوحة الفرعية |
| Backend | NestJS (TypeScript) REST | ملكية موحّدة للغة، DI، Modules تفصل النطاقات |
| قاعدة البيانات | PostgreSQL 16 + Prisma | علاقات معقدة (متجر/طلب/متغير)، معاملات، فهارس |
| الكاش/الطوابير | Redis + BullMQ | مزامنة التوصيل، CAPI، إشعارات، تقارير |
| الملفات | S3 متوافق (R2/S3) | صور منتجات ومتاجر مع CDN |
| الوقت الحقيقي | WebSocket (Socket.IO) + Redis adapter | طلبات جديدة فورية |
| المصادقة | JWT access (15د) + refresh (7أيام, httpOnly cookie) + Argon2id | تجنّب خلل `localStorage` في الأصل |
| المراقبة | pino JSON logs + request-id + OpenTelemetry | تتبع كل طلب |

## 3. عقد الـ API

- البادئة `/api/v1`، وملف `openapi.yaml` مولّد من DTOs (zod/class-validator) هو المصدر الوحيد للحقيقة.
- الخطأ موحّد: `{"error":{"code":"ORDER_NOT_FOUND","message":"...","details":[...] ,"requestId":"..."}}`.
- القوائم: ترقيم بالمؤشر `?cursor=&limit=` (حد أقصى 100 من الخادم)، ترتيب ثابت (`created_at,id`).
- الكتابات: `Idempotency-Key` إلزامي على إنشاء الطلب/الدفع، وتُخزَّن 24 ساعة.
- التزامن التفاؤلي: `If-Match` على `version` في تعديلات المنتج/الطلب.
- `store_id` **لا يُقرأ أبداً من الجسم للتفويض**؛ يُستخرج من العضوية ويُتحقق منه بعلاقة `Membership` في كل طلب.
- حدود المعدل: 100/دقيقة لكل مستخدم، 10/دقيقة لتسجيل الدخول، 20/دقيقة لاستقبال الطلبات العامة.

## 4. نموذج البيانات (Prisma، مبدئي)

`User`, `Session`, `Membership(role)`, `Store`, `StoreTheme`, `StorePage`, `Domain`, `Category`, `Product`, `Variant`, `Media`, `Inventory`, `Order`, `OrderItem`, `OrderStatusEvent`, `Customer`, `Visitor`, `Funnel`, `FunnelSection`, `Pixel`, `PromoCode`, `ShippingCompany`, `ShippingAccount`, `Shipment`, `Worker`, `CallLog`, `WalletTransaction`, `Invoice`, `Webhook`, `WebhookDelivery`, `AuditLog`.

قيود وفهارس أساسية: `Order(store_id, created_at desc)`, `Order(store_id, status)`, `Customer(store_id, phone)` فريد, `Product(store_id, slug)` فريد, `Domain(host)` فريد, `Visitor(store_id, tracker)` فريد, و`CHECK` على الكميات ≥ 0 والأسعار ≥ 0.

## 5. الأدوار

`OWNER` (كل شيء)، `MANAGER` (طلبات/منتجات/توصيل)، `CONFIRMATION_AGENT` (طلبات مخصّصة + مكالمات)، `SUPPORT` (قراءة + ردود)، `VIEWER` (قراءة فقط). التفويض على مستوى `Membership` لا على مستوى `User`.

## 6. ما يُنفَّذ داخل الطلب وما يُؤجَّل لطابور

داخل الطلب: إنشاء الطلب، خصم المخزون، الدفع (معاملة واحدة). مؤجَّل: مزامنة شركة التوصيل، إرسال CAPI/Pixels، SMS، توليد الصور، التقارير، Webhooks صادرة — مع حالات وظيفية و`/jobs/{id}` للمتابعة وإعادة المحاولة بتراجع أسّي + jitter للطلبات المتكررة فقط.

## 7. التعاقد مع الميزات القادمة

- Feature flags لكل متجر (`store.settings.features`).
- نظام Plugins: كل تكامل وحدة مستقلة تعرّف `manifest` (المزود، الحقول، الأحداث) دون تغيير النواة.
- Events داخلية (`order.created`, `order.paid`) ناشرة على ناقل، يستهلكها أي ميزة جديدة.
- **عقد الويبهوكس الصادرة** (مستخلص من ثغرات Hanotify): حدث متعدد قابل للاختيار، حقل `event_id` + `occurred_at`، ترويسة `X-Signature: sha256=HMAC(body, secret)` بمفتاح لكل متجر، سجل `WebhookDelivery` (المحاولة، الرمز، زمن الاستجابة)، إعادة محاولة 5 مرات بتراجع أسّي، وعزل عناوين داخلية (SSRF) وحد معدل.
- حدود واضحة: `apps/api` (النواة)، `apps/storefront`، `apps/dashboard`، `packages/contracts` (أنواع مشتركة مولّدة من OpenAPI).

## 8. المراحل

1. **الأساس:** مستودع أحادي (pnpm workspaces)، Postgres عبر docker compose، Prisma migrations، JWT + RBAC، `/healthz` و`/readyz`، CI (typecheck + tests + lint).
2. **النواة التجارية:** Store/Product/Variant/Inventory/Category + Storefront عام + سلة + إنشاء طلب بـ idempotency + reCAPTCHA.
3. **لوحة التحكم:** الطلبات (قائمة/تصفية/حالات/WebSocket)، المنتجات، الإعدادات، الثيم، الصفحات.
4. **التوصيل والعاملون:** شركات توصيل + مزامنة حالات + وكلاء تأكيد.
5. **التسويق والقياس:** Pixels + CAPI + الفُنُل + الكوبونات.
6. **الميزات الجديدة** (تُدمج بعد استلام قائمتك).

كل مرحلة تُسلَّم مع اختبارات API على قاعدة بيانات PostgreSQL حقيقية (تعمل عبر docker compose) وcurl موثّق، ولا تُعدّ منجزة قبل نجاح `pnpm test` و`pnpm build`.

## 9. ما أحتاجه قبل التنفيذ

1. قائمة الميزات الإضافية.
2. تأكيد الأولويات: هل نبدأ بالنواة التجارية، أم بلوحة التحكم أولاً؟
3. تصميم الهوية: ألوان/خط/شعار Dzair Ecommerce (أو أوّلد مقترحاً وأعرضه للموافقة).
4. `DATABASE_URL` للتطوير المحلي يُنشأ تلقائياً؛ لا أحتاج أسرار الموقع الأصلي في أي مرحلة.
