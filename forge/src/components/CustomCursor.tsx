"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

export function CustomCursor() {
  const pathname = usePathname();
  const isLandingPage = pathname === "/";

  const containerRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const darkArrowRef = useRef<HTMLDivElement | null>(null);
  const coordsRef = useRef<HTMLDivElement | null>(null);
  const coordsTextRef = useRef<HTMLSpanElement | null>(null);

  const [isPointerDevice, setIsPointerDevice] = useState(false);

  // High-performance physics state stored in refs (Zero React re-render overhead)
  const mousePos = useRef({ x: -100, y: -100 });
  const ringPos = useRef({ x: -100, y: -100 });
  const ringScale = useRef(1.0);
  const isHoveringRef = useRef(false);
  const isTextInputRef = useRef(false);
  const isClickingRef = useRef(false);
  const isVisibleRef = useRef(false);

  useEffect(() => {
    // Only engage custom cursor if device has a fine pointer (mouse/trackpad)
    if (!window.matchMedia("(pointer: fine)").matches) {
      return;
    }

    setIsPointerDevice(true);
    document.body.classList.add("custom-cursor-hide");

    const pad = (n: number) => String(n).padStart(4, "0");

    const handleMouseMove = (e: MouseEvent) => {
      mousePos.current.x = e.clientX;
      mousePos.current.y = e.clientY;

      // Reveal cursor on initial mouse movement
      if (!isVisibleRef.current) {
        isVisibleRef.current = true;
        if (containerRef.current) {
          containerRef.current.style.opacity = "1";
        }
      }

      // Update 0-latency elements immediately
      // 1. Landing Page Precision Dot: locked to exact cursor tip
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
      }

      // 2. Other Pages Minimal Dark Arrow: hotspot aligned at top-left tip (0, 0)
      if (darkArrowRef.current) {
        darkArrowRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      }

      // Interactive element detection across page
      const target = e.target as HTMLElement | null;
      if (target) {
        // Text inputs
        const textInput = Boolean(
          target.closest(
            "input:not([type='checkbox']):not([type='radio']):not([type='range']):not([type='button']):not([type='submit']), textarea, [contenteditable='true']"
          )
        );
        if (textInput !== isTextInputRef.current) {
          isTextInputRef.current = textInput;
          if (containerRef.current) {
            containerRef.current.dataset.text = textInput ? "true" : "false";
          }
        }

        // Clickable buttons, links, toggles
        const interactive =
          !textInput &&
          Boolean(
            target.closest(
              "button, a, [role='button'], [role='tab'], [role='menuitem'], [role='combobox'], select, summary, .cursor-pointer, .react-flow__handle, .react-flow__node, [data-interactive='true']"
            )
          );
        if (interactive !== isHoveringRef.current) {
          isHoveringRef.current = interactive;
          if (containerRef.current) {
            containerRef.current.dataset.hover = interactive ? "true" : "false";
          }
        }
      }
    };

    const handleMouseDown = () => {
      isClickingRef.current = true;
      if (containerRef.current) {
        containerRef.current.dataset.clicking = "true";
      }
    };

    const handleMouseUp = () => {
      isClickingRef.current = false;
      if (containerRef.current) {
        containerRef.current.dataset.clicking = "false";
      }
    };

    const handleMouseLeave = () => {
      isVisibleRef.current = false;
      if (containerRef.current) {
        containerRef.current.style.opacity = "0";
      }
    };

    const handleMouseEnter = () => {
      isVisibleRef.current = true;
      if (containerRef.current) {
        containerRef.current.style.opacity = "1";
      }
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("mousedown", handleMouseDown, { passive: true });
    window.addEventListener("mouseup", handleMouseUp, { passive: true });
    document.documentElement.addEventListener("mouseleave", handleMouseLeave);
    document.documentElement.addEventListener("mouseenter", handleMouseEnter);

    // Smooth, framerate-independent physics loop using delta-time exponential damping
    let animId: number;
    let frameCount = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      animId = requestAnimationFrame(render);

      // Delta time capped to prevent tab-switch physics spikes
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      // Exponential smoothing:
      // Landing page: posDamping with lambda = 9.2 provides a distinct, elegant follow delay
      // where the ring gracefully trails behind the instant dot.
      const posDamping = 1 - Math.exp(-9.2 * dt);
      const scaleDamping = 1 - Math.exp(-24 * dt);

      // 1. Lerp follower ring position
      ringPos.current.x += (mousePos.current.x - ringPos.current.x) * posDamping;
      ringPos.current.y += (mousePos.current.y - ringPos.current.y) * posDamping;

      // 2. Compute target scale based on interaction state
      let targetScale = 1.0;
      if (isClickingRef.current) {
        targetScale = isHoveringRef.current ? 1.15 : 0.72;
      } else if (isTextInputRef.current) {
        targetScale = 0.82;
      } else if (isHoveringRef.current) {
        targetScale = 1.55;
      }

      ringScale.current += (targetScale - ringScale.current) * scaleDamping;

      // 3. Apply hardware-accelerated transform to follower ring
      // Crucial: translate(-50%, -50%) centers the ring exactly on ringPos
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${ringPos.current.x}px, ${ringPos.current.y}px, 0) translate(-50%, -50%) scale(${ringScale.current})`;
      }

      // 4. Update HUD coordinates position
      if (coordsRef.current) {
        coordsRef.current.style.transform = `translate3d(${ringPos.current.x + 20}px, ${ringPos.current.y + 20}px, 0)`;
      }

      // 5. Throttled coordinate text telemetry
      frameCount++;
      if (frameCount % 3 === 0 && coordsTextRef.current) {
        const x = Math.max(0, Math.round(mousePos.current.x));
        const y = Math.max(0, Math.round(mousePos.current.y));
        coordsTextRef.current.textContent = `+ X ${pad(x)} · Y ${pad(y)}`;
      }
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      document.body.classList.remove("custom-cursor-hide");
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mouseup", handleMouseUp);
      document.documentElement.removeEventListener("mouseleave", handleMouseLeave);
      document.documentElement.removeEventListener("mouseenter", handleMouseEnter);
    };
  }, []);

  if (!isPointerDevice) return null;

  return (
    <div
      ref={containerRef}
      data-hover="false"
      data-clicking="false"
      data-text="false"
      style={{ opacity: 0, transition: "opacity 0.2s ease" }}
      className="group pointer-events-none fixed inset-0 z-[99999] overflow-hidden select-none"
    >
      {/* =================================================================== */}
      {/* LANDING PAGE CURSOR: Precision Dot + Gracefully Delayed Follower Ring */}
      {/* =================================================================== */}
      {isLandingPage ? (
        <>
          {/* 1. Precision Center Dot (0-latency hardware cursor alignment) */}
          <div
            ref={dotRef}
            className="fixed top-0 left-0 w-1.5 h-1.5 rounded-full bg-white will-change-transform group-data-[hover=true]:scale-125 group-data-[hover=true]:shadow-[0_0_8px_rgba(255,255,255,0.9)] group-data-[text=true]:bg-cyan-400 group-data-[text=true]:shadow-[0_0_8px_rgba(34,211,238,0.8)] transition-all duration-150 ease-out"
            style={{ transformOrigin: "center center" }}
          />

          {/* 2. Precision Outer Follower Ring with Silky Follow Delay */}
          <div
            ref={ringRef}
            className="fixed top-0 left-0 w-8 h-8 rounded-full border border-white/35 flex items-center justify-center will-change-transform group-data-[hover=true]:border-white/80 group-data-[hover=true]:bg-white/[0.04] group-data-[hover=true]:shadow-[0_0_16px_rgba(255,255,255,0.18)] group-data-[clicking=true]:border-white/95 group-data-[clicking=true]:bg-white/[0.08] group-data-[text=true]:border-cyan-500/50 group-data-[text=true]:border-dashed transition-colors duration-150 ease-out"
            style={{ transformOrigin: "center center" }}
          >
            {/* Subtle crosshair tick marks: visible only on interactive hover */}
            <span className="absolute top-0 w-1 h-[1px] bg-white/70 opacity-0 group-data-[hover=true]:opacity-100 transition-opacity duration-150" />
            <span className="absolute bottom-0 w-1 h-[1px] bg-white/70 opacity-0 group-data-[hover=true]:opacity-100 transition-opacity duration-150" />
            <span className="absolute left-0 h-1 w-[1px] bg-white/70 opacity-0 group-data-[hover=true]:opacity-100 transition-opacity duration-150" />
            <span className="absolute right-0 h-1 w-[1px] bg-white/70 opacity-0 group-data-[hover=true]:opacity-100 transition-opacity duration-150" />
          </div>

          {/* 3. SLX Technical Coordinate HUD (Direct DOM updated) */}
          <div
            ref={coordsRef}
            className="fixed top-0 left-0 font-mono text-[9px] text-zinc-500 tracking-wider transition-opacity duration-150 will-change-transform hidden sm:block group-data-[clicking=true]:opacity-20 group-data-[text=true]:opacity-0"
          >
            <span ref={coordsTextRef}>+ X 0000 · Y 0000</span>
          </div>
        </>
      ) : (
        /* =================================================================== */
        /* OTHER PAGES: Minimal Dark Colored Arrow Pointer                      */
        /* =================================================================== */
        <div
          ref={darkArrowRef}
          className="fixed top-0 left-0 will-change-transform transition-transform duration-75 ease-out group-data-[clicking=true]:scale-90 group-data-[hover=true]:scale-105"
          style={{ transformOrigin: "0 0" }}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="filter drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] drop-shadow-[0_0_2px_rgba(255,255,255,0.2)]"
          >
            {/* Sleek Dark Obsidian/Charcoal Body with a Crisp Lighter-Shade High-Contrast Boundary */}
            <path
              d="M3 2L3 19L7.5 14.5L11.5 22.5L14.5 21L10.5 13L16.5 13L3 2Z"
              fill="#18181b"
              stroke="#f4f4f5"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Subtle Inner Highlight Facet for Premium Mechanical Feel */}
            <path
              d="M4.5 4.8L4.5 16.2L7.5 13.2L11.2 20.6L12.8 19.8L9.2 12.4L14.4 12.4L4.5 4.8Z"
              fill="#27272a"
            />
            {/* Interactive Reticle Indicator on Hover */}
            <circle
              cx="5"
              cy="4"
              r="1"
              className="fill-zinc-300 group-data-[hover=true]:fill-emerald-400 transition-colors duration-150"
            />
          </svg>
        </div>
      )}
    </div>
  );
}

export default CustomCursor;
