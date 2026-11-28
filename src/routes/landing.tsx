import {
  ArrowRight,
  Check,
  GitBranch,
  MonitorPlay,
  Terminal,
  Workflow,
} from "lucide-react";
import { Link } from "react-router";
import { ExelynLockup } from "#/components/brand/exelyn-logo";
import { useAuth } from "#/lib/auth";
import { useDocumentTitle } from "#/hooks/use-document-title";

const features = [
  {
    icon: Terminal,
    title: "Agents that show their work",
    body: "Every thought, file read, and edit streams into a collapsible trace, so you review the reasoning instead of trusting a summary.",
  },
  {
    icon: MonitorPlay,
    title: "Live preview beside the chat",
    body: "Replies that produce HTML render in an isolated canvas. Switch to code, diff the change, then push when you are happy.",
  },
  {
    icon: GitBranch,
    title: "Repository-native",
    body: "Connect a GitHub repository and branch once. The agent reads the tree, stages edits, and commits only after you approve.",
  },
];

const steps = [
  {
    title: "Describe the change",
    body: "Ask in plain language. The agent plans the work and publishes the checklist before touching a file.",
  },
  {
    title: "Watch it execute",
    body: "Traces and diffs appear as the agent reads, edits, and verifies. Nothing is hidden behind a spinner.",
  },
  {
    title: "Review and ship",
    body: "Inspect the preview and the diff, then push to your branch or open a pull request from the same panel.",
  },
];

const trace = [
  {
    label: "Thought",
    detail: "Rewrite the hero to matte panels",
    tone: "text",
  },
  { label: "Read File", detail: "src/routes/landing.tsx", tone: "text" },
  { label: "Edit File", detail: "src/routes/landing.tsx", tone: "diff" },
  { label: "Verify", detail: "npm run build", tone: "text" },
];

export default function Landing() {
  useDocumentTitle("EXELYN AI — agent canvas");
  const { configured, loading } = useAuth();
  const signedIn = configured && !loading;

  return (
    <div className="min-h-dvh bg-[#0B0B0D] text-[#EDEDF0] antialiased selection:bg-white/15">
      <header className="sticky top-0 z-30 border-b border-[#1C1C20] bg-[#0B0B0D]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-5">
          <Link
            to="/"
            aria-label="EXELYN AI home"
            className="flex items-center"
          >
            <ExelynLockup className="text-white" markSize={20} />
          </Link>
          <nav className="flex items-center gap-1.5 text-sm">
            <a
              href="#how-it-works"
              className="hidden rounded-lg px-3 py-1.5 text-[#9A9AA3] transition-colors hover:text-white sm:block"
            >
              How it works
            </a>
            <Link
              to="/login"
              className="rounded-lg px-3 py-1.5 text-[#C9C9D1] transition-colors hover:text-white"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              className="rounded-lg bg-[#EDEDF0] px-3.5 py-1.5 font-medium text-[#0B0B0D] transition-colors hover:bg-white"
            >
              Get started
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_-10%,rgba(255,255,255,0.08),transparent_70%)]" />
          <div className="relative mx-auto w-full max-w-6xl px-5 pb-16 pt-16 sm:pt-24">
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#242429] bg-[#121215] px-3 py-1 text-[11px] uppercase tracking-[0.14em] text-[#9A9AA3]">
                Agent canvas
                <span className="size-1 rounded-full bg-emerald-400/80" />
              </span>
              <h1 className="mt-6 text-balance text-[clamp(2rem,5vw,3.35rem)] font-semibold leading-[1.06] tracking-[-0.03em]">
                Your codebase, worked by an agent you can watch.
              </h1>
              <p className="mx-auto mt-5 max-w-xl text-pretty text-[15px] leading-relaxed text-[#9A9AA3]">
                EXELYN AI pairs a coding agent with a live preview, an execution
                trace, and a GitHub connection. Describe the change, review the
                diff, ship it from the same screen.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
                <Link
                  to={signedIn ? "/conversations" : "/register"}
                  className="group inline-flex h-10 items-center gap-2 rounded-xl bg-[#EDEDF0] px-5 text-sm font-medium text-[#0B0B0D] transition-colors hover:bg-white"
                >
                  {signedIn ? "Open workspace" : "Start for free"}
                  <ArrowRight
                    size={15}
                    className="transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex h-10 items-center rounded-xl border border-[#242429] px-5 text-sm text-[#C9C9D1] transition-colors hover:border-[#3A3A42] hover:text-white"
                >
                  See how it works
                </a>
              </div>
            </div>

            <div className="mx-auto mt-14 max-w-4xl overflow-hidden rounded-2xl border border-[#242429] bg-[#0E0E11] shadow-[0_40px_120px_rgba(0,0,0,0.65)]">
              <div className="flex items-center gap-2 border-b border-[#1C1C20] px-3 py-2">
                <span className="size-2 rounded-full bg-[#2E2E34]" />
                <span className="size-2 rounded-full bg-[#2E2E34]" />
                <span className="size-2 rounded-full bg-[#2E2E34]" />
                <span className="ml-2 truncate font-mono text-[10px] text-[#5C5C66]">
                  exelyn-labs/exelyn-ai · main
                </span>
                <span className="ml-auto rounded-md border border-[#242429] px-2 py-0.5 text-[10px] text-[#9A9AA3]">
                  agent run
                </span>
              </div>
              <div className="grid gap-0 md:grid-cols-[1.15fr_1fr]">
                <div className="border-b border-[#1C1C20] p-4 md:border-b-0 md:border-r">
                  <div className="flex items-center gap-2 text-[11px] text-[#9A9AA3]">
                    <Workflow
                      size={13}
                      className="text-[#71717A]"
                      aria-hidden
                    />
                    Execution trace
                  </div>
                  <ul className="mt-3 space-y-1.5">
                    {trace.map((step) => (
                      <li
                        key={step.label}
                        className="rounded-lg border border-[#242429] bg-[#121215] px-2.5 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#D7D7DE]">
                            {step.label}
                          </span>
                          <span className="truncate font-mono text-[10px] text-[#71717A]">
                            {step.detail}
                          </span>
                        </div>
                        {step.tone === "diff" ? (
                          <pre className="mt-2 overflow-hidden rounded-md bg-[#0B0B0D] p-2 font-mono text-[10px] leading-relaxed">
                            <div className="text-red-300/90">
                              - backdrop-blur-xl bg-white/[0.04]
                            </div>
                            <div className="text-emerald-300/90">
                              + bg-[#121215] border-[#242429]
                            </div>
                          </pre>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#242429] bg-[#121215] px-2.5 py-2">
                    <span className="text-[10px] text-[#71717A]">Todos</span>
                    <span className="text-[10px] text-[#C9C9D1]">
                      3/4 · updating panels
                    </span>
                    <span className="ml-auto h-1 w-16 overflow-hidden rounded-full bg-[#242429]">
                      <span className="block h-full w-3/4 rounded-full bg-[#EDEDF0]" />
                    </span>
                  </div>
                </div>
                <div className="bg-[#08080A] p-4">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#9A9AA3]">
                    <MonitorPlay
                      size={13}
                      className="text-[#71717A]"
                      aria-hidden
                    />
                    Live preview
                    <span className="ml-auto rounded border border-[#242429] px-1.5 py-0.5 text-[10px]">
                      Desktop
                    </span>
                  </div>
                  <div className="mt-3 space-y-2 rounded-lg border border-[#242429] bg-[#0B0B0D] p-3">
                    <div className="h-2 w-24 rounded-full bg-[#242429]" />
                    <div className="h-2 w-full rounded-full bg-[#1C1C20]" />
                    <div className="h-2 w-4/5 rounded-full bg-[#1C1C20]" />
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {[0, 1, 2].map((i) => (
                        <div
                          key={i}
                          className="h-12 rounded-md border border-[#242429] bg-[#121215]"
                        />
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#EDEDF0] px-2 py-1 text-[10px] font-medium text-[#0B0B0D]">
                      <GitBranch size={11} aria-hidden />
                      Push to GitHub
                    </span>
                    <span className="text-[10px] text-[#5C5C66]">
                      needs approval
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-5 py-14">
          <div className="grid gap-3 sm:grid-cols-3">
            {features.map((feature) => (
              <article
                key={feature.title}
                className="rounded-2xl border border-[#242429] bg-[#121215] p-5"
              >
                <feature.icon
                  size={18}
                  className="text-[#C9C9D1]"
                  aria-hidden
                />
                <h2 className="mt-3 text-sm font-semibold tracking-tight">
                  {feature.title}
                </h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#9A9AA3]">
                  {feature.body}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section
          id="how-it-works"
          className="border-y border-[#1C1C20] bg-[#0E0E11]"
        >
          <div className="mx-auto w-full max-w-6xl px-5 py-14">
            <h2 className="text-center text-xl font-semibold tracking-tight">
              Three steps, no hidden state
            </h2>
            <ol className="mt-8 grid gap-3 md:grid-cols-3">
              {steps.map((step, index) => (
                <li
                  key={step.title}
                  className="rounded-2xl border border-[#242429] bg-[#121215] p-5"
                >
                  <span className="inline-flex size-6 items-center justify-center rounded-full border border-[#242429] text-[11px] text-[#9A9AA3]">
                    {index + 1}
                  </span>
                  <h3 className="mt-3 text-sm font-semibold">{step.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#9A9AA3]">
                    {step.body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-5 py-16">
          <div className="flex flex-col items-center gap-4 rounded-3xl border border-[#242429] bg-[#121215] px-6 py-10 text-center">
            <h2 className="text-xl font-semibold tracking-tight">
              Bring your repository. Keep the review.
            </h2>
            <p className="max-w-md text-[13px] leading-relaxed text-[#9A9AA3]">
              Create an account, connect a branch, and let the agent propose the
              change. You approve every commit.
            </p>
            <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-[#71717A]">
              {["Supabase auth", "Vercel hosted", "Octokit commits"].map(
                (item) => (
                  <li key={item} className="inline-flex items-center gap-1.5">
                    <Check
                      size={12}
                      className="text-emerald-400/80"
                      aria-hidden
                    />
                    {item}
                  </li>
                ),
              )}
            </ul>
            <Link
              to={signedIn ? "/conversations" : "/register"}
              className="mt-1 inline-flex h-10 items-center gap-2 rounded-xl bg-[#EDEDF0] px-5 text-sm font-medium text-[#0B0B0D] transition-colors hover:bg-white"
            >
              {signedIn ? "Open workspace" : "Create your account"}
              <ArrowRight size={15} aria-hidden />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#1C1C20]">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-5 py-6 text-[11px] text-[#5C5C66] sm:flex-row">
          <span>© {new Date().getFullYear()} EXELYN AI</span>
          <span className="flex items-center gap-4">
            <Link to="/login" className="transition-colors hover:text-white">
              Sign in
            </Link>
            <Link to="/register" className="transition-colors hover:text-white">
              Create account
            </Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
