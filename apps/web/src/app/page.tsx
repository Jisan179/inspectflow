import Link from "next/link";
import { ArrowRight, BadgeCheck, Camera, ClipboardCheck, Code2, FileSearch, GitMerge, Lock, Server, UserCheck } from "lucide-react";
import { Logo } from "@/components/ui";
import { LandingNav } from "@/components/landing-nav";
import { JourneyDemo } from "@/components/journey-demo";

const roles = [
  { demo: "tester", icon: ClipboardCheck, title: "Testers", text: "Report from the page you are testing and come back to verify the fix.", points: ["Annotate and blur before sending", "Follow your own reports", "Verify a fix or reopen it"] },
  { demo: "dev", icon: Code2, title: "Developers", text: "Open a ticket and start fixing instead of asking what happened.", points: ["Console errors and failed requests", "Branch and pull request links", "Auto-resolve when the PR merges"] },
  { demo: "client", icon: UserCheck, title: "Clients", text: "See what blocks a release and approve it without a status meeting.", points: ["Plain blocker list per build", "Approve or request changes", "Decision stored with the commit"] },
] as const;

const features = [
  { icon: Camera, title: "Annotated screenshots", text: "Arrows, boxes and irreversible blur, drawn before the image leaves the browser." },
  { icon: FileSearch, title: "Failed-request viewer", text: "The exact 500 response, method and URL behind a vague report like “checkout is broken”." },
  { icon: GitMerge, title: "GitHub linked", text: "Signed webhooks resolve tickets when the linked pull request merges. Replays are ignored." },
  { icon: BadgeCheck, title: "Formal build sign-off", text: "Clients approve a specific commit. A build with a blocking ticket cannot be approved." },
  { icon: Lock, title: "Private by design", text: "Tokens, cookies and passwords are stripped. Screenshots sit in private storage behind expiring links." },
  { icon: Server, title: "Free to self-host", text: "Node, PostgreSQL and any S3-compatible bucket. Runs on free tiers for small teams." },
];

export default function Home() {
  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:p-2">Skip to content</a>
      <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur">
        <nav className="relative mx-auto flex max-w-7xl items-center justify-between px-4 py-3" aria-label="Main">
          <Link href="/" aria-label="InspectFlow home"><Logo /></Link>
          <LandingNav />
        </nav>
      </header>

      <main id="main">
        <section id="how" className="mx-auto grid max-w-7xl scroll-mt-16 items-center gap-10 px-4 pb-16 pt-10 lg:grid-cols-[minmax(0,.85fr)_minmax(0,1.15fr)] lg:pt-16">
          <div>
            <h1 className="text-4xl font-bold leading-[1.05] sm:text-5xl xl:text-6xl">Bug reports developers can reproduce. Builds clients can sign.</h1>
            <p className="mt-5 max-w-lg text-lg text-muted">
              InspectFlow turns “the button is broken” into a ticket with a screenshot, the console error and the failing request. It follows the fix through a retest and
              ends with your client approving one exact commit.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/login?demo=lead" className="release-surface inline-flex items-center gap-2 rounded-lg px-5 py-3 font-semibold transition-transform hover:-translate-y-0.5">
                Explore the live demo <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href="/register" className="inline-flex items-center rounded-lg border border-line bg-surface px-5 py-3 font-medium hover:border-muted hover:bg-surface2">
                Create a project
              </Link>
            </div>
            <p className="mt-3 text-sm text-muted">The demo opens a sample shop project with fictional people and data.</p>
          </div>
          <JourneyDemo />
        </section>

        <section id="roles" className="scroll-mt-16 border-y border-line bg-surface">
          <div className="mx-auto max-w-7xl px-4 py-16">
            <h2 className="font-display max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">One release, three people who need different things</h2>
            <p className="mt-2 max-w-xl text-muted">Each role sees only what it can act on. Open the demo as any of them.</p>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {roles.map((r) => (
                <article key={r.title} className="flex flex-col rounded-2xl border border-line bg-bg p-6">
                  <span className="grid size-10 place-items-center rounded-xl bg-brandsoft text-ink"><r.icon className="h-5 w-5" aria-hidden="true" /></span>
                  <h3 className="font-display mt-4 text-xl font-bold tracking-tight">{r.title}</h3>
                  <p className="mt-1 text-sm text-muted">{r.text}</p>
                  <ul className="mt-4 space-y-2 text-sm">
                    {r.points.map((p) => <li key={p} className="flex gap-2"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-ink" aria-hidden="true" />{p}</li>)}
                  </ul>
                  <Link href={"/login?demo=" + r.demo} className="mt-auto inline-flex items-center gap-1.5 pt-6 text-sm font-semibold hover:underline">
                    Open the demo as {r.title.slice(0, -1).toLowerCase()} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-7xl scroll-mt-16 px-4 py-16">
          <h2 className="font-display max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Everything a small team needs to ship with proof</h2>
          <p className="mt-2 max-w-xl text-muted">Built for agencies, freelancers and student teams who test on a staging server before launch.</p>
          <div className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="border-t border-line pt-4">
                <f.icon className="mb-3 h-5 w-5" aria-hidden="true" />
                <h3 className="font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm text-muted">{f.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-20">
          <div className="release-surface rounded-3xl px-6 py-14 text-center sm:px-12">
            <h2 className="font-display mx-auto max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Ready to stop chasing screenshots on WhatsApp?</h2>
            <p className="mx-auto mt-3 max-w-xl text-slate-300">Create a project, paste one script tag and send your tester the link.</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link href="/register" className="release-accent inline-flex items-center gap-2 rounded-lg px-5 py-3 font-semibold">Get started free <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
              <Link href="/login?demo=lead" className="inline-flex items-center rounded-lg border border-slate-500 px-5 py-3 font-medium hover:bg-slate-700">Explore the live demo</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-muted">
          <Logo size={22} />
          <p>University software engineering project. Original design, not affiliated with any commercial product.</p>
        </div>
      </footer>
    </div>
  );
}
