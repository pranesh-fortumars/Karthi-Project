import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';

/**
 * Lightweight 3D perspective particle & golden thread canvas for the luxury boutique hero.
 * Projects 3D points with depth-based opacity and subtle mouse parallax.
 */
export function Boutique3DCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let mouseX = 0;
    let mouseY = 0;
    let width = (canvas.width = canvas.offsetWidth);
    let height = (canvas.height = canvas.offsetHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.offsetWidth;
      height = canvas.height = canvas.offsetHeight;
    };

    const handleMouseMove = (e: globalThis.MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      mouseY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('mousemove', handleMouseMove);

    const particles = Array.from({ length: 55 }, () => ({
      x: (Math.random() - 0.5) * 1200,
      y: (Math.random() - 0.5) * 800,
      z: Math.random() * 600 + 100,
      r: Math.random() * 2.2 + 0.8,
      vz: Math.random() * 0.45 + 0.15,
      phase: Math.random() * Math.PI * 2,
    }));

    const render = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      const cx = width / 2 + mouseX * 28;
      const cy = height / 2 + mouseY * 20;
      const focal = 420;

      for (const p of particles) {
        p.z -= p.vz;
        if (p.z < 40) {
          p.z = 700;
          p.x = (Math.random() - 0.5) * 1200;
          p.y = (Math.random() - 0.5) * 800;
        }

        const scale = focal / p.z;
        const sx = cx + p.x * scale;
        const sy = cy + (p.y + Math.sin(time * 0.001 + p.phase) * 18) * scale;
        const alpha = Math.min(0.65, Math.max(0.08, (1 - p.z / 700) * 0.65));

        ctx.beginPath();
        ctx.arc(sx, sy, p.r * scale, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(176, 141, 87, ${alpha})`;
        ctx.fill();
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full opacity-75"
      aria-hidden="true"
    />
  );
}

/**
 * Interactive 3D tilt wrapper that responds to cursor position with smooth perspective rotation.
 */
export function Tilt3DCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const [transform, setTransform] = useState('perspective(1100px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)');

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    const rotateY = (x * 12).toFixed(2);
    const rotateX = (-y * 10).toFixed(2);
    setTransform(`perspective(1100px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(1.02,1.02,1.02)`);
  };

  const handleLeave = () => {
    setTransform('perspective(1100px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)');
  };

  return (
    <div
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{ transform, transition: 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)' }}
      className={`preserve-3d ${className}`}
    >
      {children}
    </div>
  );
}
