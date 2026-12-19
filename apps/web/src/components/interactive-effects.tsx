"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function InteractiveEffects() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;

    const onPointerMove = (event: PointerEvent) => {
      pointerX = event.clientX;
      pointerY = event.clientY;
      const origin = event.target instanceof Element ? event.target : null;

      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        root.style.setProperty("--pointer-x", `${pointerX}px`);
        root.style.setProperty("--pointer-y", `${pointerY}px`);
        root.classList.add("pointer-active");

        const card = origin?.closest<HTMLElement>(".spotlight-card");
        if (card) {
          const rect = card.getBoundingClientRect();
          card.style.setProperty("--spot-x", `${pointerX - rect.left}px`);
          card.style.setProperty("--spot-y", `${pointerY - rect.top}px`);
        }
      });
    };

    if (finePointer && !reducedMotion) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
    }

    const revealItems = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    let observer: IntersectionObserver | null = null;

    if (reducedMotion || !("IntersectionObserver" in window)) {
      revealItems.forEach((item) => item.classList.add("is-visible"));
    } else if (revealItems.length > 0) {
      root.classList.add("reveal-ready");
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            entry.target.classList.add("is-visible");
            observer?.unobserve(entry.target);
          }
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
      );
      revealItems.forEach((item) => observer?.observe(item));
    }

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onPointerMove);
      root.classList.remove("pointer-active", "reveal-ready");
      observer?.disconnect();
    };
  }, [pathname]);

  return (
    <>
      <div className="cursor-glow" aria-hidden="true" />
      <div className="scroll-progress" aria-hidden="true" />
    </>
  );
}
