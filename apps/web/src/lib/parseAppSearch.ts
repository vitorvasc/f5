import { defaultParseSearch } from "@tanstack/react-router";

/** Repository owners are strings even when a direct link uses a JSON-like name. */
export function parseAppSearch(raw: string) {
  const parsed = defaultParseSearch(raw) as Record<string, unknown>;
  if (Object.hasOwn(parsed, "org") && typeof parsed.org !== "string") {
    const org = new URLSearchParams(raw).get("org");
    if (org !== null) parsed.org = org;
  }
  return parsed;
}
