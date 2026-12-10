import { hash } from "@node-rs/argon2";
import { PrismaClient } from "@prisma/client";
import { DEMO_EMAIL, demoPassword } from "../src/lib/demo";

const prisma = new PrismaClient();

const HASH_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

const now = new Date();
const daysAgo = (days: number, hour = 10) => {
  const date = new Date(now);
  date.setDate(date.getDate() - days);
  date.setHours(hour, Math.floor(Math.random() * 50), 0, 0);
  return date;
};

async function main() {
  const demoPass = demoPassword();
  if (!demoPass) {
    throw new Error("DZAIR_DEMO_PASSWORD must be set when seeding with NODE_ENV=production.");
  }

  const existing = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (existing) {
    const passwordHash = await hash(demoPass, HASH_OPTIONS);
    await prisma.user.update({ where: { id: existing.id }, data: { passwordHash } });
    console.log(`Seed: demo user exists, password refreshed to the configured demo password.`);
    return;
  }

  const [basic, pro] = await Promise.all([
    prisma.plan.upsert({
      where: { code: "basic" },
      update: {},
      create: {
        code: "basic",
        name: "Basic",
        priceMonthly: 1500,
        maxProducts: 200,
        maxOrdersMonthly: 1000,
        features: { support: "email", customDomain: false },
      },
    }),
    prisma.plan.upsert({
      where: { code: "pro" },
      update: {},
      create: {
        code: "pro",
        name: "Pro",
        priceMonthly: 3900,
        maxProducts: 5000,
        maxOrdersMonthly: null,
        features: { support: "priority", customDomain: true, funnels: true },
      },
    }),
  ]);

  const passwordHash = await hash(demoPass, HASH_OPTIONS);

  const user = await prisma.user.create({
    data: {
      email: DEMO_EMAIL,
      name: "أمين دزيري",
      passwordHash,
      locale: "ar",
    },
  });

  const store = await prisma.store.create({
    data: {
      slug: "dzair-demo",
      name: "متجر النور",
      settings: {
        create: {
          supportPhone: "0770123456",
          supportEmail: DEMO_EMAIL,
          orderPrefix: "DZ",
          codEnabled: true,
          codFee: 0,
        },
      },
      theme: { create: { primary: "#1B4DD8" } },
    },
  });

  await prisma.membership.create({
    data: { userId: user.id, storeId: store.id, role: "OWNER" },
  });

  await prisma.subscription.create({
    data: {
      storeId: store.id,
      planId: pro.id,
      status: "TRIALING",
      currentPeriodStart: daysAgo(7),
      currentPeriodEnd: daysAgo(-7),
      trialEndsAt: daysAgo(-7),
    },
  });

  await prisma.shippingCompany.createMany({
    data: [
      { name: "Yalidine", slug: "yalidine", apiType: "api" },
      { name: "Ecotrack", slug: "ecotrack", apiType: "api" },
      { name: "ZR Express", slug: "zr-express", apiType: "api" },
    ],
    skipDuplicates: true,
  });

  const categories = [];
  for (const category of [
    { name: "ملابس", slug: "clothing" },
    { name: "أحذية", slug: "shoes" },
    { name: "إكسسوارات", slug: "accessories" },
  ]) {
    categories.push(
      await prisma.category.create({
        data: { storeId: store.id, name: category.name, slug: category.slug },
      }),
    );
  }

  const productSpecs = [
    {
      name: "قميص كتان صيفي",
      slug: "linen-shirt",
      price: 3200,
      category: 0,
      variants: [
        { name: "M", qty: 24 },
        { name: "L", qty: 18 },
        { name: "XL", qty: 3 },
      ],
    },
    {
      name: "حذاء رياضي خفيف",
      slug: "light-sneaker",
      price: 5400,
      category: 1,
      variants: [
        { name: "40", qty: 12 },
        { name: "42", qty: 2 },
        { name: "44", qty: 9 },
      ],
    },
    {
      name: "حقيبة ظهر عملية",
      slug: "daily-backpack",
      price: 2800,
      category: 2,
      variants: [{ name: "افتراضي", qty: 31 }],
    },
    {
      name: "قبعة قطنية",
      slug: "cotton-cap",
      price: 1200,
      category: 2,
      variants: [{ name: "افتراضي", qty: 54 }],
    },
    {
      name: "سروال قماش",
      slug: "chino-pants",
      price: 3900,
      category: 0,
      variants: [
        { name: "40", qty: 4 },
        { name: "42", qty: 14 },
      ],
    },
    {
      name: "وشاح صوف",
      slug: "wool-scarf",
      price: 2100,
      category: 2,
      variants: [{ name: "افتراضي", qty: 0 }],
    },
  ];

  const products = [];
  for (const [index, spec] of productSpecs.entries()) {
    const product = await prisma.product.create({
      data: {
        storeId: store.id,
        categoryId: categories[spec.category]?.id,
        name: spec.name,
        slug: spec.slug,
        description: "منتج تجريبي لبيانات التطوير.",
        status: "ACTIVE",
        basePrice: spec.price,
        sku: `DZ-P${index + 1}`,
        media: {
          create: [
            {
              storeId: store.id,
              url: `/media/product-${index + 1}.svg`,
              alt: spec.name,
            },
          ],
        },
        variants: {
          create: spec.variants.map((variant, variantIndex) => ({
            name: variant.name,
            price: spec.price,
            position: variantIndex,
            inventory: {
              create: {
                storeId: store.id,
                quantity: variant.qty,
                lowStockThreshold: 5,
              },
            },
          })),
        },
      },
      include: { variants: true },
    });
    products.push(product);
  }

  const customerSpecs = [
    { name: "أمينة بلقاسم", phone: "0550112233", wilaya: "16", commune: "باب الوادي" },
    { name: "ياسين مرابط", phone: "0661223344", wilaya: "31", commune: "بئر الجير" },
    { name: "ليلى حمداني", phone: "0770334455", wilaya: "25", commune: "الخروب" },
    { name: "كريم زروقي", phone: "0555445566", wilaya: "19", commune: "سطيف المدينة" },
    { name: "سارة بن علي", phone: "0666556677", wilaya: "06", commune: "أقبو" },
    { name: "نبيل عيساوي", phone: "0777667788", wilaya: "09", commune: "بوفاريك" },
  ];

  const customers = [];
  for (const spec of customerSpecs) {
    customers.push(
      await prisma.customer.create({
        data: {
          storeId: store.id,
          name: spec.name,
          phone: spec.phone,
          addresses: {
            create: {
              storeId: store.id,
              wilayaCode: spec.wilaya,
              commune: spec.commune,
              address: "شارع الاستقلال 12",
              phone: spec.phone,
              isDefault: true,
            },
          },
        },
      }),
    );
  }

  const statuses = [
    "DELIVERED",
    "DELIVERED",
    "SHIPPED",
    "CONFIRMED",
    "PENDING",
    "PENDING",
    "RETURNED",
    "DELIVERED",
    "CANCELLED",
    "SHIPPED",
    "DELIVERED",
    "CONFIRMED",
    "PENDING",
    "DELIVERED",
  ] as const;

  for (let index = 0; index < statuses.length; index += 1) {
    const status = statuses[index]!;
    const customer = customers[index % customers.length]!;
    const customerSpec = customerSpecs[index % customerSpecs.length]!;
    const product = products[index % products.length]!;
    const variant = product.variants[0]!;
    const quantity = (index % 3) + 1;
    const unitPrice = Number(variant.price);
    const subtotal = unitPrice * quantity;
    const shipping = 500;
    const total = subtotal + shipping;
    // Today's orders sit a couple of hours behind "now", so relative times read
    // as past events on any server clock.
    const createdAt =
      index < 3
        ? new Date(now.getTime() - (index + 1) * 95 * 60 * 1000)
        : daysAgo(index, 9 + (index % 8));
    const settled = status === "DELIVERED";

    await prisma.order.create({
      data: {
        storeId: store.id,
        number: index + 1,
        customerId: customer.id,
        status,
        paymentStatus: settled ? "PAID" : "UNPAID",
        subtotal,
        shippingTotal: shipping,
        total,
        wilayaCode: customerSpec.wilaya,
        commune: customerSpec.commune,
        addressLine: "شارع الاستقلال 12",
        customerName: customer.name,
        customerPhone: customer.phone,
        createdAt,
        confirmedAt: status !== "PENDING" && status !== "CANCELLED" ? createdAt : null,
        deliveredAt: settled ? createdAt : null,
        cancelledAt: status === "CANCELLED" ? createdAt : null,
        items: {
          create: [
            {
              productId: product.id,
              variantId: variant.id,
              name: product.name,
              sku: product.sku,
              quantity,
              unitPrice,
              total: subtotal,
            },
          ],
        },
        events: {
          create: [{ to: status, createdAt }],
        },
      },
    });

    await prisma.customer.update({
      where: { id: customer.id },
      data: {
        totalOrders: { increment: 1 },
        totalSpent: { increment: settled ? total : 0 },
        lastOrderAt: createdAt,
      },
    });
  }

  await prisma.store.update({ where: { id: store.id }, data: { orderCounter: statuses.length } });

  await prisma.notification.create({
    data: {
      storeId: store.id,
      type: "low_stock",
      title: "مخزون منخفض: وشاح صوف",
      body: "الكمية وصلت إلى الصفر. أعد التزويد قبل استقبال طلبات جديدة.",
    },
  });

  await prisma.auditLog.create({
    data: {
      storeId: store.id,
      userId: user.id,
      action: "seed.demo",
      entity: "Store",
      entityId: store.id,
    },
  });

  console.log(`Seeded store ${store.slug} with ${statuses.length} orders (plans: ${basic.code}, ${pro.code}).`);
  console.log(`Demo login: ${DEMO_EMAIL}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
