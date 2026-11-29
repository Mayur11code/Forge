"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

export function CustomCursor() {
  const pathname = usePathname();
  const isLandingPage = pathname === "/";

  const containerRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const coordsRef = useRef<HTMLDivElement | null>(null);
  const coordsTextRef = useRef<HTMLSpanElement | null>(null);

  const [isPointerDevice, setIsPointerDevice] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  // High-performance physics state stored in refs (Zero React re-render overhead)
  const mousePos = useRef({ x: -100, y: -100 });
  const ringPos = useRef({ x: -100, y: -100 });
  const ringScale = useRef(1.0);
  const isHoveringRef = useRef(false);
  const isTextInputRef = useRef(false);
  const isClickingRef = useRef(false);
  const isVisibleRef = useRef(false);

  useEffect(() => {
    // ONLY engage the custom cursor on the landing page ("/")
    if (!isLandingPage) {
      document.body.classList.remove("custom-cursor-hide");
      return;
    }

    // Only engage custom cursor if device has a fine pointer (mouse/trackpad)
    if (!window.matchMedia("(pointer: fine)").matches) {
      return;
    }

    setIsPointerDevice(true);
    // Note: Do NOT add "custom-cursor-hide" immediately on mount!
    // Keeping native cursor visible until the first verified mouse interaction
    // ensures the pointer is never invisible when first loading the landing page.

    const pad = (n: number) => String(n).padStart(4, "0");

    const activateCursor = (clientX: number, clientY: number) => {
      mousePos.current.x = clientX;
      mousePos.current.y = clientY;

      if (!isVisibleRef.current) {
        isVisibleRef.current = true;
        ringPos.current.x = clientX;
        ringPos.current.y = clientY;
        document.body.classList.add("custom-cursor-hide");
        setIsVisible(true);
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      activateCursor(e.clientX, e.clientY);

      // Update 0-latency precision center dot locked to exact cursor tip
      const dotScale = isHoveringRef.current ? 1.25 : 1.0;
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%) scale(${dotScale})`;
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
          if (dotRef.current) {
            const scale = interactive ? 1.25 : 1.0;
            dotRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%) scale(${scale})`;
          }
        }
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      activateCursor(e.clientX, e.clientY);
      isClickingRef.current = true;
      if (containerRef.current) {
        containerRef.current.dataset.clicking = "true";
      }
      if (dotRef.current) {
        const scale = isHoveringRef.current ? 0.9 : 0.8;
        dotRef.current.style.transform = `translate3d(${mousePos.current.x}px, ${mousePos.current.y}px, 0) translate(-50%, -50%) scale(${scale})`;
      }
    };

    const handleMouseUp = () => {
      isClickingRef.current = false;
      if (containerRef.current) {
        containerRef.current.dataset.clicking = "false";
      }
      if (dotRef.current) {
        const scale = isHoveringRef.current ? 1.25 : 1.0;
        dotRef.current.style.transform = `translate3d(${mousePos.current.x}px, ${mousePos.current.y}px, 0) translate(-50%, -50%) scale(${scale})`;
      }
    };

    const handleMouseLeave = () => {
      isVisibleRef.current = false;
      document.body.classList.remove("custom-cursor-hide");
      setIsVisible(false);
    };

    const handleMouseEnter = (e: MouseEvent) => {
      if (e.clientX > 0 && e.clientY > 0) {
        activateCursor(e.clientX, e.clientY);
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
      // Landing page: posDamping with lambda = 9.2 provides a silky follow delay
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
      // translate(-50%, -50%) centers the ring exactly on ringPos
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
  }, [isLandingPage]);

  // If not on landing page or not a mouse/pointer device, render NOTHING!
  if (!isLandingPage || !isPointerDevice) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      data-hover="false"
      data-clicking="false"
      data-text="false"
      style={{ opacity: isVisible ? 1 : 0, transition: "opacity 0.2s ease" }}
      className="group pointer-events-none fixed inset-0 z-[99999] overflow-hidden select-none"
    >
      {/* 1. Precision Center Dot (0-latency hardware cursor alignment) */}
      <div
        ref={dotRef}
        className="fixed top-0 left-0 w-1.5 h-1.5 rounded-full bg-white will-change-transform group-data-[hover=true]:shadow-[0_0_8px_rgba(255,255,255,0.9)] group-data-[text=true]:bg-cyan-400 group-data-[text=true]:shadow-[0_0_8px_rgba(34,211,238,0.8)] transition-[background-color,box-shadow,opacity] duration-150 ease-out"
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

      {/* 3. Technical Coordinate HUD */}
      <div
        ref={coordsRef}
        className="fixed top-0 left-0 font-mono text-[9px] text-zinc-500 tracking-wider transition-opacity duration-150 will-change-transform hidden sm:block group-data-[clicking=true]:opacity-20 group-data-[text=true]:opacity-0"
      >
        <span ref={coordsTextRef}>+ X 0000 · Y 0000</span>
      </div>
    </div>
  );
}

export default CustomCursor;
