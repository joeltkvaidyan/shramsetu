/**
 * Wording shared by the erasure path and the retention note it prints.
 *
 * Kept in one place so the copy a worker reads after erasing matches the copy a
 * labour office sees on the retained complaint shell.
 */
export const ERASED_NOTICE =
  "This complaint was erased at the worker's request. The case number, category, status and timeline are kept as the labour office's record; the description, employer name and evidence were removed.";

export function purgedText() {
  return ERASED_NOTICE;
}
