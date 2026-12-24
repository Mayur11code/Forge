"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { X, ArrowRight, Trophy, Lock, Check, Compass } from "lucide-react";

export type FragmentId =
  | "tape_booth"
  | "slow_motion"
  | "rollback_trace"
  | "colophon_rest";

export interface HuntFragment {
  id: FragmentId;
  code: string;
  title: string;
  locationLabel: string;
  note: string;
  nextClue: string;
}

export const HUNT_FRAGMENTS: HuntFragment[] = [
  {
    id: "tape_booth",
    code: "01",
    title: "The Midnight Needle",
    locationLabel: "Signal I · Header Silence",
    note: "Needles don't lie at 2 AM. Some nights, code isn't built to brag about — it's built to keep you company.",
    nextClue:
      "Something in the opening words moves too gently to rush. Rest your weight on the stillness until it answers.",
  },
  {
    id: "slow_motion",
    code: "02",
    title: "Between Heartbeats",
    locationLabel: "Signal II · First Stanza",
    note: "Everyone chases lower latency. Nobody tells you the things worth keeping only appear when you stop rushing.",
    nextClue:
      "When the chain breaks forward, something has to walk it back. Follow the fracture to the fourth stone — the one holding the warehouse key.",
  },
  {
    id: "rollback_trace",
    code: "03",
    title: "What Cannot Roll Back",
    locationLabel: "Signal III · Fault Trace",
    note: "A transaction compensates a failed lock and leaves zero trace. People don't roll back that easily — we just carry the memory cleanly.",
    nextClue:
      "Every ledger ends with the hours it was built in. Look where the page signs its own name, and wake the quiet hours twice.",
  },
  {
    id: "colophon_rest",
    code: "04",
    title: "2:14 AM Departure",
    locationLabel: "Signal IV · Endpaper",
    note: "Most interfaces want your attention. Thank you for noticing the quiet corners instead.",
    nextClue: "All four fragments gathered. Platform 04 is open.",
  },
];

interface TreasureHuntModalProps {
  isOpen: boolean;
  onClose: () => void;
  foundIds: FragmentId[];
  toastFragment: HuntFragment | null;
  onOpenModalFromToast: () => void;
  onDismissToast: () => void;
}

export function TreasureHuntOverlay({
  isOpen,
  onClose,
  foundIds,
  toastFragment,
  onOpenModalFromToast,
  onDismissToast,
}: TreasureHuntModalProps) {
  const [portalPath] = useState<string>("/after-hours?ticket=platform-04");
  const [qrData, setQrData] = useState<{ svg: string; url: string }>({
    svg: "",
    url: portalPath,
  });

  const allFound = HUNT_FRAGMENTS.every((f) => foundIds.includes(f.id));

  useEffect(() => {
    if (!allFound) return;
    const origin =
      typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    const url = `${origin}${portalPath}`;

    let active = true;
    QRCode.toString(url, {
      type: "svg",
      width: 196,
      margin: 2,
      color: {
        dark: "#f4f4f5",
        light: "#090a0f",
      },
    })
      .then((svg) => {
        if (active) setQrData({ svg, url });
      })
      .catch(() => {
        if (active) setQrData({ svg: "", url });
      });

    return () => {
      active = false;
    };
  }, [allFound, portalPath]);

  return (
    <>
      {/* Subtle bottom-right Night Log launcher once the first clue is found */}
      {foundIds.length > 0 && !isOpen && (
        <button
          type="button"
          onClick={onOpenModalFromToast}
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-3.5 py-2 border border-white/[0.14] bg-[#090a0f]/90 backdrop-blur-xl hover:border-amber-200/40 text-zinc-200 font-mono text-[11px] tracking-wider shadow-[0_12px_36px_rgba(0,0,0,0.75)] transition-all duration-300 cursor-pointer group"
          title="Revisit discovered notes & hints"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              allFound
                ? "bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.8)] animate-pulse"
                : "bg-sky-300"
            }`}
          />
          <span className="text-zinc-400 group-hover:text-zinc-200">NIGHT LOG</span>
          <span className="text-zinc-100 font-semibold">
            {foundIds.length}/{HUNT_FRAGMENTS.length}
          </span>
        </button>
      )}

      {/* Top-Right Game-Style Achievement Popup */}
      {toastFragment && !isOpen && (
        <div
          role="status"
          onClick={onOpenModalFromToast}
          className="fixed top-20 right-5 z-[60] w-[340px] max-w-[calc(100vw-2.5rem)] border border-amber-200/35 bg-[#090a0f]/95 backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.88)] overflow-hidden cursor-pointer group animate-in fade-in slide-in-from-right-4 duration-300"
        >
          {/* Subtle top achievement accent bar */}
          <div className="h-[2px] w-full bg-gradient-to-r from-amber-300/80 via-amber-100/60 to-transparent" />

          <div className="p-3.5 flex items-start gap-3">
            {/* Achievement Emblem */}
            <div className="shrink-0 w-10 h-10 border border-amber-200/30 bg-amber-300/10 flex flex-col items-center justify-center">
              <Trophy className="w-4 h-4 text-amber-200" />
              <span className="font-mono text-[8px] tracking-widest text-amber-200/80 mt-0.5">
                {toastFragment.code}/{String(HUNT_FRAGMENTS.length).padStart(2, "0")}
              </span>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[9px] tracking-[0.2em] uppercase text-amber-200/90">
                  Achievement Unlocked
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDismissToast();
                  }}
                  aria-label="Dismiss achievement"
                  className="text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="text-xs font-medium text-zinc-100 mt-0.5 truncate">
                {toastFragment.title}
              </div>

              <p className="mt-1.5 text-[11px] text-zinc-400 font-light leading-snug line-clamp-2">
                {toastFragment.nextClue}
              </p>

              <div className="mt-2 font-mono text-[9.5px] uppercase tracking-wider text-amber-200/80 group-hover:text-amber-200">
                {allFound ? "Open QR Ticket →" : "Click to view Night Log →"}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full Night Log (Revisit all visited hints + notes) & QR Portal Modal */}
      {isOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          onClick={onClose}
        >
          <div
            className="relative w-full max-w-2xl border border-white/[0.14] bg-[#08090e] text-zinc-100 shadow-[0_30px_90px_rgba(0,0,0,0.95)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08] bg-zinc-950/80">
              <div className="flex items-center gap-2.5 font-mono text-xs tracking-[0.18em] uppercase">
                <span
                  className={`w-2 h-2 rounded-full ${
                    allFound ? "bg-amber-300" : "bg-sky-300"
                  }`}
                />
                <span className="text-zinc-200 font-semibold">
                  After-Hours Night Log
                </span>
                <span className="text-zinc-500">
                  [{foundIds.length}/{HUNT_FRAGMENTS.length}]
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close night log"
                className="text-zinc-500 hover:text-zinc-100 transition-colors p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
              {/* Fragment Cards */}
              <div className="space-y-3">
                {HUNT_FRAGMENTS.map((frag, index) => {
                  const found = foundIds.includes(frag.id);
                  const prevFound =
                    index > 0 && foundIds.includes(HUNT_FRAGMENTS[index - 1].id);

                  return (
                    <div
                      key={frag.id}
                      className={`p-4 border transition-colors ${
                        found
                          ? "border-white/[0.14] bg-white/[0.025]"
                          : "border-white/[0.06] bg-black/40"
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] tracking-widest uppercase">
                        <span className={found ? "text-amber-200" : "text-zinc-500"}>
                          {found
                            ? `Achievement ${frag.code} · ${frag.title}`
                            : `Signal ${frag.code} · Undiscovered`}
                        </span>
                        {found ? (
                          <span className="inline-flex items-center gap-1 text-zinc-300">
                            <Check className="w-3 h-3 text-amber-300" />
                            Unlocked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-zinc-600">
                            <Lock className="w-3 h-3" />
                            Locked
                          </span>
                        )}
                      </div>

                      {found ? (
                        <>
                          <p className="mt-2 text-xs sm:text-sm text-zinc-200 font-light leading-relaxed">
                            &ldquo;{frag.note}&rdquo;
                          </p>
                          <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-start gap-2 text-[11px] font-mono text-zinc-400 leading-relaxed">
                            <Compass className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" />
                            <span>
                              <span className="text-sky-300 uppercase tracking-wider">
                                {index === HUNT_FRAGMENTS.length - 1 ? "Signal:" : "Hint Left:"}
                              </span>{" "}
                              {frag.nextClue}
                            </span>
                          </div>
                          <div className="mt-2 text-[10px] font-mono text-zinc-600">
                            {frag.locationLabel}
                          </div>
                        </>
                      ) : (
                        <p className="mt-2 text-xs font-mono text-zinc-500 leading-relaxed">
                          {prevFound
                            ? `Whispered hint: ${HUNT_FRAGMENTS[index - 1].nextClue}`
                            : "Uncover earlier signals to hear this hint."}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Finale QR Code Portal */}
              {allFound ? (
                <div className="border border-amber-200/25 bg-gradient-to-b from-amber-300/[0.05] to-transparent p-5 flex flex-col sm:flex-row items-center gap-6">
                  <div className="shrink-0 p-3 border border-white/[0.12] bg-[#090a0f]">
                    {qrData.svg ? (
                      <div
                        className="w-36 h-36 [&>svg]:w-full [&>svg]:h-full"
                        dangerouslySetInnerHTML={{ __html: qrData.svg }}
                        aria-label="QR code to /after-hours"
                      />
                    ) : (
                      <div className="w-36 h-36 flex items-center justify-center font-mono text-[10px] text-zinc-500">
                        Generating QR...
                      </div>
                    )}
                  </div>

                  <div className="flex-1 text-center sm:text-left space-y-3">
                    <div className="font-mono text-[10px] tracking-[0.2em] uppercase text-amber-200">
                      Platform 04 · 02:14 AM · Ticket Issued
                    </div>
                    <h3 className="text-lg sm:text-xl font-light text-zinc-100">
                      Between commits, the last train hasn&apos;t left yet.
                    </h3>
                    <p className="text-xs text-zinc-400 font-light leading-relaxed">
                      Scan this QR code on your phone or step straight onto Platform 04 from here. No metrics. Just a quiet walk in the rain.
                    </p>
                    <div className="pt-1 flex flex-col sm:flex-row items-center gap-3">
                      <Link
                        href={portalPath}
                        onClick={onClose}
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-zinc-100 hover:bg-white text-zinc-950 font-mono text-xs font-semibold tracking-wider transition-all"
                      >
                        <span>Step onto Platform 04</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                      <span className="font-mono text-[10px] text-zinc-500 truncate max-w-[220px]">
                        {qrData.url}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="border border-white/[0.06] bg-zinc-950/60 px-4 py-3 font-mono text-[11px] text-zinc-500 text-center">
                  Uncover all 4 hidden signals to stamp your QR ticket.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
