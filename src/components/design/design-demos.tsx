"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { Sheet } from "@/components/ui/sheet";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { OrderStatusBadge } from "@/components/ui/status-badge";
import type { OrderStatusValue } from "@/lib/orders";

type DemoRow = { id: string; ref: string; customer: string; total: string; status: OrderStatusValue };

const DEMO_ROWS: DemoRow[] = [
  { id: "1", ref: "DZ-0104", customer: "Amina B.", total: "6 400", status: "DELIVERED" },
  { id: "2", ref: "DZ-0105", customer: "Yacine M.", total: "3 200", status: "SHIPPED" },
  { id: "3", ref: "DZ-0106", customer: "Lila H.", total: "9 100", status: "PENDING" },
  { id: "4", ref: "DZ-0107", customer: "Karim Z.", total: "2 800", status: "RETURNED" },
];

export function ToastDemo() {
  const t = useTranslations("design");
  const { toast } = useToast();
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        size="sm"
        onClick={() => toast({ title: t("toastSuccess"), tone: "success" })}
      >
        {t("toastSuccess")}
      </Button>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => toast({ title: t("toastError"), tone: "error" })}
      >
        {t("toastError")}
      </Button>
    </div>
  );
}

export function SheetDemo() {
  const [open, setOpen] = React.useState(false);
  const t = useTranslations("shell");
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        {t("menu")}
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title={t("menu")}>
        <p className="text-sm text-muted">{t("commandHint")}</p>
      </Sheet>
    </>
  );
}

export function TableDemo() {
  const t = useTranslations("orders.table");
  const columns: DataTableColumn<DemoRow>[] = [
    { id: "ref", header: t("number"), cell: (row) => <span className="nums">{row.ref}</span>, sortValue: (row) => row.ref },
    { id: "customer", header: t("customer"), cell: (row) => row.customer, sortValue: (row) => row.customer },
    { id: "total", header: t("total"), cell: (row) => <span className="nums">{row.total}</span>, align: "end" },
    { id: "status", header: t("status"), cell: (row) => <OrderStatusBadge status={row.status} /> },
  ];

  return (
    <DataTable
      columns={columns}
      rows={DEMO_ROWS}
      rowKey={(row) => row.id}
      searchable
      searchPlaceholder={t("customer")}
      searchText={(row) => `${row.ref} ${row.customer}`}
      initialSort={{ id: "ref", direction: "asc" }}
      empty={
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <Inbox className="size-5 text-muted" aria-hidden="true" />
          <p className="text-sm text-muted">{t("number")} — 0</p>
        </div>
      }
    />
  );
}
