// "Couldn't find a relevant job": settings and the resume drop into the Unassigned Candidate Pool.
// Backend: recruitment.api.unassigned_candidate (cn-recruitment, PWHR-3059). Both need the candidate session.

import { frappeApiBase } from "../frappe-base";
import { frappeErrorMessage } from "../frappe-error";
import { assertUploadSize, uploadFailureMessage } from "../upload-limits";

const API = "recruitment.api.unassigned_candidate";

export interface PoolConfig {
  enabled: boolean;
  consent_notice: string;
  max_file_mb: number;
  allowed_types: string[];
}

export const unassignedPoolService = {
  async getConfig(): Promise<PoolConfig> {
    const res = await fetch(`${frappeApiBase()}/api/method/${API}.get_pool_config`, {
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    let body: unknown = {};
    try {
      body = await res.json();
    } catch {
      /* non-JSON */
    }
    const message = (body as { message?: PoolConfig }).message;
    if (!res.ok || !message) throw new Error(frappeErrorMessage(body, "Could not load this page."));
    return message;
  },

  /** Throws the server's message when the resume is refused (type, size, content, consent, page off). */
  async submitResume(file: File, consent: boolean): Promise<void> {
    assertUploadSize(file);
    const form = new FormData();
    form.append("file", file);
    form.append("consent", consent ? "1" : "0");
    const res = await fetch(`${frappeApiBase()}/api/method/${API}.submit_resume`, {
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
    const message = (body as { message?: { success?: boolean; message?: string } }).message;
    if (!res.ok || !message || message.success === false) {
      const refused = typeof message?.message === "string" && message.message.trim() ? message.message : "";
      throw new Error(refused || uploadFailureMessage(res.status, body, "Upload failed. Please try again."));
    }
  },
};
