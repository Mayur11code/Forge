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
    // Atmospheric fog: reduced density so zoomed-out view and outer conduits stay crisp
    scene.fog = new THREE.FogExp2(0x06070a, 0.045);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 480;

    // Zoomed out camera: fov 40, z = 9.4, y = 0.85 for generous framing of all 5 DAG nodes
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0.85, 9.4);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.35;
    container.appendChild(renderer.domElement);

    // 2. High-Fidelity Lighting Environment
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0xe0f2fe, 1.5);
    dirLight1.position.set(5, 8, 5);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0x38bdf8, 1.3);
    dirLight2.position.set(-6, -2, 4);
    scene.add(dirLight2);

    const dirLight3 = new THREE.DirectionalLight(0x818cf8, 1.0);
    dirLight3.position.set(6, -3, -3);
    scene.add(dirLight3);

    // Rim lighting from the back to give metallic beveled edges high-contrast edge definition
    const rimLight = new THREE.DirectionalLight(0x3b82f6, 1.4);
    rimLight.position.set(0, 4, -7);
    scene.add(rimLight);

    // Dynamic point light that follows the active step
    const activePointLight = new THREE.PointLight(0x38bdf8, 2.8, 7.5);
    scene.add(activePointLight);

    // 3. Technical Blueprint Platform Floor & Holographic Telemetry Rings
    const gridHelper = new THREE.GridHelper(22, 36, 0x38bdf8, 0x1e293b);
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.4;
    gridHelper.position.y = -1.9;
    scene.add(gridHelper);

    // Concentric holographic radar rings on the floor
    const radarRingGroup = new THREE.Group();
    radarRingGroup.position.y = -1.89;
    radarRingGroup.rotation.x = -Math.PI / 2;

    const radarGeom1 = new THREE.RingGeometry(2.4, 2.43, 64);
    const radarGeom2 = new THREE.RingGeometry(4.8, 4.83, 64);
    const radarGeom3 = new THREE.RingGeometry(7.2, 7.23, 64);
    const radarMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
    });
    const radarMesh1 = new THREE.Mesh(radarGeom1, radarMat);
    const radarMesh2 = new THREE.Mesh(radarGeom2, radarMat);
    const radarMesh3 = new THREE.Mesh(radarGeom3, radarMat);
    radarRingGroup.add(radarMesh1, radarMesh2, radarMesh3);
    scene.add(radarRingGroup);

    // Holographic floor docking pads beneath each node to anchor models in 3D space
    const floorDockingPads: {
      outerRing: THREE.Mesh;
      innerRing: THREE.Mesh;
      beam: THREE.Mesh;
      outerMat: THREE.MeshBasicMaterial;
      innerMat: THREE.MeshBasicMaterial;
      beamMat: THREE.MeshBasicMaterial;
    }[] = [];

    const dockOuterGeom = new THREE.RingGeometry(0.52, 0.55, 32);
    dockOuterGeom.rotateX(-Math.PI / 2);
    const dockInnerGeom = new THREE.RingGeometry(0.24, 0.26, 32);
    dockInnerGeom.rotateX(-Math.PI / 2);

    nodePositions.forEach((pos) => {
      const padGroup = new THREE.Group();
      padGroup.position.set(pos[0], -1.88, pos[2]);

      const outerMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      });
      const outerRing = new THREE.Mesh(dockOuterGeom, outerMat);
      padGroup.add(outerRing);

      const innerMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
      });
      const innerRing = new THREE.Mesh(dockInnerGeom, innerMat);
      padGroup.add(innerRing);

      // Vertical grounding beam connecting node to floor
      const beamHeight = pos[1] - -1.88;
      const beamGeom = new THREE.CylinderGeometry(0.012, 0.012, beamHeight, 8);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.12,
      });
      const beam = new THREE.Mesh(beamGeom, beamMat);
      beam.position.set(0, beamHeight / 2, 0);
      padGroup.add(beam);

      scene.add(padGroup);
      floorDockingPads.push({ outerRing, innerRing, beam, outerMat, innerMat, beamMat });
    });

    // Floating Ambient Cyber Dust / Data Particles
    const particleCount = 260;
    const particlePositions = new Float32Array(particleCount * 3);
    for (let p = 0; p < particleCount; p++) {
      particlePositions[p * 3] = (Math.random() - 0.5) * 18;
      particlePositions[p * 3 + 1] = (Math.random() - 0.5) * 8;
      particlePositions[p * 3 + 2] = (Math.random() - 0.5) * 8 - 1;
    }
    const particleGeom = new THREE.BufferGeometry();
    particleGeom.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      size: 0.045,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particleField = new THREE.Points(particleGeom, particleMat);
    scene.add(particleField);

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

    // 5. Construct High-Visibility 3D Curved Conduits Connected at Magnetic Ports
    const pipelineCurves: THREE.CatmullRomCurve3[] = [];
    const pipelineTubes: THREE.Mesh[] = [];
    const pipelineCores: THREE.Mesh[] = [];
    const collarMeshes: THREE.Mesh[] = [];
    const collarGeom = new THREE.TorusGeometry(0.052, 0.012, 8, 20);
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0x52525b,
      metalness: 0.9,
      roughness: 0.25,
      emissive: 0x18181b,
    });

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

      // Outer conduit tube: enlarged radius (0.038) and vivid cybernetic emissive base
      const tubeGeom = new THREE.TubeGeometry(curve, 36, 0.038, 10, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0x384152,
        emissive: 0x1e3a8a,
        emissiveIntensity: 0.7,
        roughness: 0.25,
        metalness: 0.85,
        transparent: true,
        opacity: 0.9,
      });
      const tubeMesh = new THREE.Mesh(tubeGeom, tubeMat);
      scene.add(tubeMesh);
      pipelineTubes.push(tubeMesh);

      // Inner glowing plasma core tube: neon cyber energy filament
      const coreTubeGeom = new THREE.TubeGeometry(curve, 36, 0.016, 8, false);
      const coreTubeMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.75,
      });
      const coreTubeMesh = new THREE.Mesh(coreTubeGeom, coreTubeMat);
      scene.add(coreTubeMesh);
      pipelineCores.push(coreTubeMesh);

      // Mechanical coupling collars at 1/3 and 2/3 along the curve
      [0.33, 0.67].forEach((tVal) => {
        const collar = new THREE.Mesh(collarGeom, collarMat);
        const pt = curve.getPointAt(tVal);
        const tangent = curve.getTangentAt(tVal);
        collar.position.copy(pt);
        collar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
        scene.add(collar);
        collarMeshes.push(collar);
      });
    }

    // 6. Traveling Energy Packets with luminous halo (Forward Data Pulse & Reverse Compensation Pulse)
    const pulseGeom = new THREE.SphereGeometry(0.08, 16, 16);
    const haloGeom = new THREE.SphereGeometry(0.15, 16, 16);

    const pulseMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
    });
    const energyPulseGroup = new THREE.Group();
    const energyPulseCore = new THREE.Mesh(pulseGeom, pulseMat);
    const energyPulseHalo = new THREE.Mesh(haloGeom, haloMat);
    energyPulseGroup.add(energyPulseCore, energyPulseHalo);
    energyPulseGroup.visible = false;
    scene.add(energyPulseGroup);

    // Reverse compensation energy packet (Amber/Crimson with Glow)
    const reversePulseMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    const reverseHaloMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
    });
    const reverseEnergyGroup = new THREE.Group();
    const reversePulseCore = new THREE.Mesh(pulseGeom, reversePulseMat);
    const reversePulseHalo = new THREE.Mesh(haloGeom, reverseHaloMat);
    reverseEnergyGroup.add(reversePulseCore, reversePulseHalo);
    reverseEnergyGroup.visible = false;
    scene.add(reverseEnergyGroup);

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

      // Environmental Background Subtle Drift
      particleField.rotation.y = elapsedTime * 0.02;
      radarRingGroup.rotation.z = elapsedTime * 0.03;

      // Update Holographic Floor Docking Pads per node status
      nodeMeshes.forEach((mesh, idx) => {
        const nodeState = current.nodes[idx];
        const isSelected = current.selectedNodeId === nodeState.id;
        const pad = floorDockingPads[idx];

        if (pad) {
          if (nodeState.status === "running") {
            const padPulse = (Math.sin(elapsedTime * 8) + 1) * 0.5;
            pad.outerMat.color.setHex(0x38bdf8);
            pad.outerMat.opacity = 0.5 + padPulse * 0.4;
            pad.innerMat.color.setHex(0x38bdf8);
            pad.innerMat.opacity = 0.4 + padPulse * 0.4;
            pad.beamMat.color.setHex(0x38bdf8);
            pad.beamMat.opacity = 0.25 + padPulse * 0.2;
          } else if (nodeState.status === "success") {
            pad.outerMat.color.setHex(0x10b981);
            pad.outerMat.opacity = 0.55;
            pad.innerMat.color.setHex(0x10b981);
            pad.innerMat.opacity = 0.4;
            pad.beamMat.color.setHex(0x10b981);
            pad.beamMat.opacity = 0.18;
          } else if (nodeState.status === "error") {
            pad.outerMat.color.setHex(0xef4444);
            pad.outerMat.opacity = 0.85;
            pad.innerMat.color.setHex(0xef4444);
            pad.innerMat.opacity = 0.7;
            pad.beamMat.color.setHex(0xef4444);
            pad.beamMat.opacity = 0.35;
          } else if (nodeState.status === "compensating") {
            const padPulse = (Math.cos(elapsedTime * 7) + 1) * 0.5;
            pad.outerMat.color.setHex(0xf59e0b);
            pad.outerMat.opacity = 0.6 + padPulse * 0.35;
            pad.innerMat.color.setHex(0xf59e0b);
            pad.innerMat.opacity = 0.5 + padPulse * 0.3;
            pad.beamMat.color.setHex(0xf59e0b);
            pad.beamMat.opacity = 0.25 + padPulse * 0.15;
          } else if (nodeState.status === "compensated") {
            pad.outerMat.color.setHex(0xd97706);
            pad.outerMat.opacity = 0.3;
            pad.innerMat.color.setHex(0xd97706);
            pad.innerMat.opacity = 0.2;
            pad.beamMat.color.setHex(0xd97706);
            pad.beamMat.opacity = 0.1;
          } else {
            pad.outerMat.color.setHex(0x38bdf8);
            pad.outerMat.opacity = 0.2;
            pad.innerMat.color.setHex(0x38bdf8);
            pad.innerMat.opacity = 0.12;
            pad.beamMat.color.setHex(0x38bdf8);
            pad.beamMat.opacity = 0.05;
          }
        }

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

      // Pipeline Illumination & Energy Pulse Animation (High-Visibility Cybernetic Conduits)
      pipelineTubes.forEach((tube, idx) => {
        const tubeMat = tube.material as THREE.MeshStandardMaterial;
        const coreMesh = pipelineCores[idx];
        const coreMat = coreMesh ? (coreMesh.material as THREE.MeshBasicMaterial) : null;

        if (current.isSimulating && current.simMode === "success" && current.activeStepIndex === idx) {
          // Active Forward Pipeline Segment (Luminous Electric Cyan)
          tubeMat.emissive.setHex(0x0284c7);
          tubeMat.emissiveIntensity = 1.8;
          tubeMat.opacity = 0.98;
          if (coreMat) {
            coreMat.color.setHex(0xffffff);
            coreMat.opacity = 1.0;
          }
        } else if (current.isSimulating && current.simMode === "rollback" && current.activeStepIndex === idx) {
          // Active Reverse Saga Pipeline Segment (Warning Amber / Crimson)
          tubeMat.emissive.setHex(0xf59e0b);
          tubeMat.emissiveIntensity = 2.2;
          tubeMat.opacity = 0.98;
          if (coreMat) {
            coreMat.color.setHex(0xfef08a);
            coreMat.opacity = 1.0;
          }
        } else {
          // Baseline Inactive Conduit - Vividly illuminated so topology and DAG links are crystal clear
          tubeMat.emissive.setHex(0x1e3a8a);
          tubeMat.emissiveIntensity = 0.7;
          tubeMat.opacity = 0.88;
          if (coreMat) {
            coreMat.color.setHex(0x38bdf8);
            coreMat.opacity = 0.7;
          }
        }
      });

      // Forward Energy Pulse along Pipelines
      if (current.isSimulating && current.simMode === "success" && current.activeStepIndex >= 0) {
        const segIdx = Math.min(current.activeStepIndex, pipelineCurves.length - 1);
        const curve = pipelineCurves[segIdx];
        if (curve) {
          energyPulseGroup.visible = true;
          reverseEnergyGroup.visible = false;
          const t = (elapsedTime * 2.8) % 1;
          const pos = curve.getPointAt(t);
          energyPulseGroup.position.copy(pos);
        }
      } else if (current.isSimulating && current.simMode === "rollback" && current.activeStepIndex >= 0) {
        // Reverse Energy Pulse (travels backwards from t = 1 down to t = 0)
        const segIdx = Math.min(current.activeStepIndex, pipelineCurves.length - 1);
        const curve = pipelineCurves[segIdx];
        if (curve) {
          reverseEnergyGroup.visible = true;
          energyPulseGroup.visible = false;
          // Reverse parameterization along spline curve
          const t = 1 - ((elapsedTime * 2.6) % 1);
          const pos = curve.getPointAt(t);
          reverseEnergyGroup.position.copy(pos);
        }
      } else {
        energyPulseGroup.visible = false;
        reverseEnergyGroup.visible = false;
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
      haloGeom.dispose();
      radarGeom1.dispose();
      radarGeom2.dispose();
      radarGeom3.dispose();
      radarMat.dispose();
      dockOuterGeom.dispose();
      dockInnerGeom.dispose();
      particleGeom.dispose();
      particleMat.dispose();
      collarGeom.dispose();
      collarMat.dispose();

      floorDockingPads.forEach((pad) => {
        pad.outerMat.dispose();
        pad.innerMat.dispose();
        pad.beamMat.dispose();
        pad.beam.geometry.dispose();
      });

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

      pipelineCores.forEach((c) => {
        c.geometry.dispose();
        (c.material as THREE.Material).dispose();
      });

      collarMeshes.forEach((col) => {
        scene.remove(col);
      });

      pulseMat.dispose();
      haloMat.dispose();
      reversePulseMat.dispose();
      reverseHaloMat.dispose();
      renderer.dispose();

      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-[480px] bg-[#06070a] bg-[radial-gradient(ellipse_75%_55%_at_50%_35%,rgba(30,58,138,0.22),rgba(6,7,10,0.98))] border border-white/[0.08] overflow-hidden select-none">
      {/* Precision CAD Viewport Corner Crosshairs */}
      <div className="absolute top-2 left-2.5 pointer-events-none text-zinc-600/70 font-mono text-[9px] z-10 select-none">┌ [SYS:DAG_VIEWPORT]</div>
      <div className="absolute top-2 right-2.5 pointer-events-none text-zinc-600/70 font-mono text-[9px] z-10 select-none">[CALIBRATED: 60FPS] ┐</div>
      <div className="absolute bottom-16 left-2.5 pointer-events-none text-zinc-600/70 font-mono text-[9px] z-10 select-none">└ [SPATIAL_COORDS: XYZ]</div>
      <div className="absolute bottom-16 right-2.5 pointer-events-none text-zinc-600/70 font-mono text-[9px] z-10 select-none">[NODES: 5] ┘</div>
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
