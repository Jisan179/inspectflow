"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { ScanLine } from "lucide-react";
import { Badge, Button, EmptyState, Loading, Modal, Select, TextArea } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useProject } from "@/lib/project-context";
import { Failed, MetricCards, QaFrame, QaTable, useQaAction } from "./shared";

type Scan = { id: string; pages: number; findings: number; tickets: number; createdAt: string };
type Finding = { id: string; code: string; path: string; detail: string; ticketId: string | null; ticketNumber: number | null };
type Scans = { items: Scan[]; selected?: Scan; findings: Finding[] };
const names: Record<string, string> = { BROKEN_LINK: "Broken internal link", MISSING_TITLE: "Missing page title", MISSING_ALT: "Missing image alt attribute", PAGE_UNAVAILABLE: "Page unavailable" };

export default function SiteChecksPage() {
  const { project, role } = useProject();
  const path = "/projects/" + project.id + "/site-checks";
  const [scanId, setScan] = useState("");
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const { pending, run } = useQaAction();
  const { data, error, mutate } = useSWR<Scans>(path + (scanId ? "?scan=" + scanId : ""));
  const selected = data?.selected;
  const findings = data?.findings.filter((f) => !code || f.code === code) ?? [];

  function scan(form: FormData) {
    void run(async () => {
      const result = await api<{ id: string }>(path, { method: "POST", body: {
        paths: String(form.get("paths")).split(/\r?\n/).map((p) => p.trim()).filter(Boolean),
      } });
      setScan(result.id);
      setCode("");
      setOpen(false);
    }, "Site checks completed");
  }

  function createTicket(id: string) {
    void run(async () => {
      await api(path + "/findings/" + id + "/ticket", { method: "POST" });
      await mutate();
    }, "Ticket linked to finding");
  }

  return <QaFrame project={project} role={role} title="Site quality checks" subtitle="Scan staging pages for missing titles, image alt text and broken internal links, then turn findings into tickets."
    actions={selected ? <Button variant="primary" onClick={() => setOpen(true)}>Run checks</Button> : undefined}>
    {error ? <Failed error={error} retry={mutate} /> : !data ? <Loading /> : selected ? <>
      <MetricCards metrics={[["Pages checked", selected.pages], ["Findings", selected.findings], ["Tickets created", selected.tickets]]} />
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="flex flex-wrap items-end justify-between gap-3 px-4 py-3">
          <div><h2 className="font-semibold">Scan findings</h2><p className="mt-1 text-sm text-muted">{formatDateTime(selected.createdAt)}</p></div>
          <div className="flex flex-wrap gap-2">
            <Select label="Scan history" value={selected.id} onChange={(e) => { setScan(e.target.value); setCode(""); }}>
              {data.items.map((s) => <option key={s.id} value={s.id}>{formatDateTime(s.createdAt)} · {s.findings} findings</option>)}
            </Select>
            <Select label="Check type" value={code} onChange={(e) => setCode(e.target.value)}><option value="">All checks</option>
              {Object.entries(names).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</Select>
          </div>
        </div>
        <QaTable columns={["Finding", "Page", "Evidence", "Ticket"]} empty={findings.length ? undefined : "No findings match this view."}>
          {findings.map((f) => <tr key={f.id}><td><Badge tone={f.code === "BROKEN_LINK" || f.code === "PAGE_UNAVAILABLE" ? "danger" : "warn"}>{names[f.code] ?? f.code}</Badge></td>
            <td><code>{f.path}</code></td><td>{f.detail}</td><td>{f.ticketId ?
              <Link className="whitespace-nowrap text-brandstrong hover:underline" href={"/app/tickets/" + f.ticketId}>IF-{f.ticketNumber}</Link> :
              <Button size="sm" disabled={pending} onClick={() => createTicket(f.id)}>Create ticket</Button>}</td></tr>)}
        </QaTable>
      </div>
    </> : <EmptyState icon={<ScanLine className="h-7 w-7" />} title="No scans yet"
      text={project.stagingUrl ? "InspectFlow opens your staging pages and looks for missing titles, images without alt text and broken internal links. Each finding can become a ticket." : "Site checks run against your staging site. Add its address in project settings first."}
      action={project.stagingUrl
        ? <Button variant="primary" onClick={() => setOpen(true)}>Run the first check</Button>
        : role === "LEAD" ? <Link href={"/app/projects/" + project.id + "/settings"} className="inline-flex items-center rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brandstrong">Add the staging URL</Link> : undefined} />}
    <Modal open={open} title="Run site quality checks" onClose={() => !pending && setOpen(false)}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); scan(new FormData(e.currentTarget)); }}>
        <p className="text-sm text-muted">Staging site: {project.stagingUrl ?? "Configure the project staging URL first."}</p>
        <TextArea name="paths" label="Page paths" defaultValue="/" rows={4} required hint="Enter up to five paths, one per line. For example, / or /checkout." />
        <div className="flex justify-end gap-2"><Button type="button" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="submit" variant="primary" loading={pending} disabled={!project.stagingUrl}>Run checks</Button></div>
      </form>
    </Modal>
  </QaFrame>;
}
