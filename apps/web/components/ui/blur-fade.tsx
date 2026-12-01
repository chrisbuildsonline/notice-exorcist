"use client"

// Magic UI blur-fade (https://magicui.design/docs/components/blur-fade), adapted for Notice Exorcist: the server
// renders the content visible, so it reads with no JavaScript and with reduced motion (DESIGN.md 3.1). With motion
// allowed, a section that starts below the fold blurs and fades in once, when it scrolls into view. A section that is
// already on screen at load never hides, so the first screen does not flash.

import { motion, useInView } from "motion/react"
import { type ReactNode, useEffect, useRef, useState } from "react"

import { useReducedMotion } from "../useReducedMotion"

interface BlurFadeProps {
  children: ReactNode
  className?: string
  duration?: number
  delay?: number
  offset?: number
  blur?: string
}

export function BlurFade({ children, className, duration = 0.4, delay = 0, offset = 6, blur = "6px" }: BlurFadeProps) {
  const ref = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const inView = useInView(ref, { once: true, margin: "-50px" })
  // still: as rendered by the server; hidden: waiting below the fold; shown: faded in
  const [mode, setMode] = useState<"still" | "hidden" | "shown">("still")

  useEffect(() => {
    const el = ref.current
    if (reduced || !el || mode !== "still") return
    const r = el.getBoundingClientRect()
    if (r.top > window.innerHeight) setMode("hidden")
  }, [reduced, mode])

  useEffect(() => {
    if (mode === "hidden" && inView) setMode("shown")
  }, [mode, inView])

  return (
    <motion.div
      ref={ref}
      className={className}
      data-blur-fade={mode}
      initial={false}
      animate={
        mode === "hidden"
          ? { opacity: 0, y: offset, filter: `blur(${blur})` }
          : { opacity: 1, y: 0, filter: "blur(0px)" }
      }
      transition={mode === "shown" && !reduced ? { delay: 0.04 + delay, duration, ease: "easeOut" } : { duration: 0 }}
    >
      {children}
    </motion.div>
  )
}
