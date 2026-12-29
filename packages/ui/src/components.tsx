import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Inbox,
  Loader2,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  OPERATIONAL_STATUS_REGISTRY,
  getOperationalStatus,
  type OperationalStatus,
} from "./status";
import { DESIGN_TOKENS } from "./tokens";

export function StatusIndicator({
  status,
  label,
  source,
  showCategory = false,
}: {
  status: OperationalStatus;
  label?: string;
  source?: string;
  showCategory?: boolean;
}) {
  const meta = getOperationalStatus(status);
  const titleText = source ? `${meta.accessibleText} · Source: ${source}` : meta.accessibleText;
  return (
    <span
      title={titleText}
      aria-label={titleText}
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium leading-tight ${meta.badgeClasses}`}
    >
      <span aria-hidden="true" className="text-[10px] leading-none">
        {meta.symbol}
      </span>
      <span>{label ?? meta.label}</span>
      {showCategory && (
        <span className="text-[10px] opacity-75">({meta.category})</span>
      )}
    </span>
  );
}

/** Backward-compatible semantic badge rendered in the crisp white-theme palette. */
export function StatusBadge({
  variant,
  children,
}: {
  variant: "ready" | "pending" | "warning" | "error" | "info";
  children: React.ReactNode;
}) {
  const styles: Record<string, string> = {
    ready: "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]",
    pending: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
    warning: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
    error: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
    info: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
  };
  const symbols: Record<string, string> = {
    ready: "●",
    pending: "◔",
    warning: "▲",
    error: "✕",
    info: "◉",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${styles[variant]}`}
    >
      <span aria-hidden="true" className="text-[10px]">
        {symbols[variant]}
      </span>
      {children}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  status,
  actions,
}: {
  title: string;
  description?: string;
  status?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 pb-2">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-[#0F172A]">
            {title}
          </h1>
          {status}
        </div>
        {description && (
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[#64748B]">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-sm font-semibold text-[#0F172A]">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-[#64748B]">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Card({
  children,
  className = "",
  ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <section
      aria-label={ariaLabel}
      className={`rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${className}`}
    >
      {children}
    </section>
  );
}

export function MetricCard({
  label,
  value,
  sublabel,
  status,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  status?: OperationalStatus;
}) {
  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-medium text-[#64748B]">{label}</p>
        {status && <StatusIndicator status={status} />}
      </div>
      <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-[#0F172A]">
        {value}
      </p>
      {sublabel && <p className="mt-2 text-[12px] text-[#64748B]">{sublabel}</p>}
    </div>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md";
}) {
  const variants: Record<string, string> = {
    primary: "bg-[#2563EB] text-white hover:bg-[#1D4ED8] border-transparent",
    secondary: "bg-white text-[#0F172A] border-[#CBD5E1] hover:bg-[#F8FAFC]",
    danger: "bg-[#B91C1C] text-white hover:bg-[#991B1B] border-transparent",
    ghost: "bg-transparent text-[#475569] border-transparent hover:bg-[#F1F5F9] hover:text-[#0F172A]",
  };
  const sizes: Record<string, string> = {
    sm: "px-2.5 py-1.5 text-xs",
    md: "px-3.5 py-2 text-sm",
  };
  return (
    <button
      type={props.type ?? "button"}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function ResourceCard({
  name,
  type,
  description,
  status,
  version,
  tags,
  updatedAt,
  primaryAction,
  secondaryAction,
}: {
  name: string;
  type: string;
  description: string;
  status: OperationalStatus;
  version?: string;
  tags?: string[];
  updatedAt?: string;
  primaryAction?: React.ReactNode;
  secondaryAction?: React.ReactNode;
}) {
  return (
    <article className="flex flex-col justify-between rounded-lg border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#CBD5E1]">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
              {type}
              {version ? ` · v${version}` : ""}
            </p>
            <h3 className="mt-0.5 truncate text-sm font-semibold text-[#0F172A]">{name}</h3>
          </div>
          <StatusIndicator status={status} />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#475569]">{description}</p>
        {tags && tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <span
                key={tag}
                className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#475569]"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-3">
        <span className="text-[11px] text-[#64748B]">{updatedAt ?? "Verified locally"}</span>
        <div className="flex items-center gap-1.5">
          {secondaryAction}
          {primaryAction}
        </div>
      </div>
    </article>
  );
}

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  render: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number;
}

export function DataTable<T extends { id: string }>({
  rows,
  columns,
  searchPlaceholder = "Filter records...",
  searchPredicate,
  pageSize = 8,
  emptyTitle = "No records found",
  emptyDescription = "Adjust your filters or run a workflow to generate records.",
  selectable = false,
  onBulkAction,
  bulkActionLabel = "Inspect selected",
}: {
  rows: T[];
  columns: DataTableColumn<T>[];
  searchPlaceholder?: string;
  searchPredicate?: (row: T, query: string) => boolean;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  selectable?: boolean;
  onBulkAction?: (selectedIds: string[]) => void;
  bulkActionLabel?: string;
}) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(new Set());
  const [showColMenu, setShowColMenu] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = !q
      ? rows
      : rows.filter((r) =>
          searchPredicate
            ? searchPredicate(r, q)
            : JSON.stringify(r).toLowerCase().includes(q)
        );
    if (!sortKey) return base;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return base;
    return [...base].sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      if (av === bv) return 0;
      const cmp = av < bv ? -1 : 1;
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [rows, query, searchPredicate, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const visibleColumns = columns.filter((c) => !hiddenCols.has(c.key));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#64748B]" />
          <input
            type="search"
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-md border border-[#CBD5E1] bg-white py-1.5 pl-8 pr-3 text-sm text-[#0F172A] placeholder:text-[#64748B]"
          />
        </div>
        <div className="flex items-center gap-2">
          {selectable && selected.size > 0 && onBulkAction && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onBulkAction(Array.from(selected))}
            >
              {bulkActionLabel} ({selected.size})
            </Button>
          )}
          <div className="relative">
            <Button
              size="sm"
              variant="secondary"
              aria-expanded={showColMenu}
              onClick={() => setShowColMenu((v) => !v)}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Columns
            </Button>
            {showColMenu && (
              <div className="absolute right-0 z-20 mt-1 w-48 rounded-md border border-[#E2E8F0] bg-white p-2 shadow-md">
                {columns.map((col) => (
                  <label
                    key={col.key}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    <input
                      type="checkbox"
                      checked={!hiddenCols.has(col.key)}
                      onChange={() => {
                        const next = new Set(hiddenCols);
                        if (next.has(col.key)) next.delete(col.key);
                        else if (visibleColumns.length > 1) next.add(col.key);
                        setHiddenCols(next);
                      }}
                    />
                    <span>{col.header}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {paged.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
              <tr>
                {selectable && (
                  <th className="w-8 px-3 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Select all rows on page"
                      checked={paged.every((r) => selected.has(r.id))}
                      onChange={(e) => {
                        const next = new Set(selected);
                        for (const r of paged) {
                          if (e.target.checked) next.add(r.id);
                          else next.delete(r.id);
                        }
                        setSelected(next);
                      }}
                    />
                  </th>
                )}
                {visibleColumns.map((col) => (
                  <th key={col.key} className="px-3 py-2.5 font-semibold">
                    {col.sortable && col.sortValue ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (sortKey === col.key) {
                            setSortDir((d) => (d === "asc" ? "desc" : "asc"));
                          } else {
                            setSortKey(col.key);
                            setSortDir("asc");
                          }
                        }}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        {col.header}
                        {sortKey === col.key ? (sortDir === "asc" ? "↑" : "↓") : ""}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[#0F172A]">
              {paged.map((row) => (
                <tr key={row.id} className="hover:bg-[#F8FAFC]">
                  {selectable && (
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label={`Select row ${row.id}`}
                        checked={selected.has(row.id)}
                        onChange={(e) => {
                          const next = new Set(selected);
                          if (e.target.checked) next.add(row.id);
                          else next.delete(row.id);
                          setSelected(next);
                        }}
                      />
                    </td>
                  )}
                  {visibleColumns.map((col) => (
                    <td key={col.key} className="px-3 py-2.5 align-top">
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > pageSize && (
        <div className="flex items-center justify-between text-xs text-[#64748B]">
          <span>
            Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of{" "}
            {filtered.length}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </Button>
            <span className="px-2">
              {safePage} / {totalPages}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function CodeBlock({
  code,
  label,
}: {
  code: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]">
      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-3 py-1.5">
        <span className="text-[11px] font-medium text-[#64748B]">{label ?? "Configuration"}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(code).catch(() => undefined);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-[#475569] hover:bg-[#E2E8F0]/60 hover:text-[#0F172A]"
        >
          {copied ? <Check className="h-3 w-3 text-[#15803D]" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="max-h-72 overflow-auto p-3 font-mono text-xs text-[#0F172A]">{code}</pre>
    </div>
  );
}

export function BarChart({
  title,
  unit,
  items,
}: {
  title: string;
  unit: string;
  items: Array<{ label: string; value: number; color?: string }>;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-[#0F172A]">{title}</h3>
        <span className="text-[11px] text-[#64748B]">Unit: {unit}</span>
      </div>
      <div className="mt-3 space-y-2.5" role="img" aria-label={`${title} bar chart in ${unit}`}>
        {items.map((item, idx) => {
          const pct = Math.max(2, Math.round((item.value / max) * 100));
          const barColor = item.color ?? DESIGN_TOKENS.colors.dataViz[idx % DESIGN_TOKENS.colors.dataViz.length];
          return (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#475569]">{item.label}</span>
                <span className="font-mono font-medium text-[#0F172A]">
                  {item.value.toLocaleString()} {unit}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, backgroundColor: barColor }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center">
      <Inbox className="h-7 w-7 text-[#64748B]" />
      <h3 className="mt-2.5 text-sm font-semibold text-[#0F172A]">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-[#64748B]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ title, message }: { title: string; message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-4 text-[#991B1B]"
    >
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]" />
      <div>
        <p className="text-sm font-semibold text-[#B91C1C]">{title}</p>
        <p className="mt-0.5 text-xs text-[#991B1B]">{message}</p>
      </div>
    </div>
  );
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2.5 rounded-lg border border-[#E2E8F0] bg-white px-4 py-3 text-sm text-[#475569]"
    >
      <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
      <span>{label}</span>
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading content" className="space-y-2.5">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-9 w-full animate-pulse rounded-md bg-[#F1F5F9]" />
      ))}
    </div>
  );
}

export function PendingModuleCard({
  title,
  plannedPhase,
  description,
  contractsReady,
}: {
  title: string;
  plannedPhase: string;
  description: string;
  contractsReady?: string[];
}) {
  return (
    <Card ariaLabel={`${title} planned module`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-[#0F172A]">{title}</h2>
        <StatusIndicator status="not_configured" label={`Planned · ${plannedPhase}`} />
      </div>
      <p className="mt-2 text-sm text-[#475569]">{description}</p>
      {contractsReady && contractsReady.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-[#475569]">
          {contractsReady.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function CommandPalette({
  open,
  onClose,
  items,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  items: Array<{ id: string; label: string; group: string; description?: string }>;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      `${item.label} ${item.group} ${item.description ?? ""}`.toLowerCase().includes(q)
    );
  }, [items, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/35 px-4 pt-20 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-3 py-2.5">
          <Search className="h-4 w-4 text-[#64748B]" />
          <input
            autoFocus
            type="search"
            aria-label="Jump to module or action"
            placeholder="Jump to module, builder, or governance view..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-transparent text-sm text-[#0F172A] outline-none placeholder:text-[#64748B]"
          />
          <button
            type="button"
            aria-label="Close command palette"
            onClick={onClose}
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <ul className="max-h-80 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-xs text-[#64748B]">No matching destinations.</li>
          ) : (
            filtered.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(item.id);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-[#0F172A] hover:bg-[#EFF6FF]"
                >
                  <span>{item.label}</span>
                  <span className="text-[11px] text-[#64748B]">{item.group}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}

/** Local Design-System Component & Status Catalogue for live visual verification. */
export function DesignSystemCatalogue() {
  const swatches = [
    { name: "Primary Surface", hex: DESIGN_TOKENS.colors.surfacePrimary },
    { name: "App Background", hex: DESIGN_TOKENS.colors.appBackground },
    { name: "Secondary Surface", hex: DESIGN_TOKENS.colors.surfaceSecondary },
    { name: "Border", hex: DESIGN_TOKENS.colors.border },
    { name: "Primary Text", hex: DESIGN_TOKENS.colors.textPrimary },
    { name: "Secondary Text", hex: DESIGN_TOKENS.colors.textSecondary },
    { name: "Primary Action", hex: DESIGN_TOKENS.colors.actionPrimary },
    { name: "Success", hex: DESIGN_TOKENS.colors.success },
    { name: "Warning", hex: DESIGN_TOKENS.colors.warning },
    { name: "Error", hex: DESIGN_TOKENS.colors.error },
  ];

  const allStatuses = Object.keys(OPERATIONAL_STATUS_REGISTRY) as OperationalStatus[];

  return (
    <div className="space-y-6">
      <PageHeader
        title="AgenticVaradhi Design System Catalogue"
        description="Centralized white-theme design tokens, WCAG 2.2 AA semantic colors, 21 standardized operational states, and shared enterprise primitives."
        status={<StatusIndicator status="active" label="Design System v1.0" />}
      />

      <Card ariaLabel="Color palette tokens">
        <SectionHeader title="Color Tokens" subtitle="Restrained enterprise light-theme surfaces and accessible semantic accents" />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-5">
          {swatches.map((s) => (
            <div key={s.name} className="rounded-md border border-[#E2E8F0] p-2.5">
              <div
                className="h-10 w-full rounded border border-[#E2E8F0]"
                style={{ backgroundColor: s.hex }}
              />
              <p className="mt-2 text-xs font-semibold text-[#0F172A]">{s.name}</p>
              <p className="font-mono text-[11px] text-[#64748B]">{s.hex}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card ariaLabel="Operational status registry">
        <SectionHeader
          title={`Operational Status Registry (${allStatuses.length} Domain States)`}
          subtitle="Every status pairs a semantic tone, symbol, label, and accessible category — never color alone."
        />
        <div className="mt-4 flex flex-wrap gap-2">
          {allStatuses.map((code) => (
            <StatusIndicator key={code} status={code} showCategory />
          ))}
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card ariaLabel="Buttons and states">
          <SectionHeader title="Action Controls" />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="primary">Primary Action</Button>
            <Button variant="secondary">Secondary Action</Button>
            <Button variant="danger">Revoke / Quarantine</Button>
            <Button variant="ghost">Ghost Action</Button>
          </div>
          <div className="mt-4 space-y-2">
            <LoadingState label="Synchronizing capability registry..." />
            <ErrorBanner title="Verification denied" message="Lease expired or audience mismatch detected by Origin B." />
          </div>
        </Card>

        <Card ariaLabel="Resource card sample">
          <SectionHeader title="Standardized Resource Card" />
          <div className="mt-3">
            <ResourceCard
              name="Trust Verification Service"
              type="Open Agentic Web Origin"
              version="0.3"
              status="connected"
              description="Independent Origin B verifier enforcing ECDSA P-256 capability leases with deny-by-default semantics."
              tags={["ECDSA P-256", "Origin B", "MVP Profile 0.3"]}
              updatedAt="Local session"
              primaryAction={<Button size="sm">Inspect</Button>}
            />
          </div>
        </Card>
      </div>
    </div>
  );
}
