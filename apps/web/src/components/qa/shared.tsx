"use client";

import clsx from "clsx";
import { ReactNode, useState } from "react";
import { Button, ErrorState, PageHeader, Stat, useToast } from "@/components/ui";
import type { Role } from "@/lib/types";

export function QaFrame({ title, subtitle, actions, notice, children }: {
  project?: { id: string; name: string }; role?: Role; title: string; subtitle: string; actions?: ReactNode; notice?: ReactNode; children: ReactNode;
}) {
  return <section className="min-w-0">
    <PageHeader title={title} subtitle={subtitle} actions={actions} />
    {notice && <div className="mb-4">{notice}</div>}
    {children}
  </section>;
}

export function MetricCards({ metrics }: { metrics: [string, ReactNode, string?][] }) {
  return <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
    {metrics.map(([label, value, hint]) => <Stat key={label} label={label} value={value} hint={hint} />)}
  </div>;
}

export function QaTabs({ items, value, onChange }: { items: [string, string][]; value: string; onChange: (v: string) => void }) {
  return <div role="group" aria-label="Views" className="flex overflow-auto border-b border-line px-3">
    {items.map(([id, text]) => <button type="button" key={id} onClick={() => onChange(id)} aria-pressed={id === value}
      className={clsx("whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition-colors", id === value ? "border-ink font-semibold text-ink" : "border-transparent text-muted hover:text-ink")}>{text}</button>)}
  </div>;
}

export function QaTable({ columns, children, empty }: { columns: ReactNode[]; children: ReactNode; empty?: string }) {
  return <div className="overflow-x-auto">
    <table className="w-full text-left text-sm">
      <thead className="bg-surface2 text-xs text-muted"><tr>{columns.map((column, i) => <th scope="col" key={i} className="whitespace-nowrap px-4 py-3 font-semibold">{column}</th>)}</tr></thead>
      <tbody className="divide-y divide-line [&_td]:px-4 [&_td]:py-3">{children}</tbody>
    </table>
    {empty && <p className="px-4 py-8 text-center text-sm text-muted">{empty}</p>}
  </div>;
}
export function Pager({ page, total, onChange }: { page: number; total: number; onChange: (page: number) => void }) {
  return <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-sm text-muted">
    <span className="tabular-nums">{total ? (page - 1) * 20 + 1 : 0}–{Math.min(page * 20, total)} of {total}</span>
    <div className="flex gap-2"><Button size="sm" disabled={page === 1} onClick={() => onChange(page - 1)}>Previous</Button>
      <Button size="sm" disabled={page * 20 >= total} onClick={() => onChange(page + 1)}>Next</Button></div>
  </div>;
}

export function Failed({ error, retry }: { error: Error; retry: () => unknown }) {
  return <ErrorState error={error} retry={() => { void retry(); }} />;
}

export function useQaAction() {
  const [pending, setPending] = useState(false);
  const toast = useToast();
  async function run<T>(call: () => Promise<T>, success?: string) {
    setPending(true);
    try {
      const value = await call();
      if (success) toast(success);
      return value;
    } catch (error) {
      toast(error instanceof Error ? error.message : "The action could not be completed.", "error");
    } finally {
      setPending(false);
    }
  }
  return { pending, run };
}

export function safeStagingLink(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
