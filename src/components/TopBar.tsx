// src/components/TopBar.tsx
"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { isTabSessionActive, useVerifiedSession } from "@/components/SessionGuard";
import { useModal } from "@/context/ModalContext";
import { ChangePasswordModal } from "@/components/ChangePasswordModal";
import { PASSWORD_MODULE_ENABLED } from "@/lib/security/passwordModule";
import {
  Settings,
  HelpCircle,
  Search,
  LogIn,
  LogOut,
  Undo2,
  KeyRound,
  BookOpenText,
  ChevronDown,
  ImageOff,
} from "lucide-react";
import AvatarPicker from "dsp-shared/AvatarPicker";
import { motion, AnimatePresence } from "framer-motion";
import { LogoModal } from "./LogoModal";
import { lazyComponent } from "@/lib/ui/lazyLoad";
import { PERF } from "@/lib/perf/switches"; // I choose there when the search window and the guide are fetched
import type { GuideTab } from "./HelpManualModal";
import { OMNIBAR_ASK_EVENT, OMNIBAR_PREFILL_EVENT, OPEN_GUIDE_EVENT } from "@/lib/help/sampleQuestions";
import { offerLoginTicket, settleArrival } from "@/lib/launch";
import { clearPending, readPending } from "@/lib/tabLive";
import { HolidayNotificationToast } from "./HolidayNotificationToast";
import { getFriendlyFirstName, getInitials } from "dsp-shared/nameHelper";

// The search window and the guide are the two biggest pieces of the page and nobody sees them before a click, so I fetch them AFTER the page is interactive (the search window once the browser is idle, the guide when the pointer reaches its button)
const loadOmnibar = () => import("./OmnibarModal");
const loadHelp = () => import("./HelpManualModal");
const OmnibarModal = lazyComponent(loadOmnibar, "OmnibarModal", PERF.searchWindowLoad, { openProp: "isOpen", label: "Opening the search window" });
const HelpManualModal = lazyComponent(loadHelp, "default", PERF.guideLoad, { openProp: "isOpen", label: "Opening the guide" });

// --- DspLogoVibrant ---
const DspLogoVibrant: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  return (
    <button
      onClick={onClick}
      className="group flex items-center gap-3 text-left"
    >
      <Image
        src="/sail-logo-bw.png"
        alt="SAIL Logo"
        width={PERF.rightSizedLogos ? 96 : 878} // it is drawn 48 px high (src/lib/perf/switches.js: rightSizedLogos)
        height={PERF.rightSizedLogos ? 103 : 861}
        className="h-12 w-auto transition-transform duration-200 group-hover:scale-110"
        priority
      />
      <div>
        <h1 className="text-lg font-bold font-heading text-neutral-100">
          Durgapur Steel Plant
        </h1>
        <p className="text-sm text-neutral-300">
          स्टील अथॉरिटी ऑफ India लिमिटेड
        </p>
      </div>
    </button>
  );
};

// --- TopBarSearch ---
const searchCategories = [
  "circulars",
  "announcements",
  "departments",
  "happenings",
  "people",
  "links",
];

const TopBarSearch: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  // Step 1: I capture the dynamic window dimensions
  useEffect(() => {
    setViewportWidth(window.innerWidth);
    const handleResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Step 2: the slot machine timer
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % searchCategories.length);
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  // --- Pure mathematics logic ---
  const isMounted = viewportWidth > 0;

  const baseWidth = isMounted ? Math.min(384, viewportWidth * 0.8) : 384;
  const expandedWidth = isMounted
    ? Math.min(Math.max(viewportWidth * 0.4, 420), 650)
    : 500;

  const currentWidth = isHovered ? expandedWidth : baseWidth;
  const canAccommodateHelperText = expandedWidth >= 480;

  return (
    <div
      className="relative mx-auto transition-[width] duration-500 ease-out"
      style={{ width: `${currentWidth}px` }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <Search
        className={`absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 transition-colors z-10 ${
          isHovered ? "text-primary-400" : "text-neutral-400"
        }`}
      />
      <button
        onClick={onClick}
        className={`w-full flex items-center justify-between gap-3 pl-12 pr-3 py-1.5 rounded-full border text-left focus:outline-hidden focus:ring-2 focus:ring-primary-500 transition-all duration-300 overflow-hidden ${
          isHovered
            ? "bg-neutral-600 border-neutral-500"
            : "bg-neutral-700 border-neutral-600"
        }`}
      >
        <div className="flex items-center gap-1.5 overflow-hidden whitespace-nowrap text-sm h-6">
          <span className="text-neutral-400 font-medium leading-none mt-[0.125rem]">
            Search for
          </span>
          <div className="relative h-full flex-1 min-w-[9.375rem]">
            <AnimatePresence mode="popLayout">
              <motion.span
                key={searchCategories[currentIndex]}
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -20, opacity: 0 }}
                transition={{ duration: 0.4, ease: "circOut" }}
                className="absolute inset-y-0 left-0 flex items-center text-white font-medium tracking-wide mt-[0.1313rem]"
              >
                {searchCategories[currentIndex]}...
              </motion.span>
            </AnimatePresence>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <AnimatePresence>
            {isHovered && canAccommodateHelperText && (
              <motion.span
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: "auto" }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.3, delay: 0.1 }}
                className="text-sm font-medium leading-none text-neutral-300 whitespace-nowrap overflow-hidden mt-[0.125rem]"
              >
                Powered by AI Search
              </motion.span>
            )}
          </AnimatePresence>
          <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[0.6875rem] font-semibold tracking-wider text-neutral-400 bg-neutral-800 rounded-sm border border-neutral-600 shrink-0">
            Ctrl + K
          </kbd>
        </div>
      </button>
    </div>
  );
};

// --- TopBar component ---
export function TopBar() {
  const { data: session, status } = useVerifiedSession();
  const { openModal } = useModal();
  const pathname = usePathname();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  // True when the password has run out (180 days): the window comes up by itself after sign-in and cannot be closed
  const [passwordRequired, setPasswordRequired] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [isLogoModalOpen, setIsLogoModalOpen] = useState(false);
  const openLogoModal = () => setIsLogoModalOpen(true);
  const closeLogoModal = () => setIsLogoModalOpen(false);

  const [isOmnibarOpen, setIsOmnibarOpen] = useState(false);
  // A question to ask in the search window: the one the address carried (IMS's "Open the PAX editor", dsp-shared/paxFix), settled by src/lib/launch.ts, or one that was waiting when this page was loaded again (src/lib/tabLive.ts keeps it until it has been asked).
  // I open the search window and give the question to it; a tab with no sign-in of its own gets the sign-in window at once, holding the ticket number IMS sent so that only the password is asked.
  const [launchQuestion, setLaunchQuestion] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void settleArrival().then(() => {
      if (!live) return;
      const todo = readPending();
      if (!todo) return;
      setLaunchQuestion(todo.question);
      setIsOmnibarOpen(true);
      if (!isTabSessionActive()) {
        offerLoginTicket(todo.ticket);
        openModal();
      }
    });
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once per page: openModal only sets a flag
  }, []);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<GuideTab>("samples");

  // I compute the executive validation with the exact 6-digit rule starting with 4, plus the user role check
  const userTicket = (session?.user as any)?.ticketNo || "";

  // I treat the user as authorized if it is a valid 6-digit ticket starting with 4
  const isExecutiveUser = /^4\d{5}$/.test(userTicket.trim());

  // After sign-in: if this person's password has run out (valid 180 days), the change window comes up by itself and cannot be closed. I make one small request per sign-in; the server decides (the HOD in the development phase never is).
  useEffect(() => {
    const t = userTicket.trim();
    if (!PASSWORD_MODULE_ENABLED || !t) { setPasswordRequired(false); return; }
    let live = true;
    fetch("/api/account/password", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { required?: boolean } | null) => { if (live && d?.required) { setPasswordRequired(true); setIsPasswordOpen(true); } })
      .catch(() => undefined);
    return () => { live = false; };
  }, [userTicket]);

  // I listen for programmatic Omnibar open requests from any component
  useEffect(() => {
    const handleOpenOmnibar = () => setIsOmnibarOpen(true);
    window.addEventListener("open-omnibar", handleOpenOmnibar);
    return () => window.removeEventListener("open-omnibar", handleOpenOmnibar);
  }, []);

  // Any component may open the search window and have a question asked in it at once (src/lib/help/openSearch.ts): it goes the road of a question that came with the address
  useEffect(() => {
    const onAsk = (e: Event) => {
      const q = (e as CustomEvent<{ question?: string }>).detail?.question;
      if (typeof q !== "string" || !q.trim()) return;
      setLaunchQuestion(q);
      setIsOmnibarOpen(true);
    };
    window.addEventListener(OMNIBAR_ASK_EVENT, onAsk);
    return () => window.removeEventListener(OMNIBAR_ASK_EVENT, onAsk);
  }, []);

  // I let the guide be opened from anywhere on the page (a hint in the search bar, a link), on the tab asked for
  useEffect(() => {
    const handleOpenGuide = (e: Event) => {
      const tab = (e as CustomEvent<{ tab?: GuideTab }>).detail?.tab;
      setGuideTab(tab === "how" || tab === "utility" || tab === "eds" ? tab : (tab as string) === "types" ? "how" : "samples"); // my old "What to type" tab is now the end of "How it works"
      setIsHelpOpen(true);
    };
    window.addEventListener(OPEN_GUIDE_EVENT, handleOpenGuide);
    return () => window.removeEventListener(OPEN_GUIDE_EVENT, handleOpenGuide);
  }, []);

  // "Try it" in the guide: I close the guide, open the search bar and type the sample question in it. The reader edits any [blank] and presses Enter: nothing is sent by itself.
  const tryQuestion = (question: string) => {
    setIsHelpOpen(false);
    setIsOmnibarOpen(true);
    // The search window is fetched lazily, so I hand the sample over once its code is here (at once when it already is); it is never sent to a window that is not listening yet
    void loadOmnibar().then(() => window.setTimeout(() => window.dispatchEvent(new CustomEvent(OMNIBAR_PREFILL_EVENT, { detail: { query: question } })), 120));
  };

  // I use a single, clean keyboard listener with capture mode for robust global interception
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // I toggle the modal on Cmd+K / Ctrl+K
      if ((e.metaKey || e.ctrlKey) && e.code === "KeyK") {
        e.preventDefault();
        e.stopPropagation();
        setIsOmnibarOpen((prev) => !prev);
      }
      // I close the modal on Escape
      if (e.key === "Escape" || e.code === "Escape") {
        // I leave this Escape to an open dropdown of the calculators (it closes the list, not the search window); same for a picture opened over the page (dsp-shared PictureModal marks its layer data-escape-own)
        if (e.target instanceof Element && e.target.closest('[data-select-open="true"], [data-escape-own="true"]')) return;
        // I leave this Escape to the Utility Services page when it stands alone in the search window: it goes back one step, to the ordinary window (OmnibarModal.tsx marks itself with data-escape-back)
        if (document.querySelector('[data-escape-back="true"]')) return;
        setIsOmnibarOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () =>
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <>
      <div className="bg-[#1a1a1a] text-white px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
        <div className="shrink-0">
          <DspLogoVibrant onClick={openLogoModal} />
        </div>

        <div className="flex-1 flex justify-center px-4 lg:px-8">
          <TopBarSearch onClick={() => setIsOmnibarOpen(true)} />
        </div>

        <div className="shrink-0 flex items-center gap-4">
          <button
            className="p-1 hover:bg-gray-700 rounded-full"
            aria-label="Settings"
          >
            <Settings size={22} />
          </button>
          <button
            className="p-1 hover:bg-gray-700 rounded-full"
            aria-label="Help"
            onPointerEnter={() => void loadHelp()}
            onClick={() => { setGuideTab("samples"); setIsHelpOpen(true); }}
          >
            <HelpCircle size={22} />
          </button>

          {status === "authenticated" && session?.user ? (
            // THE PICTURE is the person's ONE picture for ESS, IMS and the intranet (dsp-shared/AvatarPicker, kept in one database row). The round button chooses it (the Mac's file window, then the round placement window);
            // the small arrow beside it opens the menu that used to open from the circle.
            <AvatarPicker owner={userTicket}>
            {({ src: picture, choose, remove }) => (
            <div ref={dropdownRef} className="relative flex items-center gap-1">
              <button
                onClick={choose}
                title={picture ? "Change your picture" : "Choose your picture"}
                aria-label={picture ? "Change your picture" : "Choose your picture"}
                className="dsp-tap relative w-10 h-10 rounded-full focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-800 focus:ring-blue-500"
              >
                {picture ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a local blob of the person's own picture; the image optimiser cannot carry the session
                  <img src={picture} alt={session.user.name || "User Avatar"} className="h-full w-full rounded-full object-cover" />
                ) : session.user.image ? (
                  <Image
                    src={session.user.image}
                    alt={session.user.name || "User Avatar"}
                    fill
                    className="rounded-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full rounded-full bg-blue-600 flex items-center justify-center">
                    <span className="font-medium text-white text-base">
                      {getInitials(session.user.name)}
                    </span>
                  </div>
                )}
              </button>
              <button
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                aria-label="Account menu"
                aria-expanded={isDropdownOpen}
                className="dsp-tap grid h-8 w-6 place-items-center rounded-full hover:bg-gray-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              >
                <ChevronDown size={16} />
              </button>
              <AnimatePresence>
                {isDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2, ease: "easeInOut" }}
                    className="absolute right-0 top-full mt-2 w-64 bg-white rounded-lg shadow-2xl border p-2 z-20"
                  >
                    <div className="p-2 border-b border-neutral-200">
                      <p className="font-bold text-neutral-800">
                        Welcome, {getFriendlyFirstName(session.user.name)}
                      </p>
                      <p className="text-sm text-neutral-500">
                        {session.user.email}
                      </p>
                    </div>
                    <nav className="mt-2 flex flex-col space-y-1">
                      {pathname !== "/" && (
                        <Link
                          href="/"
                          className="flex items-center gap-3 p-2 rounded-md text-neutral-600 font-medium hover:bg-neutral-100 transition-colors"
                          onClick={() => setIsDropdownOpen(false)}
                        >
                          <Undo2 size={18} />
                          <span className="text-sm">Home</span>
                        </Link>
                      )}
                      {picture && (
                        <button
                          onClick={() => { setIsDropdownOpen(false); remove(); }}
                          className="w-full flex items-center gap-3 p-2 rounded-md text-neutral-600 font-medium hover:bg-neutral-100 transition-colors"
                        >
                          <ImageOff size={18} />
                          <span className="text-sm">Remove picture</span>
                        </button>
                      )}
                      {PASSWORD_MODULE_ENABLED && <button
                        data-change-password-item
                        onClick={() => { setIsDropdownOpen(false); setIsPasswordOpen(true); }}
                        className="w-full flex items-center gap-3 p-2 rounded-md text-neutral-600 font-medium hover:bg-neutral-100 transition-colors"
                      >
                        <KeyRound size={18} />
                        <span className="text-sm">Change password</span>
                      </button>}
                      {/* The developer reference (/developers, built by scripts/docs/build-api-docs.mjs). I put it just above Sign-out in this menu. It opens in a new tab, and a plain link is right here: the route is a handler, not a page. */}
                      <a
                        href="/developers"
                        target="_blank"
                        rel="noopener"
                        data-developer-reference
                        onClick={() => setIsDropdownOpen(false)}
                        className="w-full flex items-center gap-3 p-2 rounded-md text-neutral-600 font-medium hover:bg-neutral-100 transition-colors"
                      >
                        <BookOpenText size={18} />
                        <span className="text-sm">Developer reference</span>
                      </a>
                      <button
                        onClick={() => signOut()}
                        className="w-full flex items-center gap-3 p-2 rounded-md text-neutral-600 font-medium hover:bg-neutral-100 transition-colors"
                      >
                        <LogOut size={18} />
                        <span className="text-sm">Sign out</span>
                      </button>
                    </nav>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            )}
            </AvatarPicker>
          ) : (
            <button
              onClick={() => openModal()}
              className="flex items-center gap-1.5 text-base font-medium hover:text-gray-300"
            >
              <LogIn size={18} />
              Sign in
            </button>
          )}
        </div>
      </div>

      <LogoModal isOpen={isLogoModalOpen} onClose={closeLogoModal} />
      <OmnibarModal
        isOpen={isOmnibarOpen}
        setIsOpen={setIsOmnibarOpen}
        isExecutive={isExecutiveUser}
        ticketNo={userTicket.trim() || undefined}
        launchQuestion={launchQuestion}
        onLaunchHandled={() => { setLaunchQuestion(null); clearPending(); }}
      />
      <HelpManualModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} initialTab={guideTab} isExecutive={isExecutiveUser} onTry={tryQuestion} />
      {PASSWORD_MODULE_ENABLED && <ChangePasswordModal isOpen={isPasswordOpen} required={passwordRequired} onChanged={() => setPasswordRequired(false)} onClose={() => setIsPasswordOpen(false)} />}
      <HolidayNotificationToast />
    </>
  );
}
