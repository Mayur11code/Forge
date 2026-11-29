// src/components/DagExecution3DView.tsx
"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export interface DagNode3DData {
  id: string;
  kind: "trigger" | "action";
  label: string;
  typeBadge: string;
  description: string;
  status: "idle" | "running" | "success" | "error" | "compensating" | "compensated";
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

  // Spatial node coordinates in 3D scene
  const nodePositions: [number, number, number][] = [
    [-3.3, 0.4, 0.2],   // Node 0: Trigger
    [-1.65, -0.45, -0.2], // Node 1: Fraud Scoring Mutex
    [0.0, 0.5, 0.3],    // Node 2: Stripe Atomic Hold
    [1.65, -0.4, -0.2],  // Node 3: Postgres Inventory Lock
    [3.3, 0.4, 0.1],    // Node 4: Dispatch Webhook
  ];

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Scene, Camera, WebGL Renderer
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x07070a, 0.075);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 480;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 0.7, 7.6);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    container.appendChild(renderer.domElement);

    // 2. High-Fidelity Lighting Environment
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0xe0f2fe, 1.4);
    dirLight1.position.set(5, 8, 5);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0x38bdf8, 1.2);
    dirLight2.position.set(-6, -3, 3);
    scene.add(dirLight2);

    const dirLight3 = new THREE.DirectionalLight(0x818cf8, 0.8);
    dirLight3.position.set(6, -4, -3);
    scene.add(dirLight3);

    // Dynamic point light that follows the active step
    const activePointLight = new THREE.PointLight(0x38bdf8, 2.5, 6.5);
    scene.add(activePointLight);

    // 3. Grid Platform Floor with subtle depth
    const gridHelper = new THREE.GridHelper(16, 28, 0x3f3f46, 0x18181b);
    gridHelper.position.y = -1.9;
    scene.add(gridHelper);

    // 4. Construct Modular Hexagonal Cyber Capsule Hardware Models
    const nodeMeshes: {
      group: THREE.Group;
      body: THREE.Mesh;
      face: THREE.Mesh;
      core: THREE.Mesh;
      ring1: THREE.Mesh;
      ring2: THREE.Mesh;
      wireframe: THREE.LineSegments;
      beacon: THREE.Mesh;
      inPort: THREE.Mesh;
      outPort: THREE.Mesh;
      id: string;
      index: number;
    }[] = [];

    const raycastTargets: THREE.Object3D[] = [];

    // Shared Futuristic Geometries (Hexagonal Aerospace Capsule Blades) - Scaled to compact, sleek proportions
    const hexChassisGeom = new THREE.CylinderGeometry(0.50, 0.50, 0.26, 6);
    hexChassisGeom.rotateX(Math.PI / 2);
    hexChassisGeom.rotateZ(Math.PI / 6);
    const hexEdges = new THREE.EdgesGeometry(hexChassisGeom);

    const facePlateGeom = new THREE.CylinderGeometry(0.42, 0.42, 0.03, 6);
    facePlateGeom.rotateX(Math.PI / 2);
    facePlateGeom.rotateZ(Math.PI / 6);

    const coreGeom = new THREE.OctahedronGeometry(0.15, 0);
    const ring1Geom = new THREE.TorusGeometry(0.45, 0.012, 12, 48);
    const ring2Geom = new THREE.TorusGeometry(0.36, 0.010, 12, 48);
    const portGeom = new THREE.CylinderGeometry(0.08, 0.095, 0.16, 16);
    const portRingGeom = new THREE.TorusGeometry(0.095, 0.014, 12, 24);
    const finGeom = new THREE.BoxGeometry(0.02, 0.08, 0.20);
    const beaconGeom = new THREE.BoxGeometry(0.46, 0.024, 0.025);

    nodes.forEach((node, i) => {
      const pos = nodePositions[i];
      const nodeGroup = new THREE.Group();
      nodeGroup.position.set(pos[0], pos[1], pos[2]);

      // A. Main Hexagonal Cyber Chassis Body (Dynamically colored)
      const bodyMat = new THREE.MeshStandardMaterial({
        color: node.kind === "trigger" ? 0x1c1712 : 0x11131c,
        roughness: 0.35,
        metalness: 0.75,
      });
      const bodyMesh = new THREE.Mesh(hexChassisGeom, bodyMat);
      bodyMesh.userData = { nodeId: node.id, index: i };
      nodeGroup.add(bodyMesh);

      // B. Chamfer Edge Wireframe Outline
      const wireframeMat = new THREE.LineBasicMaterial({
        color: node.kind === "trigger" ? 0xf59e0b : 0x6366f1,
        transparent: true,
        opacity: 0.5,
      });
      const wireframe = new THREE.LineSegments(hexEdges, wireframeMat);
      nodeGroup.add(wireframe);

      // C. Inset HUD Face Plate Glass
      const faceMat = new THREE.MeshStandardMaterial({
        color: 0x07070a,
        roughness: 0.2,
        metalness: 0.9,
      });
      const faceMesh = new THREE.Mesh(facePlateGeom, faceMat);
      faceMesh.position.z = 0.13;
      nodeGroup.add(faceMesh);

      // D. Magnetic Coupling Port Terminals (Left Inlet / Right Outlet)
      const portMat = new THREE.MeshStandardMaterial({
        color: 0x3f3f46,
        metalness: 0.9,
        roughness: 0.25,
      });

      const inPortMesh = new THREE.Mesh(portGeom, portMat);
      inPortMesh.rotation.z = Math.PI / 2;
      inPortMesh.position.set(-0.52, 0, 0);
      nodeGroup.add(inPortMesh);

      const inPortRingMat = new THREE.MeshBasicMaterial({
        color: node.kind === "trigger" ? 0xf59e0b : 0x38bdf8,
      });
      const inPortRing = new THREE.Mesh(portRingGeom, inPortRingMat);
      inPortRing.rotation.y = Math.PI / 2;
      inPortRing.position.set(-0.59, 0, 0);
      nodeGroup.add(inPortRing);

      const outPortMesh = new THREE.Mesh(portGeom, portMat);
      outPortMesh.rotation.z = Math.PI / 2;
      outPortMesh.position.set(0.52, 0, 0);
      nodeGroup.add(outPortMesh);

      const outPortRingMat = new THREE.MeshBasicMaterial({
        color: node.kind === "trigger" ? 0xf59e0b : 0x38bdf8,
      });
      const outPortRing = new THREE.Mesh(portRingGeom, outPortRingMat);
      outPortRing.rotation.y = Math.PI / 2;
      outPortRing.position.set(0.59, 0, 0);
      nodeGroup.add(outPortRing);

      // E. Top Cooling Heatsink Fins (3 Slices)
      const finMat = new THREE.MeshStandardMaterial({
        color: 0x52525b,
        metalness: 0.9,
        roughness: 0.2,
      });
      [-0.10, 0, 0.10].forEach((fx) => {
        const fin = new THREE.Mesh(finGeom, finMat);
        fin.position.set(fx, 0.30, 0);
        nodeGroup.add(fin);
      });

      // F. Status Beacon Bar (Top Edge)
      const beaconMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: node.kind === "trigger" ? 0xf59e0b : 0x6366f1,
        emissiveIntensity: 1.0,
        roughness: 0.2,
      });
      const beaconMesh = new THREE.Mesh(beaconGeom, beaconMat);
      beaconMesh.position.set(0, 0.26, 0.13);
      nodeGroup.add(beaconMesh);

      // G. Center Glowing Quantum Core (Faceted Octahedron)
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: node.kind === "trigger" ? 0xd97706 : 0x4f46e5,
        emissiveIntensity: 1.2,
        roughness: 0.15,
      });
      const coreMesh = new THREE.Mesh(coreGeom, coreMat);
      coreMesh.position.z = 0.04;
      nodeGroup.add(coreMesh);

      // H. Dual Gyroscopic Orbiting Rings (Clockwise & Counter-Clockwise)
      const ring1Mat = new THREE.MeshBasicMaterial({
        color: node.kind === "trigger" ? 0xf59e0b : 0x38bdf8,
        transparent: true,
        opacity: 0.35,
      });
      const ring1Mesh = new THREE.Mesh(ring1Geom, ring1Mat);
      ring1Mesh.rotation.x = Math.PI / 2.8;
      nodeGroup.add(ring1Mesh);

      const ring2Mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.2,
      });
      const ring2Mesh = new THREE.Mesh(ring2Geom, ring2Mat);
      ring2Mesh.rotation.y = Math.PI / 3;
      nodeGroup.add(ring2Mesh);

      scene.add(nodeGroup);
      nodeMeshes.push({
        group: nodeGroup,
        body: bodyMesh,
        face: faceMesh,
        core: coreMesh,
        ring1: ring1Mesh,
        ring2: ring2Mesh,
        wireframe,
        beacon: beaconMesh,
        inPort: inPortMesh,
        outPort: outPortMesh,
        id: node.id,
        index: i,
      });

      raycastTargets.push(bodyMesh, faceMesh);
    });

    // 5. Construct 3D Curved Tubular Pipelines Connected at Magnetic Ports
    const pipelineCurves: THREE.CatmullRomCurve3[] = [];
    const pipelineTubes: THREE.Mesh[] = [];

    for (let i = 0; i < nodePositions.length - 1; i++) {
      // Connect right terminal of node i to left terminal of node i+1
      const p1 = new THREE.Vector3(
        nodePositions[i][0] + 0.59,
        nodePositions[i][1],
        nodePositions[i][2]
      );
      const p2 = new THREE.Vector3(
        nodePositions[i + 1][0] - 0.59,
        nodePositions[i + 1][1],
        nodePositions[i + 1][2]
      );

      const mid = new THREE.Vector3()
        .addVectors(p1, p2)
        .multiplyScalar(0.5)
        .add(new THREE.Vector3(0, i % 2 === 0 ? 0.24 : -0.24, 0.04));

      const curve = new THREE.CatmullRomCurve3([p1, mid, p2]);
      pipelineCurves.push(curve);

      const tubeGeom = new THREE.TubeGeometry(curve, 32, 0.030, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0x27272a,
        emissive: 0x18181b,
        emissiveIntensity: 0.4,
        roughness: 0.3,
        metalness: 0.8,
        transparent: true,
        opacity: 0.7,
      });
      const tubeMesh = new THREE.Mesh(tubeGeom, tubeMat);
      scene.add(tubeMesh);
      pipelineTubes.push(tubeMesh);
    }

    // 6. Traveling Energy Packets (Forward Data Pulse & Reverse Compensation Pulse)
    const pulseGeom = new THREE.SphereGeometry(0.08, 16, 16);

    const pulseMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const energyPulse = new THREE.Mesh(pulseGeom, pulseMat);
    energyPulse.visible = false;
    scene.add(energyPulse);

    // Reverse compensation energy packet (Amber/Crimson with Glow)
    const reversePulseMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const reverseEnergyPulse = new THREE.Mesh(pulseGeom, reversePulseMat);
    reverseEnergyPulse.visible = false;
    scene.add(reverseEnergyPulse);

    // 7. Interactive Parallax & Orbit Controls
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

    // 9. Continuous Animation & Dynamic State Render Loop
    let animId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);

      const elapsedTime = clock.getElapsedTime();
      const current = stateRef.current;

      // Parallax rotation
      if (!isDragging) {
        targetRotY += (mouseX * 0.22 - targetRotY) * 0.04;
        targetRotX += (-mouseY * 0.14 - targetRotX) * 0.04;
      }

      scene.rotation.y = targetRotY;
      scene.rotation.x = targetRotX;

      // Update Node 3D States, Chassis Colors, and Core Lights
      nodeMeshes.forEach((mesh, idx) => {
        const nodeState = current.nodes[idx];
        const isSelected = current.selectedNodeId === nodeState.id;

        // Base floating bob
        mesh.group.position.y =
          nodePositions[idx][1] + Math.sin(elapsedTime * 1.8 + idx * 0.8) * 0.05;

        // Gyroscopic Ring Rotations
        const spinMultiplier =
          nodeState.status === "running"
            ? 4.5
            : nodeState.status === "compensating"
            ? -4.0
            : 1.0;
        mesh.ring1.rotation.z += spinMultiplier * 0.015;
        mesh.ring2.rotation.x -= spinMultiplier * 0.018;

        // Center Quantum Core Rotation
        mesh.core.rotation.x += 0.02 * spinMultiplier;
        mesh.core.rotation.y += 0.03 * spinMultiplier;

        // Selection Scale Elevation
        const targetScale = isSelected ? 1.08 : 1.0;
        mesh.group.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.1);

        // Materials
        const bodyMat = mesh.body.material as THREE.MeshStandardMaterial;
        const faceMat = mesh.face.material as THREE.MeshStandardMaterial;
        const coreMat = mesh.core.material as THREE.MeshStandardMaterial;
        const wireMat = mesh.wireframe.material as THREE.LineBasicMaterial;
        const ring1Mat = mesh.ring1.material as THREE.MeshBasicMaterial;
        const beaconMat = mesh.beacon.material as THREE.MeshStandardMaterial;

        if (nodeState.status === "running") {
          // Dynamic Electric Cyan Compute Pulse
          const pulse = (Math.sin(elapsedTime * 8) + 1) * 0.5;

          bodyMat.color.lerp(new THREE.Color(0x0369a1), 0.12);
          bodyMat.emissive.setHex(0x0284c7);
          bodyMat.emissiveIntensity = 0.6 + pulse * 0.6;

          faceMat.emissive.setHex(0x0284c7);
          faceMat.emissiveIntensity = 0.5 + pulse * 0.5;

          coreMat.color.setHex(0xffffff);
          coreMat.emissive.setHex(0x38bdf8);
          coreMat.emissiveIntensity = 2.2 + pulse * 1.5;

          wireMat.color.setHex(0x38bdf8);
          wireMat.opacity = 0.95;

          ring1Mat.color.setHex(0x38bdf8);
          ring1Mat.opacity = 0.8;

          beaconMat.emissive.setHex(0x38bdf8);
          beaconMat.emissiveIntensity = 2.0;

          mesh.core.scale.setScalar(1.0 + pulse * 0.35);

          activePointLight.position.copy(mesh.group.position);
          activePointLight.color.setHex(0x38bdf8);
          activePointLight.intensity = 2.5;
        } else if (nodeState.status === "success") {
          // Vibrant Emerald Completion State
          bodyMat.color.lerp(new THREE.Color(0x064e3b), 0.1);
          bodyMat.emissive.setHex(0x059669);
          bodyMat.emissiveIntensity = 0.45;

          faceMat.emissive.setHex(0x059669);
          faceMat.emissiveIntensity = 0.3;

          coreMat.color.setHex(0x10b981);
          coreMat.emissive.setHex(0x059669);
          coreMat.emissiveIntensity = 1.6;

          wireMat.color.setHex(0x10b981);
          wireMat.opacity = 0.75;

          ring1Mat.color.setHex(0x10b981);
          ring1Mat.opacity = 0.5;

          beaconMat.emissive.setHex(0x10b981);
          beaconMat.emissiveIntensity = 1.5;

          mesh.core.scale.setScalar(1.0);
        } else if (nodeState.status === "error") {
          // Alert Crimson Failure with Glitch Jitter
          const shake = (Math.random() - 0.5) * 0.08;
          mesh.group.position.x = nodePositions[idx][0] + shake;

          bodyMat.color.lerp(new THREE.Color(0x7f1d1d), 0.18);
          bodyMat.emissive.setHex(0xdc2626);
          bodyMat.emissiveIntensity = 1.2;

          faceMat.emissive.setHex(0xdc2626);
          faceMat.emissiveIntensity = 0.8;

          coreMat.color.setHex(0xef4444);
          coreMat.emissive.setHex(0xb91c1c);
          coreMat.emissiveIntensity = 3.0;

          wireMat.color.setHex(0xef4444);
          wireMat.opacity = 1.0;

          ring1Mat.color.setHex(0xef4444);
          ring1Mat.opacity = 0.85;

          beaconMat.emissive.setHex(0xef4444);
          beaconMat.emissiveIntensity = 3.0;

          mesh.core.scale.setScalar(1.3);

          activePointLight.position.copy(mesh.group.position);
          activePointLight.color.setHex(0xef4444);
          activePointLight.intensity = 3.0;
        } else if (nodeState.status === "compensating") {
          // Warning Amber Active Rollback Pulse
          const pulse = (Math.cos(elapsedTime * 7) + 1) * 0.5;

          bodyMat.color.lerp(new THREE.Color(0x78350f), 0.15);
          bodyMat.emissive.setHex(0xd97706);
          bodyMat.emissiveIntensity = 0.9 + pulse * 0.9;

          faceMat.emissive.setHex(0xd97706);
          faceMat.emissiveIntensity = 0.7 + pulse * 0.5;

          coreMat.color.setHex(0xf59e0b);
          coreMat.emissive.setHex(0xd97706);
          coreMat.emissiveIntensity = 2.4 + pulse * 1.2;

          wireMat.color.setHex(0xf59e0b);
          wireMat.opacity = 0.9;

          ring1Mat.color.setHex(0xf59e0b);
          ring1Mat.opacity = 0.75;

          beaconMat.emissive.setHex(0xf59e0b);
          beaconMat.emissiveIntensity = 2.2;

          mesh.core.scale.setScalar(1.2);

          activePointLight.position.copy(mesh.group.position);
          activePointLight.color.setHex(0xf59e0b);
          activePointLight.intensity = 2.5;
        } else if (nodeState.status === "compensated") {
          // Cooled Post-Compensation State
          bodyMat.color.lerp(new THREE.Color(0x27272a), 0.1);
          bodyMat.emissive.setHex(0x92400e);
          bodyMat.emissiveIntensity = 0.35;

          faceMat.emissive.setHex(0x78350f);
          faceMat.emissiveIntensity = 0.2;

          coreMat.color.setHex(0xf59e0b);
          coreMat.emissive.setHex(0x78350f);
          coreMat.emissiveIntensity = 0.9;

          wireMat.color.setHex(0xd97706);
          wireMat.opacity = 0.6;

          ring1Mat.color.setHex(0xd97706);
          ring1Mat.opacity = 0.4;

          beaconMat.emissive.setHex(0xd97706);
          beaconMat.emissiveIntensity = 0.8;

          mesh.core.scale.setScalar(1.0);
        } else {
          // Idle Baseline State
          const idleColor = nodeState.kind === "trigger" ? 0x1c1712 : 0x11131c;
          bodyMat.color.lerp(new THREE.Color(idleColor), 0.1);
          bodyMat.emissive.setHex(0x000000);
          bodyMat.emissiveIntensity = 0;

          faceMat.emissive.setHex(0x000000);
          faceMat.emissiveIntensity = 0;

          coreMat.color.setHex(nodeState.kind === "trigger" ? 0xd97706 : 0x4f46e5);
          coreMat.emissive.setHex(nodeState.kind === "trigger" ? 0x92400e : 0x312e81);
          coreMat.emissiveIntensity = 0.6;

          wireMat.color.setHex(nodeState.kind === "trigger" ? 0xf59e0b : 0x6366f1);
          wireMat.opacity = isSelected ? 0.85 : 0.4;

          ring1Mat.color.setHex(nodeState.kind === "trigger" ? 0xf59e0b : 0x38bdf8);
          ring1Mat.opacity = isSelected ? 0.45 : 0.2;

          beaconMat.emissive.setHex(nodeState.kind === "trigger" ? 0xf59e0b : 0x6366f1);
          beaconMat.emissiveIntensity = isSelected ? 1.0 : 0.5;

          mesh.core.scale.setScalar(1.0);
        }
      });

      // Pipeline Illumination & Energy Pulse Animation
      pipelineTubes.forEach((tube, idx) => {
        const tubeMat = tube.material as THREE.MeshStandardMaterial;

        if (current.isSimulating && current.simMode === "success" && current.activeStepIndex === idx) {
          // Active Forward Pipeline Segment (Cyan)
          tubeMat.emissive.setHex(0x0284c7);
          tubeMat.emissiveIntensity = 1.0;
          tubeMat.opacity = 0.95;
        } else if (current.isSimulating && current.simMode === "rollback" && current.activeStepIndex === idx) {
          // Active Reverse Saga Pipeline Segment (Amber/Crimson)
          tubeMat.emissive.setHex(0xd97706);
          tubeMat.emissiveIntensity = 1.4;
          tubeMat.opacity = 0.95;
        } else {
          // Baseline Inactive Conduit
          tubeMat.emissive.setHex(0x18181b);
          tubeMat.emissiveIntensity = 0.3;
          tubeMat.opacity = 0.65;
        }
      });

      // Forward Energy Pulse along Pipelines
      if (current.isSimulating && current.simMode === "success" && current.activeStepIndex >= 0) {
        const segIdx = Math.min(current.activeStepIndex, pipelineCurves.length - 1);
        const curve = pipelineCurves[segIdx];
        if (curve) {
          energyPulse.visible = true;
          reverseEnergyPulse.visible = false;
          const t = (elapsedTime * 2.8) % 1;
          const pos = curve.getPointAt(t);
          energyPulse.position.copy(pos);
        }
      } else if (current.isSimulating && current.simMode === "rollback" && current.activeStepIndex >= 0) {
        // Reverse Energy Pulse (travels backwards from t = 1 down to t = 0)
        const segIdx = Math.min(current.activeStepIndex, pipelineCurves.length - 1);
        const curve = pipelineCurves[segIdx];
        if (curve) {
          reverseEnergyPulse.visible = true;
          energyPulse.visible = false;
          // Reverse parameterization along spline curve
          const t = 1 - ((elapsedTime * 2.6) % 1);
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

    // 10. Clean Teardown
    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      container.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("mouseup", handlePointerUp);
      container.removeEventListener("click", handleClick);

      // Clean disposal
      hexChassisGeom.dispose();
      hexEdges.dispose();
      facePlateGeom.dispose();
      coreGeom.dispose();
      ring1Geom.dispose();
      ring2Geom.dispose();
      portGeom.dispose();
      portRingGeom.dispose();
      finGeom.dispose();
      beaconGeom.dispose();
      pulseGeom.dispose();

      nodeMeshes.forEach((m) => {
        (m.body.material as THREE.Material).dispose();
        (m.face.material as THREE.Material).dispose();
        (m.core.material as THREE.Material).dispose();
        (m.ring1.material as THREE.Material).dispose();
        (m.ring2.material as THREE.Material).dispose();
        (m.wireframe.material as THREE.Material).dispose();
        (m.beacon.material as THREE.Material).dispose();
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
    <div className="relative w-full h-[480px] bg-[#07070a]/95 border border-white/[0.08] overflow-hidden select-none">
      {/* Three.js Canvas Container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top 3D Viewport Telemetry Header */}
      <div className="absolute top-3 left-4 right-4 pointer-events-none flex items-center justify-between font-mono text-[11px] text-zinc-400 z-10">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-zinc-200 font-semibold tracking-wider">3D TOPOLOGICAL DAG VIEWPORT</span>
          <span className="text-zinc-600">|</span>
          <span className="text-zinc-500 hidden sm:inline">HEXAGRID CYBERNETIC CAPSULES</span>
        </div>

        <div className="flex items-center gap-2">
          {simMode === "none" && (
            <span className="px-2.5 py-0.5 rounded border border-zinc-800 bg-zinc-900/60 text-zinc-400">
              STATUS: IDLE
            </span>
          )}
          {simMode === "success" && (
            <span className="px-2.5 py-0.5 rounded border border-cyan-500/40 bg-cyan-950/40 text-cyan-300 font-semibold animate-pulse shadow-[0_0_12px_rgba(6,182,212,0.3)]">
              STATUS: FORWARD EXECUTION ({activeStepIndex + 1}/5)
            </span>
          )}
          {simMode === "rollback" && (
            <span className="px-2.5 py-0.5 rounded border border-amber-500/40 bg-amber-950/40 text-amber-300 font-semibold animate-pulse shadow-[0_0_12px_rgba(245,158,11,0.3)]">
              STATUS: REVERSE SAGA ROLLBACK
            </span>
          )}
        </div>
      </div>

      {/* Interactive 3D Node Selector Floating Bar (Bottom) */}
      <div className="absolute bottom-3 left-4 right-4 pointer-events-auto flex flex-wrap items-center justify-between gap-2 border border-white/[0.08] font-mono text-xs z-10 bg-zinc-950/85 backdrop-blur-md px-3.5 py-2.5 rounded-lg shadow-xl">
        <div className="flex flex-wrap items-center gap-2">
          {nodes.map((node, i) => {
            const isSelected = selectedNodeId === node.id;
            return (
              <button
                key={node.id}
                onClick={() => onSelectNode(node.id)}
                className={`px-3 py-1.5 rounded text-[11px] font-mono transition-all duration-200 flex items-center gap-2 ${
                  isSelected
                    ? "bg-white text-zinc-950 font-bold shadow-[0_0_15px_rgba(255,255,255,0.25)]"
                    : "bg-zinc-900/90 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-white/[0.08]"
                } ${
                  node.status === "running"
                    ? "border-cyan-400 text-cyan-300 bg-cyan-950/50 animate-pulse shadow-[0_0_12px_rgba(56,189,248,0.4)]"
                    : node.status === "success"
                    ? "border-emerald-500/50 text-emerald-300 bg-emerald-950/40"
                    : node.status === "error"
                    ? "border-red-500 text-red-300 bg-red-950/50 shadow-[0_0_12px_rgba(239,68,68,0.4)]"
                    : node.status === "compensating"
                    ? "border-amber-400 text-amber-300 bg-amber-950/50 animate-pulse shadow-[0_0_12px_rgba(245,158,11,0.4)]"
                    : node.status === "compensated"
                    ? "border-amber-500/60 text-amber-300/90 bg-amber-950/30"
                    : ""
                }`}
              >
                <span className="text-[10px] text-zinc-500 font-normal">0{i + 1}</span>
                <span>{node.label}</span>
              </button>
            );
          })}
        </div>

        <div className="hidden md:flex items-center gap-2 text-[10px] text-zinc-400">
          <span>DRAG 3D TO ROTATE VIEW</span>
          <span>·</span>
          <span>CLICK NODE TO INSPECT CONTRACT</span>
        </div>
      </div>
    </div>
  );
}

export default DagExecution3DView;
