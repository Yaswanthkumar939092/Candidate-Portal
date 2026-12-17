import {
  ApplicationField,
  SubmitApplicationPayload,
  SubmitApplicationResponse,
  ListOpeningsResponse,
  OpenJobFilterOptions,
  OpenJobFilters,
} from "../../types/job";
import { FrappeAPI } from "../frappe-api";

export const JobOpeningService = {
  getJobOpening: async (
    page: number,
    limit: number,
    searchTerm?: string,
    _email?: string,
    filters?: OpenJobFilters,
  ): Promise<ListOpeningsResponse> => {
    const pageLength = Math.min(Math.max(Number(limit) || 10, 1), 50);
    const params: Record<string, string> = {
      page: String(page),
      page_length: String(pageLength),
    };
    if (searchTerm) {
      params.search = searchTerm;
    }
    if (filters?.country) params.country = filters.country;
    if (filters?.state) params.state = filters.state;
    if (filters?.city) params.city = filters.city;
    if (filters?.skills?.length) params.skills = JSON.stringify(filters.skills);
    const [list, applied] = await Promise.all([
      FrappeAPI.get("recruitment.api.v1.candidate.list_openings", params) as Promise<{
        openings?: Record<string, unknown>[];
        page?: number;
        page_length?: number;
        total?: number;
      }>,
      (
        FrappeAPI.get("recruitment.api.v1.candidate.my_applications", {}) as Promise<
          { job_opening: string }[]
        >
      ).catch(() => [] as { job_opening: string }[]),
    ]);
    const appliedTo = new Set((applied ?? []).map((a) => a.job_opening));
    const openings = (list?.openings ?? []).map((o) => ({
      ...o,
      applied: appliedTo.has(String(o.name)),
      saved: false,
    })) as unknown as ListOpeningsResponse["openings"];
    const total = list?.total ?? openings.length;
    const size = list?.page_length || pageLength;
    const current = list?.page || page;
    const totalPages = Math.max(Math.ceil(total / size), 1);
    return {
      columns: [],
      search_filters: [],
      openings,
      pagination: {
        total,
        page: current,
        limit: size,
        total_pages: totalPages,
        has_more: current < totalPages,
      },
    };
  },

  /**
   * Choices for the Location (Country, State, City) and Role / Skills filters. `states` stays empty
   * until a country is sent and `cities` until a state is (PWHR-3057).
   */
  getOpenJobFilters: async (country?: string, state?: string): Promise<OpenJobFilterOptions> => {
    const params: Record<string, string> = {};
    if (country) params.country = country;
    if (state) params.state = state;
    const out = (await FrappeAPI.get("recruitment.api.v1.candidate.get_open_job_filters", params)) as
      | Partial<OpenJobFilterOptions>
      | null;
    return {
      location_enabled: out?.location_enabled ?? false,
      skills_enabled: out?.skills_enabled ?? false,
      countries: out?.countries ?? [],
      states: out?.states ?? [],
      cities: out?.cities ?? [],
      skills: out?.skills ?? [],
    };
  },

  /**
   * Job description for one published opening. list_openings deliberately leaves
   * description out of its rows, so a card's description is always empty; the
   * detail dialog reads it here (get_opening) when it opens (OPS-1100).
   */
  getOpeningDescription: async (name: string): Promise<string> => {
    const opening = (await FrappeAPI.get("recruitment.api.v1.candidate.get_opening", { name })) as {
      description?: string | null;
    } | null;
    return opening?.description ?? "";
  },

  getCampusInviteOpenings: async (
    campusInvite: string,
    email?: string,
  ): Promise<any> => {
    const params: Record<string, string> = {
      campus_invite: campusInvite,
    };
    if (email) {
      params.email = email;
    }
    return FrappeAPI.get(
      "recruitment.api.channels.campus.get_invite_openings",
      params,
    );
  },
};

export const draftJobApplicantService = {
  // ✅ GET — fetch ALL drafts by email
  getAllDrafts: async (email: string): Promise<any> => {
    const response = await FrappeAPI.get(
      "recruitment.api.channels.careers.get_draft",
      {
        job_applicant_email: email,
      },
    );
    return response;
  },

  // ✅ DELETE — delete draft
  deleteDraftJobApplicant: async ({
    email,
    jobId,
  }: {
    email: string;
    jobId: string;
  }): Promise<any> => {
    return FrappeAPI.post("recruitment.api.channels.careers.delete_draft", {
      job_applicant_email: email,
      job_opening: jobId,
    });
  },
};

export interface ApplyEligibility {
  can_apply: boolean;
  reason: string | null;
  message: string | null;
}

export const jobApplicationService = {
  // ✅ Submit job application (status: "Draft" or "Open")
  submitApplication: async (
    payload: SubmitApplicationPayload,
  ): Promise<SubmitApplicationResponse> => {
    if (payload.isCampus && payload.campus_invite) {
      const response = await FrappeAPI.post(
        "recruitment.api.channels.campus.submit_invite_application",
        {
          campus_invite: payload.campus_invite,
          job_opening: payload.job_opening,
          email: payload.job_applicant_email,
          form_data: payload.form_data,
        },
      );
      return response as SubmitApplicationResponse;
    }

    const response = (await FrappeAPI.post("recruitment.api.v1.candidate.submit_application", {
      job_opening: payload.job_opening,
      form_data: payload.form_data,
    })) as { receipt: string; status: string };
    return { status: response.status, name: response.receipt, source: "careers" };
  },

  // Whether the signed-in candidate may apply at all (cn-recruitment careers.get_apply_eligibility):
  // a current or former employee may be barred by Recruitment Settings. Asked when the careers form
  // opens so the reason shows before the candidate fills it in (JAF-8).
  getApplyEligibility: async (): Promise<ApplyEligibility> => {
    const res = (await FrappeAPI.get("recruitment.api.channels.careers.get_apply_eligibility", {})) as
      | Partial<ApplyEligibility>
      | undefined;
    return {
      can_apply: res?.can_apply !== false,
      reason: res?.reason ?? null,
      message: res?.message ?? null,
    };
  },

  // Keep what the candidate has entered so far as a Draft Job Applicant (OPS-1098). Not for campus invites.
  saveDraft: async ({
    job_opening,
    form_data,
  }: {
    job_opening: string;
    form_data: Record<string, unknown>;
  }): Promise<{ status: string }> => {
    return (await FrappeAPI.post("recruitment.api.v1.candidate.save_draft", {
      job_opening,
      form_data,
    })) as { status: string };
  },

  getJobApplicationForm: async (
    job_opening?: string,
    isCampus?: boolean,
    email?: string,
    campus_invite?: string,
  ): Promise<any> => {
    try {
      const params: Record<string, string> = {};
      if (job_opening) params.opening = job_opening;
      if (isCampus && email) params.email = email;
      if (isCampus && campus_invite) params.campus_invite = campus_invite;

      const endpoint = isCampus
        ? "recruitment.api.channels.campus.get_application_fields"
        : "recruitment.api.v1.candidate.get_application_fields";

      const res = await FrappeAPI.get(endpoint, params);

      // What the candidate saved earlier for this opening (a draft kept as they filled the form), so the
      // form opens with it. Failing to read it must not stop the form.
      let saved: Record<string, unknown> = {};
      if (!isCampus && job_opening) {
        try {
          const draft = (await FrappeAPI.get("recruitment.api.v1.candidate.get_draft", {
            opening: job_opening,
          })) as { values?: Record<string, unknown> };
          saved = draft?.values ?? {};
        } catch {
          saved = {};
        }
      }

      const fields = (res || []).map((field: ApplicationField) => ({
        fieldname: field.reference_name,
        label: field.display_name,
        fieldtype: field.fieldtype,
        options: field.options,
        reqd: field.reqd,
        is_mandatory: field.reqd,
        tab_label: field.section,
        section_label: "Details",
        child_fields: field.columns ?? field.table_fields,
        value: saved[field.reference_name] ?? field.value,
        stage_requirement: field.stage_requirement,
        // Value rules configured per field in Job Applicant Profile Settings (JAF-1, JAF-4).
        min_value: Number(field.min_value) || 0,
        digits: Number(field.digits) || 0,
        mask: field.mask ? 1 : 0,
        // Date of Birth: the opening's minimum age, from its Employment Type (MA-1).
        minimum_age: Number(field.minimum_age) || 0,
        max_date: field.max_date || undefined,
      }));

      return { fields };
    } catch (error) {
      console.error("API ERROR:", error);
      return { fields: [] };
    }
  },
};
