import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Joins class names, later Tailwind classes winning (the helper Magic UI components import). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
