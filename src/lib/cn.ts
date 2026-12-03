/** Join class names, skipping falsy values. (No conflict resolution: later classes don't override.) */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}
