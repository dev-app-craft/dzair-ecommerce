"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown, Search } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { Skeleton } from "./skeleton";

export type DataTableColumn<T> = {
  id: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number;
  align?: "start" | "end";
  className?: string;
  hideOnMobile?: boolean;
};

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  error,
  empty,
  searchable = false,
  searchPlaceholder,
  searchText,
  toolbarExtra,
  initialSort,
  caption,
  rowHref,
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  error?: React.ReactNode;
  empty?: React.ReactNode;
  searchable?: boolean;
  searchPlaceholder?: string;
  searchText?: (row: T) => string;
  toolbarExtra?: React.ReactNode;
  initialSort?: { id: string; direction: "asc" | "desc" };
  caption?: string;
  rowHref?: (row: T) => string;
}) {
  const [query, setQuery] = React.useState("");
  const [sort, setSort] = React.useState<{ id: string; direction: "asc" | "desc" } | null>(
    initialSort ?? null,
  );
  const router = useRouter();

  const visibleRows = React.useMemo(() => {
    let result = rows;

    if (searchable && searchText && query.trim()) {
      const needle = query.trim().toLowerCase();
      result = result.filter((row) => searchText(row).toLowerCase().includes(needle));
    }

    if (sort) {
      const column = columns.find((item) => item.id === sort.id);
      if (column?.sortValue) {
        const direction = sort.direction === "asc" ? 1 : -1;
        result = [...result].sort((a, b) => {
          const left = column.sortValue!(a);
          const right = column.sortValue!(b);
          if (typeof left === "number" && typeof right === "number") {
            return (left - right) * direction;
          }
          return String(left).localeCompare(String(right), undefined, { numeric: true }) * direction;
        });
      }
    }

    return result;
  }, [rows, columns, sort, query, searchable, searchText]);

  function toggleSort(column: DataTableColumn<T>) {
    if (!column.sortValue) return;
    setSort((current) => {
      if (current?.id !== column.id) return { id: column.id, direction: "asc" };
      return { id: column.id, direction: current.direction === "asc" ? "desc" : "asc" };
    });
  }

  const showToolbar = searchable || toolbarExtra;

  return (
    <div className="flex flex-col">
      {showToolbar ? (
        <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          {searchable ? (
            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="h-10 w-full rounded-sm border border-border-strong bg-surface ps-9 pe-3 text-sm text-ink shadow-1 placeholder:text-muted/80 focus:border-accent focus:ring-2 focus:ring-accent/25 focus:outline-none"
              />
            </div>
          ) : null}
          {toolbarExtra ? <div className="flex flex-wrap items-center gap-2">{toolbarExtra}</div> : null}
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[42rem] border-collapse text-start text-sm">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead>
            <tr className="border-y border-border bg-sunken/60">
              {columns.map((column) => {
                const active = sort?.id === column.id;
                const sortable = Boolean(column.sortValue);
                return (
                  <th
                    key={column.id}
                    scope="col"
                    aria-sort={
                      active ? (sort.direction === "asc" ? "ascending" : "descending") : undefined
                    }
                    className={cn(
                      "h-10 px-4 text-xs font-medium whitespace-nowrap text-muted",
                      column.align === "end" ? "text-end" : "text-start",
                      column.hideOnMobile ? "hidden md:table-cell" : undefined,
                    )}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(column)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-sm transition-colors hover:text-ink",
                          active ? "text-ink" : undefined,
                        )}
                      >
                        {column.header}
                        {active ? (
                          sort.direction === "asc" ? (
                            <ArrowUp className="size-3" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="size-3" aria-hidden="true" />
                          )
                        ) : (
                          <ChevronsUpDown className="size-3 opacity-50" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              Array.from({ length: 5 }).map((_, rowIndex) => (
                <tr key={`skeleton-${rowIndex}`}>
                  {columns.map((column) => (
                    <td
                      key={column.id}
                      className={cn(
                        "px-4 py-3.5",
                        column.hideOnMobile ? "hidden md:table-cell" : undefined,
                      )}
                    >
                      <Skeleton className="h-4 w-full max-w-40" />
                    </td>
                  ))}
                </tr>
              ))
            ) : error ? (
              <tr>
                <td colSpan={columns.length}>{error}</td>
              </tr>
            ) : visibleRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>{empty}</td>
              </tr>
            ) : (
              visibleRows.map((row) => {
                const href = rowHref?.(row);
                const rowContent = columns.map((column) => (
                  <td
                    key={column.id}
                    className={cn(
                      "px-4 py-3 align-middle text-ink",
                      column.align === "end" ? "text-end" : "text-start",
                      column.hideOnMobile ? "hidden md:table-cell" : undefined,
                      column.className,
                    )}
                  >
                    {column.cell(row)}
                  </td>
                ));
                return href ? (
                  <tr
                    key={rowKey(row)}
                    onClick={(event) => {
                      if (event.target instanceof Element && event.target.closest("a,button")) return;
                      router.push(href);
                    }}
                    className="cursor-pointer transition-colors duration-150 hover:bg-sunken/50"
                  >
                    {rowContent}
                  </tr>
                ) : (
                  <tr key={rowKey(row)} className="transition-colors duration-150 hover:bg-sunken/50">
                    {rowContent}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
