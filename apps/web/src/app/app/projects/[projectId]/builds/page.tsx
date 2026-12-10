"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { ArrowRight, Check, ExternalLink, GitBranch, PackagePlus, Rocket } from "lucide-react";
import { Badge, BuildBadge, Button, Card, EmptyState, ErrorState, Field, Loading, Modal, Notice, PageHeader, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { isEngineer, useProject } from "@/lib/project-context";
import type { Build } from "@/lib/types";

export default function BuildsPage() {
  const { project, role } = useProject();
  const engineer = isEngineer(role);
  const toast = useToast();
  const { data, error, isLoading, mutate } = useSWR<Build[]>(`/projects/${project.id}/builds`);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [removing, setRemoving] = useState<Build | null>(null);

  async function removeBuild(build: Build) {
    setBusyId(build.id);
    try { await api(`/builds/${build.id}`, { method: "DELETE" }); toast("Build deleted. Its tickets were kept."); setRemoving(null); await mutate(); }
    catch (e) { toast((e as Error).message, "error"); }
    finally { setBusyId(""); }
  }

  async function markReady(id: string) {
    setBusyId(id);
    try {
      await api(`/builds/${id}/ready`, { method: "POST" });
      toast("Build shared with clients for review");
      await mutate();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusyId("");
    }
  }

  return (
    <>
      <PageHeader
        title={role === "TESTER_CLIENT" ? "Builds shared with you" : "Builds"}
        subtitle={engineer ? "Register each staging build, then mark it ready so the client can review the blockers and approve it." : "Review each build shared with you, then approve it or ask for changes."}
        actions={engineer && <Button variant="primary" onClick={() => setCreating(true)}><PackagePlus className="h-4 w-4" aria-hidden="true" /> Register build</Button>}
      />
      {!engineer && <div className="mb-4"><Notice tone="permission" title="Your view">You see builds once the team marks them ready for review. Only Testers and Clients can approve or request changes.</Notice></div>}
      {isLoading && <Loading label="Loading builds…" />}
      {error && <ErrorState error={error} retry={() => mutate()} />}
      {data && data.length === 0 && (
        <EmptyState icon={<Rocket className="h-7 w-7" />} title={engineer ? "No builds registered" : "Nothing to review yet"}
          text={engineer ? "Register the branch and commit you deployed to staging. The client's approval is recorded against that commit." : "Builds appear here when the team marks them ready for review."}
          action={engineer ? <Button variant="primary" onClick={() => setCreating(true)}><PackagePlus className="h-4 w-4" aria-hidden="true" /> Register your first build</Button> : undefined} />
      )}

      <ul className="space-y-3">
        {data?.map((b) => {
          const blocking = b.blockingTickets ?? 0;
          const reviewable = role === "TESTER_CLIENT" && b.status === "IN_REVIEW";
          return (
            <li key={b.id}>
              <Card className="transition-colors hover:border-muted">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-xl font-bold tracking-tight"><Link href={`/app/builds/${b.id}`} className="hover:underline">{b.name}</Link></h2>
                      <BuildBadge value={b.status} />
                    </div>
                    <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                      <span className="id-chip inline-flex items-center gap-1.5"><GitBranch className="h-3.5 w-3.5" aria-hidden="true" />{b.branch}</span>
                      <span className="id-chip">commit {b.commitSha.slice(0, 10)}</span>
                      <span>{formatDateTime(b.createdAt)}</span>
                      {engineer && <span className="tabular-nums">{b._count?.tickets ?? 0} tickets</span>}
                    </p>
                    {b.previewUrl && (
                      <a href={b.previewUrl} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4 hover:no-underline">
                        Open staging build <ExternalLink className="h-3 w-3" aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span>
                      </a>
                    )}
                    <p className="mt-3 text-sm">
                      {b.status === "APPROVED" ? <span className="inline-flex items-center gap-1.5 text-ok"><Check className="h-4 w-4" aria-hidden="true" />Approved by the client</span>
                        : b.status === "REJECTED" ? <span className="text-danger">Closed with requested changes. Register a new build to continue.</span>
                        : b.status === "DRAFT" ? <span className="text-muted">Draft. Not visible to clients yet.</span>
                        : blocking > 0 ? <Badge tone="danger">{blocking} blocking {blocking === 1 ? "ticket" : "tickets"} before approval</Badge>
                        : <span className="inline-flex items-center gap-1.5 text-ok"><Check className="h-4 w-4" aria-hidden="true" />No blocking tickets. Ready for the client.</span>}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {role === "LEAD" && (b.status === "DRAFT" || b.status === "REJECTED") && <Button size="sm" variant="ghost" onClick={() => setRemoving(b)}>Delete</Button>}
                    {engineer && b.status === "DRAFT" && <Button size="sm" variant="primary" loading={busyId === b.id} onClick={() => markReady(b.id)}>Mark ready for review</Button>}
                    <Link href={`/app/builds/${b.id}`} className={reviewable
                      ? "release-accent inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold"
                      : "inline-flex items-center gap-1.5 rounded-lg border border-line px-3.5 py-2 text-sm font-medium hover:border-muted hover:bg-surface2"}>
                      {reviewable ? "Review and decide" : "Open review"} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>

      <RegisterBuildModal open={creating} onClose={() => setCreating(false)} projectId={project.id} onCreated={() => mutate()} />
      <Modal open={removing !== null} title="Delete build" onClose={() => busyId === "" && setRemoving(null)}>
        <p className="text-sm">Delete <strong>{removing?.name}</strong>? Its tickets are kept and unlinked from the build.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setRemoving(null)} disabled={busyId !== ""}>Cancel</Button>
          <Button variant="danger" loading={busyId !== ""} onClick={() => removing && void removeBuild(removing)}>Delete build</Button>
        </div>
      </Modal>
    </>
  );
}

function RegisterBuildModal({ open, onClose, projectId, onCreated }: { open: boolean; onClose: () => void; projectId: string; onCreated: () => void }) {
  const toast = useToast();
  const { project } = useProject();
  const [form, setForm] = useState({ name: "", branch: "", commitSha: "", previewUrl: project.stagingUrl ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/projects/${projectId}/builds`, { method: "POST", body: { ...form, previewUrl: form.previewUrl || undefined } });
      toast("Build registered as a draft");
      setForm({ name: "", branch: "", commitSha: "", previewUrl: project.stagingUrl ?? "" });
      onCreated();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Register a staging build" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Build name" name="name" placeholder="Sprint 3: search" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} />
        <Field label="Branch" name="branch" placeholder="release/sprint-3" spellCheck={false} value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} required />
        <Field label="Commit SHA" name="commitSha" placeholder="9f8e7d6c5b4a" spellCheck={false} value={form.commitSha} onChange={(e) => setForm({ ...form, commitSha: e.target.value })} required pattern="[0-9a-fA-F]{7,40}"
          hint="7 to 40 hex characters. The client's approval is recorded against this exact commit." />
        <Field label="Preview URL (optional)" name="previewUrl" type="url" value={form.previewUrl} onChange={(e) => setForm({ ...form, previewUrl: e.target.value })} />
        {error && <p className="rounded-lg bg-dangersoft px-3 py-2 text-sm text-danger" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>Register build</Button>
        </div>
      </form>
    </Modal>
  );
}
