"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { ArrowRight, Check, FolderKanban, Plus } from "lucide-react";
import { Badge, BuildBadge, Button, EmptyState, ErrorState, Field, Loading, Modal, PageHeader, RoleBadge, TextArea, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDay } from "@/lib/format";
import type { Build, Paged, Project, TicketListItem } from "@/lib/types";

export default function ProjectsPage() {
  const { data, error, isLoading, mutate } = useSWR<Project[]>("/projects");
  const [creating, setCreating] = useState(false);

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle="Each card shows where its current release stands. Your permissions depend on your role in each project."
        actions={<Button variant="primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" aria-hidden="true" /> New project</Button>}
      />
      {isLoading && <Loading label="Loading projects…" />}
      {error && <ErrorState error={error} retry={() => mutate()} />}
      {data && data.length === 0 && (
        <EmptyState icon={<FolderKanban className="h-7 w-7" />} title="No projects yet"
          text="Create a project to get a widget key for your staging site, or ask a Project Lead to add you to theirs."
          action={<Button variant="primary" onClick={() => setCreating(true)}>Create your first project</Button>} />
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data?.map((p) => <ProjectCard key={p.id} project={p} />)}
      </div>
      <CreateProjectModal open={creating} onClose={() => setCreating(false)} onCreated={() => mutate()} />
    </>
  );
}

function ProjectCard({ project: p }: { project: Project }) {
  const builds = useSWR<Build[]>(`/projects/${p.id}/builds`);
  const tickets = useSWR<Paged<TicketListItem>>(`/projects/${p.id}/tickets?limit=1`);
  const current = builds.data?.find((b) => b.status === "IN_REVIEW") ?? builds.data?.[0];
  const blocking = current?.blockingTickets;
  return (
    <Link href={`/app/projects/${p.id}`} className="group block rounded-2xl focus-visible:outline-offset-4">
      <article className="flex h-full flex-col rounded-2xl border border-line bg-surface p-5 transition-[border-color,transform] duration-150 group-hover:-translate-y-0.5 group-hover:border-muted">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#1c2535] font-display text-lg font-bold text-[#dff566]">{p.name.trim()[0]?.toUpperCase()}</span>
            <h2 className="font-display truncate text-lg font-bold tracking-tight">{p.name}</h2>
          </div>
          <RoleBadge value={p.myRole} />
        </div>
        <p className="mt-3 line-clamp-2 min-h-10 text-sm text-muted">{p.description || "No description yet."}</p>

        <div className="mt-4 space-y-2 rounded-xl bg-surface2 p-3 text-sm">
          {builds.isLoading ? <div className="skeleton h-5 w-2/3 rounded" aria-hidden="true" /> : current ? (
            <>
              <div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate font-medium">{current.name}</span><BuildBadge value={current.status} /></div>
              <p className="flex items-center gap-1.5 text-xs">
                {blocking ? <Badge tone="danger">{blocking} blocking</Badge> : current.status === "DRAFT" ? <span className="text-muted">Not shared with clients yet</span> : <span className="inline-flex items-center gap-1 text-ok"><Check className="h-3.5 w-3.5" aria-hidden="true" />No blocking tickets</span>}
              </p>
            </>
          ) : <p className="text-muted">No build registered yet.</p>}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-xs text-muted">
          <span className="tabular-nums">{tickets.data ? `${tickets.data.total} ${tickets.data.total === 1 ? "ticket" : "tickets"}` : "…"} · Created {formatDay(p.createdAt)}</span>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-ink">Open <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span>
        </div>
      </article>
    </Link>
  );
}

function CreateProjectModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [stagingUrl, setStagingUrl] = useState("");
  const [origins, setOrigins] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Project | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const allowedOrigins = origins.split(/[\s,]+/).map((o) => o.trim()).filter(Boolean);
      const project = await api<Project>("/projects", {
        method: "POST",
        body: { name, description: description || undefined, stagingUrl: stagingUrl || undefined, allowedOrigins },
      });
      setCreated(project);
      onCreated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function done() {
    const id = created?.id;
    setCreated(null); setName(""); setDescription(""); setStagingUrl(""); setOrigins("");
    onClose();
    if (id) router.push(`/app/projects/${id}/settings`);
  }

  if (created) {
    return (
      <Modal open={open} title="Project created" onClose={done}>
        <p className="text-sm">Copy your widget key now. For security it is stored hashed and cannot be shown again (you can rotate it in project settings).</p>
        <code className="mt-3 block break-all rounded-lg bg-surface2 p-3 text-sm">{created.widgetKey}</code>
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => { navigator.clipboard?.writeText(created.widgetKey ?? ""); toast("Key copied"); }}>Copy key</Button>
          <Button variant="primary" onClick={done}>Continue to settings</Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open={open} title="New project" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Project name" name="name" placeholder="Acme Shop" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={100} />
        <TextArea label="Description (optional)" name="description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
        <Field label="Staging site URL (optional)" name="stagingUrl" type="url" placeholder="https://staging.example.com" value={stagingUrl} onChange={(e) => setStagingUrl(e.target.value)} />
        <Field label="Allowed widget origins" name="origins" placeholder="https://staging.example.com" value={origins} onChange={(e) => setOrigins(e.target.value)}
          hint="Websites allowed to send reports, separated by spaces or commas. Scheme and host only, no path." />
        {error && <p className="rounded-lg bg-dangersoft px-3 py-2 text-sm text-danger" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>Create project</Button>
        </div>
      </form>
    </Modal>
  );
}
