"use client";

import clsx from "clsx";
import { useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, GitMerge, GitPullRequest, ShieldCheck, TerminalSquare } from "lucide-react";

/** Static walk-through of one checkout bug, from annotated report to client sign-off. No live data. */
const STEPS = [
  { id: "report", label: "Report", title: "A tester circles the broken button", text: "One click on the staging site captures the screen. The tester draws a box, blurs anything private and sends it." },
  { id: "triage", label: "Triage", title: "The developer gets the evidence, not a guess", text: "The ticket arrives with the page, browser, console error and the failing request already attached." },
  { id: "retest", label: "Retest", title: "The merged fix returns for a retest", text: "When the linked pull request merges, the ticket becomes Resolved and the tester verifies it or reopens it." },
  { id: "signoff", label: "Sign-off", title: "The client approves one exact commit", text: "With no blocking tickets left, the client approves the build. The decision is stored against the commit." },
] as const;

function Window({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={clsx("overflow-hidden rounded-xl border border-line bg-surface shadow-[0_18px_40px_-24px_rgba(20,28,40,.45)]", className)}>
      <div className="flex items-center gap-2 border-b border-line bg-surface2 px-3 py-2">
        <span className="flex gap-1" aria-hidden="true"><i className="size-2 rounded-full bg-line" /><i className="size-2 rounded-full bg-line" /><i className="size-2 rounded-full bg-line" /></span>
        <span className="truncate text-xs text-muted">{title}</span>
      </div>
      {children}
    </div>
  );
}

function Shop({ annotated }: { annotated?: boolean }) {
  return (
    <div className="relative bg-[#f4f6fb] p-4 text-[#1c2535]">
      <p className="text-sm font-semibold">Checkout</p>
      <div className="mt-2 w-3/5 rounded-md bg-white p-3 text-[11px] shadow-sm">
        <p>Order total: $48.00</p>
        <div className="mt-6 inline-block rounded bg-[#3b6cf6] px-3 py-1.5 text-[11px] font-medium text-white">Pay now</div>
      </div>
      {annotated && <>
        <span className="absolute left-[18px] top-[82px] h-[42px] w-[88px] rounded-md border-[3px] border-[#e5484d]" />
        <span className="absolute left-[102px] top-[70px] grid size-5 place-items-center rounded-full bg-[#e5484d] text-[10px] font-bold text-white">1</span>
        <span className="absolute right-4 top-4 h-4 w-20 rounded bg-slate-400/70" title="Blurred" />
      </>}
    </div>
  );
}

function ReportStep() {
  return (
    <div className="grid gap-3 md:grid-cols-[1.25fr_1fr]">
      <Window title="shop.acme-staging.test/checkout"><Shop annotated /></Window>
      <div className="rounded-xl border border-line bg-surface p-3 text-xs">
        <p className="text-sm font-semibold">Report an issue</p>
        <p className="mt-2 text-muted">What happened?</p>
        <p className="mt-1 rounded-md border border-line px-2 py-1.5">Pay now does nothing on mobile</p>
        <p className="mt-2 text-muted">Severity</p>
        <div className="mt-1 flex gap-1.5"><span className="rounded-full bg-surface2 px-2 py-0.5">Medium</span><span className="rounded-full bg-warnsoft px-2 py-0.5 font-medium text-warn">High</span><span className="rounded-full bg-surface2 px-2 py-0.5">Blocker</span></div>
        <p className="mt-3 text-muted">Added automatically</p>
        <ul className="mt-1 space-y-1">
          {["Page /checkout", "360 × 640, Chrome 126", "1 console error", "1 failed request"].map((t) => <li key={t} className="flex items-center gap-1.5"><Check className="h-3 w-3 text-ok" aria-hidden="true" />{t}</li>)}
        </ul>
        <span className="release-accent mt-3 inline-flex rounded-md px-3 py-1.5 font-semibold">Send report</span>
      </div>
    </div>
  );
}

function TriageStep() {
  return (
    <div className="grid gap-3 md:grid-cols-[1.25fr_1fr]">
      <Window title="IF-1 · Pay now button does nothing">
        <Shop annotated />
        <div className="space-y-1.5 border-t border-line p-3 font-mono text-[11px]">
          <p className="flex items-start gap-2"><TerminalSquare className="mt-0.5 h-3 w-3 shrink-0 text-danger" aria-hidden="true" /><span>TypeError: Cannot read properties of undefined (reading &apos;submit&apos;)</span></p>
          <p className="flex items-start gap-2"><span className="mt-0.5 shrink-0 rounded bg-dangersoft px-1 text-danger">500</span><span>POST /api/orders · 412 ms</span></p>
        </div>
      </Window>
      <div className="rounded-xl border border-line bg-surface p-3 text-xs">
        <div className="flex items-center justify-between"><span className="id-chip text-muted">IF-1</span><span className="rounded-full bg-warnsoft px-2 py-0.5 font-medium text-warn">High</span></div>
        <dl className="mt-3 space-y-2">
          <div className="flex justify-between"><dt className="text-muted">Status</dt><dd className="font-medium">In progress</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Assignee</dt><dd className="font-medium">Dev Rahman</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Build</dt><dd className="font-medium">Sprint 2: checkout</dd></div>
        </dl>
        <p className="mt-3 flex items-center gap-1.5 rounded-md bg-surface2 px-2 py-1.5"><GitPullRequest className="h-3.5 w-3.5" aria-hidden="true" /><span className="id-chip">fix/pay-button · PR #12</span></p>
      </div>
    </div>
  );
}

function Stepper({ current }: { current: number }) {
  const names = ["Open", "In progress", "Resolved", "Verified"];
  return (
    <ol className="flex items-center gap-1 text-[11px]" aria-label="Ticket status">
      {names.map((n, i) => (
        <li key={n} className="flex flex-1 items-center gap-1">
          <span className={clsx("grid size-5 place-items-center rounded-full font-bold", i <= current ? "bg-lime text-[#1c2a0a]" : "bg-surface2 text-muted")}>{i < current ? <Check className="h-3 w-3" aria-hidden="true" /> : i + 1}</span>
          <span className={clsx(i === current ? "font-semibold" : "text-muted")}>{n}</span>
          {i < names.length - 1 && <span className="h-px flex-1 bg-line" aria-hidden="true" />}
        </li>
      ))}
    </ol>
  );
}

function RetestStep() {
  return (
    <div className="grid gap-3 md:grid-cols-[1.25fr_1fr]">
      <div className="rounded-xl border border-line bg-surface p-3 text-xs">
        <div className="mb-3 flex items-center gap-2 rounded-md bg-surface2 px-2 py-1.5"><GitMerge className="h-4 w-4 text-ok" aria-hidden="true" /><span>PR #12 merged on GitHub. IF-1 moved to Resolved automatically.</span></div>
        <Stepper current={2} />
        <p className="mt-4 text-sm font-semibold">Ready for retest</p>
        <p className="mt-1 text-muted">Open the staging build, press Pay now, and confirm the order is created.</p>
        <div className="mt-3 flex gap-2"><span className="rounded-md bg-brand px-3 py-1.5 font-medium text-white">Verify fix</span><span className="rounded-md border border-line px-3 py-1.5 font-medium">Reopen</span></div>
      </div>
      <Window title="Pay now · after the fix">
        <div className="bg-[#f4f6fb] p-4 text-[11px] text-[#1c2535]"><p className="font-semibold">Order confirmed</p><p className="mt-1">Thanks, your order #2041 is on its way.</p><div className="mt-4 inline-flex items-center gap-1 rounded bg-[#17753f] px-2 py-1 font-medium text-white"><Check className="h-3 w-3" aria-hidden="true" />Paid</div></div>
      </Window>
    </div>
  );
}

function SignoffStep() {
  return (
    <div className="grid gap-3 md:grid-cols-[1.25fr_1fr]">
      <div className="release-surface rounded-xl p-4 text-xs">
        <p className="text-slate-300">Build review</p>
        <p className="font-display mt-1 text-xl font-bold">Sprint 2: checkout</p>
        <p className="id-chip mt-1 text-slate-300">release/sprint-2 · 9f8e7d6c5b</p>
        <ul className="mt-4 space-y-2">
          {["Test run: 12 of 12 cases recorded", "Verification: no blocking tickets", "Client decision: waiting for Cora"].map((t, i) => (
            <li key={t} className="flex items-center gap-2"><span className={clsx("grid size-5 place-items-center rounded-full", i < 2 ? "release-accent" : "bg-slate-600")}>{i < 2 ? <Check className="h-3 w-3" aria-hidden="true" /> : <ArrowRight className="h-3 w-3" aria-hidden="true" />}</span>{t}</li>
          ))}
        </ul>
      </div>
      <div className="rounded-xl border border-line bg-surface p-3 text-xs">
        <p className="text-sm font-semibold">Your decision</p>
        <p className="mt-1 text-muted">Approval is recorded with your name, the time and the commit.</p>
        <span className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 font-medium text-white"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />Approve build</span>
        <p className="mt-4 rounded-md bg-oksoft px-2 py-2 text-ok"><strong>Approved</strong> by Cora Client · commit 9f8e7d6</p>
      </div>
    </div>
  );
}

export function JourneyDemo() {
  const [step, setStep] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = STEPS[step];
  const move = (i: number) => { setStep(i); tabs.current[i]?.focus(); };
  return (
    <div className="rounded-2xl border border-line bg-surface2/60 p-3 sm:p-4">
      <div role="tablist" aria-label="Checkout bug journey" className="grid grid-cols-4 gap-1 rounded-xl bg-surface p-1"
        onKeyDown={(e) => {
          const n = e.key === "ArrowRight" ? (step + 1) % 4 : e.key === "ArrowLeft" ? (step + 3) % 4 : e.key === "Home" ? 0 : e.key === "End" ? 3 : -1;
          if (n >= 0) { e.preventDefault(); move(n); }
        }}>
        {STEPS.map((s, i) => (
          <button key={s.id} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={"journey-tab-" + s.id} aria-selected={step === i} aria-controls="journey-panel"
            tabIndex={step === i ? 0 : -1} onClick={() => setStep(i)}
            className={clsx("rounded-lg px-2 py-2 text-sm font-semibold transition-colors", step === i ? "bg-brand text-white" : "text-muted hover:bg-surface2 hover:text-ink")}>
            <span className="mr-1.5 hidden text-xs opacity-70 sm:inline">{i + 1}</span>{s.label}
          </button>
        ))}
      </div>
      <div id="journey-panel" role="tabpanel" aria-labelledby={"journey-tab-" + current.id} className="mt-3">
        <div className="mb-3 px-1">
          <h3 className="font-display text-lg font-bold tracking-tight">{current.title}</h3>
          <p className="mt-0.5 text-sm text-muted">{current.text}</p>
        </div>
        <div key={current.id} className="anim-pop" aria-hidden="true">
          {step === 0 ? <ReportStep /> : step === 1 ? <TriageStep /> : step === 2 ? <RetestStep /> : <SignoffStep />}
        </div>
        <div className="mt-3 flex items-center justify-between px-1 text-xs text-muted">
          <span>Illustration of one demo bug. Sign in to explore the real data.</span>
          {step < 3 && <button type="button" onClick={() => setStep(step + 1)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-ink hover:bg-surface2">Next: {STEPS[step + 1].label}<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></button>}
        </div>
      </div>
    </div>
  );
}
