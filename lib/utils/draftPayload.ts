/**
 * The values to keep as a draft, in the shape the final submit sends: an empty value is null, and the
 * CTC fields (typed with thousands separators) are numbers. Nothing is dropped, so a field the
 * candidate has cleared is cleared in the draft too.
 */
export function toDraftFormData(values: Record<string, unknown>): Record<string, unknown> {
  const formData: Record<string, unknown> = {};
  Object.entries(values).forEach(([key, value]) => {
    let clean = value === "" || value === undefined ? null : value;
    if ((key === "custom_current_ctc" || key === "custom_expected_ctc") && typeof clean === "string") {
      const numeric = clean.replace(/,/g, "");
      clean = numeric ? Number(numeric) : null;
    }
    formData[key] = clean;
  });
  return formData;
}
