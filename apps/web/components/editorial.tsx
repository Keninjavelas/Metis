"use client";

import { motion, useReducedMotion } from "framer-motion";
import React, { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

export function Reveal({
  children,
  delay = 0,
  className,
  y = 18,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  y?: number;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.8, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function Marquee({
  items,
  className,
  ariaLabel,
}: {
  items: string[];
  className?: string;
  ariaLabel?: string;
}) {
  const row = [...items, ...items];
  return (
    <div className={cn("marquee", className)} aria-label={ariaLabel} aria-hidden={ariaLabel ? undefined : true}>
      <div className="marquee-track">
        {row.map((item, index) => (
          <span
            key={`${item}-${index}`}
            className="flex shrink-0 items-center gap-10 whitespace-nowrap font-mono text-2xs uppercase tracking-[0.22em] text-secondary"
          >
            {item}
            <span className="h-1 w-1 shrink-0 bg-primary" aria-hidden />
          </span>
        ))}
      </div>
    </div>
  );
}

export function PageHeader({
  index,
  kicker,
  title,
  description,
  actions,
  meta,
  className,
}: {
  index: string;
  kicker: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("relative", className)}>
      <div className="flex items-center justify-between gap-6">
        <div className="flex items-center gap-2.5 text-[11px] font-medium text-secondary">
          <span className="flex h-5 min-w-5 items-center justify-center rounded-md bg-primary/10 px-1 font-mono text-[9px] text-primary">
            {index}
          </span>
          <span className="uppercase tracking-[0.12em]">{kicker}</span>
        </div>
        {meta ? <div className="hidden shrink-0 text-[11px] text-secondary/70 sm:block">{meta}</div> : null}
      </div>
      <div className="mt-4 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="display-section text-foreground">{title}</h1>
          {description ? <p className="lede mt-3">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

export function SectionHeading({
  index,
  title,
  meta,
  action,
  className,
}: {
  index: string;
  title: React.ReactNode;
  meta?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-secondary/70">
          <span className="text-primary">{index}</span>
          {meta ? <span>{meta}</span> : null}
        </div>
        <h2 className="mt-1.5 font-display text-[24px] leading-tight tracking-[-0.02em] text-foreground">
          {title}
        </h2>
      </div>
      {action}
    </div>
  );
}

export function HealthSeal({
  value,
  label = "HEALTH INDEX",
  size = 168,
  className,
}: {
  value: number | null;
  label?: string;
  size?: number;
  className?: string;
}) {
  const ring = "METIS · SOLUTION ENGINEERING · TRACEABLE · AUDITABLE · ";
  return (
    <div
      className={cn("relative flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}: ${value ?? "unavailable"}`}
    >
      <svg viewBox="0 0 200 200" className="seal-spin absolute inset-0 h-full w-full text-secondary/70">
        <defs>
          <path id="seal-ring" d="M100,100 m-76,0 a76,76 0 1,1 152,0 a76,76 0 1,1 -152,0" />
        </defs>
        <text className="fill-current font-mono" fontSize="8.5" letterSpacing="3.6">
          <textPath href="#seal-ring">{ring.repeat(2)}</textPath>
        </text>
      </svg>
      <div className="absolute inset-[18%] rounded-full border border-border" aria-hidden />
      <div className="relative flex flex-col items-center">
        <span className="font-mono text-[8px] uppercase tracking-[0.2em] text-secondary">{label}</span>
        <span className="stat-value mt-1 text-5xl text-foreground">{value ?? "—"}</span>
        <span className="font-mono text-[9px] text-secondary">OUT OF 100</span>
      </div>
    </div>
  );
}

export function EditorialCursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reduceMotion) return;

    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    let x = window.innerWidth / 2;
    let y = window.innerHeight / 2;
    let ringX = x;
    let ringY = y;
    let visible = false;
    let frame = 0;

    const onMove = (event: MouseEvent) => {
      x = event.clientX;
      y = event.clientY;
      if (!visible) {
        visible = true;
        dot.style.opacity = "1";
        ring.style.opacity = "1";
      }
      dot.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    };

    const onOver = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const interactive = target?.closest("a, button, [role='button'], input, textarea, select, label");
      ring.classList.toggle("cursor-active", Boolean(interactive));
    };

    const tick = () => {
      ringX += (x - ringX) * 0.16;
      ringY += (y - ringY) * 0.16;
      ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0) translate(-50%, -50%)`;
      frame = requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("mouseover", onOver, { passive: true });
    frame = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseover", onOver);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="editorial-cursor hidden lg:block" aria-hidden>
      <div
        ref={dotRef}
        className="pointer-events-none fixed left-0 top-0 z-[9998] h-1.5 w-1.5 rounded-full bg-primary opacity-0"
      />
      <div
        ref={ringRef}
        className="editorial-cursor-ring pointer-events-none fixed left-0 top-0 z-[9998] h-9 w-9 rounded-full border border-foreground/40 opacity-0"
      />
    </div>
  );
}
