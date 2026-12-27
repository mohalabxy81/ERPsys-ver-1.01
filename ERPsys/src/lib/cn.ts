export type ClassValue = string | number | null | undefined | false;

/**
 * Lightweight zero-dependency className merger for design system primitives.
 */
export function cn(...inputs: ClassValue[]): string {
  return inputs
    .filter((v): v is string | number => v !== null && v !== undefined && v !== false && v !== "")
    .map(String)
    .join(" ");
}
