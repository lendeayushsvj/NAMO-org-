import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface Esports3DBackdropProps {
  active: boolean;
  primaryColor?: string;
  secondaryColor?: string;
}

/**
 * Lightweight, zero-404 Three.js 3D Esports Arena backdrop.
 * Renders a perspective neon grid horizon, composite rotating trophy/shield hologram group,
 * and drifting energy embers with subtle pointer parallax.
 */
export const Esports3DBackdrop: React.FC<Esports3DBackdropProps> = ({
  active,
  primaryColor = '#38bdf8',
  secondaryColor = '#a855f7',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'low-power',
      });
    } catch {
      return; // Graceful fallback if WebGL unavailable
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070914, 0.045);

    const camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 120);
    camera.position.set(0, 3.2, 13.5);
    camera.lookAt(0, 1.0, 0);

    const cPrimary = new THREE.Color(primaryColor || '#38bdf8');
    const cSecondary = new THREE.Color(secondaryColor || '#a855f7');
    const cGold = new THREE.Color('#f59e0b');

    // Lighting rig
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.55);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(cPrimary, 1.8);
    keyLight.position.set(6, 10, 8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(cSecondary, 1.5);
    rimLight.position.set(-8, 6, -4);
    scene.add(rimLight);

    // 1. Infinite-style Arena Cyber Grid Floor
    const grid = new THREE.GridHelper(90, 44, cPrimary, cSecondary);
    grid.position.y = -3.4;
    if (Array.isArray(grid.material)) {
      grid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.22;
      });
    } else {
      grid.material.transparent = true;
      grid.material.opacity = 0.22;
    }
    scene.add(grid);

    // 2. Composite 3D Esports Holographic Crest / Arena Core (multi-part THREE.Group)
    const crestGroup = new THREE.Group();
    crestGroup.position.set(0, 1.4, -3.5);
    scene.add(crestGroup);

    const coreGeo = new THREE.OctahedronGeometry(1.55, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: cPrimary,
      emissive: cSecondary,
      emissiveIntensity: 0.45,
      metalness: 0.82,
      roughness: 0.18,
      wireframe: false,
      transparent: true,
      opacity: 0.48,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    crestGroup.add(coreMesh);

    const coreWireGeo = new THREE.OctahedronGeometry(1.9, 0);
    const coreWireMat = new THREE.MeshBasicMaterial({
      color: cPrimary,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
    });
    const coreWire = new THREE.Mesh(coreWireGeo, coreWireMat);
    crestGroup.add(coreWire);

    const ringOuterGeo = new THREE.TorusGeometry(3.35, 0.055, 12, 80);
    const ringOuterMat = new THREE.MeshStandardMaterial({
      color: cPrimary,
      emissive: cPrimary,
      emissiveIntensity: 0.75,
      metalness: 0.9,
      roughness: 0.2,
      transparent: true,
      opacity: 0.55,
    });
    const ringOuter = new THREE.Mesh(ringOuterGeo, ringOuterMat);
    crestGroup.add(ringOuter);

    const ringInnerGeo = new THREE.TorusGeometry(2.6, 0.04, 12, 64);
    const ringInnerMat = new THREE.MeshStandardMaterial({
      color: cGold,
      emissive: cGold,
      emissiveIntensity: 0.6,
      metalness: 0.85,
      roughness: 0.25,
      transparent: true,
      opacity: 0.42,
    });
    const ringInner = new THREE.Mesh(ringInnerGeo, ringInnerMat);
    ringInner.rotation.x = Math.PI / 3;
    crestGroup.add(ringInner);

    // 4 Floating Tactical Corner Pylons around the Crest
    const pylonGeo = new THREE.ConeGeometry(0.28, 1.1, 4);
    const pylonMat = new THREE.MeshStandardMaterial({
      color: cSecondary,
      emissive: cSecondary,
      emissiveIntensity: 0.45,
      metalness: 0.7,
      roughness: 0.3,
      transparent: true,
      opacity: 0.55,
    });
    const pylons: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2;
      const p = new THREE.Mesh(pylonGeo, pylonMat);
      p.position.set(Math.cos(angle) * 4.3, Math.sin(angle) * 0.5, Math.sin(angle) * 4.3);
      p.rotation.z = Math.PI;
      crestGroup.add(p);
      pylons.push(p);
    }

    // 3. Drifting Neon Energy Embers
    const particleCount = 130;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 34;
      positions[i * 3 + 1] = Math.random() * 14 - 3;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 28 - 4;
      const pick = i % 3 === 0 ? cPrimary : i % 3 === 1 ? cSecondary : cGold;
      colors[i * 3] = pick.r;
      colors[i * 3 + 1] = pick.g;
      colors[i * 3 + 2] = pick.b;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    // Subtle pointer parallax
    let targetX = 0;
    let targetY = 0;
    const onPointerMove = (e: PointerEvent) => {
      targetX = (e.clientX / window.innerWidth - 0.5) * 1.4;
      targetY = (e.clientY / window.innerHeight - 0.5) * 0.8;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      // Forward arena glide on grid
      grid.position.z = (t * 1.4) % 2.045;

      // Rotate composite crest
      coreMesh.rotation.y = t * 0.45;
      coreMesh.rotation.x = Math.sin(t * 0.4) * 0.25;
      coreWire.rotation.y = -t * 0.3;
      coreWire.rotation.z = t * 0.2;
      ringOuter.rotation.z = t * 0.22;
      ringOuter.rotation.x = Math.sin(t * 0.35) * 0.35 + 0.5;
      ringInner.rotation.y = -t * 0.48;
      crestGroup.position.y = 1.4 + Math.sin(t * 0.8) * 0.28;

      pylons.forEach((p, idx) => {
        const a = t * 0.45 + (idx / 4) * Math.PI * 2;
        p.position.x = Math.cos(a) * 4.3;
        p.position.z = Math.sin(a) * 4.3;
        p.position.y = Math.sin(t * 1.6 + idx) * 0.45;
        p.rotation.y = -a;
      });

      particles.rotation.y = t * 0.035;

      camera.position.x += (targetX - camera.position.x) * 0.04;
      camera.position.y += (3.2 - targetY - camera.position.y) * 0.04;
      camera.lookAt(0, 1.0, -2);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      pGeo.dispose();
      pMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      coreWireGeo.dispose();
      coreWireMat.dispose();
      ringOuterGeo.dispose();
      ringOuterMat.dispose();
      ringInnerGeo.dispose();
      ringInnerMat.dispose();
      pylonGeo.dispose();
      pylonMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [active, primaryColor, secondaryColor]);

  if (!active) return null;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 opacity-65"
    />
  );
};
