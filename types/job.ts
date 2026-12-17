export interface CustomJobOpening {
  name: string;
  job_title: string;
  designation: string;
  designation_id: string;
  department: string;
  department_id: string;
  location: string;
  location_id: string;
  company: string;
  company_id: string;
  status: string;
  posted_on: string;
  closes_on: string | null;
  description: string;
  opening_code: string | null;
  /** Country, State and City masters of the job (ids), blank when the opening has none (PWHR-3057). */
  country?: string | null;
  state?: string | null;
  city?: string | null;
  /** Skills found in the job description plus those the opening lists (PWHR-3057). */
  skills?: string[];
  employment_type?: string;
  custom_work_experience?: string;
  lower_range?: number | null;
  upper_range?: number | null;
  skills_required?: string;
  custom_salary?: string;
  applied?: boolean;
  saved?: boolean;
}

export interface ListOpeningsParams {
  page: string;
  limit: string;
  search_term?: string;
}

/** The Open Jobs location and skills filters the candidate has chosen (PWHR-3057). */
export interface OpenJobFilters {
  country?: string;
  state?: string;
  city?: string;
  skills?: string[];
}

/** Choices for the filters, from `get_open_job_filters`. */
export interface OpenJobFilterOptions {
  location_enabled: boolean;
  skills_enabled: boolean;
  countries: string[];
  states: string[];
  cities: string[];
  skills: { skill: string; count: number }[];
}

export interface JobOpeningColumn {
  fieldname: string;
  label: string;
  value_key: string;
}

export interface ListOpeningsResponse {
  columns: JobOpeningColumn[];
  search_filters: any[];
  openings: CustomJobOpening[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    total_pages: number;
    has_more: boolean;
  };
}

export interface ApplicationField {
  section: string;
  reference_name: string;
  display_name: string;
  fieldtype: string;
  options: string;
  reqd: number;
  ctq: number;
  visibility: string;
  editability: string;
  /** Minimum Value from Job Applicant Profile Settings; 0 = none (JAF-1). */
  min_value?: number;
  /** Digits from Job Applicant Profile Settings: a filled value must be exactly this many digits; 0 = none (JDR-1). */
  digits?: number;
  /** Mask in Review from Job Applicant Profile Settings: 1 = show only the last 4 characters (JAF-4). */
  mask?: number;
  /** Date of Birth only: the opening's minimum age and the latest allowed date (MA-1). */
  minimum_age?: number;
  max_date?: string;
  value?: string;
  table_fields?: any[];
  columns?: any[];
  stage_requirement?: {
    fieldname: string;
    doctype: string;
    required_stages: string[];
  };
}

export interface SubmitApplicationPayload {
  job_applicant_email: string | null;
  job_opening: string;
  form_data: Record<string, unknown>;
  status?: string;
  isCampus?: boolean;
  campus_invite?: string | null;
}

export interface SubmitApplicationResponse {
  status: string;
  name: string;
  source: string;
}

export interface JobField {
  fieldname: string;
  label: string;
  fieldtype: string;
  options?: string;
  reqd?: number | boolean;
  is_mandatory?: number | boolean;
  read_only?: number | boolean;
  hidden?: number | boolean;
  child_doctype?: string;
  child_fields?: JobField[];
  tab_label?: string;
  section_label?: string;
  value?: string;
  stage_requirement?: {
    fieldname: string;
    doctype: string;
    required_stages: string[];
  };
}
