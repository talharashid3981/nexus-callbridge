"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "@/lib/toast";
import { AppReadyContext } from "./app-ready-context";

type PreloaderPhase = "loading" | "moving" | "revealing" | "done";

const INITIALIZATION_FALLBACK_MS = 12_000;
const LOGO_MOVE_MS = 720;
const DIAGONAL_REVEAL_MS = 850;
const LOGO_WIDTH = 56;
const LOGO_HEIGHT = 64;

export default function AppPreloader({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<PreloaderPhase>("loading");
  const [appReady, setAppReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [hasLogoTarget, setHasLogoTarget] = useState(false);
  const [logoTransform, setLogoTransform] = useState(
    "translate3d(0, 0, 0) scale(1)",
  );
  const appReadyRef = useRef(false);
  const originalOverflow = useRef<{ html: string; body: string } | null>(null);

  const signalAppReady = useCallback(() => {
    if (appReadyRef.current) return;
    appReadyRef.current = true;
    setAppReady(true);
  }, []);

  useEffect(() => {
    const motionPreference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    const updateMotionPreference = () =>
      setReducedMotion(motionPreference.matches);

    updateMotionPreference();
    motionPreference.addEventListener("change", updateMotionPreference);
    return () =>
      motionPreference.removeEventListener("change", updateMotionPreference);
  }, []);

  useEffect(() => {
    if (!window.location.pathname.startsWith("/dashboard")) {
      signalAppReady();
    }
  }, [signalAppReady]);

  useEffect(() => {
    if (appReady) return;

    const timeout = window.setTimeout(() => {
      toast.warning("Workspace loading is taking longer than expected.");
      signalAppReady();
    }, INITIALIZATION_FALLBACK_MS);

    return () => window.clearTimeout(timeout);
  }, [appReady, signalAppReady]);

  useEffect(() => {
    originalOverflow.current = {
      html: document.documentElement.style.overflow,
      body: document.body.style.overflow,
    };
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    return () => {
      if (!originalOverflow.current) return;
      document.documentElement.style.overflow = originalOverflow.current.html;
      document.body.style.overflow = originalOverflow.current.body;
    };
  }, []);

  useEffect(() => {
    if (phase !== "done" && !(appReady && reducedMotion)) return;
    if (!originalOverflow.current) return;
    document.documentElement.style.overflow = originalOverflow.current.html;
    document.body.style.overflow = originalOverflow.current.body;
  }, [appReady, phase, reducedMotion]);

  useEffect(() => {
    if (!appReady) return;
    if (reducedMotion) return;

    const frame = window.requestAnimationFrame(() => {
      const target = Array.from(
        document.querySelectorAll<HTMLElement>("[data-app-preloader-target]"),
      ).find((element) => {
        const bounds = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return (
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          bounds.width > 0 &&
          bounds.height > 0 &&
          bounds.right > 0 &&
          bounds.bottom > 0 &&
          bounds.left < window.innerWidth &&
          bounds.top < window.innerHeight
        );
      });

      if (target) {
        const bounds = target.getBoundingClientRect();
        const startLeft = window.innerWidth / 2 - LOGO_WIDTH / 2;
        const startTop = window.innerHeight / 2 - LOGO_HEIGHT / 2;
        const scale = bounds.width / LOGO_WIDTH;
        setHasLogoTarget(true);
        setLogoTransform(
          `translate3d(${bounds.left - startLeft}px, ${bounds.top - startTop}px, 0) scale(${scale})`,
        );
      } else {
        setHasLogoTarget(false);
        setLogoTransform("translate3d(0, 0, 0) scale(0.6)");
      }

      setPhase("moving");
    });

    return () => window.cancelAnimationFrame(frame);
  }, [appReady, reducedMotion]);

  useEffect(() => {
    if (phase === "moving") {
      const fallback = window.setTimeout(
        () => setPhase((current) => current === "moving" ? "revealing" : current),
        LOGO_MOVE_MS + 180,
      );
      return () => window.clearTimeout(fallback);
    }

    if (phase === "revealing") {
      const fallback = window.setTimeout(
        () => setPhase((current) => current === "revealing" ? "done" : current),
        DIAGONAL_REVEAL_MS + 180,
      );
      return () => window.clearTimeout(fallback);
    }
  }, [phase]);

  const visiblePhase =
    appReady && reducedMotion ? "done" : phase;
  const isBlocking = visiblePhase !== "done";

  return (
    <AppReadyContext.Provider value={signalAppReady}>
      <div
        aria-hidden={isBlocking}
        className="contents"
        inert={isBlocking}
      >
        {children}
      </div>
      {isBlocking && (
        <div
          aria-label="Loading workspace"
          className="app-preloader"
          data-phase={visiblePhase}
          onAnimationEnd={(event) => {
            if (
              event.target === event.currentTarget &&
              event.animationName === "app-preloader-diagonal-reveal"
            ) {
              setPhase("done");
            }
          }}
          role="status"
        >
          <div aria-hidden="true" className="app-preloader__glow" />
          <div
            aria-hidden="true"
            className="app-preloader__mark"
            onTransitionEnd={(event) => {
              if (
                event.propertyName === "transform" &&
                visiblePhase === "moving"
              ) {
                setPhase("revealing");
              }
            }}
            style={{
              opacity:
                visiblePhase === "loading" || hasLogoTarget ? 1 : 0,
              transform: logoTransform,
            }}
          >
            <Image
              alt=""
              className="h-full w-full object-contain"
              height={968}
              preload
              src="/logo.png"
              width={855}
            />
            <svg
              aria-hidden="true"
              className="app-preloader__energy"
              fill="none"
              viewBox="0 0 56 64"
            >
              <defs>
                <linearGradient
                  id="app-preloader-energy-gradient"
                  x1="18"
                  x2="41"
                  y1="14"
                  y2="45"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop stopColor="#62dab0" stopOpacity="0.15" />
                  <stop offset="0.5" stopColor="#ffffff" />
                  <stop offset="1" stopColor="#62dab0" />
                </linearGradient>
              </defs>
              <path
                className="app-preloader__energy-track"
                d="M18 14 C27 18 28 39 40 45"
              />
              <path
                className="app-preloader__energy-pulse"
                d="M18 14 C27 18 28 39 40 45"
              />
            </svg>
          </div>
        </div>
      )}
    </AppReadyContext.Provider>
  );
}
