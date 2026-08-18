"use client";

import { useEffect, useRef } from "react";

export default function HeroLiveStageBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = canvas.parentElement?.offsetHeight || 600);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = canvas.parentElement?.offsetHeight || 600;
    };

    window.addEventListener("resize", handleResize);

    // Event Stage Light Beams & Soundwave Particles
    interface Beam {
      x: number;
      angle: number;
      speed: number;
      width: number;
      color: string;
    }

    interface Particle {
      x: number;
      y: number;
      radius: number;
      speedY: number;
      alpha: number;
    }

    const beams: Beam[] = [
      { x: width * 0.2, angle: -0.2, speed: 0.003, width: 140, color: "rgba(255, 61, 31, 0.18)" },
      { x: width * 0.4, angle: 0.15, speed: -0.002, width: 180, color: "rgba(240, 192, 64, 0.15)" },
      { x: width * 0.6, angle: -0.15, speed: 0.0025, width: 160, color: "rgba(255, 61, 31, 0.16)" },
      { x: width * 0.8, angle: 0.2, speed: -0.003, width: 150, color: "rgba(61, 107, 74, 0.14)" },
    ];

    const particles: Particle[] = Array.from({ length: 45 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: Math.random() * 2.5 + 1,
      speedY: -(Math.random() * 0.5 + 0.2),
      alpha: Math.random() * 0.6 + 0.2,
    }));

    let time = 0;

    const render = () => {
      time += 0.02;
      ctx.clearRect(0, 0, width, height);

      // Dark Stage Base Fill
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, "#0D0D0D");
      bgGrad.addColorStop(0.6, "#141018");
      bgGrad.addColorStop(1, "#0D0D0D");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 1. Draw Sweeping Concert Stage Spotlights (Cones of Light)
      beams.forEach((beam) => {
        beam.angle += Math.sin(time * 0.5) * beam.speed;
        const topX = beam.x + Math.sin(time) * 40;
        const spread = beam.width * 2.2;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(topX, 0);
        ctx.lineTo(topX + Math.tan(beam.angle - 0.25) * height - spread, height);
        ctx.lineTo(topX + Math.tan(beam.angle + 0.25) * height + spread, height);
        ctx.closePath();

        const grad = ctx.createLinearGradient(topX, 0, topX, height);
        grad.addColorStop(0, beam.color);
        grad.addColorStop(0.7, beam.color.replace(/[\d\.]+\)$/, "0.06)"));
        grad.addColorStop(1, "transparent");

        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();
      });

      // 2. Draw Floating Stage Energy Dust Particles
      particles.forEach((p) => {
        p.y += p.speedY;
        if (p.y < 0) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha * (0.5 + Math.sin(time + p.x) * 0.3)})`;
        ctx.fill();
      });

      // 3. Animated Sound Equalizer Waves at bottom stage horizon
      ctx.fillStyle = "rgba(255, 61, 31, 0.08)";
      const barWidth = 6;
      const barGap = 4;
      const totalBars = Math.floor(width / (barWidth + barGap));
      
      for (let i = 0; i < totalBars; i++) {
        const barHeight = Math.abs(Math.sin(time * 3 + i * 0.2)) * 32 + 4;
        const x = i * (barWidth + barGap);
        const y = height - barHeight;
        
        ctx.fillStyle = i % 3 === 0 ? "rgba(240, 192, 64, 0.12)" : "rgba(255, 61, 31, 0.15)";
        ctx.fillRect(x, y, barWidth, barHeight);
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
      <canvas ref={canvasRef} className="w-full h-full block" />
      {/* Top and Bottom Stage Vignette Gradients */}
      <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#0D0D0D] to-transparent z-10" />
      <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#0D0D0D] to-transparent z-10" />
    </div>
  );
}
