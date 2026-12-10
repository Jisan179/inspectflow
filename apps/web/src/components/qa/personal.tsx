"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { Bell, CheckCircle2, MessageSquare, UserPlus } from "lucide-react";
import { Badge, Button, Card, EmptyState, Loading, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { Failed, Pager, QaFrame, QaTabs, useQaAction } from "./shared";

const event = {
  ASSIGNMENT: { title: "You were assigned a ticket", icon: UserPlus },
  COMMENT: { title: "New comment on a ticket", icon: MessageSquare },
  RETEST: { title: "A fix is ready for retest", icon: CheckCircle2 },
  BUILD: { title: "Build review updated", icon: Bell },
};
type Notice = {
  id: string; createdAt: string; read: boolean; kind: keyof typeof event; title: string;
  projectName: string; ticketId: string | null; buildId: string | null;
};
type Notices = { items: Notice[]; counts: { all: number; unread: number } };

export function NotificationsPage() {
  const [view, setView] = useState("all");
  const [kind, setKind] = useState("");
  const [page, setPage] = useState(1);
  const { pending, run } = useQaAction();
  const { data, error, mutate } = useSWR<Notices>("/me/notifications?" + new URLSearchParams({ unread: String(view === "unread"), kind, page: String(page) }));
  function mark(id: string | null) {
    void run(async () => {
      await api("/me/notifications/read", { method: "PATCH", body: { id } });
      if (!id || (view === "unread" && page > 1 && data?.items.length === 1)) setPage(1);
      await mutate();
    }, id ? "Marked as read" : "All notifications marked as read");
  }
  return <QaFrame title="Notifications" subtitle="Assignments, comments, retests and build reviews that need your attention."
    actions={<Button variant="primary" loading={pending} disabled={!data?.counts.unread} onClick={() => mark(null)}>Mark all as read</Button>}>
    {error ? <Failed error={error} retry={mutate} /> : !data ? <Loading /> :
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_255px]">
        <section className="overflow-hidden rounded-xl border border-line bg-surface">
          <QaTabs value={view} onChange={(v) => { setView(v); setPage(1); }} items={[["all", "All activity · " + data.counts.all], ["unread", "Unread · " + data.counts.unread]]} />
          {data.items.map((notice) => {
            const type = event[notice.kind];
            const href = notice.ticketId ? "/app/tickets/" + notice.ticketId : "/app/builds/" + notice.buildId;
            return <article key={notice.id} className={"flex flex-wrap items-start gap-3 border-b border-line p-4 transition-colors " + (notice.read ? "" : "bg-brandsoft/50")}>
              <span className="rounded-lg bg-brandsoft p-2 text-ink"><type.icon className="h-5 w-5" aria-hidden /></span>
              <div className="min-w-40 flex-1">
                <h2 className="font-semibold">{type.title} {!notice.read && <Badge tone="brand">Unread</Badge>}</h2>
                <Link href={href} className="mt-1 block text-sm hover:text-brand">{notice.title}</Link>
                <p className="mt-1 text-xs text-muted">{notice.projectName} · {formatDateTime(notice.createdAt)}</p>
              </div>
              {!notice.read && <Button size="sm" disabled={pending} onClick={() => mark(notice.id)}>Mark read</Button>}
            </article>;
          })}
          {!data.items.length && <div className="p-4"><EmptyState icon={<Bell className="h-7 w-7" />} title={view === "unread" || kind ? "Nothing matches this view" : "You are all caught up"}
            text={kind || view === "unread" ? "Switch to All activity or choose a different event type." : "You will be notified here when you are assigned a ticket, someone comments, a fix needs a retest or a build review changes."}
            action={view === "unread" || kind ? <Button onClick={() => { setView("all"); setKind(""); setPage(1); }}>Show all activity</Button> : undefined} /></div>}
          <Pager page={page} total={kind ? data.items.length < 20 ? (page - 1) * 20 + data.items.length : page * 20 + 1 : view === "unread" ? data.counts.unread : data.counts.all} onChange={setPage} />
        </section>
        <Card>
          <h2 className="mb-3 font-semibold">Filter by event</h2>
          <Select label="Event type" value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }}>
            <option value="">All events</option><option value="ASSIGNMENT">Assignments</option><option value="COMMENT">Comments</option>
            <option value="RETEST">Retest requests</option><option value="BUILD">Build reviews</option>
          </Select>
        </Card>
      </div>}
  </QaFrame>;
}
