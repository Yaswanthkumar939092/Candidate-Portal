// Careers application-form file upload — recruitment.api.channels.careers.upload_application_file.
//
// The portal's /backend proxy does not forward Frappe's generic upload_file. This is the
// reviewed replacement: Candidate Portal session, POST only, only Attach fields the
// careers form shows. It returns a private file URL, which the form sends back as the
// field's value when the application is saved or submitted.

import { frappeApiBase } from "../frappe-base";
import { frappeErrorMessage } from "../frappe-error";

const METHOD = "recruitment.api.channels.careers.upload_application_file";

export async function uploadApplicationFile(
  file: File,
  fieldname: string,
  jobOpening?: string,
): Promise<{ file_url: string; file_name: string }> {
  const form = new FormData();
  form.append("fieldname", fieldname);
  // The opening lets the server use that opening's own field set, not only the defaults.
  if (jobOpening) form.append("job_opening", jobOpening);
  form.append("file", file);
  const res = await fetch(`${frappeApiBase()}/api/method/${METHOD}`, {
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
  const message = (body as { message?: { success?: boolean; message?: string; data?: { file_url: string; file_name: string } } }).message;
  // The method answers 400 with { success: false, message } for a refused file.
  if (!res.ok || !message || message.success === false || !message.data?.file_url) {
    const refused = typeof message?.message === "string" && message.message.trim() ? message.message : "";
    throw new Error(refused || frappeErrorMessage(body, "Upload failed. Please try again."));
  }
  return message.data;
}