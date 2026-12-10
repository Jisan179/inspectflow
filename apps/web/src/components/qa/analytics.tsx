"use client";

import { useState } from "react";
import useSWR from "swr";
import { Button, Card, Loading, Notice, Select } from "@/components/ui";
import { useProject } from "@/lib/project-context";
import { SEVERITY_LABEL } from "@/lib/types";
import { Failed, MetricCards, QaFrame, QaTable } from "./shared";

type Counts = { reported: number; resolved: number; verified: number; reopened: number };
type Analytics = {
  summary: Counts & { medianHours: number | null };
  series: (Counts & { date: string })[];
  builds: (Counts & { name: string })[];
  choices: { id: string; name: string }[];
};

function exportCsv(series: Analytics["series"]) {
  const content = ["Date,Reported,Resolved,Verified,Reopened", ...series.map((day) =>
    [day.date, day.reported, day.resolved, day.verified, day.reopened].join(","))].join("\r\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "inspectflow-qa-analytics.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AnalyticsPage() {
  const { project, role } = useProject();
  const [days, setDays] = useState("30");
  const [build, setBuild] = useState("");
  const [severity, setSeverity] = useState("");
  const { data, error, mutate } = useSWR<Analytics>("/projects/" + project.id + "/qa-analytics?" + new URLSearchParams({ days, build, severity }), { keepPreviousData: true });
  const max = Math.max(1, ...(data?.series.flatMap((d) => [d.reported, d.verified]) ?? []));
  return <QaFrame project={project} role={role} title="QA analytics" subtitle="See how quickly issues move from reported to verified, build by build."
    actions={<Button variant="primary" disabled={!data || !!error} onClick={() => data && exportCsv(data.series)}>Export CSV</Button>}>
    {error ? <Failed error={error} retry={mutate} /> : !data ? <Loading /> : <>
      <Card className="mb-4"><div className="grid gap-3 sm:grid-cols-3">
        <Select label="Date range" value={days} onChange={(e) => setDays(e.target.value)}>
          <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option>
        </Select>
        <Select label="Build" value={build} onChange={(e) => setBuild(e.target.value)}><option value="">All builds</option>
          {data.choices.map((choice) => <option key={choice.id} value={choice.id}>{choice.name}</option>)}
        </Select>
        <Select label="Severity" value={severity} onChange={(e) => setSeverity(e.target.value)}><option value="">All severities</option>
          {(["LOW", "MEDIUM", "HIGH", "BLOCKER"] as const).map((s) => <option key={s} value={s}>{SEVERITY_LABEL[s]}</option>)}
        </Select>
      </div></Card>
      {data.summary.reported === 0 && data.summary.verified === 0 && <div className="mb-4"><Notice tone="info" title="No ticket activity in this view">Widen the date range, clear the build or severity filter, or report a ticket from the staging site to see the chart fill in.</Notice></div>}
      <MetricCards metrics={[["Reported", data.summary.reported], ["Verified", data.summary.verified],
        ["Median resolution", data.summary.medianHours === null ? "—" : data.summary.medianHours + " h", "Time from report to resolution"], ["Reopened", data.summary.reopened]]} />
      <Card className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Reported vs. verified</h2>
          <div className="flex gap-4 text-xs text-muted"><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-brand" aria-hidden="true" />Reported</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-ok" aria-hidden="true" />Verified</span></div>
        </div>
        <div className="mt-4 flex gap-2">
          <div className="flex h-44 flex-col justify-between text-right text-xs tabular-nums text-muted" aria-hidden="true"><span>{max}</span><span>0</span></div>
          <div role="img" aria-label={"Daily ticket activity. " + data.summary.reported + " reported and " + data.summary.verified + " verified in this period."}
            className="flex h-44 min-w-0 flex-1 items-end gap-0.5 rounded-lg border-b border-line bg-bg px-2 sm:gap-1">
            {data.series.map((d) => <div key={d.date} title={d.date + " · " + d.reported + " reported, " + d.verified + " verified"} className="flex h-full min-w-0 flex-1 items-end justify-center gap-px">
              <div className="w-full max-w-4 rounded-t bg-brand transition-[height] duration-300" style={{ height: d.reported / max * 100 + "%" }} />
              <div className="w-full max-w-4 rounded-t bg-ok transition-[height] duration-300" style={{ height: d.verified / max * 100 + "%" }} />
            </div>)}
          </div>
        </div>
        <div className="mt-1 flex justify-between text-xs text-muted"><span>{data.series[0]?.date}</span><span>{data.series.at(-1)?.date}</span></div>
      </Card>
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <h2 className="px-4 py-3 font-semibold">Build breakdown</h2>
        <QaTable columns={["Build", "Reported", "Resolved", "Verified", "Reopened"]} empty={data.builds.length ? undefined : "No ticket activity for these filters."}>
          {data.builds.map((b, i) => <tr key={i}><td className="font-medium">{b.name}</td><td>{b.reported}</td><td>{b.resolved}</td><td>{b.verified}</td><td>{b.reopened}</td></tr>)}
        </QaTable>
      </div>
    </>}
  </QaFrame>;
}
