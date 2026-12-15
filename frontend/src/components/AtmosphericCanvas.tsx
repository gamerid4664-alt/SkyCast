import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import type { BackdropKey } from "../utils/themeEngine";

interface AtmosphericCanvasProps {
  backdrop: BackdropKey;
  backdropUrl: string;
}

export function AtmosphericCanvas({ backdrop, backdropUrl }: AtmosphericCanvasProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0D0F12]" aria-hidden="true">
      <AnimatePresence mode="sync">
        <motion.div
          key={backdrop}
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1.04 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-0"
        >
          <img
            src={backdropUrl}
            alt=""
            className="h-full w-full object-cover object-center brightness-[0.72] contrast-[1.05]"
          />
        </motion.div>
      </AnimatePresence>

      {/* Balanced readability scrim so floating white typography always exceeds WCAG AA */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(10,12,16,0.42) 0%, rgba(10,12,16,0.22) 45%, rgba(10,12,16,0.68) 100%)",
        }}
      />
    </div>
  );
}
