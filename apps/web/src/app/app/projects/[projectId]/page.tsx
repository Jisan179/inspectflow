"use client";

import clsx from "clsx";
import Link from "next/link";
import useSWR from "swr";
import { ArrowRight, Check, ExternalLink, GitBranch, ImageOff, Rocket } from "lucide-react";
import { Badge, BuildBadge, Card, EmptyState, ErrorState, Loading, PageHeader, SeverityBadge, Stat } from "@/components/ui";
import { safeStagingLink } from "@/components/qa/shared";
import { isEngineer, useProject } from "@/lib/project-context";
import type { Build, Paged, Severity, TicketListItem } from "@/lib/types";

type BlockingTicket = { id: string; number: number; title: string; status: string; severity?: Severity };
type Review = { blockingTickets: BlockingTicket[] };
type Runs = { items: { id: string; buildId: string; pass: number; fail: number; blocked: number; total: number }[] };

export default function OverviewPage() {
  const { project, role } = useProject();
  const base = "/app/projects/" + project.id;
  const endpoint = "/projects/" + project.id;
  const engineer = isEngineer(role);
  const inbox = useSWR<Paged<TicketListItem>>(engineer ? endpoint + "/tickets?assigneeId=unassigned&status=OPEN&limit=1" : null);
  const retests = useSWR<Paged<TicketListItem>>(endpoint + "/tickets?status=RESOLVED&limit=1");
  const builds = useSWR<Build[]>(endpoint + "/builds");
  const current = builds.data?.find((build) => build.status === "IN_REVIEW") ?? builds.data?.[0];
  const review = useSWR<Review>(current ? "/builds/" + current.id + "/review" : null);
  const runs = useSWR<Runs>(current ? endpoint + "/test-runs" : null);
  const blocker = review.data?.blockingTickets[0];
  const evidence = useSWR<{ artifacts: { url: string }[] }>(engineer && blocker ? "/tickets/" + blocker.id : null);
  const shot = evidence.data?.artifacts[0]?.url;
  const staging = safeStagingLink(project.stagingUrl);
  const error = inbox.error ?? retests.error ?? builds.error;
  if (error) return <ErrorState error={error} retry={() => { void Promise.all([inbox.mutate(), retests.mutate(), builds.mutate()]); }} />;
  if (!retests.data || !builds.data || (engineer && !inbox.data)) return <Loading label="Loading project overview…" />;

  const run = runs.data?.items.find((item) => item.buildId === current?.id);
  const recorded = run ? run.pass + run.fail + run.blocked : 0;
  const tested = run !== undefined && run.total > 0 && recorded === run.total;
  const blocking = review.data?.blockingTickets.length;
  const waiting = retests.data.total;

  /* One next step for the signed-in role. */
  const next = !current
    ? { label: "Register a build", detail: "Add the branch and commit on staging to start tracking this release.", href: base + "/builds", show: true }
    : current.status === "DRAFT" && engineer
      ? { label: "Mark the build ready for review", detail: "Share it with the client so they can see the blockers and decide.", href: base + "/builds", show: true }
      : role === "TESTER_CLIENT" && waiting > 0
        ? { label: "Verify " + waiting + (waiting === 1 ? " fix" : " fixes"), detail: "Developers marked these as resolved. Retest on staging, then verify or reopen.", href: base + "/tickets?status=RESOLVED", show: true }
      : blocking && blocker
        ? engineer
          ? { label: "Open blocker IF-" + blocker.number, detail: "Fix it, then ask the tester to verify. The release waits on this ticket.", href: "/app/tickets/" + blocker.id, show: true }
          : { label: "Review the blocking tickets", detail: "The team is fixing these. You will be able to approve once they are verified.", href: "/app/builds/" + current.id, show: true }
        : waiting > 0
          ? { label: "Verify " + waiting + (waiting === 1 ? " fix" : " fixes"), detail: "Developers marked these as resolved. Retest and verify or reopen.", href: base + "/tickets?status=RESOLVED", show: true }
          : current.status === "IN_REVIEW"
            ? role === "TESTER_CLIENT"
              ? { label: "Review and decide", detail: "No blockers remain. Approve this build or request changes.", href: "/app/builds/" + current.id, show: true }
              : { label: "Waiting for the client", detail: "No blockers remain. The decision is with the client.", href: "/app/builds/" + current.id, show: true }
            : { label: "Open build review", detail: "See the decision history for this build.", href: "/app/builds/" + current.id, show: true };

  const gate = !current ? null
    : current.status === "APPROVED" ? { text: "Approved", tone: "ok" as const }
      : current.status === "REJECTED" ? { text: "Changes requested", tone: "danger" as const }
        : current.status === "DRAFT" ? { text: "Draft, not shared yet", tone: "warn" as const }
          : blocking ? { text: blocking + (blocking === 1 ? " blocking ticket" : " blocking tickets"), tone: "danger" as const }
            : blocking === 0 ? { text: "Ready for the client's decision", tone: "ok" as const }
              : { text: "Checking blockers…", tone: "warn" as const };

  const stages = [
    { label: "Blockers", detail: blocking === undefined ? (review.error ? "Unavailable" : "Checking…") : blocking === 0 ? "None left" : blocking + " open", done: blocking === 0 },
    { label: "Retest", detail: waiting === 0 ? "Nothing waiting" : waiting + " waiting", done: waiting === 0 && blocking === 0 },
    { label: "Test run", detail: runs.error ? "Unavailable" : runs.isLoading ? "Checking…" : tested ? "All cases recorded" : run ? recorded + " of " + run.total + " recorded" : "No run yet", done: tested },
    { label: "Decision", detail: current?.status === "APPROVED" ? "Approved" : current?.status === "REJECTED" ? "Changes requested" : current?.status === "DRAFT" ? "Not shared" : "Awaiting client", done: current?.status === "APPROVED" },
  ];
  const currentStage = stages.findIndex((stage) => !stage.done);

  const tasks = [
    { label: "Fixes ready for retest", count: waiting, href: base + "/tickets?status=RESOLVED", detail: engineer ? "Waiting for a tester to verify." : "Open your reports to verify or reopen a fix." },
    ...(engineer ? [{ label: "Unassigned reports", count: inbox.data?.total ?? 0, href: base + "/tickets?status=OPEN&assigneeId=unassigned", detail: "Give each open report an owner before the next QA pass." }] : []),
  ];

  return <div className="space-y-5">
    <PageHeader title="Project overview" subtitle={<>{project.name}. What is holding the release, and what to do next.</>}
      actions={staging && <a href={staging} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium hover:border-muted hover:bg-surface2">
        Open staging <ExternalLink className="h-4 w-4" aria-hidden /><span className="sr-only">(opens in a new tab)</span>
      </a>} />

    {current ? <>
      <section aria-labelledby="gate-title" className="release-surface rounded-2xl p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><p className="text-sm text-slate-300">Current build</p><BuildBadge value={current.status} /></div>
            <h2 id="gate-title" className="font-display mt-1 break-words text-3xl font-bold tracking-tight sm:text-4xl">{current.name}</h2>
            <p className="id-chip mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-300">
              <span className="inline-flex items-center gap-1.5"><GitBranch size={13} aria-hidden />{current.branch}</span><span>commit {current.commitSha.slice(0, 10)}</span>
            </p>
          </div>
          {gate && <p className={clsx("rounded-xl px-4 py-2 text-sm font-semibold", gate.tone === "ok" && "bg-emerald-400/15 text-emerald-200", gate.tone === "danger" && "bg-red-400/15 text-red-200", gate.tone === "warn" && "bg-amber-300/15 text-amber-200")}>{gate.text}</p>}
        </div>

        <ol className="mt-6 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-slate-600 pt-5 sm:grid-cols-4" aria-label="Release path">
          {stages.map((stage, i) => <li key={stage.label} aria-current={i === currentStage ? "step" : undefined} className="min-w-0">
            <span className={clsx("mb-2 inline-grid size-7 place-items-center rounded-full text-xs font-bold", stage.done ? "release-accent" : i === currentStage ? "bg-white text-[#1c2535]" : "bg-slate-600 text-white")}>{stage.done ? <Check size={15} aria-hidden /> : i + 1}</span>
            <h3 className="text-sm font-semibold">{stage.label}<span className="sr-only">{stage.done ? ": done" : i === currentStage ? ": current step" : ": not reached yet"}</span></h3>
            <p className="text-xs text-slate-300">{stage.detail}</p>
          </li>)}
        </ol>

        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl bg-white/5 p-4">
          <div className="min-w-0 flex-1 basis-60"><p className="text-xs font-semibold text-slate-300">Your next step</p><p className="text-sm">{next.detail}</p></div>
          <Link href={next.href} className="release-accent inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-transform hover:-translate-y-0.5">{next.label}<ArrowRight size={15} aria-hidden /></Link>
          <Link href={base + "/test-runs" + (run ? "?run=" + run.id : "")} className="rounded-lg border border-slate-500 px-4 py-2.5 text-sm font-medium hover:bg-slate-700">Open test runs</Link>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Blocking tickets" value={blocking ?? "…"} tone={blocking ? "danger" : blocking === 0 ? "ok" : undefined} hint="High and Blocker, not yet verified" />
        <Stat label="Waiting for retest" value={waiting} tone={waiting ? "warn" : undefined} hint="Resolved, not yet verified" />
        <Stat label="Test cases recorded" value={run ? recorded + " / " + run.total : "—"} hint={run ? run.fail + " failed, " + run.blocked + " blocked" : "No test run for this build"} />
        {engineer ? <Stat label="Unassigned reports" value={inbox.data?.total ?? 0} tone={inbox.data?.total ? "warn" : undefined} hint="Open with no owner" /> : <Stat label="Build status" value={current.status === "IN_REVIEW" ? "In review" : current.status === "APPROVED" ? "Approved" : current.status === "REJECTED" ? "Changes" : "Draft"} hint="Shared with you for review" />}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Blocking this release</h2>{blocking !== undefined && <Badge tone={blocking ? "danger" : "ok"}>{blocking} {blocking === 1 ? "blocker" : "blockers"}</Badge>}</div>
          {blocker ? <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <p className="id-chip text-muted">IF-{blocker.number}</p>
              <h3 className="mt-1 break-words text-lg font-semibold leading-snug">{blocker.title}</h3>
              {blocker.severity && <div className="mt-2"><SeverityBadge value={blocker.severity} /></div>}
              <Link href={engineer ? "/app/tickets/" + blocker.id : "/app/builds/" + current.id} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4 hover:no-underline">{engineer ? "Open ticket and evidence" : "Open build review"} <ArrowRight size={15} aria-hidden /></Link>
              {review.data && review.data.blockingTickets.length > 1 && <p className="mt-2 text-xs text-muted">and {review.data.blockingTickets.length - 1} more on the build review.</p>}
            </div>
            {engineer && (shot
              ? <img src={shot} alt="Evidence attached to the blocking ticket" className="aspect-video w-full rounded-lg border border-line bg-surface2 object-contain" />
              : evidence.data || evidence.error
                ? <p className="flex aspect-video items-center justify-center gap-2 rounded-lg bg-surface2 text-sm text-muted"><ImageOff size={16} aria-hidden /> No screenshot attached</p>
                : <div className="skeleton aspect-video w-full rounded-lg" aria-hidden="true" />)}
          </div> : <p className="text-sm text-muted">{review.error ? "Build verification details are unavailable." : review.data ? "No blocking tickets. This build can go to the client." : "Checking build verification…"}</p>}
        </Card>

        <Card>
          <h2 className="font-semibold">Next actions</h2>
          <div className="mt-2 divide-y divide-line">{tasks.map((task) =>
            <Link key={task.label} href={task.href} className="group flex items-center gap-3 rounded-md py-3">
              <strong className={clsx("font-display min-w-8 text-2xl tabular-nums", task.count === 0 && "text-muted")}>{task.count}</strong>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold group-hover:underline">{task.label}</span><span className="block text-xs text-muted">{task.detail}</span></span>
              <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>)}</div>
        </Card>
      </div>
    </> : <EmptyState icon={<Rocket className="h-7 w-7" />} title="No staging build yet" text="Register a build to track test runs, blocking tickets and the client decision for each release."
      action={<Link href={base + "/builds"} className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brandstrong">{engineer ? "Register a build" : "Open builds"} <ArrowRight size={15} aria-hidden /></Link>} />}
  </div>;
}
