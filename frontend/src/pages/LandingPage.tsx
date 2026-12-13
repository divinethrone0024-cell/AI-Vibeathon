
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  AudioWaveform,
  Bell,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Eye,
  Fingerprint,
  Layers3,
  Menu,
  Network,
  ScanEye,
  Shield,
  ShieldCheck,
  Sparkles,
  Target,
  Video,
  Workflow,
  X,
  Zap,
} from "lucide-react";

const navItems = [
  { label: "Home", id: "home" },
  { label: "Platform", id: "platform" },
  { label: "Features", id: "features" },
  { label: "How it works", id: "how-it-works" },
  { label: "Support", id: "support" },
];

const features = [
  {
    icon: Video,
    number: "01",
    title: "Intelligent Video Analytics",
    description:
      "Analyze video streams with computer vision to identify people, vehicles, objects and important activity.",
    tag: "VIDEO INTELLIGENCE",
  },
  {
    icon: Workflow,
    number: "02",
    title: "Visual Workflow Studio",
    description:
      "Build configurable video-analysis pipelines using a visual node-based workflow editor.",
    tag: "WORKFLOW AUTOMATION",
  },
  {
    icon: AudioWaveform,
    number: "03",
    title: "Audio Intelligence",
    description:
      "Bring audio event analysis into your monitoring environment and surface meaningful sound events.",
    tag: "AUDIO ANALYTICS",
  },
  {
    icon: Target,
    number: "04",
    title: "Event Detection",
    description:
      "Define event rules and identify activities that need attention across monitored environments.",
    tag: "EVENT ENGINE",
  },
  {
    icon: Bell,
    number: "05",
    title: "Alerts & Incidents",
    description:
      "Centralize detected events, review incidents and make important alerts easier to investigate.",
    tag: "INCIDENT MANAGEMENT",
  },
  {
    icon: ShieldCheck,
    number: "06",
    title: "Monitoring & Audit",
    description:
      "Keep operational activity organized with monitoring views, investigation history and audit trails.",
    tag: "SECURITY OPERATIONS",
  },
];

const steps = [
  {
    number: "01",
    title: "Connect your sources",
    description:
      "Bring your video sources into one workspace and organize the feeds you want to monitor.",
    icon: Camera,
  },
  {
    number: "02",
    title: "Build your intelligence workflow",
    description:
      "Configure analysis pipelines and define the events that matter to your operations.",
    icon: Workflow,
  },
  {
    number: "03",
    title: "Monitor and investigate",
    description:
      "Review events, inspect alerts and use your monitoring workspace to investigate activity.",
    icon: ScanEye,
  },
];

const faqs = [
  {
    question: "What is NEXUS Vision?",
    answer:
      "NEXUS Vision is a unified video and audio intelligence workspace. It brings monitoring, analysis, workflow configuration and event investigation together in one platform.",
  },
  {
    question: "What can I do with the platform?",
    answer:
      "The workspace brings together video sources, video intelligence, audio intelligence, visual workflow configuration, event monitoring, alerts and investigation history.",
  },
  {
    question: "What is the Workflow Studio?",
    answer:
      "Workflow Studio is a visual environment for arranging analysis stages into a connected pipeline. It is designed to make processing logic easier to understand and configure.",
  },
  {
    question: "Can I review detected events?",
    answer:
      "The platform includes event and alert-oriented areas for reviewing detected activity, inspecting incidents and keeping investigation history organized.",
  },
  {
    question: "How do I access NEXUS Vision?",
    answer:
      "Use the Launch Platform or Sign In options to open the platform's login page. Access to the workspace depends on the account and permissions configured for the application.",
  },
];

function ProductPreview() {
  return (
    <div className="preview-shell">
      <div className="preview-window">
        <div className="preview-topbar">
          <div className="flex items-center gap-3">
            <div className="flex gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-yellow-400/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-green-400/80" />
            </div>
            <div className="h-5 w-px bg-white/10" />
            <div className="flex items-center gap-2">
              <span className="preview-brand-mark">
                <Eye size={12} />
              </span>
              <span className="text-[11px] font-bold tracking-[.12em] text-slate-200">
                NEXUS <span className="text-blue-400">VISION</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-emerald-400/15 bg-emerald-400/[0.07] px-2.5 py-1 text-[9px] font-medium tracking-wide text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            SYSTEM ONLINE
          </div>
        </div>

        <div className="preview-content">
          <aside className="preview-sidebar">
            <div className="mb-7 flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400">
              <Eye size={17} />
            </div>

            {[Activity, Workflow, Video, AudioWaveform, Bell, Shield].map(
              (Icon, index) => (
                <div
                  key={index}
                  className={`mb-3 flex h-9 w-9 items-center justify-center rounded-lg ${
                    index === 0
                      ? "bg-blue-500/20 text-blue-400"
                      : "text-slate-600"
                  }`}
                >
                  <Icon size={17} />
                </div>
              )
            )}
          </aside>

          <main className="min-w-0 flex-1 p-4 sm:p-5">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[9px] font-medium tracking-[.17em] text-slate-500">
                  WORKSPACE / OVERVIEW
                </p>
                <h3 className="mt-1 text-base font-semibold text-white sm:text-lg">
                  Security Overview
                </h3>
                <p className="mt-1 text-[10px] text-slate-500">
                  Your monitoring environment at a glance.
                </p>
              </div>

              <div className="flex items-center gap-2 rounded-md border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5 text-[9px] text-slate-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                LIVE OVERVIEW
              </div>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "Video Sources", value: "12", icon: Camera },
                { label: "Active Workflows", value: "08", icon: Workflow },
                { label: "Events Detected", value: "24", icon: Activity },
                { label: "Open Alerts", value: "03", icon: Bell },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border border-white/[0.07] bg-white/[0.025] p-2.5 sm:p-3"
                >
                  <div className="flex items-center justify-between">
                    <item.icon size={13} className="text-blue-400" />
                    <span className="text-[8px] text-slate-600">DEMO</span>
                  </div>
                  <p className="mt-2 text-xl font-semibold text-white">
                    {item.value}
                  </p>
                  <p className="mt-0.5 text-[9px] text-slate-500">
                    {item.label}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-[1.5fr_1fr]">
              <div className="rounded-lg border border-white/[0.07] bg-[#0A1220] p-3">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-medium text-slate-200">
                      Monitoring Activity
                    </p>
                    <p className="mt-1 text-[9px] text-slate-500">
                      Illustrative activity visualization
                    </p>
                  </div>
                  <Activity size={14} className="text-blue-400" />
                </div>

                <div className="relative flex h-28 items-end gap-1 overflow-hidden border-b border-l border-white/[0.08] px-2">
                  <div className="absolute inset-0 flex flex-col justify-between py-2">
                    {[1, 2, 3, 4].map((line) => (
                      <div
                        key={line}
                        className="border-t border-dashed border-white/[0.06]"
                      />
                    ))}
                  </div>

                  {[
                    30, 45, 35, 65, 48, 78, 55, 68, 44, 88, 63, 72, 52, 83,
                    61, 94, 68, 78,
                  ].map((height, index) => (
                    <div
                      key={index}
                      className="relative z-10 flex-1 rounded-t-sm bg-gradient-to-t from-blue-600/40 to-cyan-400/90"
                      style={{ height: `${height}%` }}
                    />
                  ))}
                </div>

                <div className="mt-2 flex justify-between text-[8px] text-slate-600">
                  <span>08:00</span>
                  <span>12:00</span>
                  <span>16:00</span>
                  <span>20:00</span>
                </div>
              </div>

              <div className="rounded-lg border border-white/[0.07] bg-[#0A1220] p-3">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-[11px] font-medium text-slate-200">
                    Recent Events
                  </p>
                  <Zap size={13} className="text-amber-400" />
                </div>

                {[
                  {
                    title: "Object detected",
                    time: "10:42 AM",
                    color: "bg-blue-400",
                  },
                  {
                    title: "Audio event",
                    time: "10:38 AM",
                    color: "bg-purple-400",
                  },
                  {
                    title: "Zone activity",
                    time: "10:31 AM",
                    color: "bg-amber-400",
                  },
                  {
                    title: "Motion detected",
                    time: "10:24 AM",
                    color: "bg-emerald-400",
                  },
                ].map((event) => (
                  <div
                    key={event.title}
                    className="mb-3 flex items-start gap-2 last:mb-0"
                  >
                    <span
                      className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${event.color}`}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[9px] text-slate-300">
                        {event.title}
                      </p>
                      <p className="mt-0.5 text-[8px] text-slate-600">
                        {event.time}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </main>
        </div>
      </div>

      <div className="preview-glow" />
    </div>
  );
}

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("home");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Use a narrow viewport tracking zone to avoid nav flickering
  // when two large sections intersect at the same time.
  useEffect(() => {
    const sectionElements = navItems
      .map((item) => document.getElementById(item.id))
      .filter((element): element is HTMLElement => element !== null);

    const observer = new IntersectionObserver(
      (entries) => {
        const candidates = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => {
            const aDistance = Math.abs(
              a.boundingClientRect.top - window.innerHeight * 0.38
            );
            const bDistance = Math.abs(
              b.boundingClientRect.top - window.innerHeight * 0.38
            );
            return aDistance - bDistance;
          });

        const nextSection = candidates[0]?.target.id;

        if (nextSection) {
          setActiveSection((current) =>
            current === nextSection ? current : nextSection
          );
        }
      },
      {
        rootMargin: "-34% 0px -56% 0px",
        threshold: 0,
      }
    );

    sectionElements.forEach((section) => observer.observe(section));

    return () => observer.disconnect();
  }, []);

  // Reveal sections once. Elements are unobserved after becoming visible.
  useEffect(() => {
    const elements = document.querySelectorAll(".reveal");

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      elements.forEach((element) => element.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.06,
        rootMargin: "0px 0px 50px 0px",
      }
    );

    elements.forEach((element) => observer.observe(element));

    return () => observer.disconnect();
  }, []);

  const scrollToSection = (id: string) => {
    const section = document.getElementById(id);

    setActiveSection(id);
    setMobileMenuOpen(false);

    if (!section) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    section.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "start",
    });
  };

  return (
    <div className="nexus-landing min-h-screen overflow-x-clip bg-[#080D16] text-white">
      <style>{`
        .nexus-landing {
          --nexus-blue: #3B82F6;
          --nexus-cyan: #22D3EE;
          background-color: #080D16;
          background-image:
            radial-gradient(ellipse at 50% -15%, rgba(37,99,235,.16), transparent 48%),
            linear-gradient(rgba(255,255,255,.018) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,.018) 1px, transparent 1px);
          background-size: auto, 64px 64px, 64px 64px;
        }

        .nexus-header {
          position: sticky;
          top: 0;
          z-index: 50;
          padding: 10px 0;
          background: rgba(8,13,22,.97);
          border-bottom: 1px solid rgba(255,255,255,.07);
        }

        .nexus-nav-inner {
          min-height: 64px;
          border: 1px solid rgba(148,163,184,.13);
          border-radius: 16px;
          background: linear-gradient(120deg, #111D30, #0D1728);
          box-shadow: 0 8px 30px rgba(0,0,0,.24);
        }

        .nexus-logo-mark {
          background: linear-gradient(145deg, #3B82F6, #06B6D4);
          box-shadow: 0 0 20px rgba(59,130,246,.22);
          transition: box-shadow .2s ease, transform .2s ease;
        }

        .nexus-logo-mark:hover {
          transform: translateY(-1px);
          box-shadow: 0 0 26px rgba(59,130,246,.4);
        }

        .nexus-nav-links {
          display: flex;
          align-items: center;
          gap: 3px;
          padding: 5px;
          border: 1px solid rgba(255,255,255,.055);
          border-radius: 12px;
          background: rgba(0,0,0,.16);
        }

        .nav-link {
          position: relative;
          padding: 10px 13px;
          border: 1px solid transparent;
          border-radius: 8px;
          color: #94A3B8;
          font-size: 12px;
          font-weight: 550;
          white-space: nowrap;
          transition: color .16s ease, background-color .16s ease, border-color .16s ease;
        }

        .nav-link:hover {
          color: #F8FAFC;
          background: rgba(255,255,255,.045);
        }

        .nav-link.active {
          color: #FFFFFF;
          border-color: rgba(96,165,250,.16);
          background: rgba(37,99,235,.16);
        }

        .nav-link.active::after {
          content: "";
          position: absolute;
          left: 50%;
          bottom: -6px;
          width: 16px;
          height: 2px;
          border-radius: 10px;
          background: #38BDF8;
          transform: translateX(-50%);
          box-shadow: 0 0 9px rgba(34,211,238,.45);
        }

        .nexus-header-cta {
          border: 1px solid rgba(96,165,250,.22);
          background: linear-gradient(115deg,#2563EB,#087FAD);
          box-shadow: 0 5px 18px rgba(37,99,235,.18);
          transition: transform .18s ease, box-shadow .18s ease;
        }

        .nexus-header-cta:hover {
          transform: translateY(-1px);
          box-shadow: 0 8px 24px rgba(37,99,235,.3);
        }

        .hero-word {
          display: inline-block;
          opacity: 0;
          filter: blur(4px);
          animation: word-arrive .8s cubic-bezier(.16,1,.3,1) forwards;
          will-change: transform, opacity;
        }

        .hero-word-1 {
          transform: translate3d(-45px,-28px,0) rotate(-5deg);
          animation-delay: .12s;
        }

        .hero-word-2 {
          transform: translate3d(38px,34px,0) rotate(4deg);
          animation-delay: .26s;
        }

        .hero-word-3 {
          transform: translate3d(-24px,38px,0) rotate(-3deg);
          animation-delay: .4s;
        }

        @keyframes word-arrive {
          0% { opacity: 0; filter: blur(4px); }
          75% {
            opacity: 1;
            filter: blur(0);
            transform: translate3d(0,-2px,0) rotate(0);
          }
          100% {
            opacity: 1;
            filter: none;
            transform: translate3d(0,0,0) rotate(0);
          }
        }

        .hero-kicker { animation: fade-up .6s ease .08s both; }
        .hero-copy { animation: fade-up .6s ease .65s both; }
        .hero-actions { animation: fade-up .6s ease .8s both; }
        .hero-preview {
          animation: preview-arrive .85s cubic-bezier(.16,1,.3,1) .3s both;
        }

        @keyframes fade-up {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes preview-arrive {
          from { opacity: 0; transform: translateY(22px) scale(.99); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        .reveal {
          opacity: 0;
          transform: translateY(14px);
          transition: opacity .42s ease, transform .42s cubic-bezier(.16,1,.3,1);
        }

        .reveal.is-visible {
          opacity: 1;
          transform: translateY(0);
        }

        .reveal-delay-1 { transition-delay: .06s; }
        .reveal-delay-2 { transition-delay: .12s; }
        .reveal-delay-3 { transition-delay: .18s; }

        .preview-shell {
          position: relative;
          isolation: isolate;
        }

        .preview-window {
          position: relative;
          z-index: 2;
          overflow: hidden;
          border: 1px solid rgba(148,163,184,.2);
          border-radius: 16px;
          background: #0B1220;
          box-shadow: 0 32px 75px rgba(0,0,0,.42), 0 0 0 6px rgba(255,255,255,.018);
        }

        .preview-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 13px 16px;
          border-bottom: 1px solid rgba(255,255,255,.07);
          background: #0D1727;
        }

        .preview-brand-mark {
          display: flex;
          height: 21px;
          width: 21px;
          align-items: center;
          justify-content: center;
          border-radius: 6px;
          background: rgba(59,130,246,.17);
          color: #60A5FA;
        }

        .preview-content {
          display: flex;
          min-height: 310px;
        }

        .preview-sidebar {
          width: 54px;
          flex-shrink: 0;
          padding: 15px 8px;
          border-right: 1px solid rgba(255,255,255,.06);
          background: #0A111E;
        }

        .preview-glow {
          position: absolute;
          z-index: -1;
          inset: 15% 8%;
          border-radius: 50%;
          background: rgba(37,99,235,.14);
          filter: blur(55px);
        }

        .feature-card {
          transition: border-color .2s ease, transform .2s ease, background-color .2s ease;
        }

        .feature-card:hover {
          transform: translateY(-4px);
          border-color: rgba(59,130,246,.4);
          background: rgba(30,58,138,.12);
        }

        .feature-icon {
          transition: transform .2s ease, background-color .2s ease;
        }

        .feature-card:hover .feature-icon {
          transform: translateY(-2px);
          background: rgba(59,130,246,.2);
        }

        .primary-button {
          background: linear-gradient(110deg,#2563EB,#087FAD);
          box-shadow: 0 8px 24px rgba(37,99,235,.2);
          transition: transform .18s ease, box-shadow .18s ease;
        }

        .primary-button:hover {
          transform: translateY(-2px);
          box-shadow: 0 12px 28px rgba(37,99,235,.32);
        }

        .secondary-button {
          border: 1px solid rgba(148,163,184,.24);
          background: rgba(255,255,255,.035);
          transition: border-color .18s ease, background-color .18s ease;
        }

        .secondary-button:hover {
          border-color: rgba(96,165,250,.5);
          background: rgba(59,130,246,.08);
        }

        .section-line {
          background: linear-gradient(90deg,transparent,rgba(96,165,250,.55),transparent);
        }

        .support-card {
          border: 1px solid rgba(255,255,255,.08);
          background: linear-gradient(145deg,rgba(17,29,48,.9),rgba(10,18,31,.9));
        }

        .faq-item {
          border: 1px solid rgba(255,255,255,.08);
          background: rgba(255,255,255,.025);
          transition: border-color .18s ease, background-color .18s ease;
        }

        .faq-item:hover,
        .faq-item[data-open="true"] {
          border-color: rgba(96,165,250,.28);
          background: rgba(59,130,246,.055);
        }

        .faq-answer {
          display: grid;
          grid-template-rows: 0fr;
          transition: grid-template-rows .22s ease;
        }

        .faq-answer[data-open="true"] {
          grid-template-rows: 1fr;
        }

        .faq-answer-inner {
          overflow: hidden;
        }

        @media (max-width: 767px) {
          .nexus-header { padding: 8px 0; }
          .nexus-nav-inner { min-height: 56px; }
        }

        @media (max-width: 640px) {
          .preview-content { min-height: 280px; }
          .preview-sidebar { width: 42px; padding-inline: 5px; }
        }

        @media (prefers-reduced-motion: reduce) {
          .nexus-landing *,
          .nexus-landing *::before,
          .nexus-landing *::after {
            animation-duration: .01ms !important;
            animation-iteration-count: 1 !important;
            scroll-behavior: auto !important;
            transition-duration: .01ms !important;
          }

          .hero-word {
            opacity: 1;
            filter: none;
            transform: none;
          }

          .reveal {
            opacity: 1;
            transform: none;
          }
        }
      `}</style>

      {/* NAVIGATION */}
      <header className="nexus-header w-full">
        <div className="nexus-nav-inner mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-7">
          <button
            type="button"
            onClick={() => scrollToSection("home")}
            className="flex shrink-0 items-center gap-3"
            aria-label="NEXUS Vision home"
          >
            <span className="nexus-logo-mark flex h-10 w-10 items-center justify-center rounded-xl text-white">
              <Eye size={20} strokeWidth={2.3} />
            </span>

            <span className="text-[15px] font-bold tracking-tight text-white sm:text-base">
              NEXUS<span className="text-blue-400">VISION</span>
            </span>
          </button>

          <nav
            className="nexus-nav-links hidden md:flex"
            aria-label="Main navigation"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className={`nav-link ${
                  activeSection === item.id ? "active" : ""
                }`}
                aria-current={
                  activeSection === item.id ? "location" : undefined
                }
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="hidden items-center gap-4 md:flex">
            <Link
              to="/login"
              className="text-xs font-medium text-slate-300 transition hover:text-white"
            >
              Sign in
            </Link>

            <Link
              to="/login"
              className="nexus-header-cta inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white"
            >
              Launch platform <ArrowRight size={14} />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((value) => !value)}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 text-slate-200 md:hidden"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="mx-4 mt-2 rounded-xl border border-white/10 bg-[#0B1220] p-4 shadow-xl md:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className={`rounded-lg px-3 py-3 text-left text-sm ${
                    activeSection === item.id
                      ? "bg-blue-500/10 text-blue-300"
                      : "text-slate-300 hover:bg-white/[0.04]"
                  }`}
                >
                  {item.label}
                </button>
              ))}

              <div className="my-3 border-t border-white/[0.08]" />

              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-3 text-sm text-slate-300"
              >
                Sign in
              </Link>

              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="nexus-header-cta mt-2 flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold text-white"
              >
                Launch platform <ArrowRight size={16} />
              </Link>
            </nav>
          </div>
        )}
      </header>

      {/* HERO */}
      <section
        id="home"
        className="relative scroll-mt-24 overflow-hidden px-5 pb-24 pt-20 sm:px-8 sm:pt-28 lg:px-10 lg:pb-32 lg:pt-32"
      >
        <div className="pointer-events-none absolute left-1/2 top-0 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-blue-600/[0.09] blur-[100px]" />
        <div className="pointer-events-none absolute right-0 top-40 h-64 w-64 rounded-full bg-cyan-500/[0.06] blur-[80px]" />

        <div className="relative mx-auto max-w-7xl">
          <div className="mx-auto max-w-4xl text-center">
            <div className="hero-kicker mb-8 inline-flex items-center gap-2 rounded-full border border-blue-400/20 bg-blue-400/[0.07] px-4 py-2 text-[10px] font-semibold tracking-[.18em] text-blue-300 sm:text-xs">
              <Sparkles size={14} />
              INTELLIGENCE FOR A MORE AWARE WORLD
              <span className="ml-1 h-1.5 w-1.5 rounded-full bg-cyan-300" />
            </div>

            <h1 className="text-[clamp(2.7rem,7.5vw,6.4rem)] font-semibold leading-[1.04] tracking-[-.065em] text-white">
              <span className="hero-word hero-word-1">See</span>{" "}
              <span className="hero-word hero-word-2">Beyond</span>
              <br />
              <span className="hero-word hero-word-3 bg-gradient-to-r from-blue-400 via-cyan-300 to-blue-400 bg-clip-text text-transparent">
                the Ordinary.
              </span>
            </h1>

            <p className="hero-copy mx-auto mt-7 max-w-2xl text-sm leading-7 text-slate-400 sm:text-base sm:leading-8">
              A unified video and audio intelligence platform designed to
              transform raw monitoring data into meaningful insights, events
              and actionable information.
            </p>

            <div className="hero-actions mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/login"
                className="primary-button inline-flex w-full items-center justify-center gap-2 rounded-lg px-6 py-3.5 text-sm font-semibold text-white sm:w-auto"
              >
                Explore the platform <ArrowRight size={17} />
              </Link>

              <button
                type="button"
                onClick={() => scrollToSection("platform")}
                className="secondary-button inline-flex w-full items-center justify-center gap-2 rounded-lg px-6 py-3.5 text-sm font-semibold text-slate-200 sm:w-auto"
              >
                <Eye size={17} className="text-blue-300" />
                Discover NEXUS
              </button>
            </div>

            <div className="hero-copy mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-[11px] text-slate-500">
              <span className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-400" />
                Unified intelligence workspace
              </span>
              <span className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-400" />
                Visual workflow configuration
              </span>
              <span className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-400" />
                Event-centric monitoring
              </span>
            </div>
          </div>

          <div className="hero-preview mx-auto mt-16 max-w-5xl sm:mt-20">
            <ProductPreview />
          </div>

          <div className="mx-auto mt-9 flex max-w-3xl flex-wrap items-center justify-center gap-x-8 gap-y-3 border-t border-white/[0.06] pt-6 text-[10px] font-medium tracking-[.13em] text-slate-500">
            <span>VIDEO INTELLIGENCE</span>
            <span className="hidden h-1 w-1 rounded-full bg-slate-700 sm:block" />
            <span>AUDIO ANALYTICS</span>
            <span className="hidden h-1 w-1 rounded-full bg-slate-700 sm:block" />
            <span>WORKFLOW AUTOMATION</span>
            <span className="hidden h-1 w-1 rounded-full bg-slate-700 sm:block" />
            <span>EVENT MONITORING</span>
          </div>
        </div>
      </section>

      {/* PLATFORM INTRO */}
      <section
        id="platform"
        className="scroll-mt-24 border-y border-white/[0.06] bg-[#0B1220]/75 px-5 py-20 sm:px-8 lg:px-10 lg:py-24"
      >
        <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[.9fr_1.1fr] lg:items-center lg:gap-20">
          <div className="reveal">
            <p className="mb-4 text-[11px] font-semibold tracking-[.2em] text-blue-400">
              THE NEXUS APPROACH
            </p>
            <h2 className="max-w-xl text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
              From disconnected feeds to{" "}
              <span className="text-blue-400">connected intelligence.</span>
            </h2>
            <p className="mt-6 max-w-lg text-sm leading-7 text-slate-400">
              Monitoring environments generate enormous amounts of visual and
              audio information. NEXUS Vision brings the tools to analyze,
              organize and investigate that information together in one
              operational workspace.
            </p>
            <button
              type="button"
              onClick={() => scrollToSection("features")}
              className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-blue-300 transition hover:text-cyan-300"
            >
              Explore platform capabilities <ArrowRight size={16} />
            </button>
          </div>

          <div className="reveal reveal-delay-2 grid grid-cols-2 gap-3 sm:gap-4">
            {[
              {
                icon: Video,
                title: "Video",
                detail: "Visual data analysis",
              },
              {
                icon: AudioWaveform,
                title: "Audio",
                detail: "Sound event intelligence",
              },
              {
                icon: Workflow,
                title: "Workflows",
                detail: "Configurable pipelines",
              },
              {
                icon: ShieldCheck,
                title: "Operations",
                detail: "Monitoring and investigation",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-5 transition hover:border-blue-400/30 sm:p-6"
              >
                <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400">
                  <item.icon size={20} />
                </div>
                <h3 className="text-sm font-semibold text-white">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs text-slate-500">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section
        id="features"
        className="scroll-mt-24 px-5 py-24 sm:px-8 lg:px-10 lg:py-28"
      >
        <div className="mx-auto max-w-7xl">
          <div className="reveal mx-auto mb-14 max-w-2xl text-center">
            <p className="mb-4 text-[11px] font-semibold tracking-[.2em] text-blue-400">
              PLATFORM CAPABILITIES
            </p>
            <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-5xl">
              Everything connected.
              <br />
              <span className="text-slate-500">Intelligence in context.</span>
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-slate-400">
              A collection of connected capabilities designed to support the
              complete monitoring and investigation workflow.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature, index) => (
              <article
                key={feature.number}
                className={`feature-card reveal rounded-xl border border-white/[0.08] bg-[#0C1422]/85 p-6 sm:p-7 ${
                  index % 3 === 1
                    ? "reveal-delay-1"
                    : index % 3 === 2
                      ? "reveal-delay-2"
                      : ""
                }`}
              >
                <div className="mb-7 flex items-center justify-between">
                  <div className="feature-icon flex h-11 w-11 items-center justify-center rounded-xl border border-blue-400/15 bg-blue-500/10 text-blue-400">
                    <feature.icon size={21} />
                  </div>
                  <span className="font-mono text-xs text-slate-600">
                    {feature.number}
                  </span>
                </div>

                <p className="mb-3 text-[9px] font-semibold tracking-[.17em] text-blue-400/80">
                  {feature.tag}
                </p>
                <h3 className="text-lg font-semibold tracking-tight text-white">
                  {feature.title}
                </h3>
                <p className="mt-3 min-h-[68px] text-sm leading-6 text-slate-400">
                  {feature.description}
                </p>
                <div className="mt-6 flex items-center gap-2 text-xs font-medium text-slate-500">
                  <span>Platform capability</span>
                  <ChevronRight size={14} />
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* WORKFLOW SPOTLIGHT */}
      <section className="border-y border-white/[0.06] bg-[#0B1220]/75 px-5 py-20 sm:px-8 lg:px-10 lg:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2 lg:gap-20">
          <div className="reveal order-2 lg:order-1">
            <div className="rounded-2xl border border-white/[0.09] bg-[#080E19] p-5 shadow-2xl shadow-black/30 sm:p-7">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <p className="text-[10px] tracking-widest text-slate-500">
                    WORKFLOW STUDIO
                  </p>
                  <h3 className="mt-1 text-sm font-semibold text-white">
                    Detection Pipeline
                  </h3>
                </div>
                <span className="rounded-md border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[9px] text-emerald-300">
                  CONFIGURATION
                </span>
              </div>

              <div className="space-y-2">
                {[
                  {
                    icon: Camera,
                    title: "Video Input",
                    subtitle: "Source stream",
                    color: "text-blue-400",
                  },
                  {
                    icon: ScanEye,
                    title: "Object Detection",
                    subtitle: "Visual analysis",
                    color: "text-cyan-400",
                  },
                  {
                    icon: Network,
                    title: "Event Evaluation",
                    subtitle: "Rule processing",
                    color: "text-purple-400",
                  },
                  {
                    icon: Bell,
                    title: "Alert Output",
                    subtitle: "Incident notification",
                    color: "text-amber-400",
                  },
                ].map((node, index) => (
                  <div key={node.title}>
                    <div className="flex items-center gap-3 rounded-lg border border-white/[0.08] bg-white/[0.025] p-3.5">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.05] ${node.color}`}
                      >
                        <node.icon size={17} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-200">
                          {node.title}
                        </p>
                        <p className="mt-1 text-[10px] text-slate-500">
                          {node.subtitle}
                        </p>
                      </div>
                      <Check size={15} className="text-emerald-400" />
                    </div>
                    {index !== 3 && (
                      <div className="ml-[30px] h-3 border-l border-dashed border-blue-400/40" />
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-white/[0.07] pt-4">
                <span className="text-[10px] text-slate-500">
                  Visual workflow concept
                </span>
                <span className="flex items-center gap-1.5 text-[10px] text-blue-300">
                  <Layers3 size={13} /> Connected pipeline
                </span>
              </div>
            </div>
          </div>

          <div className="reveal order-1 lg:order-2">
            <p className="mb-4 text-[11px] font-semibold tracking-[.2em] text-blue-400">
              WORKFLOW STUDIO
            </p>
            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">
              Build intelligence pipelines visually.
            </h2>
            <p className="mt-5 text-sm leading-7 text-slate-400">
              Move beyond isolated tools. Design structured analysis pipelines
              by connecting inputs, processing stages, event rules and outputs
              through a visual workflow experience.
            </p>

            <div className="mt-7 space-y-4">
              {[
                "Visual node-based configuration",
                "Organized analysis stages",
                "Event-driven workflow design",
                "A foundation for extensible processing",
              ].map((item) => (
                <div key={item} className="flex items-center gap-3">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-500/15 text-blue-300">
                    <Check size={12} />
                  </span>
                  <span className="text-sm text-slate-300">{item}</span>
                </div>
              ))}
            </div>

            <Link
              to="/login"
              className="secondary-button mt-9 inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold text-white"
            >
              Enter workspace <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section
        id="how-it-works"
        className="scroll-mt-24 px-5 py-24 sm:px-8 lg:px-10 lg:py-28"
      >
        <div className="mx-auto max-w-7xl">
          <div className="reveal mx-auto mb-16 max-w-2xl text-center">
            <p className="mb-4 text-[11px] font-semibold tracking-[.2em] text-blue-400">
              HOW IT WORKS
            </p>
            <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              A clearer path from data to action.
            </h2>
            <p className="mt-5 text-sm leading-7 text-slate-400">
              Organize your monitoring process into a connected operational
              workflow.
            </p>
          </div>

          <div className="relative grid gap-8 md:grid-cols-3 md:gap-6">
            <div className="section-line absolute left-[16%] right-[16%] top-7 hidden h-px md:block" />
            {steps.map((step, index) => (
              <article
                key={step.number}
                className={`reveal relative text-center ${
                  index === 1
                    ? "reveal-delay-1"
                    : index === 2
                      ? "reveal-delay-2"
                      : ""
                }`}
              >
                <div className="relative z-10 mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-400/20 bg-[#101D32] text-blue-300 shadow-lg shadow-blue-950/30">
                  <step.icon size={22} />
                </div>
                <p className="mt-5 font-mono text-[10px] tracking-widest text-blue-400">
                  STEP {step.number}
                </p>
                <h3 className="mt-2 text-lg font-semibold text-white">
                  {step.title}
                </h3>
                <p className="mx-auto mt-3 max-w-xs text-sm leading-6 text-slate-400">
                  {step.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* SUPPORT */}
      <section
        id="support"
        className="scroll-mt-24 border-y border-white/[0.06] bg-[#0B1220]/75 px-5 py-20 sm:px-8 lg:px-10 lg:py-24"
      >
        <div className="mx-auto max-w-7xl">
          <div className="reveal mx-auto mb-12 max-w-2xl text-center">
            <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-400/20 bg-blue-500/10 text-blue-300">
              <CircleHelp size={23} />
            </div>
            <p className="mb-4 text-[11px] font-semibold tracking-[.2em] text-blue-400">
              HELP & SUPPORT
            </p>
            <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Need a little guidance?
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-slate-400">
              Find answers to common questions about NEXUS Vision and learn
              how its main workspace capabilities fit together.
            </p>
          </div>

          <div className="grid gap-8 lg:grid-cols-[.72fr_1.28fr] lg:gap-12">
            <div className="reveal support-card h-fit rounded-2xl p-6 sm:p-7">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-blue-400/20 bg-blue-500/10 text-blue-300">
                <ShieldCheck size={21} />
              </div>
              <h3 className="mt-5 text-xl font-semibold text-white">
                Explore the workspace
              </h3>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                Sign in to access the NEXUS Vision workspace and explore the
                available monitoring and intelligence tools.
              </p>
              <Link
                to="/login"
                className="primary-button mt-6 inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold text-white"
              >
                Go to sign in <ArrowRight size={15} />
              </Link>

              <div className="mt-7 border-t border-white/[0.08] pt-5">
                <p className="text-[10px] font-semibold tracking-[.16em] text-slate-500">
                  QUICK LINKS
                </p>
                <div className="mt-4 space-y-3">
                  {[
                    { label: "Platform overview", id: "platform" },
                    { label: "Explore capabilities", id: "features" },
                    { label: "How it works", id: "how-it-works" },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => scrollToSection(item.id)}
                      className="flex w-full items-center justify-between text-left text-sm text-slate-400 transition hover:text-blue-300"
                    >
                      {item.label}
                      <ArrowRight size={14} />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="reveal reveal-delay-1 space-y-3">
              {faqs.map((faq, index) => {
                const isOpen = openFaq === index;

                return (
                  <div
                    key={faq.question}
                    className="faq-item rounded-xl"
                    data-open={isOpen}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setOpenFaq((current) =>
                          current === index ? null : index
                        )
                      }
                      className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left"
                      aria-expanded={isOpen}
                    >
                      <span className="text-sm font-semibold text-slate-200 sm:text-[15px]">
                        {faq.question}
                      </span>
                      <ChevronDown
                        size={17}
                        className={`shrink-0 text-blue-300 transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    <div className="faq-answer" data-open={isOpen}>
                      <div className="faq-answer-inner">
                        <p className="px-5 pb-5 text-sm leading-7 text-slate-400">
                          {faq.answer}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-5 py-24 sm:px-8 lg:px-10 lg:py-28">
        <div className="reveal relative mx-auto max-w-7xl overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#12284A] via-[#101B31] to-[#0B1422] px-6 py-16 text-center sm:px-12 sm:py-20">
          <div className="pointer-events-none absolute -left-24 -top-32 h-72 w-72 rounded-full bg-blue-500/20 blur-[80px]" />
          <div className="pointer-events-none absolute -bottom-40 -right-20 h-72 w-72 rounded-full bg-cyan-500/10 blur-[80px]" />

          <div className="relative mx-auto max-w-2xl">
            <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-300/20 bg-blue-400/10 text-blue-300">
              <Fingerprint size={23} />
            </div>
            <p className="mb-4 text-[10px] font-semibold tracking-[.2em] text-blue-300">
              ENTER THE NEXUS WORKSPACE
            </p>
            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-white sm:text-5xl">
              Make every signal
              <br />
              more meaningful.
            </h2>
            <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-slate-300/70">
              Bring monitoring, analysis and investigation into one connected
              intelligence workspace.
            </p>
            <Link
              to="/login"
              className="primary-button mt-8 inline-flex items-center gap-2 rounded-lg px-7 py-3.5 text-sm font-semibold text-white"
            >
              Access NEXUS Vision <ArrowRight size={17} />
            </Link>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-white/[0.07] bg-[#070B12] px-5 py-12 sm:px-8 lg:px-10">
        <div className="mx-auto grid max-w-7xl gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-3">
              <span className="nexus-logo-mark flex h-9 w-9 items-center justify-center rounded-lg text-white">
                <Eye size={18} />
              </span>
              <span className="text-sm font-bold tracking-tight text-white">
                NEXUS<span className="text-blue-400">VISION</span>
              </span>
            </div>
            <p className="mt-4 max-w-xs text-xs leading-6 text-slate-500">
              A unified workspace for video intelligence, audio analysis and
              operational monitoring.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-[.12em] text-slate-300">
              EXPLORE
            </h3>
            <div className="mt-5 flex flex-col items-start gap-3 text-xs text-slate-500">
              {navItems.slice(0, 4).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className="transition hover:text-blue-300"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-[.12em] text-slate-300">
              PLATFORM
            </h3>
            <div className="mt-5 flex flex-col items-start gap-3 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => scrollToSection("features")}
                className="transition hover:text-blue-300"
              >
                Video intelligence
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("features")}
                className="transition hover:text-blue-300"
              >
                Audio intelligence
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("features")}
                className="transition hover:text-blue-300"
              >
                Event detection
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("features")}
                className="transition hover:text-blue-300"
              >
                Workflow Studio
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-[.12em] text-slate-300">
              HELP
            </h3>
            <div className="mt-5 flex flex-col items-start gap-3 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => scrollToSection("support")}
                className="transition hover:text-blue-300"
              >
                Help & Support
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("support")}
                className="transition hover:text-blue-300"
              >
                FAQs
              </button>
              <Link
                to="/login"
                className="transition hover:text-blue-300"
              >
                Sign in
              </Link>
            </div>
          </div>
        </div>

        <div className="mx-auto mt-10 flex max-w-7xl flex-col justify-between gap-3 border-t border-white/[0.06] pt-6 text-[10px] text-slate-600 sm:flex-row">
          <span>
            © {new Date().getFullYear()} NEXUS Vision. All rights reserved.
          </span>
          <span>Video Intelligence · Audio Analytics · Operational Awareness</span>
        </div>
      </footer>
    </div>
  );
}
