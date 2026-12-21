"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "ef_pwa_install_dismissed";

export function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) return;
    if (localStorage.getItem(DISMISS_KEY) === "1") return;

    setDismissed(false);

    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua) && !("MSStream" in window);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    if (isIos && isSafari) {
      setShowIosTip(true);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  function dismiss() {
    setDismissed(true);
    setDeferredPrompt(null);
    setShowIosTip(false);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore storage errors
    }
  }

  async function install() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") dismiss();
    else setDeferredPrompt(null);
  }

  if (dismissed || (!deferredPrompt && !showIosTip)) return null;

  return (
    <div className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-sm rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-3.5 shadow-lg lg:hidden">
      <div className="flex items-center gap-3">
        <img src="/logo.png" alt="Everframe" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[#1a1d1b]">Install Everframe</p>
          {deferredPrompt ? (
            <p className="text-[11px] text-[#5d6058]">Add to your home screen for instant access.</p>
          ) : (
            <p className="inline-flex items-center gap-1 text-[11px] text-[#5d6058]">
              Tap <Share className="h-3 w-3 text-[#0e4332]" /> Share → <strong>Add to Home Screen</strong>
            </p>
          )}
        </div>
        {deferredPrompt && (
          <button
            type="button"
            onClick={install}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#0e4332] px-3 py-1.5 text-xs font-medium text-white"
          >
            <Download className="h-3.5 w-3.5" />
            Install
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss install prompt"
          className="rounded-lg p-1 text-[#5d6058] hover:bg-[#ebe6d9]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
