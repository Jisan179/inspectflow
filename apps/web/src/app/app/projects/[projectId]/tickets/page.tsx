"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import useSWR from "swr";
import clsx from "clsx";
import { ArrowDown, ArrowRight, ArrowUp, Eye, ImageOff, MessageSquare, Plus, Search, SlidersHorizontal, Ticket as TicketIcon, X } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorState, Field, Loading, Modal, PageHeader, Select, SeverityBadge, StatusBadge, TextArea, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDay } from "@/lib/format";
import { isEngineer, useProject } from "@/lib/project-context";
import { PRIORITY_LABEL, SEVERITY_LABEL, STATUS_LABEL, type Build, type Paged, type TicketListItem } from "@/lib/types";
import { useQaAction } from "@/components/qa/shared";

export default function TicketsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Tickets />
    </Suspense>
  );
}

function Tickets() {
  const { project, role } = useProject();
  const router = useRouter();
  const params = useSearchParams();
  const engineer = isEngineer(role);

  // Filters live in the URL so a filtered view can be shared or bookmarked.
  const q = params.get("q") ?? "";
  const status = params.get("status") ?? "";
  const severity = params.get("severity") ?? "";
  const assignee = params.get("assigneeId") ?? "";
  const buildId = params.get("buildId") ?? "";
  const priority = params.get("priority") ?? "";
  const duplicates = params.get("duplicates") === "true";
  const sort = params.get("sort") ?? "createdAt";
  const order = params.get("order") ?? "desc";
  const page = Number(params.get("page") ?? "1");

  const [search, setSearch] = useState(q);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [previewId, setPreviewId] = useState("");
  const [action, setAction] = useState<"assign" | "priority" | "duplicate" | null>(null);
  const { pending, run } = useQaAction();
  useEffect(() => setSearch(q), [q]);

  const setParam = (changes: Record<string, string>) => {
    setSelected([]);
    const next = new URLSearchParams(params.toString());
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!("page" in changes)) next.delete("page");
    router.replace(`?${next.toString()}`);
  };

  // Typing in the search box updates the URL shortly after the last keystroke.
  useEffect(() => {
    const next = search.trim();
    if (next === q) return;
    const timer = setTimeout(() => setParam({ q: next }), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const query = new URLSearchParams({ sort, order, page: String(page), limit: "15" });
  if (q) query.set("q", q);
  if (status) query.set("status", status);
  if (severity) query.set("severity", severity);
  if (assignee) query.set("assigneeId", assignee);
  if (buildId) query.set("buildId", buildId);
  if (priority) query.set("priority", priority);
  if (duplicates) query.set("duplicates", "true");

  const { data, error, isLoading, mutate } = useSWR<Paged<TicketListItem>>(`/projects/${project.id}/tickets?${query}`);
  const members = useSWR<any[]>(engineer ? `/projects/${project.id}/members` : null);
  const builds = useSWR<Build[]>(`/projects/${project.id}/builds`);

  const toggleSort = (field: string) =>
    setParam(sort === field ? { order: order === "asc" ? "desc" : "asc" } : { sort: field, order: "desc" });
  const SortIcon = ({ field }: { field: string }) =>
    sort === field ? (order === "asc" ? <ArrowUp className="h-3 w-3" aria-label="ascending" /> : <ArrowDown className="h-3 w-3" aria-label="descending" />) : null;

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const filtered = !!(q || status || severity || assignee || buildId || priority || duplicates);
  const selectedIds = selected.filter((id) => data?.items.some((ticket) => ticket.id === id));
  const allSelected = !!data?.items.length && selectedIds.length === data.items.length;
  const preview = data?.items.find((ticket) => ticket.id === previewId) ?? data?.items[0];
  const view = duplicates ? "duplicates" : status === "RESOLVED" ? "retest" : assignee === "unassigned" ? "assign" : status || assignee ? "" : "all";
  const views = [
    { id: "all", label: "All tickets", filters: { status: "", assigneeId: "", duplicates: "" } },
    ...(engineer ? [{ id: "assign", label: "Unassigned", filters: { status: "OPEN", assigneeId: "unassigned", duplicates: "" } }] : []),
    { id: "retest", label: "Needs retest", filters: { status: "RESOLVED", assigneeId: "", duplicates: "" } },
    ...(engineer ? [{ id: "duplicates", label: "Duplicates", filters: { status: "", assigneeId: "", duplicates: "true" } }] : []),
  ];

  const assigneeName = assignee === "me" ? "Assigned to me" : assignee === "unassigned" ? "Unassigned" : members.data?.find((m) => m.user.id === assignee)?.user.name ?? "Selected member";
  const chips = ([
    q && { key: "q", text: "Search: " + q },
    status && { key: "status", text: "Status: " + (STATUS_LABEL[status as keyof typeof STATUS_LABEL] ?? status) },
    severity && { key: "severity", text: "Severity: " + (SEVERITY_LABEL[severity as keyof typeof SEVERITY_LABEL] ?? severity) },
    assignee && { key: "assigneeId", text: "Assignee: " + assigneeName },
    buildId && { key: "buildId", text: "Build: " + (builds.data?.find((b) => b.id === buildId)?.name ?? "Selected build") },
    priority && { key: "priority", text: "Priority: " + (PRIORITY_LABEL[priority as keyof typeof PRIORITY_LABEL] ?? priority) },
    duplicates && { key: "duplicates", text: "Duplicates only" },
  ].filter(Boolean)) as { key: string; text: string }[];
  const hiddenFilterCount = [status, severity, assignee, buildId, priority].filter(Boolean).length;
  const SORTS: [string, string][] = [
    ["createdAt:desc", "Newest first"], ["createdAt:asc", "Oldest first"], ["severity:desc", "Severity, high to low"], ["severity:asc", "Severity, low to high"],
    ["status:asc", "Status, A to Z"], ["status:desc", "Status, Z to A"], ["number:desc", "Ticket number, high to low"], ["number:asc", "Ticket number, low to high"],
  ];
  const sortValue = sort + ":" + order;
  const ariaSort = (field: string) => (sort === field ? (order === "asc" ? "ascending" : "descending") : "none") as "ascending" | "descending" | "none";
  const priorityBadge = (t: TicketListItem) => <Badge tone={t.priority === "URGENT" ? "danger" : t.priority === "HIGH" ? "warn" : "neutral"}>{PRIORITY_LABEL[t.priority] ?? "Normal"}</Badge>;
  const previewButton = (t: TicketListItem) => <Button size="sm" variant="ghost" type="button" aria-pressed={preview?.id === t.id}
    aria-label={"Preview evidence for IF-" + t.number} onClick={() => {
      setPreviewId(t.id);
      if (matchMedia("(max-width: 1279px)").matches) document.getElementById("ticket-evidence-preview")?.scrollIntoView({ block: "start" });
    }}><Eye size={16} aria-hidden /></Button>;
  const toggleOne = (id: string, on: boolean) => setSelected(on ? [...selectedIds, id] : selectedIds.filter((entry) => entry !== id));

  function saveBatch(form: FormData) {
    const value = String(form.get("value") ?? "");
    void run(async () => {
      if (!selectedIds.length) return;
      if (action === "duplicate") {
        const number = Number(/^(?:IF-)?(\d+)$/i.exec(value.trim())?.[1]);
        if (!Number.isInteger(number) || number < 1) throw new Error("Enter a ticket number such as IF-12");
        const matches = await api<Paged<TicketListItem>>("/projects/" + project.id + "/tickets?q=IF-" + number + "&limit=20");
        const original = matches.items.find((ticket) => ticket.number === number);
        if (!original) throw new Error("Original ticket was not found in this project");
        if (selectedIds.includes(original.id)) throw new Error("Choose a different original ticket");
        await api("/tickets/" + selectedIds[0] + "/duplicate", { method: "POST", body: { duplicateOfId: original.id } });
      } else {
        await api("/projects/" + project.id + "/triage", { method: "PATCH", body: {
          ids: selectedIds, ...(action === "assign" ? { assigneeId: value || null } : { priority: value }),
        } });
      }
      setAction(null);
      setSelected([]);
      await mutate();
    }, "Tickets updated");
  }

  return (
    <>
      <PageHeader title="Tickets" subtitle={role === "TESTER_CLIENT" ? "Follow your reports and retest available fixes." : "Review issues, assign owners and inspect screenshot evidence."}
        actions={<Button variant="primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" aria-hidden="true" /> New ticket</Button>} />

      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
      <section className="min-w-0 overflow-hidden rounded-xl border border-line bg-surface">
        <div role="group" className="flex gap-2 overflow-x-auto border-b border-line px-3" aria-label="Ticket views">
          {views.map((entry) => <button key={entry.id} type="button" aria-pressed={view === entry.id} onClick={() => setParam(entry.filters)}
            className="shrink-0 border-b-2 border-transparent px-2 py-3 text-sm font-semibold text-muted aria-pressed:border-brand aria-pressed:text-brand">{entry.label}</button>)}
        </div>
        <div className="space-y-3 border-b border-line p-4">
          <form role="search" onSubmit={(e) => { e.preventDefault(); setParam({ q: search.trim() }); }} className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 basis-56">
              <label htmlFor="ticket-search" className="sr-only">Search tickets</label>
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" aria-hidden="true" />
              <input id="ticket-search" name="q" type="search" autoComplete="off" spellCheck={false} value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, description or IF-12…" className="w-full rounded-lg border border-line bg-surface py-2 pl-9 pr-3 text-sm" />
            </div>
            <Button type="button" aria-expanded={filtersOpen} aria-controls="ticket-filters" onClick={() => setFiltersOpen((open) => !open)}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Filters
              {hiddenFilterCount > 0 && <span className="rounded-full bg-brandsoft px-2 text-xs font-semibold text-brand">{hiddenFilterCount}</span>}
            </Button>
            <label htmlFor="ticket-sort" className="sr-only">Sort tickets</label>
            <select id="ticket-sort" value={sortValue} onChange={(e) => { const [field, dir] = e.target.value.split(":"); setParam({ sort: field, order: dir }); }}
              className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-brand">
              {!SORTS.some(([value]) => value === sortValue) && <option value={sortValue}>Custom order</option>}
              {SORTS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </form>
          {filtersOpen && <div id="ticket-filters" className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            <Select label="Status" value={status} onChange={(e) => setParam({ status: e.target.value })}>
              <option value="">All</option>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Select label="Severity" value={severity} onChange={(e) => setParam({ severity: e.target.value })}>
              <option value="">All</option>
              {Object.entries(SEVERITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            {engineer && (
              <Select label="Assignee" value={assignee} onChange={(e) => setParam({ assigneeId: e.target.value })}>
                <option value="">Anyone</option>
                <option value="me">Assigned to me</option>
                <option value="unassigned">Unassigned</option>
                {members.data?.filter((m) => m.role !== "TESTER_CLIENT").map((m) => <option key={m.user.id} value={m.user.id}>{m.user.name}</option>)}
              </Select>
            )}
            <Select label="Build" value={buildId} onChange={(e) => setParam({ buildId: e.target.value })}>
              <option value="">All builds</option>
              {builds.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
            {engineer && <Select label="Priority" value={priority} onChange={(e) => setParam({ priority: e.target.value })}>
              <option value="">All priorities</option>
              {Object.entries(PRIORITY_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>}
          </div>}
          {chips.length > 0 && <ul aria-label="Active filters" className="flex flex-wrap items-center gap-2">
            {chips.map((chip) => <li key={chip.key}>
              <button type="button" onClick={() => setParam({ [chip.key]: "" })} aria-label={"Remove filter " + chip.text}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-brandsoft px-3 py-1 text-xs font-medium text-brand hover:bg-surface2">
                <span className="truncate">{chip.text}</span><X className="h-3 w-3 shrink-0" aria-hidden="true" />
              </button>
            </li>)}
            <li><button type="button" onClick={() => { setSelected([]); setSearch(""); router.replace("?"); }} className="rounded-md px-2 py-1 text-xs font-semibold text-muted underline hover:text-ink">Clear all</button></li>
          </ul>}
        </div>

      {isLoading && <Loading />}
      {error && <ErrorState error={error} retry={() => mutate()} />}
      {data && data.items.length === 0 && (
        <EmptyState icon={<TicketIcon className="h-7 w-7" />} title={filtered ? "No tickets match these filters" : "No tickets yet"}
          text={filtered ? "Remove a filter or search for something else to see more tickets." : "Reports sent from the Report issue button on your staging site land here. You can also add one by hand."}
          action={filtered ? <Button onClick={() => { setSelected([]); setSearch(""); router.replace("?"); }}>Clear all filters</Button>
            : <Button variant="primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" aria-hidden="true" /> New ticket</Button>} />
      )}

      {data && data.items.length > 0 && (
        <div>
          {engineer && selectedIds.length > 0 && <div className="flex flex-wrap items-center gap-2 bg-brandsoft px-4 py-2 text-sm">
            <strong>{selectedIds.length} selected</strong>
            <Button size="sm" onClick={() => setAction("assign")}>Assign</Button>
            <Button size="sm" onClick={() => setAction("priority")}>Set priority</Button>
            <Button size="sm" onClick={() => setAction("duplicate")} disabled={selectedIds.length !== 1}>Link duplicate</Button>
          </div>}
          {/* Phones and small tablets: one card per ticket so title, status and priority stay visible. */}
          {engineer && <label className="flex items-center gap-2 border-b border-line px-4 py-2 text-xs text-muted lg:hidden">
            <input type="checkbox" className="h-4 w-4" checked={allSelected} onChange={() => setSelected(allSelected ? [] : data.items.map((t) => t.id))} /> Select all tickets on this page
          </label>}
          <ul className="divide-y divide-line lg:hidden" aria-label="Tickets">
            {data.items.map((t) => (
              <li key={t.id} className={clsx("p-4", preview?.id === t.id && "bg-brandsoft/60")}>
                <div className="flex items-start gap-3">
                  {engineer && <input type="checkbox" className="mt-1 h-4 w-4" aria-label={"Select IF-" + t.number} checked={selectedIds.includes(t.id)} onChange={(e) => toggleOne(t.id, e.target.checked)} />}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted">IF-{t.number}{t.build ? " · " + t.build.name : ""}</p>
                    <Link href={`/app/tickets/${t.id}`} className="mt-0.5 block break-words font-medium hover:text-brand">{t.title}</Link>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <StatusBadge value={t.status} />{engineer && priorityBadge(t)}<SeverityBadge value={t.severity} />
                      <span className="text-xs tabular-nums text-muted">{formatDay(t.createdAt)}</span>
                      {t.duplicateOfId && <span className="text-xs text-muted">Duplicate</span>}
                      {t._count.comments > 0 && <span className="inline-flex items-center gap-1 text-xs text-muted"><MessageSquare className="h-3 w-3" aria-hidden="true" />{t._count.comments}<span className="sr-only"> comments</span></span>}
                    </div>
                  </div>
                  {previewButton(t)}
                </div>
              </li>
            ))}
          </ul>
          <div className="relative hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-line bg-surface2 text-xs uppercase tracking-wide text-muted">
              <tr>
                {engineer && <th className="px-3 py-3"><input type="checkbox" aria-label="Select visible tickets" checked={allSelected}
                  onChange={() => setSelected(allSelected ? [] : data.items.map((t) => t.id))} /></th>}
                <th className="px-4 py-3" aria-sort={ariaSort("number")}><button type="button" onClick={() => toggleSort("number")} className="inline-flex items-center gap-1 font-semibold">Ticket <SortIcon field="number" /></button></th>
                <th className="px-4 py-3" aria-sort={ariaSort("status")}><button type="button" onClick={() => toggleSort("status")} className="inline-flex items-center gap-1 font-semibold">Status <SortIcon field="status" /></button></th>
                {engineer && <th className="px-4 py-3">Priority</th>}
                <th className="px-4 py-3" aria-sort={ariaSort("severity")}><button type="button" onClick={() => toggleSort("severity")} className="inline-flex items-center gap-1 font-semibold">Severity <SortIcon field="severity" /></button></th>
                <th className="px-3 py-3" aria-sort={ariaSort("createdAt")}><button type="button" onClick={() => toggleSort("createdAt")} className="inline-flex items-center gap-1 font-semibold">Created <SortIcon field="createdAt" /></button></th>
                <th className="px-2 py-3"><span className="sr-only">Evidence preview</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.items.map((t) => (
                <tr key={t.id} className={preview?.id === t.id ? "bg-brandsoft/60" : "hover:bg-surface2/60"}>
                  {engineer && <td className="px-3 py-3"><input type="checkbox" aria-label={"Select IF-" + t.number} checked={selectedIds.includes(t.id)}
                    onChange={(e) => toggleOne(t.id, e.target.checked)} /></td>}
                  <td className="px-4 py-3">
                    <Link href={`/app/tickets/${t.id}`} className="font-medium hover:text-brand">
                      <span className="text-muted">IF-{t.number}</span> {t.title}
                    </Link>
                    <div className="mt-0.5 flex items-center gap-3 text-xs text-muted">
                      {t.build && <span>{t.build.name}</span>}
                      {t.duplicateOfId && <span>Duplicate</span>}
                      {t._count.comments > 0 && <span className="inline-flex items-center gap-1"><MessageSquare className="h-3 w-3" aria-hidden="true" />{t._count.comments}<span className="sr-only"> comments</span></span>}
                    </div>
                  </td>
                  <td className="px-4 py-3"><StatusBadge value={t.status} /></td>
                  {engineer && <td className="px-4 py-3">{priorityBadge(t)}</td>}
                  <td className="px-4 py-3"><SeverityBadge value={t.severity} /></td>
                  <td className="px-4 py-3 tabular-nums text-muted">{formatDay(t.createdAt)}</td>
                  <td className="px-2 py-3">{previewButton(t)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}
      {data && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-sm">
        <span className="text-muted tabular-nums">{data.total} {data.total === 1 ? "ticket" : "tickets"}, page {data.page} of {pages}</span>
        {pages > 1 && <div className="flex gap-2">
          <Button size="sm" disabled={page <= 1} onClick={() => setParam({ page: String(page - 1) })}>Previous</Button>
          <Button size="sm" disabled={page >= pages} onClick={() => setParam({ page: String(page + 1) })}>Next</Button>
        </div>}
      </div>}
      </section>
      {preview && <TicketPreview ticket={preview} engineer={engineer} />}
      </div>

      {engineer && <Modal open={action !== null} title={action === "assign" ? "Assign tickets" : action === "priority" ? "Set ticket priority" : "Link duplicate"} onClose={() => !pending && setAction(null)}>
        <form key={action} className="space-y-3" onSubmit={(e) => { e.preventDefault(); saveBatch(new FormData(e.currentTarget)); }}>
          {action === "assign" ? <Select label="Assignee" name="value"><option value="">Unassigned</option>
            {members.data?.filter((m) => m.role !== "TESTER_CLIENT").map((m) => <option key={m.user.id} value={m.user.id}>{m.user.name}</option>)}
          </Select> : action === "priority" ? <Select label="Priority" name="value" defaultValue="NORMAL">
            {Object.entries(PRIORITY_LABEL).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </Select> : <Field label="Original ticket number" name="value" placeholder="IF-12" required />}
          <div className="flex justify-end gap-2"><Button type="button" disabled={pending} onClick={() => setAction(null)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={pending} disabled={!selectedIds.length}>Save</Button></div>
        </form>
      </Modal>}

      <NewTicketModal open={creating} onClose={() => setCreating(false)} projectId={project.id} builds={builds.data ?? []} onCreated={() => mutate()} />
    </>
  );
}

function TicketPreview({ ticket, engineer }: { ticket: TicketListItem; engineer: boolean }) {
  const [zoom, setZoom] = useState(false);
  const { data, error, mutate } = useSWR<{ artifacts: { url: string }[]; events: { type: string }[] }>("/tickets/" + ticket.id);
  const shot = data?.artifacts[0]?.url;
  const failures = data?.events.filter((event) => event.type === "NETWORK").length ?? 0;
  const issueCount = (data?.events.length ?? 0) - failures;
  return <aside id="ticket-evidence-preview" className="min-w-0 scroll-mt-20 xl:sticky xl:top-20" aria-label="Evidence preview">
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <h2 className="font-semibold">Evidence preview</h2><Badge tone="brand">IF-{ticket.number}</Badge>
      </div>
      <h3 className="mt-3 break-words text-lg font-semibold">{ticket.title}</h3>
      {error ? <ErrorState error={error} retry={() => void mutate()} /> : !data ? <div className="skeleton mt-3 aspect-video w-full rounded-lg" role="status"><span className="sr-only">Loading ticket evidence…</span></div> : shot ? <>
        <button type="button" onClick={() => setZoom(true)} aria-label={"Enlarge screenshot for IF-" + ticket.number} className="group relative mt-3 block w-full cursor-zoom-in overflow-hidden rounded-lg border border-line bg-surface2">
          <img key={ticket.id} src={shot} alt={"Annotated screenshot for IF-" + ticket.number} className="anim-fade aspect-video w-full object-contain" />
          <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-2 py-1 text-xs font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">Enlarge</span>
        </button>
        <Modal open={zoom} title={"Screenshot for IF-" + ticket.number} onClose={() => setZoom(false)} wide>
          <img src={shot} alt={"Enlarged screenshot for IF-" + ticket.number} className="w-full rounded-lg border border-line" />
        </Modal></> :
        <p className="mt-3 flex items-center gap-2 rounded-md bg-surface2 p-3 text-sm text-muted"><ImageOff size={16} aria-hidden /> No screenshot attached. This ticket was created by hand.</p>}
      {engineer && data && <div className="mt-3 flex flex-wrap gap-2"><Badge tone={issueCount ? "warn" : "neutral"}>{issueCount} console {issueCount === 1 ? "event" : "events"}</Badge><Badge tone={failures ? "warn" : "neutral"}>{failures} failed {failures === 1 ? "request" : "requests"}</Badge></div>}
      <dl className="my-3 divide-y divide-line text-sm">
        <div className="flex justify-between gap-2 py-2"><dt className="text-muted">Status</dt><dd><StatusBadge value={ticket.status} /></dd></div>
        <div className="flex justify-between gap-2 py-2"><dt className="text-muted">Reporter</dt><dd className="break-words text-right">{ticket.reporter.name}</dd></div>
        <div className="flex justify-between gap-2 py-2"><dt className="text-muted">Assignee</dt><dd className="break-words text-right">{ticket.assignee?.name ?? "Unassigned"}</dd></div>
        <div className="flex justify-between gap-2 py-2"><dt className="text-muted">Build</dt><dd className="break-words text-right">{ticket.build?.name ?? "No build linked"}</dd></div>
      </dl>
      <Link href={"/app/tickets/" + ticket.id} className="inline-flex items-center gap-2 rounded-lg bg-brand px-3.5 py-2 text-sm font-semibold text-white hover:bg-brandstrong">Open ticket <ArrowRight size={16} aria-hidden /></Link>
    </Card>
  </aside>;
}

function NewTicketModal({ open, onClose, projectId, builds, onCreated }: { open: boolean; onClose: () => void; projectId: string; builds: Build[]; onCreated: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const [form, setForm] = useState({ title: "", description: "", severity: "MEDIUM", buildId: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const t = await api<{ id: string; number: number }>(`/projects/${projectId}/tickets`, {
        method: "POST",
        body: { title: form.title, description: form.description, severity: form.severity, buildId: form.buildId || undefined },
      });
      toast(`Ticket IF-${t.number} created`);
      setForm({ title: "", description: "", severity: "MEDIUM", buildId: "" });
      onCreated();
      onClose();
      router.push(`/app/tickets/${t.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="New ticket" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-xs text-muted">For an issue with screenshot and technical details, use the Report issue button on the staging site instead.</p>
        <Field label="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={3} maxLength={200} />
        <TextArea label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required maxLength={5000} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Severity" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
            {Object.entries(SEVERITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Select label="Build" value={form.buildId} onChange={(e) => setForm({ ...form, buildId: e.target.value })}>
            <option value="">Latest open build</option>
            {builds.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </div>
        {error && <p className="rounded-lg bg-dangersoft px-3 py-2 text-sm text-danger" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>Create ticket</Button>
        </div>
      </form>
    </Modal>
  );
}
