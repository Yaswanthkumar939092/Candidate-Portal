/**
 * Frontend feature flag for AI Resume / Job Match (Smart Career Match).
 *
 * Off unless `NEXT_PUBLIC_ENABLE_SMART_MATCH` is exactly "true" at build time, so a
 * deployment that has not set up the matching service never shows the entry points:
 * the public header tab, the careers home card, the /ai-match page and the
 * Smart Career Match tab on Open Jobs.
 */
export function isSmartMatchEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_SMART_MATCH === "true";
}