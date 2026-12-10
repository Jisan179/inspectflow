"use client";

import clsx from "clsx";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useId, useState } from "react";
import useSWR from "swr";
import { ArrowLeft, Bug, Check, ChevronDown, Copy, Trash2, ExternalLink, GitBranch, GitPullRequest, ImageOff, Maximize2, Send } from "lucide-react";
import { Badge, Button, Card, ErrorState, Field, Loading, Modal, Select, SeverityBadge, StatusBadge, TextArea, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { describeActivity, formatDateTime, timeAgo } from "@/lib/format";
import { PRIORITY_LABEL, SEVERITY_LABEL, STATUS_LABEL, type Role, type Severity, type TicketPriority, type TicketStatus } from "@/lib/types";
import { safeStagingLink } from "@/components/qa/shared";

interface Detail {
  id: string; projectId: string; number: number; title: string; description: string;
  severity: Severity; status: TicketStatus; pageUrl: string | null; viewport: string | null; userAgent: string | null;
  priority?: TicketPriority;
  branch: string | null; prNumber: number | null; createdAt: string; resolvedAt: string | null;
  reporter: { id: string; name: string }; assignee: { id: string; name: string } | null;
  build: { id: string; name: string; branch: string; commitSha: string; status: string } | null;
  duplicateOf: { id: string; number: number; title: string } | null;
  comments: { id: string; body: string; createdAt: string; author: { id: string; name: string } }[];
  annotations: { id: string; type: "ARROW" | "BOX" | "BLUR" }[];
  artifacts: { id: string; url: string }[];
  activities: { id: string; action: string; metadata: any; createdAt: string; actor: { name: string } | null }[];
  events: { id: string; type: "CONSOLE" | "NETWORK" | "ERROR"; method: string | null; url: string | null; statusCode: number | null; durationMs: number | null; message: string | null; stack: string | null; timestamp: string }[];
  myRole: Role; allowedTransitions: TicketStatus[];
}

const ACTION_LABEL: Record<TicketStatus, string> = {
  IN_PROGRESS: "Start work", RESOLVED: "Mark resolved", VERIFIED: "Verify fix", OPEN: "Reopen",
};

export default function TicketPage() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const { data: t, error, isLoading, mutate } = useSWR<Detail>(`/tickets/${ticketId}`);
  const toast = useToast();
  const [section, setSection] = useState("discussion");
  const panelId = useId();
  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error.status === 404 ? new Error("Ticket not found, or you do not have access to it.") : error} retry={() => void mutate()} />;
  if (!t) return null;

  const engineer = t.myRole !== "TESTER_CLIENT";
  const pageUrl = safeStagingLink(t.pageUrl);
  const tabs = [{ key: "discussion", label: "Discussion (" + t.comments.length + ")" },
    ...(engineer ? [{ key: "evidence", label: "Technical Evidence (" + t.events.length + ")" }] : []),
    { key: "activity", label: "Activity" }];
  const active = tabs.some((tab) => tab.key === section) ? section : "discussion";
  return (
    <>
      <Link href={`/app/projects/${t.projectId}/tickets`} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to tickets</Link>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
        <p className="mb-1 font-mono text-xs font-semibold text-muted">IF-{t.number}</p>
        <h1 className="break-words text-3xl font-bold tracking-tight sm:text-4xl">{t.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2"><StatusBadge value={t.status} /><SeverityBadge value={t.severity} />
          {t.duplicateOf && <Link href={`/app/tickets/${t.duplicateOf.id}`}><Badge tone="warn">Duplicate of IF-{t.duplicateOf.number}</Badge></Link>}
          <span className="text-sm text-muted">Reported by {t.reporter.name}, {formatDateTime(t.createdAt)}</span></div>
        <StatusStepper status={t.status} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={async () => {
            try { await navigator.clipboard.writeText(location.href); toast("Ticket link copied"); }
            catch { toast("Copy the ticket link from your browser address bar.", "error"); }
          }}><Copy size={15} aria-hidden /> Copy ticket link</Button>
          {pageUrl && <a href={pageUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white">Open staging <ExternalLink size={15} aria-hidden /></a>}
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,310px)]">
        <div className="min-w-0 space-y-4">
          {/* On narrow screens the status actions come first; from xl up they live in the sidebar. */}
          <div className="xl:hidden"><StatusPanel t={t} reload={() => mutate()} /></div>
          <Screenshot t={t} />
          <Description t={t} pageUrl={pageUrl} />
          <div className="overflow-hidden rounded-xl border border-line bg-surface">
            <div role="tablist" aria-label="Ticket sections" className="flex overflow-x-auto border-b border-line px-3">
              {tabs.map((tab, index) => <button key={tab.key} type="button" role="tab" id={panelId + "-" + tab.key}
                aria-controls={panelId + "-panel-" + tab.key} aria-selected={active === tab.key} tabIndex={active === tab.key ? 0 : -1}
                className="shrink-0 border-b-2 border-transparent px-3 py-3 text-sm font-semibold text-muted aria-selected:border-brand aria-selected:text-brand"
                onClick={() => setSection(tab.key)} onKeyDown={(event) => {
                  const next = event.key === "ArrowRight" ? (index + 1) % tabs.length : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
                  if (next >= 0) { event.preventDefault(); setSection(tabs[next].key); document.getElementById(panelId + "-" + tabs[next].key)?.focus(); }
                }}>{tab.label}</button>)}
            </div>
            {tabs.map((tab) => <div key={tab.key} role="tabpanel" id={panelId + "-panel-" + tab.key} aria-labelledby={panelId + "-" + tab.key} hidden={active !== tab.key}>
              {tab.key === "discussion" ? <Comments t={t} reload={() => mutate()} /> : tab.key === "evidence" ? <Evidence t={t} /> : <Activity t={t} />}
            </div>)}
          </div>
        </div>
        <aside className="min-w-0 space-y-4">
          <div className="hidden xl:block"><StatusPanel t={t} reload={() => mutate()} /></div>
          <Card>
            <h2 className="mb-2 font-semibold">Ticket details</h2>
            <dl className="divide-y divide-line text-sm">
              <div className="flex justify-between gap-2 py-2"><dt className="text-muted">Assignee</dt><dd className="text-right">{t.assignee?.name ?? "Unassigned"}</dd></div>
              {engineer && t.priority && <div className="flex justify-between gap-2 py-2"><dt className="text-muted">Priority</dt><dd>{PRIORITY_LABEL[t.priority]}</dd></div>}
              <div className="flex justify-between gap-2 py-2"><dt className="text-muted">Build</dt><dd className="text-right">{t.build ? <Link className="text-brand" href={"/app/builds/" + t.build.id}>{t.build.name} ({t.build.commitSha.slice(0, 7)})</Link> : "No build linked"}</dd></div>
              {t.prNumber && <div className="flex justify-between gap-2 py-2"><dt className="text-muted">Pull request</dt><dd>#{t.prNumber}</dd></div>}
              {engineer && t.userAgent && <div className="gap-2 py-2"><dt className="text-muted">Browser</dt><dd className="mt-0.5 break-words text-xs">{t.userAgent}</dd></div>}
            </dl>
          </Card>
          {engineer && <ManageTicket t={t} reload={() => mutate()} />}
        </aside>
      </div>
    </>
  );
}

function Screenshot({ t }: { t: Detail }) {
  const [zoom, setZoom] = useState(false);
  const shot = t.artifacts[0];
  const counts = t.annotations.reduce<Record<string, number>>((acc, a) => ({ ...acc, [a.type]: (acc[a.type] ?? 0) + 1 }), {});
  return (
    <section className="release-surface overflow-hidden rounded-xl p-2.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-2 py-1">
        <h2 className="font-semibold">Annotated screenshot</h2>
        {shot && <Button size="sm" onClick={() => setZoom(true)}><Maximize2 className="h-4 w-4" aria-hidden="true" /> Enlarge</Button>}
      </div>
      {shot ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <button type="button" onClick={() => setZoom(true)} className="block w-full cursor-zoom-in rounded-md" aria-label="Open annotated screenshot">
            <img src={shot.url} alt={`Screenshot attached to ticket IF-${t.number}`} className="max-h-[55vh] w-full rounded-md bg-slate-700 object-contain" />
          </button>
          <p className="px-2 pt-2 text-xs text-slate-300">
            {t.annotations.length === 0 ? "No annotations." : `Annotations: ${Object.entries(counts).map(([k, v]) => `${v} ${k.toLowerCase()}`).join(", ")}.`} Blurred areas were destroyed before upload.
            The image link is private and expires after a few minutes; reload the page for a fresh one.
          </p>
          <Modal open={zoom} title="Screenshot" onClose={() => setZoom(false)} wide>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shot.url} alt="Enlarged screenshot" className="w-full rounded-lg border border-line" />
          </Modal>
        </>
      ) : (
        <div className="flex items-center gap-2 rounded-lg bg-surface2 p-6 text-sm text-muted"><ImageOff className="h-5 w-5" aria-hidden="true" /> This ticket was created manually and has no screenshot.</div>
      )}
    </section>
  );
}

const STEP_ORDER: TicketStatus[] = ["OPEN", "IN_PROGRESS", "RESOLVED", "VERIFIED"];

function StatusStepper({ status }: { status: TicketStatus }) {
  const at = STEP_ORDER.indexOf(status);
  return (
    <ol aria-label="Ticket progress" className="mt-4 flex max-w-xl items-center gap-1 text-xs">
      {STEP_ORDER.map((step, i) => (
        <li key={step} aria-current={i === at ? "step" : undefined} className="flex flex-1 items-center gap-1.5">
          <span className={clsx("grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold transition-colors", i < at || (i === at && step === "VERIFIED") ? "bg-ok text-white" : i === at ? "bg-brand text-white" : "bg-surface2 text-muted")}>
            {i < at || (i === at && step === "VERIFIED") ? <Check className="h-3 w-3" aria-hidden="true" /> : i + 1}
          </span>
          <span className={clsx("whitespace-nowrap", i === at ? "font-semibold" : "text-muted")}>{STATUS_LABEL[step]}</span>
          {i < STEP_ORDER.length - 1 && <span className={clsx("h-px min-w-3 flex-1", i < at ? "bg-ok" : "bg-line")} aria-hidden="true" />}
        </li>
      ))}
    </ol>
  );
}

function Description({ t, pageUrl }: { t: Detail; pageUrl: string | null }) {
  return (
    <Card className="border-brand/50">
      <h2 className="mb-2 font-semibold">Description</h2>
      <p className="whitespace-pre-wrap break-words text-sm">{t.description}</p>
      <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3 text-xs text-muted">
        <div className="min-w-0"><dt className="inline">Page: </dt><dd className="inline break-all text-ink">{pageUrl
          ? <a href={pageUrl} target="_blank" rel="noreferrer" className="text-brand hover:underline">{pageUrl}<ExternalLink className="ml-1 inline h-3 w-3" aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></a>
          : t.pageUrl ?? "n/a"}</dd></div>
        <div><dt className="inline">Viewport: </dt><dd className="inline text-ink">{t.viewport ?? "n/a"}</dd></div>
      </dl>
    </Card>
  );
}

const EVIDENCE_TABS = ["errors", "network"] as const;

function Evidence({ t }: { t: Detail }) {
  const [tab, setTab] = useState<(typeof EVIDENCE_TABS)[number]>("errors");
  const baseId = useId();
  const errors = t.events.filter((e) => e.type !== "NETWORK");
  const network = t.events.filter((e) => e.type === "NETWORK");
  const labels = { errors: `Console and errors (${errors.length})`, network: `Failed requests (${network.length})` };
  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const next = event.key === "ArrowRight" ? (index + 1) % EVIDENCE_TABS.length : event.key === "ArrowLeft" ? (index + EVIDENCE_TABS.length - 1) % EVIDENCE_TABS.length
      : event.key === "Home" ? 0 : event.key === "End" ? EVIDENCE_TABS.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    setTab(EVIDENCE_TABS[next]);
    document.getElementById(baseId + "-tab-" + EVIDENCE_TABS[next])?.focus();
  };
  return (
    <div className="p-4 sm:p-5">
      <div role="tablist" aria-label="Technical evidence" className="mb-3 flex gap-1 border-b border-line">
        {EVIDENCE_TABS.map((k, index) => (
          <button key={k} type="button" role="tab" id={baseId + "-tab-" + k} aria-controls={baseId + "-panel-" + k} aria-selected={tab === k} tabIndex={tab === k ? 0 : -1}
            onClick={() => setTab(k)} onKeyDown={(event) => onKeyDown(event, index)}
            className={clsx("inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium", tab === k ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink")}>
            {k === "errors" && <Bug className="h-4 w-4" aria-hidden="true" />}{labels[k]}</button>
        ))}
      </div>
      <div role="tabpanel" id={baseId + "-panel-" + tab} aria-labelledby={baseId + "-tab-" + tab}>
      {tab === "errors" && (errors.length === 0 ? <p className="text-sm text-muted">No console errors or exceptions were captured.</p> : (
        <ul className="space-y-3">
          {errors.map((e) => (
            <li key={e.id} className="rounded-lg border border-line bg-surface2 p-3 text-sm">
              <div className="mb-1 flex items-center justify-between gap-2"><Badge tone={e.type === "ERROR" ? "danger" : "warn"}>{e.type === "ERROR" ? "Exception" : "console.error"}</Badge><time className="text-xs text-muted">{formatDateTime(e.timestamp)}</time></div>
              {/* Text is rendered as plain text, so captured content can never run as HTML. */}
              <pre className="whitespace-pre-wrap break-words font-mono text-xs">{e.message}</pre>
              {e.stack && <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words font-mono text-xs text-muted">{e.stack}</pre>}
            </li>
          ))}
        </ul>
      ))}
      {tab === "network" && (network.length === 0 ? <p className="text-sm text-muted">No failed network requests were captured.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-muted"><tr><th className="py-2">Method</th><th>URL</th><th>Status</th><th>Time</th></tr></thead>
            <tbody className="divide-y divide-line">
              {network.map((e) => (
                <tr key={e.id}>
                  <td className="py-2 pr-3 font-mono text-xs">{e.method ?? "GET"}</td>
                  <td className="max-w-[320px] break-all pr-3 font-mono text-xs">{e.url}{e.message && <div className="font-sans text-muted">{e.message}</div>}</td>
                  <td className="pr-3"><Badge tone="danger">{e.statusCode === 0 ? "Failed" : e.statusCode}</Badge></td>
                  <td className="text-muted">{e.durationMs != null ? `${e.durationMs} ms` : "n/a"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      </div>
    </div>
  );
}

function Comments({ t, reload }: { t: Detail; reload: () => void }) {
  const toast = useToast();
  const { user } = useAuth();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  async function removeComment(id: string) {
    setDeleting(true);
    try { await api(`/comments/${id}`, { method: "DELETE" }); setConfirmId(null); toast("Comment deleted"); reload(); }
    catch (err) { toast((err as Error).message, "error"); }
    finally { setDeleting(false); }
  }
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try { await api(`/tickets/${t.id}/comments`, { method: "POST", body: { body } }); setBody(""); reload(); }
    catch (err) { toast((err as Error).message, "error"); }
    finally { setBusy(false); }
  }
  return (
    <div className="p-4 sm:p-5">
      {t.comments.length === 0 && <p className="mb-3 text-sm text-muted">No comments yet. Start the discussion below.</p>}
      <ul className="mb-4 space-y-3">
        {t.comments.map((c) => (
          <li key={c.id} className="rounded-lg bg-surface2 p-3 text-sm">
            <div className="mb-1 flex items-center justify-between gap-2"><strong>{c.author.name}</strong><span className="flex items-center gap-2"><time className="text-xs text-muted" title={formatDateTime(c.createdAt)}>{timeAgo(c.createdAt)}</time>{(c.author.id === user?.id || t.myRole === "LEAD") && <button type="button" onClick={() => setConfirmId(c.id)} aria-label="Delete comment" className="rounded p-1 text-muted hover:text-danger"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>}</span></div>
            <p className="whitespace-pre-wrap break-words">{c.body}</p>
          </li>
        ))}
      </ul>
      <form onSubmit={send} className="space-y-2">
        <TextArea label="Add a comment or reply" value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} />
        <Button type="submit" variant="primary" loading={busy} disabled={!body.trim()}><Send className="h-4 w-4" aria-hidden="true" /> Post comment</Button>
      </form>
      <Modal open={confirmId !== null} title="Delete comment" onClose={() => !deleting && setConfirmId(null)}>
        <p className="text-sm">Delete this comment? This cannot be undone.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" disabled={deleting} onClick={() => setConfirmId(null)}>Cancel</Button>
          <Button type="button" variant="danger" loading={deleting} onClick={() => confirmId && void removeComment(confirmId)}>Delete comment</Button>
        </div>
      </Modal>
    </div>
  );
}

function Activity({ t }: { t: Detail }) {
  return (
    <div className="p-4 sm:p-5">
      <ol className="space-y-2 border-l border-line pl-4 text-sm">
        {t.activities.map((a) => (
          <li key={a.id} className="relative">
            <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-brand" aria-hidden="true" />
            <strong>{a.actor?.name ?? "GitHub"}</strong> {describeActivity(a)}
            <span className="ml-2 text-xs text-muted">{formatDateTime(a.createdAt)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function StatusPanel({ t, reload }: { t: Detail; reload: () => void }) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<TicketStatus | null>(null);
  async function move(status: TicketStatus) {
    setBusy(status);
    try { await api(`/tickets/${t.id}/status`, { method: "POST", body: { status, note: note || undefined } }); setNote(""); toast(`Status changed to ${status.replace("_", " ").toLowerCase()}`); reload(); }
    catch (err) { toast((err as Error).message, "error"); }
    finally { setBusy(null); }
  }
  return (
    <Card className={t.allowedTransitions.includes("VERIFIED") ? "bg-brandsoft" : undefined}>
      <h2 className="mb-3 font-display text-lg font-bold tracking-tight">{t.allowedTransitions.includes("VERIFIED") ? "Ready for retest" : "Status"}</h2>
      <div className="mb-3"><StatusBadge value={t.status} /></div>
      {t.allowedTransitions.includes("VERIFIED") && <div className="mb-3 rounded-lg bg-surface/70 p-3 text-sm">
        <p>Repeat the steps from the report on the fixed build. Then verify the fix, or reopen the ticket if it still fails.</p>
        {t.build && <p className="mt-2 text-xs text-muted">Retest on <strong className="text-ink">{t.build.name}</strong>, commit <span className="id-chip">{t.build.commitSha.slice(0, 7)}</span>{t.branch ? <> · branch <span className="id-chip">{t.branch}</span></> : null}</p>}
      </div>}
      {t.allowedTransitions.length === 0 ? (
        <p className="text-sm text-muted">{t.myRole === "TESTER_CLIENT" ? "The development team is working on this. You will be able to verify the fix once it is resolved." : "No status changes are available to you right now."}</p>
      ) : (
        <>
          <TextArea label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={2000} />
          <div className="mt-3 flex flex-wrap gap-2">
            {t.allowedTransitions.map((s) => (
              <Button key={s} variant={s === "OPEN" ? "secondary" : "primary"} size="sm" loading={busy === s} onClick={() => move(s)}>{ACTION_LABEL[s]}</Button>
            ))}
          </div>
        </>
      )}
      {t.resolvedAt && t.status !== "OPEN" && <p className="mt-3 text-xs text-muted">Resolved {formatDateTime(t.resolvedAt)}</p>}
    </Card>
  );
}

function Triage({ t, reload }: { t: Detail; reload: () => void }) {
  const toast = useToast();
  const members = useSWR<any[]>(`/projects/${t.projectId}/members`);
  const [branch, setBranch] = useState(t.branch ?? "");
  const [pr, setPr] = useState(t.prNumber ? String(t.prNumber) : "");
  const [linkError, setLinkError] = useState("");

  async function patch(body: Record<string, unknown>) {
    try { await api(`/tickets/${t.id}`, { method: "PATCH", body }); toast("Ticket updated"); reload(); }
    catch (err) { toast((err as Error).message, "error"); }
  }
  async function link(e: React.FormEvent) {
    e.preventDefault(); setLinkError("");
    try {
      await api(`/tickets/${t.id}/link`, { method: "POST", body: { branch: branch || undefined, prNumber: pr ? Number(pr) : undefined } });
      toast("Git link saved"); reload();
    } catch (err) { setLinkError((err as Error).message); }
  }

  return (
    <div>
      <h3 className="mb-3 font-semibold">Triage</h3>
      <div className="space-y-3">
        <Select label="Assignee" value={t.assignee?.id ?? ""} onChange={(e) => patch({ assigneeId: e.target.value || null })}>
          <option value="">Unassigned</option>
          {members.data?.filter((m) => m.role !== "TESTER_CLIENT").map((m) => <option key={m.user.id} value={m.user.id}>{m.user.name}</option>)}
        </Select>
        <Select label="Severity" value={t.severity} onChange={(e) => patch({ severity: e.target.value })}>
          {Object.entries(SEVERITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </div>
      <form onSubmit={link} className="mt-4 space-y-3 border-t border-line pt-4">
        <p className="flex items-center gap-2 text-sm font-medium"><GitBranch className="h-4 w-4" aria-hidden="true" /> Branch and pull request</p>
        <Field label="Branch" placeholder="fix/checkout-button" value={branch} onChange={(e) => setBranch(e.target.value)} />
        <Field label="Pull request number" type="number" min={1} placeholder="12" value={pr} onChange={(e) => setPr(e.target.value)} error={linkError} />
        <Button type="submit" size="sm">Save link</Button>
        <p className="text-xs text-muted">When the linked pull request is merged on GitHub, this ticket is resolved automatically.</p>
      </form>
      {(t.branch || t.prNumber) && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          {t.branch && <Badge tone="brand"><GitBranch className="mr-1 h-3 w-3" aria-hidden="true" />{t.branch}</Badge>}
          {t.prNumber && <Badge tone="brand"><GitPullRequest className="mr-1 h-3 w-3" aria-hidden="true" />PR #{t.prNumber}</Badge>}
        </p>
      )}
    </div>
  );
}

/** Triage and delete stay behind one collapsed section so the reading view stays short. */
function ManageTicket({ t, reload }: { t: Detail; reload: () => void }) {
  return (
    <details className="group rounded-xl border border-line bg-surface shadow-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-5 font-semibold [&::-webkit-details-marker]:hidden">
        <span>Manage ticket<span className="mt-0.5 block text-xs font-normal text-muted">Triage, branch link{t.myRole === "LEAD" ? " and delete" : ""}</span></span>
        <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
      </summary>
      <div className="space-y-5 border-t border-line p-5">
        <Triage t={t} reload={reload} />
        {t.myRole === "LEAD" && <DeleteTicket t={t} />}
      </div>
    </details>
  );
}

function DeleteTicket({ t }: { t: Detail }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  async function remove() {
    try {
      await api(`/tickets/${t.id}`, { method: "DELETE" });
      toast(`Ticket IF-${t.number} deleted`);
      router.replace(`/app/projects/${t.projectId}/tickets`);
    } catch (err) { toast((err as Error).message, "error"); }
  }
  return (
    <div className="border-t border-danger/40 pt-5">
      <h3 className="mb-2 font-semibold text-danger">Delete ticket</h3>
      <p className="mb-3 text-sm text-muted">Removes the ticket, its comments, evidence and stored screenshot.</p>
      <Button variant="danger" size="sm" onClick={() => setOpen(true)}>Delete ticket</Button>
      <Modal open={open} title="Delete ticket" onClose={() => setOpen(false)}>
        <p className="text-sm">Permanently delete <strong>IF-{t.number}</strong>? This cannot be undone.</p>
        <div className="mt-4 flex justify-end gap-2"><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="danger" onClick={remove}>Delete permanently</Button></div>
      </Modal>
    </div>
  );
}
