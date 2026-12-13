
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";

const navItems = [
  { label: "Home", id: "home" },
  { label: "About", id: "about" },
  { label: "Features", id: "features" },
  { label: "How it works", id: "how-it-works" },
];

export default function SlidingNavbar() {
  const [active, setActive] = useState("home");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });

  const navRef = useRef<HTMLElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const moveIndicator = (id: string) => {
    const nav = navRef.current;
    const item = itemRefs.current[id];

    if (!nav || !item) return;

    const navRect = nav.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();

    setIndicator({
      left: itemRect.left - navRect.left,
      width: itemRect.width,
    });
  };

  const navigateTo = (id: string) => {
    setActive(id);
    setMobileOpen(false);

    document.getElementById(id)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  useEffect(() => {
    moveIndicator(active);

    const handleResize = () => moveIndicator(active);
    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, [active]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) =>
              b.intersectionRatio - a.intersectionRatio
          );

        if (visible[0]) {
          setActive(visible[0].target.id);
        }
      },
      {
        rootMargin: "-20% 0px -55% 0px",
        threshold: [0, 0.2, 0.5, 0.8],
      }
    );

    navItems.forEach(({ id }) => {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    });

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    moveIndicator(active);
  }, [active]);

  return (
    <header className="fixed top-0 left-0 z-50 w-full border-b border-white/10 bg-[#080d18]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-6 lg:px-10">
        <a href="#home" className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400 ring-1 ring-blue-400/30">
            <span className="text-lg font-bold">N</span>
          </div>
          <span className="text-lg font-semibold tracking-wide text-white">
            NEXUS <span className="text-blue-400">VISION</span>
          </span>
        </a>

        <nav
          ref={navRef}
          className="relative hidden h-full items-center gap-9 md:flex"
        >
          {navItems.map((item) => (
            <button
              key={item.id}
              ref={(el) => {
                itemRefs.current[item.id] = el;
              }}
              onClick={() => navigateTo(item.id)}
              className={`relative h-full text-sm font-medium transition-colors duration-300 ${
                active === item.id
                  ? "text-blue-400"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}

          <span
            className="pointer-events-none absolute bottom-0 h-[2px] rounded-full bg-blue-400 shadow-[0_0_12px_2px_rgba(59,130,246,0.65)] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              left: indicator.left,
              width: indicator.width,
            }}
          />
        </nav>

        <div className="hidden items-center gap-5 md:flex">
          <a
            href="/login"
            className="text-sm font-medium text-slate-300 transition hover:text-white"
          >
            Log in
          </a>
          <a
            href="/login"
            className="flex items-center gap-2 rounded-lg bg-blue-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-400"
          >
            Get started <ArrowUpRight size={16} />
          </a>
        </div>

        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="text-white md:hidden"
          aria-label="Toggle navigation"
        >
          {mobileOpen ? <X /> : <Menu />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#080d18] px-6 py-5 md:hidden">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => navigateTo(item.id)}
              className={`block w-full py-3 text-left text-sm ${
                active === item.id
                  ? "text-blue-400"
                  : "text-slate-300"
              }`}
            >
              {item.label}
            </button>
          ))}
          <a
            href="/login"
            className="mt-3 block rounded-lg bg-blue-500 px-4 py-3 text-center text-sm font-semibold text-white"
          >
            Get started
          </a>
        </div>
      )}
    </header>
  );
}
