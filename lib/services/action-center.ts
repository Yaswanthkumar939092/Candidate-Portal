
import { FrappeAPI } from "../frappe-api";
import { frappeApiBase } from "../frappe-base";
import { assertUploadSize, uploadFailureMessage } from "../upload-limits";
import type { RequestTypeOption } from "../action-center-labels";
export const ActionCenterDataService = {
  getActionCenterData: async (userEmail: string) => {
    return FrappeAPI.get(
      "recruitment.api.action_center.get_action_center_items",
      { candidate_email: userEmail }
    );
  },
}

const RAISE_REQUEST_API = "recruitment.api.candidate_raise_request";

/** Requests the signed-in candidate raised. The server reads the candidate from the session cookie. */
export const ActionCenterMyRequestService = {
  getActionCenterMyRequestService: async (page: number, limit: number): Promise<any[]> => {
    const response = await FrappeAPI.get(`${RAISE_REQUEST_API}.get_my_raise_requests`, {
      page: String(page),
      limit: String(limit),
    })

    return response?.items ?? []
  },
}

/** The enabled request types HR set up (Candidate Request Type), in their order. */
export const RaiseRequestTypeService = {
  getRequestTypes: async (): Promise<RequestTypeOption[]> => {
    const response = await FrappeAPI.get(`${RAISE_REQUEST_API}.get_request_types`)
    const items: unknown = response?.items
    if (!Array.isArray(items)) throw new Error("Request types could not be read.")
    return items
      .filter((item): item is RequestTypeOption => typeof item?.value === "string" && item.value.trim() !== "")
      .map((item) => ({ value: item.value, label: typeof item.label === "string" && item.label.trim() ? item.label : item.value }))
  },
}

export interface RaiseRequestPayload {
  request_type: string
  description: string
  file?: File | null
}

export const CandidateRaiseRequestService = {
  /** One multipart POST: the type, the description and an optional PDF/PNG/JPEG file. */
  createCandidateRaiseRequest: async (payload: RaiseRequestPayload): Promise<{ status: string; name: string }> => {
    if (payload.file) assertUploadSize(payload.file);
    const form = new FormData();
    form.append("request_type", payload.request_type);
    form.append("description", payload.description);
    if (payload.file) form.append("file", payload.file);

    const res = await fetch(`${frappeApiBase()}/api/method/${RAISE_REQUEST_API}.create_raise_request`, {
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
    if (!res.ok) {
      throw new Error(uploadFailureMessage(res.status, body, "Could not create the request. Please try again."));
    }
    return (body as { message: { status: string; name: string } }).message;
  },
};
