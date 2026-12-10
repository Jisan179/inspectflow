"use client";

import clsx from "clsx";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ExternalLink, GitBranch, ShieldAlert, X, XCircle } from "lucide-react";
import { Avatar, Badge, BuildBadge, Button, Card, ErrorState, Loading, Modal, Notice, SeverityBadge, Stat, StatusBadge, TextArea, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { Approval, Build, Role, Severity, TicketStatus } from "@/lib/types";

interface TicketRef { id: string; number: number; title: string; severity: Severity; status: TicketStatus }
interface Review {
  build: Build; myRole: Role; blockingTickets: TicketRef[]; openTickets: TicketRef[]; verifiedCount: number;
  approvals: Approval[]; canDecide: boolean; canApprove: boolean;
}

/** Client build review: see what is still open, then approve or request changes. */
export default function BuildReviewPage() {
  const { buildId } = useParams<{ buildId: string }>();
  const toast = useToast();
  const { data, error, isLoading, mutate } = useSWR<Review>(`/builds/${buildId}/review`);
  const [choice, setChoice] = useState<"APPROVED" | "CHANGES_REQUESTED" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  if (isLoading) return <Loading label="Loading build review…" />;
  if (error) return <ErrorState error={error.status === 404 ? new Error("Build not found, or it has not been shared with you yet.") : error} retry={() => void mutate()} />;
  if (!data) return null;
  const { build } = data;
  const engineer = data.myRole !== "TESTER_CLIENT";
  const blocking = data.blockingTickets.length;

  async function submit() {
    if (!choice) return;
    setBusy(true); setFormError("");
    try {
      await api(`/builds/${buildId}/decision`, { method: "POST", body: { decision: choice, note: note.trim() || undefined } });
      toast(choice === "APPROVED" ? "Build approved. Your decision was recorded." : "Changes requested. The team has been informed.");
      setChoice(null); setNote("");
      await mutate();
    } catch (err) { setFormError((err as Error).message); }
    finally { setBusy(false); }
  }

  const TicketList = ({ items, empty }: { items: TicketRef[]; empty: string }) =>
    items.length === 0 ? <p className="flex items-center gap-2 text-sm text-muted"><Check className="h-4 w-4 text-ok" aria-hidden="true" />{empty}</p> : (
      <ul className="divide-y divide-line">
        {items.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
            <span className="min-w-0">
              <span className="id-chip mr-2 text-muted">IF-{t.number}</span>
              {engineer ? <Link href={`/app/tickets/${t.id}`} className="font-medium hover:underline">{t.title}</Link> : <span className="font-medium">{t.title}</span>}
            </span>
            <span className="flex items-center gap-2"><SeverityBadge value={t.severity} /><StatusBadge value={t.status} />
              {engineer && <Link href={`/app/tickets/${t.id}`} className="inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-4 hover:no-underline">Evidence<ArrowRight className="h-3 w-3" aria-hidden="true" /></Link>}</span>
          </li>
        ))}
      </ul>
    );

  const otherOpen = Math.max(0, data.openTickets.length - blocking);
  const checklist = [
    { ok: blocking === 0, text: blocking === 0 ? "No blocking tickets" : blocking + " blocking " + (blocking === 1 ? "ticket" : "tickets") + " still open" },
    { ok: otherOpen === 0, text: otherOpen === 0 ? "No other open tickets" : otherOpen + " other open " + (otherOpen === 1 ? "ticket" : "tickets") + " (do not block)", soft: true },
  ];

  return (
    <>
      <Link href={`/app/projects/${build.projectId}/builds`} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to builds</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3"><h1 className="text-3xl font-bold sm:text-4xl">{build.name}</h1><BuildBadge value={build.status} /></div>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            <span className="id-chip inline-flex items-center gap-1.5"><GitBranch className="h-3.5 w-3.5" aria-hidden="true" />{build.branch}</span>
            <span className="id-chip">commit {build.commitSha}</span>
            <span>Registered {formatDateTime(build.createdAt)}</span>
          </p>
        </div>
        {build.previewUrl && <a href={build.previewUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium hover:border-muted hover:bg-surface2">Open the staging build <ExternalLink className="h-4 w-4" aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span></a>}
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Blocking tickets" value={blocking} tone={blocking ? "danger" : "ok"} hint="High and Blocker, not yet verified" />
        <Stat label="Other open tickets" value={Math.max(0, data.openTickets.length - blocking)} hint="Medium and Low do not block approval" />
        <Stat label="Verified" value={data.verifiedCount} tone="ok" hint="Fixed and confirmed by a tester" />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <Card>
            <h2 className="mb-1 flex items-center gap-2 font-semibold"><ShieldAlert className="h-4 w-4 text-danger" aria-hidden="true" /> Blocking tickets ({blocking})</h2>
            <p className="mb-3 text-sm text-muted">High and Blocker issues must be fixed and verified before this build can be approved.</p>
            <TicketList items={data.blockingTickets} empty="No blocking tickets. This build can be approved." />
          </Card>
          <Card>
            <h2 className="mb-3 font-semibold">All open tickets ({data.openTickets.length})</h2>
            <TicketList items={data.openTickets} empty="Everything reported for this build has been verified." />
          </Card>
          <Card>
            <h2 className="mb-3 font-semibold">Decision history</h2>
            {data.approvals.length === 0 ? <p className="text-sm text-muted">No decision has been recorded for this build yet.</p> : (
              <ol className="space-y-4">
                {data.approvals.map((a) => (
                  <li key={a.id} className="flex gap-3 text-sm">
                    <Avatar name={a.user.name} />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2"><strong>{a.user.name}</strong><Badge tone={a.decision === "APPROVED" ? "ok" : "danger"}>{a.decision === "APPROVED" ? "Approved" : "Changes requested"}</Badge></p>
                      <p className="text-xs text-muted">{formatDateTime(a.decidedAt)} · <span className="id-chip">commit {a.commitSha}</span></p>
                      {a.note && <p className="mt-1 whitespace-pre-wrap rounded-lg bg-surface2 p-2.5">{a.note}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <aside className="min-w-0 lg:sticky lg:top-20">
          <Card className={clsx(data.canDecide && "border-ink/30")}>
            <h2 className="mb-3 font-display text-xl font-bold tracking-tight">Your decision</h2>
            <ul className="mb-4 space-y-1.5 text-sm">
              {checklist.map((c) => <li key={c.text} className="flex items-start gap-2">
                <span className={clsx("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full", c.ok ? "bg-ok text-white" : c.soft ? "bg-surface2 text-muted" : "bg-danger text-white")}>{c.ok ? <Check className="h-3 w-3" aria-hidden="true" /> : <X className="h-3 w-3" aria-hidden="true" />}</span>{c.text}</li>)}
            </ul>
            {data.canDecide ? (
              <div className="space-y-3">
                {!data.canApprove && <Notice tone="warn">Approval is blocked until the {blocking} blocking {blocking === 1 ? "ticket is" : "tickets are"} verified. You can still request changes.</Notice>}
                <TextArea label="Note (required when requesting changes)" name="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
                <div className="flex flex-col gap-2">
                  <Button variant="primary" disabled={!data.canApprove} onClick={() => setChoice("APPROVED")}><CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Approve build</Button>
                  <Button onClick={() => { if (!note.trim()) { setFormError("Write a note that says what needs to change."); return; } setFormError(""); setChoice("CHANGES_REQUESTED"); }}><XCircle className="h-4 w-4" aria-hidden="true" /> Request changes</Button>
                </div>
                {formError && !choice && <p className="text-sm text-danger" role="alert">{formError}</p>}
              </div>
            ) : (
              <Notice tone="permission">
                {build.status === "IN_REVIEW" ? "Only a Tester or Client of this project can approve or request changes. You can follow the blockers here." : `This build is ${build.status === "APPROVED" ? "approved" : build.status === "REJECTED" ? "closed with requested changes" : "not in review"}, so no further decision is possible.`}
              </Notice>
            )}
          </Card>
        </aside>
      </div>

      <Modal open={!!choice} title={choice === "APPROVED" ? "Confirm approval" : "Confirm change request"} onClose={() => !busy && setChoice(null)}>
        <p className="text-sm">
          {choice === "APPROVED"
            ? <>You are approving <strong>{build.name}</strong> at commit <code className="id-chip">{build.commitSha.slice(0, 10)}</code>. This is recorded with your name and the time, and cannot be changed.</>
            : <>You are asking the team to change <strong>{build.name}</strong>. This closes the build; the team will register a new one.</>}
        </p>
        {formError && <p className="mt-3 rounded-lg bg-dangersoft px-3 py-2 text-sm text-danger" role="alert">{formError}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <Button disabled={busy} onClick={() => setChoice(null)}>Cancel</Button>
          <Button variant={choice === "APPROVED" ? "primary" : "danger"} loading={busy} onClick={submit}>{choice === "APPROVED" ? "Approve build" : "Request changes"}</Button>
        </div>
      </Modal>
    </>
  );
}
