"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Activity, Bell, BookOpenCheck, ChevronRight, ClipboardCheck, FolderKanban, GitPullRequestArrow, LayoutDashboard, LogOut, Menu, Package, ScanLine, Settings, SlidersHorizontal, Ticket, UserRound, Users, X } from "lucide-react";
import useSWR, { SWRConfig } from "swr";
import { ErrorState, Loading, Logo, useToast } from "@/components/ui";
import { fetcher } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ROLE_LABEL, type Build, type Project, type User } from "@/lib/types";

export default function AppLayout({ children }: { children: ReactNode }) {
  const { user, loading, error, refreshUser, logout } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!loading && !user && !signingOut && !error) router.replace("/login");
  }, [loading, user, router, signingOut, error]);

  async function signOut() {
    setSigningOut(true);
    try {
      await logout();
      router.replace("/");
      router.refresh();
    } catch (err) {
      setSigningOut(false);
      toast((err as Error).message, "error");
    }
  }

  if (error && !user) return <main className="mx-auto max-w-2xl p-6"><ErrorState error={error} retry={() => void refreshUser()} /></main>;
  if (loading || !user) return <Loading label="Checking your session…" />;

  return <SWRConfig key={user.id} value={{ provider: () => new Map(), fetcher, revalidateOnFocus: true, shouldRetryOnError: false }}>
    <Workspace user={user} signingOut={signingOut} signOut={signOut}>{children}</Workspace>
  </SWRConfig>;
}

function Workspace({ children, user, signingOut, signOut }: {
  children: ReactNode; user: User; signingOut: boolean; signOut: () => Promise<void>;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [, , area, id, section] = pathname.split("/");
  const detailTicket = area === "tickets" && !!id;
  const detailBuild = area === "builds" && !!id;
  const { data: ticket } = useSWR<{ projectId: string; number: number }>(detailTicket ? "/tickets/" + id : null);
  const { data: review } = useSWR<{ build: Build }>(detailBuild ? "/builds/" + id + "/review" : null);
  const { data: projects } = useSWR<Project[]>("/projects");
  const pid = area === "projects" ? id : ticket?.projectId ?? review?.build.projectId;
  const { data: project } = useSWR<Project>(pid ? "/projects/" + pid : null);
  const [accountOpen, setAccountOpen] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const initials = user.name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join("").toUpperCase();
  const projectBase = pid ? "/app/projects/" + pid : "";
  const activeSection = detailTicket ? "tickets" : detailBuild ? "builds" : section ?? "";
  const role = project?.myRole;
  const engineering = role === "LEAD" || role === "DEVELOPER";
  const projectGroups = [
    { label: "Project", items: [
      { slug: "", name: "Overview", icon: LayoutDashboard, show: true },
      { slug: "tickets", name: "Tickets", icon: Ticket, show: true },
      { slug: "builds", name: "Builds", icon: Package, show: true },
    ]},
    { label: "QA", items: [
      { slug: "test-runs", name: "Test runs", icon: ClipboardCheck, show: true },
      { slug: "playbooks", name: "QA playbooks", icon: BookOpenCheck, show: true },
      { slug: "routing-rules", name: "Routing rules", icon: GitPullRequestArrow, show: engineering },
      { slug: "site-checks", name: "Site quality checks", icon: ScanLine, show: engineering },
      { slug: "qa-analytics", name: "QA analytics", icon: Activity, show: engineering },
    ]},
    { label: "Setup", items: [
      { slug: "members", name: "Members", icon: Users, show: true },
      { slug: "widget-studio", name: "Widget studio", icon: SlidersHorizontal, show: role === "LEAD" },
      { slug: "settings", name: "Project settings", icon: Settings, show: role === "LEAD" },
    ]},
  ];
  const activeName = projectGroups.flatMap((g) => g.items).find((link) => link.slug === activeSection)?.name;
  const pageLabel = pid ? activeName ?? "Project" : area === "notifications" ? "Notifications" : area === "profile" ? "Profile" : "All projects";

  useEffect(() => {
    drawer.current?.close();
  }, [pathname]);
  function navigation() {
    return <>
      <Link href="/app/projects" className="workspace-brand"><Logo size={32} /></Link>
      <label className="workspace-picker">
        <span className="sr-only">Switch project</span>
        <select value={pid ?? ""} onChange={(event) => {
          drawer.current?.close();
          router.push(event.target.value ? "/app/projects/" + event.target.value : "/app/projects");
        }}>
          <option value="">All projects</option>
          {pid && project && !projects?.some((entry) => entry.id === pid) && <option value={pid}>{project.name}</option>}
          {projects?.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select>
      </label>
      <nav aria-label="Workspace">
        {!pid && <div className="workspace-links">
          <Link href="/app/projects" aria-current={area === "projects" ? "page" : undefined}><FolderKanban size={16} /> Projects</Link>
          <Link href="/app/notifications" aria-current={area === "notifications" ? "page" : undefined}><Bell size={16} /> Notifications</Link>
          <Link href="/app/profile" aria-current={area === "profile" ? "page" : undefined}><UserRound size={16} /> Profile</Link>
        </div>}
        {pid && project && projectGroups.map((group) => <div key={group.label} className="workspace-links">
          <p>{group.label}</p>
          {group.items.filter((item) => item.show).map((item) => <Link key={item.slug}
            href={projectBase + (item.slug ? "/" + item.slug : "")} aria-current={activeSection === item.slug ? "page" : undefined}>
            <item.icon size={16} aria-hidden /> {item.name}
          </Link>)}
        </div>)}
      </nav>
      <div className="workspace-person"><span className="workspace-avatar">{initials}</span><div><strong>{user.name}</strong><small>{role ? ROLE_LABEL[role] : "Account"}</small></div></div>
    </>;
  }

  return <div className="workspace">
    <a href="#workspace-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:p-2">Skip to content</a>
    <aside className="workspace-sidebar" aria-label="Project navigation">{navigation()}</aside>
    <dialog aria-label="Workspace navigation" ref={drawer} className="workspace-drawer">
      <button className="workspace-close" type="button" onClick={() => drawer.current?.close()} aria-label="Close navigation"><X size={20} /></button>
      {navigation()}
    </dialog>
    <div className="min-w-0">
      <header className="workspace-header">
        <div className="flex min-w-0 items-center gap-3">
          <button className="workspace-menu" type="button" onClick={() => drawer.current?.showModal()} aria-label="Open navigation"><Menu size={20} /></button>
          <nav aria-label="Breadcrumb" className="workspace-crumbs">
            <Link href="/app/projects">Projects</Link><ChevronRight size={13} aria-hidden />
            {project && <><Link className="truncate" href={projectBase}>{project.name}</Link><ChevronRight size={13} aria-hidden /></>}
            <span className="truncate font-semibold text-ink">{pageLabel}{detailTicket && ticket ? " · IF-" + ticket.number : ""}</span>
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {project?.stagingUrl && <span className="workspace-env hidden sm:inline-flex"><span />Staging</span>}
          <Link href="/app/notifications" aria-label="Notifications" className="workspace-icon"><Bell size={17} aria-hidden /></Link>
          <div className="relative">
            <button type="button" aria-label={"Account menu for " + user.name} aria-expanded={accountOpen}
              className="workspace-avatar cursor-pointer" onClick={() => setAccountOpen(!accountOpen)}
              onKeyDown={(event) => { if (event.key === "Escape") setAccountOpen(false); }}>{initials}</button>
            {accountOpen && <div className="absolute right-0 top-full mt-2 w-52 rounded-lg border border-line bg-surface p-1 shadow-lg">
              <p className="truncate px-3 py-2 text-xs text-muted">{user.email}</p>
              <Link href="/app/profile" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-surface2"><UserRound size={15} /> Profile</Link>
              <button type="button" disabled={signingOut} onClick={signOut} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-surface2"><LogOut size={15} /> Sign out</button>
            </div>}
          </div>
        </div>
      </header>
      <main id="workspace-content" className="workspace-content">{children}</main>
    </div>
  </div>;
}
