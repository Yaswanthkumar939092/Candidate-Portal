// Careers application-form file upload — recruitment.api.channels.careers.upload_application_file.
//
// The portal's /backend proxy does not forward Frappe's generic upload_file. This is the
// reviewed replacement: Candidate Portal session, POST only, only Attach fields the
// careers form shows. It returns a private file URL, which the form sends back as the
// field's value when the application is saved or submitted.

import { frappeApiBase } from "../frappe-base";
import { assertUploadSize, uploadFailureMessage } from "../upload-limits";

const METHOD = "recruitment.api.channels.careers.upload_application_file";
const PRE_OFFER_METHOD = "recruitment.api.channels.pre_offer.upload_pre_offer_file";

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
  return postParkedUpload(METHOD, form);
}

/**
 * Pre-offer form (Action Center): the same session-scoped upload, for the applicant the candidate owns.
 * The server checks the field is an Attach field (or Attach table column) of that applicant's pre-offer form.
 */
export async function uploadPreOfferFile(
  file: File,
  fieldname: string,
  jobApplicant: string,
): Promise<{ file_url: string; file_name: string }> {
  const form = new FormData();
  form.append("job_applicant", jobApplicant);
  form.append("fieldname", fieldname);
  form.append("file", file);
  return postParkedUpload(PRE_OFFER_METHOD, form);
}

async function postParkedUpload(method: string, form: FormData): Promise<{ file_url: string; file_name: string }> {
  const file = form.get("file");
  if (file instanceof File) assertUploadSize(file);
  const res = await fetch(`${frappeApiBase()}/api/method/${method}`, {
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
    throw new Error(refused || uploadFailureMessage(res.status, body, "Upload failed. Please try again."));
  }
  return message.data;
}