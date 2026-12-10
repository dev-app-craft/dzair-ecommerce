import { db } from "@/server/db";

export type PromoRow = {
  id: string;
  code: string;
  type: string;
  value: string;
  uses: number;
  maxUses: number | null;
  active: boolean;
};

export type PageRow = { id: string; title: string; slug: string; status: string; locale: string };

export type MarketingSummary = {
  promos: PromoRow[];
  pages: PageRow[];
  activePromos: number;
  redemptions: number;
  publishedPages: number;
};

export async function getMarketingSummary(storeId: string): Promise<MarketingSummary> {
  const [promos, pages] = await Promise.all([
    db.promoCode.findMany({ where: { storeId }, orderBy: { createdAt: "desc" } }),
    db.storePage.findMany({ where: { storeId }, orderBy: { updatedAt: "desc" } }),
  ]);

  return {
    promos: promos.map((promo) => ({
      id: promo.id,
      code: promo.code,
      type: promo.type,
      value: promo.value.toString(),
      uses: promo.uses,
      maxUses: promo.maxUses,
      active: promo.active,
    })),
    pages: pages.map((page) => ({
      id: page.id,
      title: page.title,
      slug: page.slug,
      status: page.status,
      locale: page.locale,
    })),
    activePromos: promos.filter((promo) => promo.active).length,
    redemptions: promos.reduce((sum, promo) => sum + promo.uses, 0),
    publishedPages: pages.filter((page) => page.status === "PUBLISHED").length,
  };
}
