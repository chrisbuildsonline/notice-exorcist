"use client"

// Magic UI number-ticker (https://magicui.design/docs/components/number-ticker), adapted for Notice Exorcist:
// the server renders the final value, so it reads right with no JavaScript, in screenshots and with reduced motion
// (DESIGN.md 3.1). With motion allowed, the client counts up to it once, in about a second, the first time the number is in view, behind
// the first-load veil. The width is held at the final value's width, so nothing beside it moves while it counts.
// Money still goes through Figure (components/Figure.tsx), which hides this from screen readers and reads the value.
// The digits are drawn from data-v by CSS (.ticker::after in globals.css), not as text, so the value is in the page's
// text once, from Figure's screen-reader line, and never twice.

import { animate, useInView, useMotionValue } from "motion/react"
import { type ComponentPropsWithoutRef, useEffect, useLayoutEffect, useRef } from "react"

import { useReducedMotion } from "../useReducedMotion"
import { cn } from "../../lib/utils"

interface NumberTickerProps extends ComponentPropsWithoutRef<"span"> {
  /** A plain decimal string, e.g. "442.98". */
  value: string
  /** Drawn before the digits, e.g. "$". */
  prefix?: string
  delay?: number
  decimalPlaces?: number
}

const format = (n: number, places: number) =>
  Intl.NumberFormat("en-US", { minimumFractionDigits: places, maximumFractionDigits: places }).format(n)

export function NumberTicker({ value, prefix = "", delay = 0, className, decimalPlaces = 0, ...props }: NumberTickerProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const reduced = useReducedMotion()
  const target = Number(value)
  const motionValue = useMotionValue(0)
  const isInView = useInView(ref, { once: true, margin: "0px" })
  const armed = useRef(false)

  // before paint: hold the final width, then show the start value (only when motion is allowed)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || reduced || armed.current) return
    el.style.minWidth = `${el.getBoundingClientRect().width}px`
    el.dataset.v = prefix + format(0, decimalPlaces)
    armed.current = true
  }, [reduced, decimalPlaces, prefix])

  useEffect(() => {
    if (!armed.current || !isInView) return
    // a short ease-out count (about a second), not a slow spring: a half-counted figure must not sit on screen
    const controls = animate(motionValue, target, { duration: 1.1, delay, ease: [0.16, 1, 0.3, 1] })
    return () => controls.stop()
  }, [motionValue, isInView, delay, target])

  useEffect(
    () =>
      motionValue.on("change", (latest) => {
        if (ref.current && armed.current) ref.current.dataset.v = prefix + format(Number(latest.toFixed(decimalPlaces)), decimalPlaces)
      }),
    [motionValue, decimalPlaces, prefix]
  )

  // reduced motion switched on mid-count: show the final value at once
  useEffect(() => {
    if (reduced && ref.current) ref.current.dataset.v = prefix + format(target, decimalPlaces)
  }, [reduced, target, decimalPlaces, prefix])

  return (
    <span ref={ref} data-v={prefix + format(target, decimalPlaces)} className={cn("ticker inline-block text-right tabular-nums", className)} {...props} />
  )
}
