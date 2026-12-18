// Open Jobs resume match - recruitment.api.resume_match (cn-recruitment, PWHR-3056).
//
// Candidate Portal session on both calls; the upload is POST only. The server parses the resume
// in a temporary file and does not keep it.

import { FrappeAPI } from "../frappe-api";
import { frappeApiBase } from "../frappe-base";
import { assertUploadSize, uploadFailureMessage } from "../upload-limits";
import type { ResumeMatchConfig, ResumeMatchResult } from "../careers/resume-match";

const CONFIG = "recruitment.api.resume_match.get_match_config";
const MATCH = "recruitment.api.resume_match.match_resume";

export const resumeMatchService = {
  getConfig: async (): Promise<ResumeMatchConfig> => {
    const config: unknown = await FrappeAPI.get(CONFIG, {});
    if (!config || typeof config !== "object" || !("enabled" in config) || !config.enabled) return { enabled: false };
    return {
      enabled: true,
      accepted_extensions:
        "accepted_extensions" in config && Array.isArray(config.accepted_extensions)
          ? config.accepted_extensions.filter((e): e is string => typeof e === "string")
          : [],
      max_mb: "max_mb" in config && typeof config.max_mb === "number" ? config.max_mb : undefined,
      min_percent: "min_percent" in config && typeof config.min_percent === "number" ? config.min_percent : 0,
    };
  },

  match: async (file: File): Promise<ResumeMatchResult> => {
    assertUploadSize(file);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${frappeApiBase()}/api/method/${MATCH}`, {
      method: "POST",
      body: form,
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    let body: unknown = {};
    try {
      body = await res.json();
    } catch {
      /* non-JSON */
    }
    const result = readMatchResult(body);
    if (!res.ok || !result) {
      throw new Error(uploadFailureMessage(res.status, body, "We could not read that resume. Please try again."));
    }
    return result;
  },
};

/** The `message` of a Frappe reply when it has the ranked-openings shape, else null. */
function readMatchResult(body: unknown): ResumeMatchResult | null {
  if (!body || typeof body !== "object" || !("message" in body)) return null;
  const message = body.message;
  if (!message || typeof message !== "object" || !("openings" in message) || !Array.isArray(message.openings)) return null;
  return {
    openings: message.openings,
    missing: "missing" in message && Array.isArray(message.missing) ? message.missing : [],
    total: "total" in message && typeof message.total === "number" ? message.total : message.openings.length,
  };
}
