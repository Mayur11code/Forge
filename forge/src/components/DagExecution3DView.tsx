"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";

export interface DagNode3DData {
  id: string;
  kind: "trigger" | "action";
  label: string;
  typeBadge: string;
  description: string;
  status: "idle" | "running" | "success" | "error" | "compensating";
  durationMs?: number;
  isolation: string;
}

interface DagExecution3DViewProps {
  nodes: DagNode3DData[];
  selectedNodeId: string;
  onSelectNode: (id: string) => void;
  isSimulating: boolean;
  simMode: "none" | "success" | "rollback";
  activeStepIndex: number;
}

export function DagExecution3DView({
  nodes,
  selectedNodeId,
  onSelectNode,
  isSimulating,
  simMode,
  activeStepIndex,
}: DagExecution3DViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  // Store mutable refs for the Three.js loop to avoid re-initializing scene on state changes
  const stateRef = useRef({
    nodes,
    selectedNodeId,
    isSimulating,
    simMode,
    activeStepIndex,
  });

  useEffect(() => {
    stateRef.current = {
      nodes,
      selectedNodeId,
      isSimulating,
      simMode,
      activeStepIndex,
    };
  }, [nodes, selectedNodeId, isSimulating, simMode, activeStepIndex]);

  // Node 3D positions in spatial coordinates
  const nodePositions: [number, number, number][] = [
    [-3.2, 0.4, 0.2],   // Node 0: Trigger
    [-1.6, -0.5, -0.2], // Node 1: Fraud Scoring
    [0.0, 0.5, 0.3],    // Node 2: Stripe Hold
    [1.6, -0.4, -0.2],  // Node 3: Inventory Lock
    [3.2, 0.4, 0.1],    // Node 4: Dispatch Webhook
  ];

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Scene, Camera, Renderer
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x07070a, 0.08);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 480;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0.8, 7.8);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);

    // 2. Lighting Setup
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0xffffff, 1.8);
    dirLight1.position.set(5, 8, 5);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0x38bdf8, 1.2);
    dirLight2.position.set(-5, -3, 3);
    scene.add(dirLight2);

    // Dynamic point light for active step illumination
    const activePointLight = new THREE.PointLight(0xffffff, 2.5, 6);
    scene.add(activePointLight);

    // 3. Grid Platform Floor
    const gridHelper = new THREE.GridHelper(14, 24, 0x3f3f46, 0x18181b);
    gridHelper.position.y = -1.8;
    scene.add(gridHelper);

    // 4. Construct 3D Node Models
    const nodeMeshes: {
      group: THREE.Group;
      body: THREE.Mesh;
      core: THREE.Mesh;
      ring: THREE.Mesh;
      wireframe: THREE.LineSegments;
      id: string;
      index: number;
    }[] = [];

    const raycastTargets: THREE.Object3D[] = [];

    const boxGeom = new THREE.BoxGeometry(1.0, 0.75, 0.5);
    const boxEdges = new THREE.EdgesGeometry(boxGeom);
    const coreGeom = new THREE.SphereGeometry(0.2, 24, 24);
    const ringGeom = new THREE.TorusGeometry(0.68, 0.02, 12, 48);

    nodes.forEach((node, i) => {
      const pos = nodePositions[i];
      const nodeGroup = new THREE.Group();
      nodeGroup.position.set(pos[0], pos[1], pos[2]);

      // Outer obsidian chassis
      const bodyMat = new THREE.MeshStandardMaterial({
        color: node.kind === "trigger" ? 0x1c1917 : 0x0f111a,
        roughness: 0.25,
        metalness: 0.8,
      });
      const bodyMesh = new THREE.Mesh(boxGeom, bodyMat);
      bodyMesh.userData = { nodeId: node.id, index: i };
      nodeGroup.add(bodyMesh);

      // Chassis edge outline
      const wireframeMat = new THREE.LineBasicMaterial({
        color: node.kind === "trigger" ? 0xf59e0b : 0x6366f1,
        transparent: true,
        opacity: 0.45,
      });
      const wireframe = new THREE.LineSegments(boxEdges, wireframeMat);
      nodeGroup.add(wireframe);

      // Center glowing reactor core
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: node.kind === "trigger" ? 0xd97706 : 0x4f46e5,
        emissiveIntensity: 0.8,
        roughness: 0.2,
      });
      const coreMesh = new THREE.Mesh(coreGeom, coreMat);
      coreMesh.position.z = 0.05;
      nodeGroup.add(coreMesh);

      // Orbiting mechanical halo ring
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.25,
      });
      const ringMesh = new THREE.Mesh(ringGeom, ringMat);
      ringMesh.rotation.x = Math.PI / 2.5;
      nodeGroup.add(ringMesh);

      scene.add(nodeGroup);
      nodeMeshes.push({
        group: nodeGroup,
        body: bodyMesh,
        core: coreMesh,
        ring: ringMesh,
        wireframe,
        id: node.id,
        index: i,
      });

      raycastTargets.push(bodyMesh);
    });

    // 5. Construct 3D Curved Tubular Pipelines Between Consecutive Nodes
    const pipelineCurves: THREE.CatmullRomCurve3[] = [];
    const pipelineTubes: THREE.Mesh[] = [];

    for (let i = 0; i < nodePositions.length - 1; i++) {
      const p1 = new THREE.Vector3(...nodePositions[i]);
      const p2 = new THREE.Vector3(...nodePositions[i + 1]);

      // Add gentle vertical arch to pipeline
      const mid = new THREE.Vector3()
        .addVectors(p1, p2)
        .multiplyScalar(0.5)
        .add(new THREE.Vector3(0, (i % 2 === 0 ? 0.25 : -0.25), 0));

      const curve = new THREE.CatmullRomCurve3([p1, mid, p2]);
      pipelineCurves.push(curve);

      const tubeGeom = new THREE.TubeGeometry(curve, 32, 0.04, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0x27272a,
        emissive: 0x18181b,
        emissiveIntensity: 0.4,
        roughness: 0.3,
        metalness: 0.8,
        transparent: true,
        opacity: 0.65,
      });
      const tubeMesh = new THREE.Mesh(tubeGeom, tubeMat);
      scene.add(tubeMesh);
      pipelineTubes.push(tubeMesh);
    }

    // 6. Traveling Energy Packets / Data Pulses along Pipelines
    const pulseGeom = new THREE.SphereGeometry(0.12, 16, 16);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
    });
    const energyPulse = new THREE.Mesh(pulseGeom, pulseMat);
    energyPulse.visible = false;
    scene.add(energyPulse);

    // Reverse compensation energy packet (Amber)
    const reversePulseMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
    });
    const reverseEnergyPulse = new THREE.Mesh(pulseGeom, reversePulseMat);
    reverseEnergyPulse.visible = false;
    scene.add(reverseEnergyPulse);

    // 7. Interactive Mouse Orbit & Parallax
    let mouseX = 0;
    let mouseY = 0;
    let targetRotX = 0;
    let targetRotY = 0;
    let isDragging = false;
    let previousMouseX = 0;
    let previousMouseY = 0;

    const handlePointerDown = (e: MouseEvent) => {
      isDragging = true;
      previousMouseX = e.clientX;
      previousMouseY = e.clientY;
    };

    const handlePointerMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const normX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const normY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      mouseX = normX;
      mouseY = normY;

      if (isDragging) {
        const deltaX = e.clientX - previousMouseX;
        const deltaY = e.clientY - previousMouseY;
        targetRotY += deltaX * 0.006;
        targetRotX = Math.max(-0.4, Math.min(0.4, targetRotX + deltaY * 0.004));
        previousMouseX = e.clientX;
        previousMouseY = e.clientY;
      }
    };

    const handlePointerUp = () => {
      isDragging = false;
    };

    const raycaster = new THREE.Raycaster();
    const mouseVector = new THREE.Vector2();

    const handleClick = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      mouseVector.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouseVector.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

      raycaster.setFromCamera(mouseVector, camera);
      const intersects = raycaster.intersectObjects(raycastTargets, true);

      if (intersects.length > 0) {
        const clickedObj = intersects[0].object;
        if (clickedObj.userData?.nodeId) {
          onSelectNode(clickedObj.userData.nodeId);
        }
      }
    };

    container.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("mousemove", handlePointerMove);
    window.addEventListener("mouseup", handlePointerUp);
    container.addEventListener("click", handleClick);

    // 8. Resize Observer
    const resizeObserver = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return;
      const entry = entries[0];
      const newWidth = entry.contentRect.width;
      const newHeight = entry.contentRect.height;
      if (newWidth > 0 && newHeight > 0) {
        camera.aspect = newWidth / newHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(newWidth, newHeight);
      }
    });
    resizeObserver.observe(container);

    // 9. Animation Render Loop
    let animId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);

      const elapsedTime = clock.getElapsedTime();
      const current = stateRef.current;

      // Smooth camera parallax
      if (!isDragging) {
        targetRotY += (mouseX * 0.25 - targetRotY) * 0.04;
        targetRotX += (-mouseY * 0.15 - targetRotX) * 0.04;
      }

      scene.rotation.y = targetRotY;
      scene.rotation.x = targetRotX;

      // Update Node 3D States & Lights
      nodeMeshes.forEach((mesh, idx) => {
        const nodeState = current.nodes[idx];
        const isSelected = current.selectedNodeId === nodeState.id;

        // Base hover float
        mesh.group.position.y =
          nodePositions[idx][1] + Math.sin(elapsedTime * 1.8 + idx * 0.8) * 0.05;

        // Halo ring rotation
        const ringSpeed = nodeState.status === "running" ? 4.5 : nodeState.status === "compensating" ? -5.0 : 0.8;
        mesh.ring.rotation.z += ringSpeed * 0.015;

        // Selected elevation & wireframe emphasis
        const targetScale = isSelected ? 1.08 : 1.0;
        mesh.group.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.1);

        // Core and edge status styling
        const coreMat = mesh.core.material as THREE.MeshStandardMaterial;
        const wireMat = mesh.wireframe.material as THREE.LineBasicMaterial;
        const ringMat = mesh.ring.material as THREE.MeshBasicMaterial;

        if (nodeState.status === "running") {
          const pulse = (Math.sin(elapsedTime * 8) + 1) * 0.5;
          coreMat.color.setHex(0xffffff);
          coreMat.emissive.setHex(0x38bdf8);
          coreMat.emissiveIntensity = 2.0 + pulse * 1.5;
          wireMat.color.setHex(0xffffff);
          wireMat.opacity = 0.9;
          ringMat.color.setHex(0x38bdf8);
          ringMat.opacity = 0.7;
          mesh.core.scale.setScalar(1.0 + pulse * 0.4);
          activePointLight.position.copy(mesh.group.position);
          activePointLight.color.setHex(0x38bdf8);
          activePointLight.intensity = 2.5;
        } else if (nodeState.status === "success") {
          coreMat.color.setHex(0x10b981);
          coreMat.emissive.setHex(0x059669);
          coreMat.emissiveIntensity = 1.4;
          wireMat.color.setHex(0x10b981);
          wireMat.opacity = 0.7;
          ringMat.color.setHex(0x10b981);
          ringMat.opacity = 0.4;
          mesh.core.scale.setScalar(1.0);
        } else if (nodeState.status === "error") {
          // Warning crimson with rapid glitch shake
          const shake = (Math.random() - 0.5) * 0.08;
          mesh.group.position.x = nodePositions[idx][0] + shake;
          coreMat.color.setHex(0xef4444);
          coreMat.emissive.setHex(0xb91c1c);
          coreMat.emissiveIntensity = 3.0;
          wireMat.color.setHex(0xef4444);
          wireMat.opacity = 1.0;
          ringMat.color.setHex(0xef4444);
          ringMat.opacity = 0.8;
          mesh.core.scale.setScalar(1.3);
          activePointLight.position.copy(mesh.group.position);
          activePointLight.color.setHex(0xef4444);
          activePointLight.intensity = 3.0;
        } else if (nodeState.status === "compensating") {
          // Warning amber with reverse pulse
          const pulse = (Math.cos(elapsedTime * 6) + 1) * 0.5;
          coreMat.color.setHex(0xf59e0b);
          coreMat.emissive.setHex(0xd97706);
          coreMat.emissiveIntensity = 2.2 + pulse * 1.2;
          wireMat.color.setHex(0xf59e0b);
          wireMat.opacity = 0.85;
          ringMat.color.setHex(0xf59e0b);
          ringMat.opacity = 0.7;
          mesh.core.scale.setScalar(1.15);
          activePointLight.position.copy(mesh.group.position);
          activePointLight.color.setHex(0xf59e0b);
          activePointLight.intensity = 2.0;
        } else {
          // Idle baseline
          coreMat.color.setHex(nodeState.kind === "trigger" ? 0xd97706 : 0x4f46e5);
          coreMat.emissive.setHex(nodeState.kind === "trigger" ? 0x92400e : 0x312e81);
          coreMat.emissiveIntensity = 0.5;
          wireMat.color.setHex(nodeState.kind === "trigger" ? 0xf59e0b : 0x6366f1);
          wireMat.opacity = isSelected ? 0.8 : 0.35;
          ringMat.color.setHex(0xffffff);
          ringMat.opacity = isSelected ? 0.4 : 0.15;
          mesh.core.scale.setScalar(1.0);
        }
      });

      // Live Data Pulses traveling along pipelines
      if (current.isSimulating && current.simMode === "success" && current.activeStepIndex >= 0) {
        const segIdx = Math.min(current.activeStepIndex, pipelineCurves.length - 1);
        const curve = pipelineCurves[segIdx];
        if (curve) {
          energyPulse.visible = true;
          reverseEnergyPulse.visible = false;
          const t = (elapsedTime * 2.5) % 1;
          const pos = curve.getPointAt(t);
          energyPulse.position.copy(pos);
        }
      } else if (current.isSimulating && current.simMode === "rollback" && current.activeStepIndex >= 0) {
        const segIdx = Math.min(current.activeStepIndex, pipelineCurves.length - 1);
        const curve = pipelineCurves[segIdx];
        if (curve) {
          reverseEnergyPulse.visible = true;
          energyPulse.visible = false;
          // Reverse direction along spline
          const t = 1 - ((elapsedTime * 2.2) % 1);
          const pos = curve.getPointAt(t);
          reverseEnergyPulse.position.copy(pos);
        }
      } else {
        energyPulse.visible = false;
        reverseEnergyPulse.visible = false;
      }

      renderer.render(scene, camera);
    };

    animate();

    // 10. Teardown Cleanup
    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      container.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("mouseup", handlePointerUp);
      container.removeEventListener("click", handleClick);

      // Dispose Three.js objects cleanly
      boxGeom.dispose();
      boxEdges.dispose();
      coreGeom.dispose();
      ringGeom.dispose();
      pulseGeom.dispose();

      nodeMeshes.forEach((m) => {
        (m.body.material as THREE.Material).dispose();
        (m.core.material as THREE.Material).dispose();
        (m.ring.material as THREE.Material).dispose();
        (m.wireframe.material as THREE.Material).dispose();
      });

      pipelineTubes.forEach((t) => {
        t.geometry.dispose();
        (t.material as THREE.Material).dispose();
      });

      pulseMat.dispose();
      reversePulseMat.dispose();
      renderer.dispose();

      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-[460px] bg-[#07070a]/95 border border-white/[0.08] overflow-hidden select-none">
      {/* Three.js Canvas Container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top 3D Viewport Telemetry Header */}
      <div className="absolute top-3 left-4 right-4 pointer-events-none flex items-center justify-between font-mono text-[11px] text-zinc-400 z-10">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-zinc-200 font-semibold tracking-wider">3D TOPOLOGICAL DAG VIEWPORT</span>
          <span className="text-zinc-600">|</span>
          <span className="text-zinc-500 hidden sm:inline">WEBGL HARDWARE ACCELERATED</span>
        </div>

        <div className="flex items-center gap-2">
          {simMode === "none" && (
            <span className="px-2 py-0.5 rounded border border-zinc-800 bg-zinc-900/60 text-zinc-400">
              STATUS: IDLE
            </span>
          )}
          {simMode === "success" && (
            <span className="px-2 py-0.5 rounded border border-white/20 bg-white/10 text-white font-semibold animate-pulse">
              STATUS: FORWARD EXECUTION ({activeStepIndex + 1}/5)
            </span>
          )}
          {simMode === "rollback" && (
            <span className="px-2 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-300 font-semibold animate-pulse">
              STATUS: REVERSE SAGA ROLLBACK
            </span>
          )}
        </div>
      </div>

      {/* Interactive 3D Node Labels Floating Bar (Bottom) */}
      <div className="absolute bottom-3 left-4 right-4 pointer-events-auto flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-2.5 font-mono text-xs z-10 bg-zinc-950/80 backdrop-blur-md px-3 py-2 rounded-lg">
        <div className="flex flex-wrap items-center gap-1.5">
          {nodes.map((node, i) => {
            const isSelected = selectedNodeId === node.id;
            return (
              <button
                key={node.id}
                onClick={() => onSelectNode(node.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-mono transition-all duration-200 flex items-center gap-1.5 ${
                  isSelected
                    ? "bg-white text-zinc-950 font-bold shadow-md shadow-white/10"
                    : "bg-zinc-900/80 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 border border-zinc-800"
                } ${
                  node.status === "running"
                    ? "border-cyan-400 text-cyan-300 bg-cyan-950/40 animate-pulse"
                    : node.status === "error"
                    ? "border-red-500 text-red-300 bg-red-950/40"
                    : node.status === "compensating"
                    ? "border-amber-400 text-amber-300 bg-amber-950/40 animate-pulse"
                    : ""
                }`}
              >
                <span className="text-[9px] text-zinc-500 font-normal">0{i + 1}</span>
                <span>{node.label}</span>
              </button>
            );
          })}
        </div>

        <div className="hidden md:flex items-center gap-2 text-[10px] text-zinc-500">
          <span>DRAG 3D TO ROTATE</span>
          <span>·</span>
          <span>CLICK NODE TO INSPECT</span>
        </div>
      </div>
    </div>
  );
}

export default DagExecution3DView;
