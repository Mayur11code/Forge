"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import {
  ArrowRight,
  LogIn,
  Volume2,
  VolumeX,
  Play,
  Pause,
  ChevronRight,
  ChevronLeft,
  Copy,
  Check,
  X,
} from "lucide-react";

import InteractiveWorkflowShowcase from "@/components/InteractiveWorkflowShowcase";
import OrbitalCarousel from "@/components/OrbitalCarousel";
import SystemEventsGame from "@/components/SystemEventsGame";
import mainlogo from "@/lib/icons/mainlogo.png";
import {
  TreasureHuntOverlay,
  HUNT_FRAGMENTS,
  type FragmentId,
  type HuntFragment,
} from "@/components/easter-egg/TreasureHuntModal";

// ============================================================================
// ARCHITECTURAL DATA CONTRACTS
// ============================================================================

interface OrbitalCard {
  id: string;
  index: string;
  tag: string;
  title: string;
  subtitle: string;
  metric: string;
  codeSnippet: string;
}

const ORBITAL_CARDS: OrbitalCard[] = [
  {
    id: "mutex",
    index: "01",
    tag: "Row lock serialization",
    title: "PostgreSQL row mutex",
    subtitle: "FOR UPDATE concurrency gate",
    metric: "Sole admin invariant",
    codeSnippet: `SELECT id FROM "Organization" WHERE id = $orgId FOR UPDATE;`,
  },
  {
    id: "outbox",
    index: "02",
    tag: "Domain CDC persistence",
    title: "Transactional outbox",
    subtitle: "Atomic domain event creation",
    metric: "0 ghost event leaks",
    codeSnippet: `await db.$transaction([tx.task.update(...), tx.outbox.create(...)]);`,
  },
  {
    id: "saga",
    index: "03",
    tag: "Deterministic DAG",
    title: "Reverse saga engine",
    subtitle: "Backward compensation chain",
    metric: "Zero orphaned state",
    codeSnippet: `await saga.compensate({ runId, chain: step.compensatingActions });`,
  },
  {
    id: "agent",
    index: "04",
    tag: "Human approval boundary",
    title: "Midnight agent gate",
    subtitle: "Reviewable diff signature",
    metric: "Dual-key verification",
    codeSnippet: `if (proposal.criticality === "HIGH") renderApprovalCard(proposal);`,
  },
  {
    id: "tombstone",
    index: "05",
    tag: "Vector lifecycle",
    title: "Pinecone tombstones",
    subtitle: "Deterministic vector erasure",
    metric: "Strict tenant isolation",
    codeSnippet: `await pinecone.deleteMany({ filter: { orgId: { $eq: orgId } } });`,
  },
  {
    id: "tokens",
    index: "06",
    tag: "Cryptographic delivery",
    title: "Resend token fabric",
    subtitle: "24-hour single-tenant invite",
    metric: "Crypto-random UUID",
    codeSnippet: `await db.invitation.create({ token: crypto.randomUUID(), orgId });`,
  },
];

interface SystemChapter {
  id: string;
  index: string;
  title: string;
  subtitle: string;
  detail: string;
  quote: string;
  fileName: string;
  metrics: { label: string; value: string }[];
  code: string;
}

const CHAPTERS: SystemChapter[] = [
  {
    id: "identity",
    index: "01",
    title: "Tenant sanctuary & row mutex",
    subtitle: "PostgreSQL row lock serialization",
    detail: "Complete account onboarding, active organization context switching, and strict last-administrator safeguards enforced via database row-level mutex transactions.",
    quote: "A team should never be left without an anchor. Row locks guarantee exactly one admin always remains.",
    fileName: "mutex.transaction.ts",
    metrics: [
      { label: "Primitive", value: "SELECT FOR UPDATE" },
      { label: "Isolation", value: "Read committed" },
      { label: "Guarantee", value: "Sole admin invariant" },
    ],
    code: `await db.$transaction(async (tx) => {
  // Acquire row-level mutex on the organization anchor
  await tx.$executeRaw\`SELECT id FROM "Organization" WHERE id = \${orgId} FOR UPDATE\`;
  
  const admins = await tx.membership.count({
    where: { organizationId: orgId, role: "ADMIN" }
  });
  if (admins <= 1) {
    throw new Error("LAST_ADMIN_PROTECTED");
  }
  return tx.membership.delete({ where: { id: targetId } });
});`,
  },
  {
    id: "outbox",
    index: "02",
    title: "Transactional event outbox",
    subtitle: "Atomic domain CDC persistence",
    detail: "Domain events are written to PostgreSQL inside the same atomic transaction as the mutation. Distributed Redis leases prevent split-brain workers.",
    quote: "No ghost events. If the database rolls back, the event was never born.",
    fileName: "cdc.outbox.ts",
    metrics: [
      { label: "Outbox pattern", value: "Dual-write elimination" },
      { label: "Delivery", value: "At-least-once" },
      { label: "Lock mechanism", value: "Redis lease mutex" },
    ],
    code: `await db.$transaction([
  db.task.update({
    where: { id: taskId },
    data: { status: "IN_PROGRESS" }
  }),
  db.outboxEvent.create({
    data: {
      type: "task.updated",
      payload: { taskId, orgId, timestamp: Date.now() }
    }
  })
]);`,
  },
  {
    id: "saga",
    index: "03",
    title: "Deterministic saga engine",
    subtitle: "Reverse rollback compensation",
    detail: "Workflows execute as deterministic directed acyclic graphs. When an external step times out or fails, registered backward compensation routines trigger in reverse order.",
    quote: "When distributed steps break in the night, the engine walks back its footprints clean.",
    fileName: "saga.engine.ts",
    metrics: [
      { label: "Topology", value: "Deterministic DAG" },
      { label: "Rollback", value: "Reverse saga chain" },
      { label: "Side effects", value: "Zero orphaned state" },
    ],
    code: `try {
  await executeStep(step, context);
} catch (error) {
  // Trigger backward compensation chain in reverse order
  await sagaEngine.compensate({
    runId,
    failedStepId: step.id,
    compensationChain: step.compensatingActions.reverse()
  });
  throw new SagaCompensatedError(runId, step.id);
}`,
  },
  {
    id: "agent",
    index: "04",
    title: "Midnight autonomous agent",
    subtitle: "Inline human approval boundary",
    detail: "A conversational assistant that reasons over organization context and proposes structural DAG adjustments. High-impact operations present reviewable diff cards for human sign-off.",
    quote: "Intelligence that asks before it cuts. Critical migrations require human touch.",
    fileName: "agent.proposal.ts",
    metrics: [
      { label: "Execution model", value: "Tool proposal gateway" },
      { label: "Safety tier", value: "Human-in-the-loop" },
      { label: "Memory", value: "Scoped vector sandbox" },
    ],
    code: `const proposal = await agent.planModification({
  prompt,
  currentWorkflow
});

if (proposal.criticality === "HIGH") {
  return renderApprovalCard({
    proposal,
    requiresSignature: true,
    expiresAt: Date.now() + 3600000
  });
}`,
  },
  {
    id: "notifications",
    index: "05",
    title: "Whispered notification fabric",
    subtitle: "Cryptographic 24-hour tokens",
    detail: "Team member invitation lifecycles, transactional alerts, and delivery feedback backed by Resend API infrastructure with recipient boundary verification.",
    quote: "Invitations that respect borders. Tokens expire like milk at dawn.",
    fileName: "resend.delivery.ts",
    metrics: [
      { label: "Token entropy", value: "crypto.randomUUID()" },
      { label: "TTL lifespan", value: "24-hour auto-expire" },
      { label: "Scope", value: "Single-tenant boundary" },
    ],
    code: `const token = crypto.randomUUID();
await db.invitation.create({
  data: {
    email,
    token,
    expiresAt: new Date(Date.now() + 86400000),
    organizationId
  }
});`,
  },
  {
    id: "vectors",
    index: "06",
    title: "Semantic vector lifecycle",
    subtitle: "Pinecone indexing & deterministic tombstones",
    detail: "Project attachments upload to UploadThing, parse into semantic markdown chunks, generate embeddings, and ensure clean vector tombstoning on document deletion.",
    quote: "A system that forgets on command. Deleting a document wipes its ghost from vector space.",
    fileName: "pinecone.tombstone.ts",
    metrics: [
      { label: "Search index", value: "Cosine hybrid vector" },
      { label: "Chunking", value: "Semantic boundary" },
      { label: "Tombstoning", value: "Synchronous delete" },
    ],
    code: `await pinecone.index.deleteMany({
  filter: {
    organizationId: { $eq: orgId },
    documentId: { $eq: fileId }
  }
});`,
  },
];

interface DagNode {
  id: string;
  label: string;
  stepNumber: string;
  category: string;
  signature: string;
  compensation: string;
}

const DAG_NODES: DagNode[] = [
  {
    id: "trigger",
    label: "task.created",
    stepNumber: "Node 01",
    category: "Domain CDC trigger",
    signature: "{ taskId: UUID, priority: 'URGENT', organizationId: UUID }",
    compensation: "None (Event source invariant)",
  },
  {
    id: "filter",
    label: "condition.evaluate",
    stepNumber: "Node 02",
    category: "Isolated logic gate",
    signature: "payload.priority === 'URGENT' -> [true branch]",
    compensation: "None (Stateless evaluation)",
  },
  {
    id: "mutation",
    label: "task.assign_lead",
    stepNumber: "Node 03",
    category: "Transactional mutation",
    signature: "UPDATE \"Task\" SET assigneeId = $leadId WHERE id = $taskId",
    compensation: "UPDATE \"Task\" SET assigneeId = NULL WHERE id = $taskId",
  },
  {
    id: "delivery",
    label: "resend.dispatch_alert",
    stepNumber: "Node 04",
    category: "External provider",
    signature: "resend.emails.send({ to: lead.email, template: 'urgent_triage' })",
    compensation: "AuditLog.append({ event: 'NOTIFICATION_DISPATCH_RECORDED' })",
  },
];

// ============================================================================
// AUDIO GENERATORS (ANALOG TAPE HISS & MECHANICAL CLICKS)
// ============================================================================

function generateVinylNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const bufferSize = ctx.sampleRate * 2;
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const output = noiseBuffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.76160 * b5 - white * 0.0168980;
    let pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;

    if (Math.random() < 0.0006) {
      pink += (Math.random() - 0.5) * 4.2;
    }

    output[i] = pink * 0.04;
  }

  return noiseBuffer;
}

function playMechanicalClick(ctx: AudioContext | null) {
  if (!ctx || ctx.state !== "running") return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(460, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + 0.04);
    gain.gain.setValueAtTime(0.09, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.045);
  } catch {
    // ignore
  }
}

export default function Home() {
  // Web Audio & Spectrum Visualizer Refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spectrumAnimIdRef = useRef<number | null>(null);
  const filterNodeRef = useRef<BiquadFilterNode | null>(null);
  const decayingBarsRef = useRef<number[]>(new Array(18).fill(2));

  // Section & Animation Refs
  const heroRef = useRef<HTMLElement | null>(null);
  const targetMousePos = useRef({ x: 0, y: 0 });
  const spotlightRef = useRef<HTMLDivElement | null>(null);

  // Component States
  const [ambientAudioActive, setAmbientAudioActive] = useState(false);
  const [tapeWarmth, setTapeWarmth] = useState<"33" | "45">("33");
  const [isTapeDeckUnlocked, setIsTapeDeckUnlocked] = useState(false);
  const [showTapeUnlockMsg, setShowTapeUnlockMsg] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubTrail, setScrubTrail] = useState<Array<{ x: number; y: number }>>([]);
  const scrubStateRef = useRef<{
    active: boolean;
    anchorX: number;
    lastDir: -1 | 0 | 1;
    reversals: number;
  }>({ active: false, anchorX: 0, lastDir: 0, reversals: 0 });
  const noiseSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const [selectedDagIndex, setSelectedDagIndex] = useState(0);
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);
  const [currentTimeUTC, setCurrentTimeUTC] = useState<string>("");
  const [tapeCounter, setTapeCounter] = useState(14);
  const [copiedCode, setCopiedCode] = useState(false);

  // --- RESTORED SYSTEM EVENTS MINI-GAME STATE ---
  const [isGameOpen, setIsGameOpen] = useState(false);
  const [logoClickCount, setLogoClickCount] = useState(0);

  // --- AFTER-HOURS TREASURE HUNT STATE ---
  const [foundFragments, setFoundFragments] = useState<FragmentId[]>([]);
  const [isHuntModalOpen, setIsHuntModalOpen] = useState(false);
  const [toastFragment, setToastFragment] = useState<HuntFragment | null>(null);
  const [isHoldingSlowMotion, setIsHoldingSlowMotion] = useState(false);
  const slowMotionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem("forge_midnight_fragments_v1");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((id): id is FragmentId =>
          HUNT_FRAGMENTS.some((f) => f.id === id)
        );
        if (valid.length > 0) {
          queueMicrotask(() => setFoundFragments(valid));
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const discoverFragment = useCallback((id: FragmentId) => {
    const fragment = HUNT_FRAGMENTS.find((f) => f.id === id);
    if (!fragment) return;

    playMechanicalClick(audioCtxRef.current);

    setFoundFragments((prev) => {
      const alreadyFound = prev.includes(id);
      const next = alreadyFound ? prev : [...prev, id];
      if (!alreadyFound && typeof window !== "undefined") {
        try {
          window.localStorage.setItem(
            "forge_midnight_fragments_v1",
            JSON.stringify(next)
          );
        } catch {
          // ignore storage errors
        }
      }

      setToastFragment(fragment);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setToastFragment(null);
      }, 9000);

      if (!alreadyFound && next.length === HUNT_FRAGMENTS.length) {
        setTimeout(() => setIsHuntModalOpen(true), 650);
      }
      return next;
    });
  }, []);

  const handleSlowMotionPressStart = () => {
    setIsHoldingSlowMotion(true);
    if (slowMotionTimerRef.current) clearTimeout(slowMotionTimerRef.current);
    slowMotionTimerRef.current = setTimeout(() => {
      setIsHoldingSlowMotion(false);
      discoverFragment("slow_motion");
    }, 950);
  };

  const handleSlowMotionPressEnd = () => {
    setIsHoldingSlowMotion(false);
    if (slowMotionTimerRef.current) {
      clearTimeout(slowMotionTimerRef.current);
      slowMotionTimerRef.current = null;
    }
  };

  const handleInspectRollbackFault = useCallback(() => {
    discoverFragment("rollback_trace");
  }, [discoverFragment]);

  const handleLogoClick = useCallback(() => {
    playMechanicalClick(audioCtxRef.current);
    setLogoClickCount((prev) => {
      const next = prev + 1;
      if (next >= 3) {
        setIsGameOpen(true);
        return 0;
      }
      return next;
    });
  }, []);

  // Real-time UTC Clock
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTimeUTC(
        now.toISOString().replace("T", " ").slice(0, 19) + " UTC"
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Tape Counter Clock
  useEffect(() => {
    if (!ambientAudioActive) return;
    const interval = setInterval(() => {
      setTapeCounter((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [ambientAudioActive]);

  // Ultra-smooth 144 FPS direct DOM spotlight tracking (Zero React re-render overhead)
  useEffect(() => {
    let animId: number;
    let currentX = typeof window !== "undefined" ? window.innerWidth / 2 : 0;
    let currentY = typeof window !== "undefined" ? window.innerHeight / 2 : 0;

    const updateSpotlight = () => {
      const dx = targetMousePos.current.x - currentX;
      const dy = targetMousePos.current.y - currentY;
      if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
        currentX += dx * 0.12;
        currentY += dy * 0.12;
        if (spotlightRef.current) {
          spotlightRef.current.style.background = `radial-gradient(850px circle at ${currentX}px ${currentY}px, rgba(255, 255, 255, 0.045), transparent 80%)`;
        }
      }
      animId = requestAnimationFrame(updateSpotlight);
    };

    animId = requestAnimationFrame(updateSpotlight);
    return () => cancelAnimationFrame(animId);
  }, []);

  const handleMouseMoveGlobal = (e: React.MouseEvent<HTMLDivElement>) => {
    targetMousePos.current = { x: e.clientX, y: e.clientY };
  };

  // ==========================================================================
  // WEB AUDIO & SPECTRUM VISUALIZER
  // ==========================================================================
  const renderSpectrum = useCallback(() => {
    if (!canvasRef.current || !analyserRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const analyser = analyserRef.current;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      spectrumAnimIdRef.current = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const barWidth = 3;
      const gap = 2;
      let x = 0;

      for (let i = 0; i < 18; i++) {
        const val = dataArray[i] || 0;
        const targetHeight = Math.max(2, (val / 255) * canvas.height * 0.88);
        const current = decayingBarsRef.current[i] || 2;
        const updated = current < targetHeight ? targetHeight : current * 0.91;
        decayingBarsRef.current[i] = updated;

        ctx.fillStyle = "rgba(228, 228, 231, 0.75)";
        ctx.fillRect(x, canvas.height - updated, barWidth, updated);
        x += barWidth + gap;
      }
    };

    draw();
  }, []);

  const stopAmbientAudio = useCallback(() => {
    if (spectrumAnimIdRef.current) {
      cancelAnimationFrame(spectrumAnimIdRef.current);
      spectrumAnimIdRef.current = null;
    }
    if (noiseSourceRef.current) {
      try {
        noiseSourceRef.current.stop();
        noiseSourceRef.current.disconnect();
      } catch {
        // ignore if already stopped
      }
      noiseSourceRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state === "running") {
      audioCtxRef.current.suspend();
    }
    setAmbientAudioActive(false);
  }, []);

  const startAmbientAudio = useCallback(() => {
    if (typeof window === "undefined") return;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioCtx();
      } else if (audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume();
      }

      if (noiseSourceRef.current) {
        try {
          noiseSourceRef.current.stop();
          noiseSourceRef.current.disconnect();
        } catch {
          // ignore
        }
      }

      const ctx = audioCtxRef.current;
      const noiseBuffer = generateVinylNoiseBuffer(ctx);

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;
      noiseSourceRef.current = noiseSource;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(tapeWarmth === "33" ? 680 : 920, ctx.currentTime);
      filter.Q.setValueAtTime(0.85, ctx.currentTime);
      filterNodeRef.current = filter;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyserRef.current = analyser;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.045, ctx.currentTime);

      noiseSource.connect(filter);
      filter.connect(gain);
      gain.connect(analyser);
      analyser.connect(ctx.destination);

      noiseSource.start();
      setAmbientAudioActive(true);
      renderSpectrum();
    } catch {
      setAmbientAudioActive(false);
    }
  }, [tapeWarmth, renderSpectrum]);

  const toggleAmbientAudio = useCallback(() => {
    if (ambientAudioActive) {
      stopAmbientAudio();
      return;
    }
    startAmbientAudio();
  }, [ambientAudioActive, startAmbientAudio, stopAmbientAudio]);

  const setTapeSpeed = (speed: "33" | "45") => {
    setTapeWarmth(speed);
    if (filterNodeRef.current && audioCtxRef.current) {
      filterNodeRef.current.frequency.setValueAtTime(
        speed === "33" ? 680 : 920,
        audioCtxRef.current.currentTime
      );
    }
    playMechanicalClick(audioCtxRef.current);
  };

  const unlockTapeDeckWithMessage = useCallback(() => {
    playMechanicalClick(audioCtxRef.current);
    setIsTapeDeckUnlocked(true);
    setShowTapeUnlockMsg(true);
    startAmbientAudio();
    discoverFragment("tape_booth");
  }, [startAmbientAudio, discoverFragment]);

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isTapeDeckUnlocked) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubStateRef.current = {
      active: true,
      anchorX: x,
      lastDir: 0,
      reversals: 0,
    };
    setIsScrubbing(true);
    setScrubTrail([{ x, y }]);
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubStateRef.current.active || isTapeDeckUnlocked) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    setScrubTrail((prev) => [...prev.slice(-28), { x, y }]);

    const state = scrubStateRef.current;
    const deltaX = x - state.anchorX;
    const SWEEP_THRESHOLD = 18;

    if (Math.abs(deltaX) >= SWEEP_THRESHOLD) {
      const dir: -1 | 1 = deltaX > 0 ? 1 : -1;
      if (state.lastDir === 0) {
        state.lastDir = dir;
        state.anchorX = x;
      } else if (dir !== state.lastDir) {
        state.reversals += 1;
        state.lastDir = dir;
        state.anchorX = x;

        // 2 reversals = 3 alternating sweeps (→ ← → or ← → ←)
        if (state.reversals >= 2) {
          state.active = false;
          setIsScrubbing(false);
          setScrubTrail([]);
          unlockTapeDeckWithMessage();
        }
      } else {
        // Extend anchor in current sweep direction
        state.anchorX = x;
      }
    }
  };

  const handleScrubPointerEnd = () => {
    scrubStateRef.current.active = false;
    setIsScrubbing(false);
    setScrubTrail([]);
  };

  const handleHideTapeDeck = useCallback(() => {
    playMechanicalClick(audioCtxRef.current);
    stopAmbientAudio();
    setIsTapeDeckUnlocked(false);
    setShowTapeUnlockMsg(false);
  }, [stopAmbientAudio]);

  // Auto-hide the personalized unlock message after 4.5s
  useEffect(() => {
    if (!showTapeUnlockMsg) return;
    const timeout = setTimeout(() => setShowTapeUnlockMsg(false), 4500);
    return () => clearTimeout(timeout);
  }, [showTapeUnlockMsg]);

  // Keyboard shortcut (Shift+T) to reveal/hide the hidden Tape Deck
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.shiftKey && e.key.toLowerCase() === "t") {
        setIsTapeDeckUnlocked((prev) => {
          if (prev) {
            stopAmbientAudio();
            setShowTapeUnlockMsg(false);
            return false;
          }
          setShowTapeUnlockMsg(true);
          startAmbientAudio();
          discoverFragment("tape_booth");
          return true;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [startAmbientAudio, stopAmbientAudio, discoverFragment]);

  const handleCopyCode = (code: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
      playMechanicalClick(audioCtxRef.current);
    }
  };

  const handleSelectChapter = (idx: number) => {
    setActiveChapterIndex(idx);
    playMechanicalClick(audioCtxRef.current);
  };

  useEffect(() => {
    return () => {
      if (spectrumAnimIdRef.current) {
        cancelAnimationFrame(spectrumAnimIdRef.current);
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        try {
          audioCtxRef.current.close();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  return (
    <div
      onMouseMove={handleMouseMoveGlobal}
      className="relative min-h-screen bg-[#060608] text-zinc-100 font-sans antialiased selection:bg-zinc-800 selection:text-white overflow-x-hidden"
    >
      {/* 1. Restored System Events Falling Mini-Game */}
      <SystemEventsGame
        isOpen={isGameOpen}
        onClose={() => setIsGameOpen(false)}
        onPlayClickSound={() => playMechanicalClick(audioCtxRef.current)}
      />

      {/* After-Hours Treasure Hunt Overlay & QR Portal */}
      <TreasureHuntOverlay
        isOpen={isHuntModalOpen}
        onClose={() => setIsHuntModalOpen(false)}
        foundIds={foundFragments}
        toastFragment={toastFragment}
        onOpenModalFromToast={() => {
          setToastFragment(null);
          setIsHuntModalOpen(true);
        }}
        onDismissToast={() => setToastFragment(null)}
      />

      {/* Dynamic Ambient Mouse Spotlight (Direct DOM updated for 144 FPS) */}
      <div
        ref={spotlightRef}
        className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-700 ease-out opacity-60"
      />

      {/* Parallax Blueprint Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-[0.03] bg-[linear-gradient(to_right,#ffffff_1px,transparent_1px),linear-gradient(to_bottom,#ffffff_1px,transparent_1px)] bg-[size:48px_48px]"
      />

      {/* Subtle 35mm Analog Film Grain Texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 opacity-[0.035] mix-blend-screen bg-repeat"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 400 400' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E")`,
        }}
      />

      {/* ===================================================================== */}
      {/* 1. TOP NAV: Museum-Grade Hairline Navigation                          */}
      {/* ===================================================================== */}
      <header className="fixed top-0 left-0 right-0 z-50 border-b border-white/[0.08] bg-[#060608]/85 backdrop-blur-xl transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div
              onClick={handleLogoClick}
              className="group flex items-center gap-3 cursor-pointer select-none"
              title="Click 3 times to unlock event stream mini-game"
            >
              <span className="w-7 h-7 border border-white/[0.1] bg-gradient-to-b from-white/[0.08] to-white/[0.02] flex items-center justify-center group-hover:border-white/30 transition-colors duration-300">
                <img
                  src={mainlogo.src}
                  alt="Forge Logo"
                  className="w-4 h-4 object-contain filter drop-shadow-[0_0_8px_rgba(255,255,255,0.2)]"
                />
              </span>
              <span className="font-mono text-xs tracking-[0.2em] uppercase text-zinc-100 font-semibold group-hover:text-white transition-colors duration-300">
                Forge
              </span>
              {logoClickCount > 0 && (
                <span className="text-[10px] font-mono text-zinc-400 font-bold tracking-widest animate-pulse border border-white/[0.2] px-1.5 py-0.5 bg-white/[0.04]">
                  OVERRIDE: {logoClickCount}/3
                </span>
              )}
            </div>

            <div className="hidden lg:flex items-center gap-4 text-[11px] font-mono text-zinc-500 border-l border-white/[0.08] pl-6">
              <span>Release 1.0</span>
              <span>·</span>
              <span>DAG orchestration</span>
              <span>·</span>
              <span className="text-zinc-400 font-medium">{currentTimeUTC || "UTC sync"}</span>
            </div>
          </div>

          {/* Invisible Swipe-Pattern Tape Deck Easter Egg (same center slot) */}
          <div className="hidden sm:flex items-center justify-center relative">
            {!isTapeDeckUnlocked ? (
              <div
                onPointerDown={handleScrubPointerDown}
                onPointerMove={handleScrubPointerMove}
                onPointerUp={handleScrubPointerEnd}
                onPointerCancel={handleScrubPointerEnd}
                aria-hidden="true"
                className="relative w-56 h-11 select-none touch-none"
              >
                {isScrubbing && scrubTrail.length > 1 && (
                  <svg
                    viewBox="0 0 224 44"
                    className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
                  >
                    <polyline
                      fill="none"
                      stroke="rgba(252, 211, 77, 0.45)"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={scrubTrail.map((p) => `${p.x},${p.y}`).join(" ")}
                    />
                  </svg>
                )}
              </div>
            ) : (
              <div className="relative flex items-center gap-2.5 border border-white/[0.12] bg-zinc-950/90 backdrop-blur-md px-3 py-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.65)] animate-in fade-in duration-300">
                <button
                  type="button"
                  onClick={toggleAmbientAudio}
                  className={`flex items-center gap-2 text-[11px] font-mono tracking-wider transition-colors duration-300 cursor-pointer ${
                    ambientAudioActive
                      ? "text-zinc-100"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                  title="Toggle analog tape hiss"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full transition-colors duration-300 ${
                      ambientAudioActive
                        ? "bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.8)] animate-pulse"
                        : "bg-zinc-600"
                    }`}
                  />
                  {ambientAudioActive ? (
                    <Volume2 className="w-3.5 h-3.5 text-zinc-200" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  <span className="uppercase tracking-[0.14em] text-[10px]">
                    {ambientAudioActive ? "Tape Hiss" : "Muted"}
                  </span>
                </button>

                {ambientAudioActive && (
                  <canvas
                    ref={canvasRef}
                    width={88}
                    height={14}
                    className="border-l border-white/[0.08] pl-2.5"
                  />
                )}

                <div className="flex items-center border border-white/[0.08] bg-black/50 p-0.5">
                  {(["33", "45"] as const).map((rpm) => {
                    const active = tapeWarmth === rpm;
                    return (
                      <button
                        key={rpm}
                        type="button"
                        onClick={() => setTapeSpeed(rpm)}
                        disabled={!ambientAudioActive}
                        className={`px-1.5 py-0.5 font-mono text-[10px] tracking-wider transition-all duration-200 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                          active
                            ? "bg-white/[0.12] text-zinc-100"
                            : "text-zinc-500 hover:text-zinc-300"
                        }`}
                        title={`${rpm} RPM playback filter`}
                      >
                        {rpm}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setIsHuntModalOpen(true)}
                  className="px-2 py-0.5 border border-amber-200/25 bg-amber-300/10 hover:bg-amber-300/20 font-mono text-[10px] tracking-wider text-amber-200 transition-colors cursor-pointer"
                  title="Revisit unlocked hints & Night Log"
                >
                  {foundFragments.length}/{HUNT_FRAGMENTS.length}
                </button>

                <button
                  type="button"
                  onClick={handleHideTapeDeck}
                  aria-label="Hide tape deck"
                  title="Hide tape deck"
                  className="text-zinc-500 hover:text-zinc-200 transition-colors p-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>

                {showTapeUnlockMsg && (
                  <button
                    type="button"
                    onClick={() => setIsHuntModalOpen(true)}
                    className="absolute left-1/2 -translate-x-1/2 top-full mt-2.5 whitespace-nowrap px-3 py-1.5 border border-amber-300/25 bg-[#09090d]/95 hover:border-amber-200/50 backdrop-blur-xl font-mono text-[10px] tracking-wider text-amber-200/95 shadow-[0_12px_32px_rgba(0,0,0,0.8)] animate-in fade-in duration-300 cursor-pointer"
                  >
                    01/04 // Needles remember the tempo — rest your weight on the stillness below.
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Action CTAs */}
          <div className="flex items-center gap-3">
            <Link
              href="/signup"
              className="px-4 py-2 border border-white/[0.1] hover:border-white/30 text-zinc-300 hover:text-white text-xs font-mono tracking-wider transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
            >
              Sign up
            </Link>

            <Link
              href="/dashboard"
              className="px-5 py-2 bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-mono font-semibold tracking-wider transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:shadow-[0_4px_25px_rgba(255,255,255,0.18)]"
            >
              Enter Forge
            </Link>
          </div>
        </div>
      </header>

      {/* ===================================================================== */}
      {/* 2. HERO: KIND 50 3D ORBITAL ROTATING WHEEL & MONUMENTAL TYPOGRAPHY    */}
      {/* ===================================================================== */}
      <section
        ref={heroRef}
        className="relative z-10 min-h-[96vh] flex flex-col items-center justify-center pt-24 pb-20 border-b border-white/[0.08]"
      >
        {/* Monumental Backdrop Typography Spanning Full Edge-to-Edge (Kind 50 Style) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-center select-none opacity-[0.065] overflow-hidden whitespace-nowrap"
        >
          <span className="font-sans font-black tracking-[-0.05em] text-[18vw] leading-none uppercase text-white">
            ORCHESTRATION
          </span>
        </div>

        {/* Center Stage: The 3D Orbital Interactive Carousel Stage (Isolated 60 FPS Component) */}
        <div className="relative w-full max-w-6xl h-[720px] flex items-center justify-center select-none">
          <OrbitalCarousel
            cards={ORBITAL_CARDS}
            onMechanicalClick={() => playMechanicalClick(audioCtxRef.current)}
          />

          {/* Center Monumental Console (Framed by the Orbital Wheel) */}
          <div className="relative z-40 max-w-lg text-center px-6 pointer-events-auto">
            <h1 className="text-4xl sm:text-6xl font-light tracking-[-0.03em] leading-[0.98] text-zinc-100">
              Orchestration <br />
              <span
                onPointerDown={handleSlowMotionPressStart}
                onPointerUp={handleSlowMotionPressEnd}
                onPointerLeave={handleSlowMotionPressEnd}
                onPointerCancel={handleSlowMotionPressEnd}
                className={`font-serif italic font-normal tracking-tight text-3xl sm:text-5xl inline-block mt-2 select-none transition-all duration-700 ${
                  isHoldingSlowMotion
                    ? "text-amber-200 drop-shadow-[0_0_16px_rgba(252,211,77,0.35)] scale-[0.985]"
                    : "text-zinc-400"
                }`}
              >
                in slow motion.
              </span>
            </h1>

            <p className="text-sm sm:text-base text-zinc-400 font-light leading-relaxed mt-5 max-w-md mx-auto">
              A multi-tenant, event-driven engine where workflows, teams, and autonomous agents operate with quiet, deterministic certainty.
            </p>

            {/* Tactical Interactive Action CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-7">
              <Link
                href="/dashboard"
                className="w-full sm:w-auto py-3 px-6 bg-zinc-100 hover:bg-white text-zinc-950 font-mono text-xs font-bold tracking-wider flex items-center justify-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:shadow-[0_8px_30px_rgba(255,255,255,0.14)] group"
              >
                <span>Enter Forge</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
              </Link>

              <Link
                href="/signup"
                className="w-full sm:w-auto py-3 px-6 border border-white/[0.12] hover:border-white/40 bg-zinc-950/70 text-zinc-300 hover:text-white font-mono text-xs tracking-wider flex items-center justify-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
              >
                <span>Sign up</span>
                <LogIn className="w-3.5 h-3.5 text-zinc-500" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 3. DETERMINISTIC DAG SIMULATION & TRANSACTION SUBSTRATE              */}
      {/* ===================================================================== */}
      <section className="relative z-10 py-24 border-b border-white/[0.08] max-w-7xl mx-auto px-6">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4 mb-8 text-xs font-mono tracking-wider text-zinc-500">
          <div className="flex items-center gap-2">
            <span className="text-zinc-300 font-semibold">[ 002 ]</span>
            <span>Deterministic DAG execution substrate & transaction lifecycle</span>
          </div>
          <div className="hidden sm:block">
            <span>Topological simulation · Real-time invariant inspection · Saga compensation</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Column: Editorial Blueprint */}
          <div className="lg:col-span-4 pt-2">
            <h2 className="text-3xl sm:text-5xl font-light tracking-[-0.025em] text-zinc-100 leading-[1.12]">
              Deterministic workflows with zero state drift.
            </h2>
            <p className="mt-6 text-sm text-zinc-300 font-light leading-relaxed">
              Every workflow step executes inside strict transaction boundaries. From PostgreSQL row mutexes to transactional outbox CDC emitters, Forge guarantees deterministic forward execution and atomic reverse saga compensation.
            </p>

            <div className="mt-8 border border-white/[0.08] bg-zinc-950/60 p-5 font-mono text-xs text-zinc-400 space-y-3 shadow-xl">
              <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
                <span className="text-zinc-300">Execution Substrate</span>
                <span className="text-zinc-200 font-medium">Deterministic DAG Engine</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Failure handling</span>
                <span className="text-zinc-200">Reverse topological saga</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Concurrency lock</span>
                <span className="text-zinc-200">PostgreSQL row mutex</span>
              </div>
              <div className="flex items-center justify-between">
                <span>State isolation</span>
                <span className="text-zinc-200 font-bold">100% Zero Orphaned Records</span>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/dashboard"
                className="py-3 px-5 border border-white/[0.15] hover:border-white bg-zinc-100 hover:bg-white text-zinc-950 font-mono text-xs font-semibold tracking-wider flex items-center gap-2 transition-all duration-300"
              >
                <span>Launch Workflow Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Right Column: Live Interactive Workflow Showcase */}
          <div className="lg:col-span-8 flex flex-col items-center">
            <InteractiveWorkflowShowcase
              onInspectRollbackFault={handleInspectRollbackFault}
            />
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 4. FLUID ARCHITECTURAL GALLERY (REFINED NON-AWKWARD RUNWAY)           */}
      {/* ===================================================================== */}
      <section className="relative z-10 py-24 border-b border-white/[0.08] max-w-7xl mx-auto px-6">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4 mb-8 text-xs font-mono tracking-wider text-zinc-500">
          <div className="flex items-center gap-2">
            <span className="text-zinc-300 font-semibold">[ 003 ]</span>
            <span>Deterministic system invariant gallery</span>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono text-zinc-400">
            <span>Chapter {activeChapterIndex + 1} of {CHAPTERS.length}</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => handleSelectChapter(Math.max(0, activeChapterIndex - 1))}
                disabled={activeChapterIndex === 0}
                className="p-1 border border-white/[0.1] hover:border-white/40 disabled:opacity-20 transition-all"
                title="Previous chapter"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => handleSelectChapter(Math.min(CHAPTERS.length - 1, activeChapterIndex + 1))}
                disabled={activeChapterIndex === CHAPTERS.length - 1}
                className="p-1 border border-white/[0.1] hover:border-white/40 disabled:opacity-20 transition-all"
                title="Next chapter"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* SLX Management-Inspired Architectural Chapter Matrix (Zero Hideous Scrollbars) */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 mb-8">
          {CHAPTERS.map((ch, idx) => {
            const isSelected = activeChapterIndex === idx;
            return (
              <button
                key={ch.id}
                onClick={() => handleSelectChapter(idx)}
                className={`relative p-3.5 text-left border transition-all duration-300 flex flex-col justify-between min-h-[96px] group ${
                  isSelected
                    ? "border-white bg-gradient-to-b from-white/[0.09] to-transparent shadow-[inset_0_2px_0_rgba(255,255,255,0.9),0_10px_25px_rgba(0,0,0,0.5)]"
                    : "border-white/[0.08] bg-zinc-950/40 hover:border-zinc-600 hover:bg-white/[0.02]"
                }`}
              >
                {/* Top Row: Index + Technical Coordinate / Active Status */}
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className={isSelected ? "text-white font-bold" : "text-zinc-500 group-hover:text-zinc-300"}>
                    [ {ch.index} ]
                  </span>
                  <span className={`text-[10px] font-mono ${isSelected ? "text-white font-bold" : "text-zinc-600 group-hover:text-zinc-400"}`}>
                    {isSelected ? "● ACTIVE" : "+"}
                  </span>
                </div>

                {/* Chapter Title */}
                <div className="my-1.5">
                  <div className={`text-xs font-medium leading-tight tracking-tight transition-colors ${
                    isSelected ? "text-white font-semibold" : "text-zinc-300 group-hover:text-white"
                  }`}>
                    {ch.title.split("&")[0].trim()}
                  </div>
                </div>

                {/* Bottom Technical Tag */}
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 truncate">
                  {ch.subtitle.split(" ")[0]} · {ch.metrics[0]?.value.split(" ")[0] || "SPEC"}
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Chapter Showcase Deck */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 border border-white/[0.08] bg-gradient-to-b from-zinc-950/90 to-[#0c0c12]/90 backdrop-blur-xl p-8 shadow-2xl">
          {/* Left Column: Narrative, Quote, Metrics */}
          <div className="lg:col-span-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs font-mono text-zinc-400 pb-3 border-b border-white/[0.08]">
                <span className="text-zinc-200 font-semibold">[ Chapter {CHAPTERS[activeChapterIndex].index} ]</span>
                <span>{CHAPTERS[activeChapterIndex].subtitle}</span>
              </div>

              <h3 className="text-2xl sm:text-4xl font-light text-zinc-100 tracking-tight mt-6 leading-snug">
                {CHAPTERS[activeChapterIndex].title}
              </h3>

              <p className="text-sm text-zinc-300 font-light leading-relaxed mt-4">
                {CHAPTERS[activeChapterIndex].detail}
              </p>

              <blockquote className="mt-6 border-l-2 border-white/20 pl-4 text-xs font-serif italic text-zinc-400">
                &ldquo;{CHAPTERS[activeChapterIndex].quote}&rdquo;
              </blockquote>
            </div>

            {/* Metrics */}
            <div className="grid grid-cols-3 gap-3 mt-8 pt-6 border-t border-white/[0.08]">
              {CHAPTERS[activeChapterIndex].metrics.map((m, i) => (
                <div key={i} className="font-mono">
                  <div className="text-[10px] text-zinc-400 uppercase tracking-wider">{m.label}</div>
                  <div className="text-xs text-zinc-200 font-semibold mt-1 truncate">{m.value}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: High-End Code Inspector */}
          <div className="lg:col-span-7 flex flex-col justify-between border border-white/[0.08] bg-[#07070a] shadow-inner">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.08] bg-zinc-950 font-mono text-xs text-zinc-400">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 border border-zinc-700 bg-zinc-900 inline-block" />
                <span className="text-zinc-200">{CHAPTERS[activeChapterIndex].fileName}</span>
              </div>

              <button
                onClick={() => handleCopyCode(CHAPTERS[activeChapterIndex].code)}
                className="flex items-center gap-1.5 text-[11px] hover:text-white transition-colors"
                title="Copy code contract to clipboard"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            <div className="p-5 font-mono text-xs text-zinc-300 overflow-x-auto no-scrollbar scrollbar-none leading-relaxed">
              <pre className="text-zinc-300">
                {CHAPTERS[activeChapterIndex].code}
              </pre>
            </div>

            <div className="px-4 py-2 border-t border-white/[0.06] bg-zinc-950/50 flex items-center justify-between text-[10px] font-mono text-zinc-500">
              <span>PRISMA 7.3.0 · PG DRIVER ADAPTER · READ COMMITTED</span>
              <span>100% PRODUCTION VERIFIED</span>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 5. INTERACTIVE DAG WORKFLOW ENGINE DEMO                                */}
      {/* ===================================================================== */}
      <section className="relative z-10 py-24 border-b border-white/[0.08] max-w-7xl mx-auto px-6">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4 mb-12 text-xs font-mono tracking-wider text-zinc-500">
          <div className="flex items-center gap-2">
            <span className="text-zinc-300 font-semibold">[ 004 ]</span>
            <span>Interactive DAG workflow execution simulator</span>
          </div>
          <div className="hidden sm:block">
            <span>Deterministic step resolution & compensation</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Node Selector */}
          <div className="lg:col-span-5 space-y-3">
            {DAG_NODES.map((node, index) => {
              const isSelected = selectedDagIndex === index;
              return (
                <button
                  key={node.id}
                  onClick={() => {
                    setSelectedDagIndex(index);
                    playMechanicalClick(audioCtxRef.current);
                  }}
                  className={`w-full text-left p-4 border transition-all duration-300 ${
                    isSelected
                      ? "border-white bg-zinc-900/90 text-white shadow-lg"
                      : "border-white/[0.08] bg-zinc-950/40 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono mb-1">
                    <span className={isSelected ? "text-white font-bold" : "text-zinc-500"}>
                      [ {node.stepNumber} ]
                    </span>
                    <span className="text-zinc-400">{node.category}</span>
                  </div>
                  <div className="font-mono text-sm font-semibold tracking-tight">{node.label}</div>
                </button>
              );
            })}
          </div>

          {/* Node Inspector */}
          <div className="lg:col-span-7 border border-white/[0.08] bg-zinc-950/80 p-8 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4 font-mono text-xs">
              <span className="text-zinc-400">Node Invariant Contract</span>
              <span className="text-zinc-200 font-semibold">{DAG_NODES[selectedDagIndex].label}</span>
            </div>

            <div className="mt-6 space-y-6 font-mono text-xs">
              <div>
                <div className="text-zinc-400 uppercase tracking-wider text-[10px]">Execution Contract</div>
                <div className="mt-2 p-3 bg-black/60 border border-white/[0.06] text-zinc-200 break-all leading-relaxed">
                  {DAG_NODES[selectedDagIndex].signature}
                </div>
              </div>

              <div>
                <div className="text-zinc-400 uppercase tracking-wider text-[10px]">Saga Rollback Compensation</div>
                <div className="mt-2 p-3 bg-black/60 border border-white/[0.06] text-zinc-300 break-all leading-relaxed">
                  {DAG_NODES[selectedDagIndex].compensation}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 6. COLOPHON & MINIMALIST FOOTER (BIZARRO FOUR-CORNER HUD)             */}
      {/* ===================================================================== */}
      <footer className="relative z-10 py-16 max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 text-xs font-mono text-zinc-400">
          <div>
            <div className="font-bold text-zinc-100 uppercase tracking-widest mb-3">Forge System</div>
            <p className="text-zinc-400 font-light leading-relaxed">
              Quiet, deterministic orchestration for high-velocity engineering organizations.
            </p>
          </div>

          <div>
            <div className="font-bold text-zinc-200 uppercase tracking-widest mb-3">Guarantees</div>
            <ul className="space-y-1.5 text-zinc-400">
              <li>PostgreSQL row mutex</li>
              <li>CDC transactional outbox</li>
              <li>Reverse saga rollback</li>
              <li>Scoped Pinecone tombstones</li>
            </ul>
          </div>

          <div>
            <div className="font-bold text-zinc-200 uppercase tracking-widest mb-3">Endpoints</div>
            <ul className="space-y-1.5">
              <li>
                <Link href="/login" className="hover:text-white transition-colors">
                  Sign in
                </Link>
              </li>
              <li>
                <Link href="/signup" className="hover:text-white transition-colors">
                  Create account
                </Link>
              </li>
              <li>
                <Link href="/select-org" className="hover:text-white transition-colors">
                  Select organization
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <div className="font-bold text-zinc-200 uppercase tracking-widest mb-3">Colophon</div>
            <p className="text-zinc-400 leading-relaxed">
              Designed with{" "}
              <span
                onDoubleClick={() => discoverFragment("colophon_rest")}
                className="select-none transition-colors hover:text-zinc-300"
              >
                late-night
              </span>{" "}
              aesthetic restraint. Zero pills. Zero oscillating points. Real physics & spatial typography.
            </p>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-white/[0.08] flex flex-col sm:flex-row items-center justify-between text-[11px] font-mono text-zinc-400">
          <div>© {new Date().getFullYear()} Forge Technologies Inc. All rights reserved.</div>
          <div className="mt-2 sm:mt-0">Production M1 Certified · Branch: feat/m1-identity-and-latenight-landing</div>
        </div>
      </footer>
    </div>
  );
}
