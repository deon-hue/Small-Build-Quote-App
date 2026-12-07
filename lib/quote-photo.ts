// A quote's property photo is large (it is stored inside the quote), so it is NOT downloaded when the app opens: it is fetched for the one quote being looked at.
// On a Quote, `photo: undefined` means "not fetched yet", and '' means "this quote has no photo". Pure rules, no imports, tested.

/** Every column of the quotes table the app reads at start-up: all of them but `photo`. A column the app reads must be listed here (a test checks it). */
export const QUOTE_LIST_COLUMNS = [
  'id', 'ref', 'saved_date', 'last_edited', 'status', 'job_type', 'title', 'markup', 'vat_included', 'scope', 'scope_notes', 'payment_plan', 'client_view',
  'converted_to_job', 'customer', 'phases', 'quote_source', 'client_approved_at', 'client_approved_by', 'version_number', 'parent_quote_id', 'created_from_version_id',
  'expiry_days', 'client_id', 'pre_archive_status', 'created_at',
].join(',')

/** The photo of a database row: undefined when the row was read without it. */
export function photoFromRow(row: { [k: string]: unknown }): string | undefined {
  return 'photo' in row ? (typeof row.photo === 'string' ? row.photo : '') : undefined
}

/**
 * What a save writes for the photo. Nothing unless it was really changed, so a save made without the photo (or with the same one) never touches what is stored,
 * and a quote whose photo has not been fetched can never be blanked.
 */
export function photoToWrite(next: string | undefined, saved: string | undefined): { photo?: string } {
  if (next === undefined || next === saved) return {}
  if (saved === undefined && !next) return {}
  return { photo: next }
}
