import type { Metadata } from "next";
import type { ReactNode } from "react";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Check, Sparkles } from "lucide-react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { LocaleSwitcher } from "@/components/app/locale-switcher";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { OrderStatusBadge } from "@/components/ui/status-badge";
import { Field, Input, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiStat } from "@/components/ui/kpi-stat";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { TableDemo, ToastDemo, SheetDemo } from "@/components/design/design-demos";
import { ORDER_STATUSES } from "@/lib/orders";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "design" });
  return { title: t("title") };
}

const TOKEN_GROUPS = [
  {
    title: "Surface",
    tokens: [
      ["--bg", "bg-bg"],
      ["--surface", "bg-surface"],
      ["--surface-raised", "bg-raised"],
      ["--surface-sunken", "bg-sunken"],
      ["--border", "border-border"],
      ["--border-strong", "border-border-strong"],
    ],
  },
  {
    title: "Ink",
    tokens: [
      ["--ink", "text-ink"],
      ["--ink-muted", "text-muted"],
    ],
  },
  {
    title: "Accent & status",
    tokens: [
      ["--accent", "bg-accent"],
      ["--accent-weak", "bg-accent-weak"],
      ["--success", "bg-success"],
      ["--warning", "bg-warning"],
      ["--danger", "bg-danger"],
      ["--info", "bg-info"],
    ],
  },
] as const;

const TYPE_SCALE = [
  { className: "text-3xl", label: "38 / 30 · display" },
  { className: "text-2xl", label: "30 · h1" },
  { className: "text-xl", label: "22 · h2" },
  { className: "text-md", label: "17 · lead" },
  { className: "text-base", label: "15 · body" },
  { className: "text-sm", label: "13 · secondary" },
  { className: "text-xs", label: "12 · caption" },
] as const;

const CONTRAST = [
  { pair: "ink / bg", ratio: "16.51:1", level: "AAA" },
  { pair: "muted / bg", ratio: "5.35:1", level: "AA" },
  { pair: "on-accent / accent", ratio: "6.77:1", level: "AA" },
  { pair: "dark ink / bg", ratio: "17.56:1", level: "AAA" },
  { pair: "dark muted / surface", ratio: "7.28:1", level: "AAA" },
  { pair: "status texts", ratio: "≥ 5.73:1", level: "AA" },
];

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-title`} className="border-t border-border py-10">
      <div className="mb-5">
        <h2 id={`${id}-title`} className="text-xl font-semibold text-ink">
          {title}
        </h2>
        {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

export default async function DesignPage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("design");
  const tCommon = await getTranslations("common");
  const tShell = await getTranslations("shell");

  return (
    <div className="min-h-dvh bg-bg">
      <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
          <Brand className="min-w-0 shrink" />
          <div className="flex shrink-0 items-center gap-1">
            <ThemeToggle />
            <LocaleSwitcher />
            <Link
              href="/dashboard"
              aria-label={tCommon("home")}
              className="ms-1 inline-flex h-10 items-center gap-1.5 rounded-sm bg-accent px-2.5 text-sm font-medium text-accent-fg shadow-1 transition-colors hover:bg-accent-hover sm:px-3"
            >
              <span className="hidden sm:inline">{tCommon("home")}</span>
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <header className="py-10">
          <p className="eyebrow">Design system · v0.1</p>
          <h1 className="mt-2 text-3xl font-semibold text-ink">{t("title")}</h1>
          <p className="mt-3 max-w-2xl text-base text-muted">{t("subtitle")}</p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Badge tone="accent" withDot>
              IBM Plex Sans Arabic
            </Badge>
            <Badge tone="neutral">radius 8 · 12</Badge>
            <Badge tone="neutral">4px spacing grid</Badge>
            <Badge tone="success" withDot>
              AA ≥ 4.5:1
            </Badge>
          </div>
          <p className="mt-4 max-w-3xl text-xs text-muted">{t("note")}</p>
        </header>

        <Section id="tokens" title={t("tokens")} description={t("note")}>
          <div className="grid gap-4 md:grid-cols-3">
            {TOKEN_GROUPS.map((group) => (
              <Card key={group.title} className="p-4">
                <p className="mb-3 text-sm font-medium text-ink">{group.title}</p>
                <ul className="flex flex-col gap-2">
                  {group.tokens.map(([token, utility]) => (
                    <li key={token} className="flex items-center gap-3">
                      <span
                        className="size-8 shrink-0 rounded-sm border border-border"
                        style={{ background: `var(${token})` }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-medium text-ink">{token}</span>
                        <span className="block truncate font-mono text-2xs text-muted">
                          {utility}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </Section>

        <Section id="typography" title={t("typography")}>
          <Card className="divide-y divide-border">
            {TYPE_SCALE.map((row) => (
              <div
                key={row.label}
                className="flex flex-wrap items-baseline justify-between gap-3 px-5 py-4"
              >
                <p className={`${row.className} font-semibold text-ink`}>{t("sampleHeading")}</p>
                <span className="font-mono text-2xs text-muted">{row.label}</span>
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <p className="text-sm text-muted">{t("sampleBody")}</p>
              <span className="nums font-mono text-sm text-ink">12 500,00 دج</span>
            </div>
          </Card>
        </Section>

        <Section id="buttons" title={t("buttons")}>
          <Card className="flex flex-col gap-6 p-5">
            <div className="flex flex-wrap items-center gap-3">
              <Button>{tCommon("save")}</Button>
              <Button variant="secondary">{tCommon("cancel")}</Button>
              <Button variant="ghost">{tCommon("more")}</Button>
              <Button variant="danger">{tCommon("close")}</Button>
              <Button variant="link">{tCommon("search")}</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm">{tCommon("save")}</Button>
              <Button size="md">{tCommon("save")}</Button>
              <Button size="lg">{tCommon("save")}</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button loading>{tCommon("loading")}</Button>
              <Button variant="secondary" disabled>
                {tCommon("save")}
              </Button>
              <SheetDemo />
            </div>
          </Card>
        </Section>

        <Section id="badges" title={t("badges")}>
          <Card className="flex flex-wrap items-center gap-2 p-5">
            {ORDER_STATUSES.map((status) => (
              <OrderStatusBadge key={status} status={status} />
            ))}
            <Badge tone="neutral">{tCommon("soon")}</Badge>
            <Badge tone="accent">{tCommon("all")}</Badge>
          </Card>
        </Section>

        <Section id="forms" title={t("forms")}>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="flex flex-col gap-4 p-5">
              <Field label={tShell("search")} htmlFor="demo-input" hint={t("note")}>
                <Input id="demo-input" placeholder={tShell("search")} />
              </Field>
              <Field
                label={tShell("store")}
                htmlFor="demo-error"
                error={t("errorBody")}
              >
                <Input id="demo-error" defaultValue="dzair-store" aria-invalid />
              </Field>
              <Field label={tShell("language")} htmlFor="demo-disabled">
                <Input id="demo-disabled" disabled defaultValue="DZ" />
              </Field>
            </Card>
            <Card className="flex flex-col gap-4 p-5">
              <Field label={t("note")} htmlFor="demo-textarea">
                <Textarea id="demo-textarea" rows={3} />
              </Field>
              <div className="flex flex-wrap items-center gap-3">
                <Button>{tCommon("save")}</Button>
                <Button variant="secondary">{tCommon("cancel")}</Button>
              </div>
              <p className="text-xs text-muted">{t("dangerNote")}</p>
            </Card>
          </div>
        </Section>

        <Section id="states" title={t("states")} description={t("note")}>
          <div className="grid gap-4 md:grid-cols-3">
            <Card className="overflow-hidden">
              <CardHeader title={tCommon("loading")} />
              <CardBody className="flex flex-col gap-3">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-5/6" />
                <Skeleton className="h-10 w-32" />
              </CardBody>
            </Card>
            <Card className="overflow-hidden">
              <CardHeader title={t("emptyTitle")} />
              <EmptyState title={t("emptyTitle")} description={t("emptyBody")} />
            </Card>
            <Card className="overflow-hidden">
              <CardHeader title={t("errorTitle")} />
              <EmptyState
                tone="danger"
                title={t("errorTitle")}
                description={t("errorBody")}
                action={
                  <Button variant="secondary" size="sm">
                    {tCommon("retry")}
                  </Button>
                }
              />
            </Card>
          </div>
        </Section>

        <Section id="table" title={t("table")}>
          <Card className="overflow-hidden">
            <TableDemo />
          </Card>
        </Section>

        <Section id="feedback" title={t("feedback")}>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-5">
              <p className="mb-3 text-sm font-medium text-ink">{t("feedback")}</p>
              <ToastDemo />
            </Card>
            <Card className="p-5">
              <p className="mb-3 text-sm font-medium text-ink">{tCommon("loading")}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <KpiStat label={t("sampleHeading")} value="128" hint={t("sampleBody")} />
                <KpiStat
                  label={tCommon("all")}
                  value="64%"
                  delta={{ value: 8, label: "+8" }}
                  icon={<Sparkles className="size-4" />}
                />
              </div>
            </Card>
          </div>
        </Section>

        <Section id="motion" title={t("motion")}>
          <Card className="p-5">
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="font-medium text-ink">120–180ms</dt>
                <dd className="text-muted">Feedback · hover / focus / press</dd>
              </div>
              <div>
                <dt className="font-medium text-ink">240–320ms</dt>
                <dd className="text-muted">Layout change · sheets / dialogs</dd>
              </div>
              <div>
                <dt className="font-medium text-ink">cubic-bezier(.2, 0, 0, 1)</dt>
                <dd className="text-muted">ease-out-quart · transform / opacity only</dd>
              </div>
              <div>
                <dt className="font-medium text-ink">prefers-reduced-motion</dt>
                <dd className="text-muted">Every animation is disabled automatically</dd>
              </div>
            </dl>
          </Card>
        </Section>

        <Section id="a11y" title={t("a11y")}>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-5">
              <table className="w-full text-sm">
                <caption className="sr-only">Contrast ratios</caption>
                <thead>
                  <tr className="text-xs text-muted">
                    <th className="pb-2 text-start font-medium">Pair</th>
                    <th className="pb-2 text-end font-medium">Ratio</th>
                    <th className="pb-2 text-end font-medium">WCAG</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {CONTRAST.map((row) => (
                    <tr key={row.pair}>
                      <td className="py-2 text-ink">{row.pair}</td>
                      <td className="nums py-2 text-end text-ink">{row.ratio}</td>
                      <td className="py-2 text-end">
                        <Badge tone="success">
                          <Check className="size-3" aria-hidden="true" /> {row.level}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card className="flex flex-col gap-3 p-5 text-sm text-muted">
              <p>· All interactive controls are at least 44×44 px.</p>
              <p>· Visible 2px focus ring with 2px offset on every interactive element.</p>
              <p>· DOM order matches visual order in both RTL and LTR.</p>
              <p>· aria-current on the active page, aria-live for announcements.</p>
              <Link
                href="/dashboard"
                className="mt-1 inline-flex w-fit items-center gap-1 text-accent-text underline-offset-4 hover:underline"
              >
                {tCommon("home")}
                <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </Card>
          </div>
        </Section>

      </main>

      <footer className="mx-auto max-w-6xl border-t border-border px-4 py-6 text-xs text-muted sm:px-6">
        Dzair Ecommerce · {t("title")} · {new Date().getFullYear()}
      </footer>
    </div>
  );
}
