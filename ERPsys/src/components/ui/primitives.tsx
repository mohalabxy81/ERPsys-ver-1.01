import type * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

export function Card({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "bg-[var(--surface)] rounded-2xl border border-[var(--border)] shadow-[var(--shadow-card)]",
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "px-6 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3",
        className
      )}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  ...props
}: React.ComponentProps<"h2">) {
  return (
    <h2
      data-slot="card-title"
      className={cn("text-base font-bold text-slate-900 leading-snug", className)}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="card-description"
      className={cn("text-xs text-slate-500 mt-0.5 leading-normal", className)}
      {...props}
    />
  );
}

export function CardContent({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div data-slot="card-content" className={cn("p-6", className)} {...props} />
  );
}

export type BadgeVariant = "neutral" | "accent" | "success" | "warning" | "danger";

const BADGE_STYLES: Record<BadgeVariant, string> = {
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
  accent: "bg-amber-50 text-amber-800 border-amber-200",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-800 border-amber-300",
  danger: "bg-rose-50 text-rose-700 border-rose-200",
};

export function Badge({
  variant = "neutral",
  className,
  ...props
}: React.ComponentProps<"span"> & { variant?: BadgeVariant }) {
  return (
    <span
      data-slot="badge"
      className={cn(
        "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-medium leading-tight whitespace-nowrap",
        BADGE_STYLES[variant],
        className
      )}
      {...props}
    />
  );
}

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const BUTTON_STYLES: Record<ButtonVariant, string> = {
  primary:
    "bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-slate-950 border-transparent shadow-xs",
  secondary:
    "bg-white hover:bg-slate-50 text-slate-800 border-slate-300",
  ghost:
    "bg-transparent hover:bg-slate-100 text-slate-700 border-transparent",
  danger:
    "bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200",
};

export function Button({
  variant = "secondary",
  className,
  type = "button",
  ...props
}: React.ComponentProps<"button"> & { variant?: ButtonVariant }) {
  return (
    <button
      data-slot="button"
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-[var(--radius-control)] border text-xs font-semibold transition-colors duration-[var(--duration-fast)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
        BUTTON_STYLES[variant],
        className
      )}
      {...props}
    />
  );
}

export function KpiStat({
  label,
  value,
  caption,
  captionTone = "neutral",
  icon,
  href,
  className,
}: {
  label: string;
  value: React.ReactNode;
  caption?: React.ReactNode;
  captionTone?: "neutral" | "positive" | "warning" | "danger";
  icon?: React.ReactNode;
  href?: string;
  className?: string;
}) {
  const toneClass =
    captionTone === "positive"
      ? "text-emerald-700"
      : captionTone === "warning"
        ? "text-amber-700"
        : captionTone === "danger"
          ? "text-rose-700"
          : "text-slate-500";

  const content = (
    <div
      data-slot="kpi-stat"
      className={cn(
        "bg-[var(--surface)] rounded-2xl border border-[var(--border)] shadow-[var(--shadow-card)] p-5 h-full flex flex-col justify-between transition-all duration-[var(--duration-fast)]",
        href && "hover:border-amber-300 hover:shadow-[var(--shadow-elevated)]",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
        <span>{label}</span>
        {icon && (
          <span className="size-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            {icon}
          </span>
        )}
      </div>
      <div className="mt-3 text-2xl font-bold text-slate-900 leading-tight tabular-nums">
        {value}
      </div>
      {caption && (
        <div className={cn("mt-1.5 text-xs leading-snug", toneClass)}>
          {caption}
        </div>
      )}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full rounded-2xl">
        {content}
      </Link>
    );
  }
  return content;
}

export function ProgressBar({
  value,
  label,
  tone = "accent",
  className,
}: {
  value: number;
  label?: string;
  tone?: "accent" | "success" | "warning" | "danger";
  className?: string;
}) {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  const fillClass =
    tone === "success"
      ? "bg-emerald-500"
      : tone === "warning"
        ? "bg-amber-500"
        : tone === "danger"
          ? "bg-rose-500"
          : "bg-amber-500";

  return (
    <div
      data-slot="progress-bar"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={cn(
        "w-full h-2 bg-slate-100 rounded-full overflow-hidden",
        className
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-[var(--duration-normal)] ease-out",
          fillClass
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "py-10 px-6 text-center flex flex-col items-center justify-center gap-2",
        className
      )}
    >
      {icon && (
        <div className="size-10 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mb-1">
          {icon}
        </div>
      )}
      <div className="text-sm font-semibold text-slate-800">{title}</div>
      {description && (
        <p className="text-xs text-slate-500 max-w-sm leading-normal">
          {description}
        </p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
