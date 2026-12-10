import {
  LayoutDashboard,
  Palette,
  Package,
  Settings,
  ShoppingBag,
  TrendingUp,
  Truck,
  Users,
  Megaphone,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  id: string;
  labelKey: string;
  groupKey: "operations" | "growth" | "workspace";
  icon: LucideIcon;
  href?: string;
  soon?: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  {
    id: "overview",
    labelKey: "overview",
    groupKey: "operations",
    icon: LayoutDashboard,
    href: "/dashboard",
  },
  {
    id: "orders",
    labelKey: "orders",
    groupKey: "operations",
    icon: ShoppingBag,
    href: "/dashboard/orders",
  },
  {
    id: "products",
    labelKey: "products",
    groupKey: "operations",
    icon: Package,
    href: "/dashboard/products",
  },
  {
    id: "customers",
    labelKey: "customers",
    groupKey: "operations",
    icon: Users,
    href: "/dashboard/customers",
  },
  {
    id: "shipping",
    labelKey: "shipping",
    groupKey: "growth",
    icon: Truck,
    href: "/dashboard/shipping",
  },
  {
    id: "marketing",
    labelKey: "marketing",
    groupKey: "growth",
    icon: Megaphone,
    href: "/dashboard/marketing",
  },
  {
    id: "reports",
    labelKey: "reports",
    groupKey: "growth",
    icon: TrendingUp,
    href: "/dashboard/reports",
  },
  {
    id: "settings",
    labelKey: "settings",
    groupKey: "workspace",
    icon: Settings,
    href: "/dashboard/settings",
  },
  {
    id: "design",
    labelKey: "design",
    groupKey: "workspace",
    icon: Palette,
    href: "/design",
  },
];

export const NAV_GROUPS = ["operations", "growth", "workspace"] as const;
