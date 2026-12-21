import { Link } from "react-router-dom";
import type { Scenario } from "../types/contract";
import { uz } from "../i18n/uz";
import { useQuery } from "../data/hooks";
import { formatNumber } from "../lib/format";
import { ATTRIBUTION, GITHUB_URL, TEAM_NAME } from "../lib/project";
import { useSession } from "../state/store";
import { SyntheticBanner } from "../components/Shell";
import { VideoShowcase } from "../components/VideoShowcase";
import { Phoenix } from "../components/Phoenix";

const L = uz.landing;
const MEDIA = `${import.meta.env.BASE_URL}media/`;

const BRAND = `${import.meta.env.BASE_URL}brand/`;

/** A small blue dot: the list marker of the New Era look. */
function Dot({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-block size-2 shrink-0 rounded-full bg-gold shadow-[0_0_8px_rgb(47_155_255/0.7)] ${className}`}
      aria-hidden="true"
    />
  );
}

// Threads between scattered points: the link graph, quietly, behind the hero.
const POINTS: [number, number][] = [
  [80, 120],
  [210, 60],
  [330, 170],
  [470, 90],
  [600, 210],
  [720, 70],
  [860, 160],
  [990, 80],
  [1110, 190],
  [140, 300],
  [290, 360],
  [430, 280],
  [560, 390],
  [700, 320],
  [840, 400],
  [980, 300],
  [1120, 380],
];
const THREADS: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [0, 9],
  [9, 10],
  [10, 11],
  [11, 2],
  [11, 12],
  [12, 13],
  [13, 4],
  [13, 14],
  [14, 15],
  [15, 6],
  [15, 16],
  [16, 8],
  [12, 4],
  [10, 2],
];

function Threads() {
  return (
    <svg
      className="landing-threads pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 1200 460"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      {THREADS.map(([a, b], i) => {
        const p = POINTS[a]!;
        const q = POINTS[b]!;
        return (
          <line
            key={i}
            x1={p[0]}
            y1={p[1]}
            x2={q[0]}
            y2={q[1]}
            className={i % 4 === 0 ? "thread thread-live" : "thread"}
          />
        );
      })}
      {POINTS.map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r={i % 5 === 0 ? 3.5 : 2.2}
          className="thread-node"
        />
      ))}
    </svg>
  );
}

function TopBar({ cta }: { cta: { to: string; label: string } }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line-soft bg-ink/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-5 py-3">
        <Link to="/" className="flex items-center gap-2 text-text no-underline">
          <img
            src={`${BRAND}logo-64.png`}
            alt=""
            width={32}
            height={32}
            className="size-8"
          />
          <span className="font-cond text-[20px] font-semibold">
            {uz.app.name}
          </span>
        </Link>
        <nav
          aria-label={uz.app.name}
          className="hidden flex-1 gap-5 text-sm md:flex"
        >
          {[
            ["#video-qidiruv", L.showcase.nav],
            ["#muammo", L.navProblem],
            ["#yecim", L.navSolution],
            ["#video", L.navVideo],
            ["#xavfsizlik", L.navSecurity],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              onClick={(e) => jump(e, href!.slice(1))}
              className="text-dim no-underline hover:text-text"
            >
              {label}
            </a>
          ))}
        </nav>
        <Link to={cta.to} className="btn btn-primary ml-auto no-underline">
          {cta.label}
        </Link>
      </div>
    </header>
  );
}

// In-page anchors: the hash belongs to the router, so scroll by id instead of following "#id".
function jump(e: React.MouseEvent, id: string) {
  e.preventDefault();
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  el.focus({ preventScroll: true });
}

function Section({
  id,
  title,
  lead,
  children,
  className = "",
}: {
  id: string;
  title: string;
  lead?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      tabIndex={-1}
      aria-labelledby={`${id}-h`}
      className={`scroll-mt-20 py-16 outline-none md:py-20 ${className}`}
    >
      <div className="mx-auto max-w-6xl px-5">
        <h2
          id={`${id}-h`}
          className="max-w-3xl text-[28px] leading-tight md:text-[34px]"
        >
          {title}
        </h2>
        {lead && <p className="mt-3 max-w-2xl text-[17px] text-dim">{lead}</p>}
        <div className="mt-10">{children}</div>
      </div>
    </section>
  );
}

/** Card links: A's case, A's group on the graph, C's vehicle, D's mahalla (all from scenarios.json). */
function verbLinks(list: Scenario[] | undefined): (string | undefined)[] {
  const by = new Map((list ?? []).map((s) => [s.id, s]));
  const a = by.get("A");
  return [
    a?.entryRoute,
    a ? `/graf?ids=${encodeURIComponent(a.objectIds.join(","))}` : undefined,
    by.get("C")?.entryRoute,
    by.get("D")?.entryRoute,
  ];
}

function Numbers() {
  const manifest = useQuery("manifest", (c) => c.manifest());
  const regions = useQuery("regions", (c) => c.regions());
  const districts = useQuery("districts", (c) => c.districts());
  if (manifest.status !== "ready") return null;
  const c = manifest.data.counts;
  const objects = Object.entries(c)
    .filter(([k]) => k !== "links" && k !== "events")
    .reduce((a, [, v]) => a + (v ?? 0), 0);
  const items = [
    [c.person ?? 0, L.numPersons],
    [objects, L.numObjects],
    [c.links, L.numLinks],
    [c.events, L.numEvents],
  ] as const;
  return (
    <>
      <dl className="m-0 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line-soft bg-line-soft md:grid-cols-4">
        {items.map(([n, label]) => (
          <div
            key={label}
            className="flex flex-col-reverse justify-end bg-panel px-5 py-5"
          >
            <dt className="mt-2 text-dim">{label}</dt>
            <dd className="num m-0 font-cond text-[40px] leading-none font-semibold">
              {formatNumber(n)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 max-w-3xl text-[13px] text-faint">
        {L.numPersonsNote}
      </p>
      {regions.status === "ready" && districts.status === "ready" && (
        <p className="num mt-4 text-[17px] text-dim">
          {L.admin(
            formatNumber(regions.data.length),
            formatNumber(districts.data.length),
            formatNumber(c.mahalla ?? 0),
          )}
        </p>
      )}
    </>
  );
}

export function Landing() {
  const role = useSession((s) => s.role);
  const scenarios = useQuery("scenarios", (c) => c.scenarios());
  const links = verbLinks(scenarios.data);
  const cta = role
    ? { to: "/", label: L.ctaDashboard }
    : { to: "/kirish", label: L.ctaDemo };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-ink">
      <SyntheticBanner text={uz.app.bannerVideo} />
      <div className="min-h-0 flex-1 overflow-y-auto" id="landing-scroll">
        <TopBar cta={cta} />
        <main>
          {/* 1. Hero */}
          <section className="relative overflow-hidden border-b border-line-soft">
            <Threads />
            <div className="relative mx-auto grid max-w-6xl items-center gap-6 px-5 pt-10 pb-16 md:grid-cols-[minmax(0,1fr)_minmax(0,520px)] md:pt-20 md:pb-24">
              <Phoenix className="mx-auto w-[260px] md:order-2 md:w-[520px]" />
              <div className="min-w-0">
                <p className="m-0">
                  <span className="inline-flex items-center gap-2 rounded-full border border-gold/60 bg-gold/10 px-3 py-1 text-[14px] font-medium text-gold">
                    <Dot />
                    {L.heroPill}
                  </span>
                </p>
                <h1 className="mt-6 flex items-center gap-4 font-cond text-[64px] leading-none font-semibold tracking-tight md:text-[104px]">
                  {uz.app.name}
                </h1>
                <p className="mt-5 max-w-2xl text-[20px] leading-snug text-text md:text-[26px]">
                  {L.heroSub}
                </p>
                <div className="mt-9 flex flex-wrap gap-3">
                  <Link
                    to={cta.to}
                    className="btn btn-primary px-5 py-2.5 text-[16px] no-underline"
                  >
                    {cta.label}
                  </Link>
                  <a
                    href="#video"
                    onClick={(e) => jump(e, "video")}
                    className="btn px-5 py-2.5 text-[16px] no-underline"
                  >
                    {L.ctaVideo}
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* Video search showpiece, right under the hero. */}
          <VideoShowcase onHow={(e) => jump(e, "xavfsizlik")} />

          {/* 2. Problem */}
          <Section id="muammo" title={L.problemTitle}>
            <dl className="m-0 grid gap-8 md:grid-cols-3">
              {L.problemStats.map((s) => (
                <div
                  key={s.value}
                  className="flex flex-col-reverse justify-end border-l-2 border-gold/70 pl-5"
                >
                  <dt className="mt-2 max-w-[18rem] text-[17px] text-dim">
                    {s.label}
                  </dt>
                  <dd className="num m-0 font-cond text-[48px] leading-none font-semibold md:text-[56px]">
                    {s.value}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-8 text-[13px] text-faint">{L.problemSources}</p>
          </Section>

          {/* 3. Decree band */}
          <section aria-label="PF-241" className="bg-gold text-ink">
            <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-10 md:flex-row md:items-center md:gap-10 md:py-12">
              <p className="m-0 flex-1 font-cond text-[24px] leading-snug font-semibold md:text-[28px]">
                {L.decree}
              </p>
              <ol className="m-0 flex list-none flex-wrap gap-2 p-0 md:flex-col">
                {L.decreeSteps.map((s) => (
                  <li
                    key={s}
                    className="num rounded-md border border-ink/30 px-3 py-1.5 text-[15px] font-semibold whitespace-nowrap"
                  >
                    {s}
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* 4. Solution */}
          <Section id="yecim" title={L.solutionTitle} lead={L.solutionLead}>
            <ol className="m-0 grid list-none gap-6 p-0 md:grid-cols-2">
              {L.verbs.map((v, i) => (
                <li
                  key={v.title}
                  className="flex flex-col overflow-hidden rounded-lg border border-line-soft bg-panel/60"
                >
                  <img
                    src={`${MEDIA}${v.image}.webp`}
                    alt={v.alt}
                    width={960}
                    height={540}
                    loading="lazy"
                    decoding="async"
                    className="block aspect-[16/9] w-full border-b border-line-soft object-cover object-top"
                  />
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="flex items-baseline gap-3 text-[22px]">
                      <span className="num font-cond text-gold">{i + 1}</span>
                      {v.title}
                    </h3>
                    <p className="mt-2 mb-4 flex-1 text-dim">{v.text}</p>
                    {links[i] && (
                      <Link
                        to={links[i]!}
                        className="self-start text-[15px] font-medium text-gold"
                      >
                        {L.tryScenario}
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </Section>

          {/* 5. Video */}
          <Section
            id="video"
            title={L.videoTitle}
            lead={L.videoLead}
            className="border-y border-line-soft bg-deck"
          >
            <video
              controls
              preload="none"
              poster={`${MEDIA}semurg-demo-poster.jpg`}
              className="block aspect-video w-full rounded-lg border border-line-soft bg-ink"
              aria-label={L.videoLabel}
            >
              <source src={`${MEDIA}semurg-demo-720p.mp4`} type="video/mp4" />
            </video>
          </Section>

          {/* 6. Security */}
          <Section id="xavfsizlik" title={L.securityTitle}>
            <ul className="m-0 grid list-none gap-x-10 gap-y-5 p-0 md:grid-cols-2">
              {L.security.map((t) => (
                <li key={t} className="flex gap-3 text-[17px]">
                  <Dot className="mt-2.5" />
                  {t}
                </li>
              ))}
            </ul>
          </Section>

          {/* 7. Numbers */}
          <Section
            id="raqamlar"
            title={L.numbersTitle}
            lead={L.numbersLead}
            className="border-t border-line-soft"
          >
            <Numbers />
          </Section>

          {/* 8. Roadmap */}
          <Section
            id="yol"
            title={L.roadmapTitle}
            className="border-t border-line-soft"
          >
            <ol className="m-0 grid list-none gap-0 p-0 md:grid-cols-4">
              {L.roadmap.map((r, i) => (
                <li
                  key={r.when}
                  className="relative border-l-2 border-line pb-6 pl-5 md:border-t-2 md:border-l-0 md:pt-5 md:pb-0 md:pl-0"
                >
                  <span
                    className={`absolute -left-[7px] top-0 size-3 rounded-full md:-top-[7px] md:left-0 ${i === 0 ? "bg-gold" : "border-2 border-line bg-ink"}`}
                    aria-hidden="true"
                  />
                  <div
                    className={`num font-cond text-[28px] leading-none font-semibold ${i === 0 ? "text-gold" : ""}`}
                  >
                    {r.when}
                  </div>
                  <div className="mt-1 text-[17px] text-dim">{r.what}</div>
                </li>
              ))}
            </ol>
          </Section>
        </main>

        {/* 9. Footer */}
        <footer className="border-t border-line-soft bg-deck">
          <div className="mx-auto grid max-w-6xl gap-6 px-5 py-10 text-sm md:grid-cols-[1fr_auto]">
            <div className="space-y-2">
              <p className="m-0 flex items-center gap-2 font-medium text-text">
                <img
                  src={`${BRAND}logo-32.png`}
                  alt=""
                  width={24}
                  height={24}
                  className="size-6"
                />
                {L.footerEvent}
              </p>
              <p className="m-0 text-dim">
                {L.footerTeam}: {TEAM_NAME}
              </p>
              <p className="m-0 text-gold">{L.footerSynthetic}</p>
              <p className="m-0 text-[12px] text-faint">{ATTRIBUTION}</p>
            </div>
            <div className="flex flex-col items-start gap-2 md:items-end">
              <a href={GITHUB_URL} className="text-text" rel="noopener">
                {L.footerCode}: GitHub
              </a>
              <Link to={cta.to} className="text-gold">
                {cta.label}
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
