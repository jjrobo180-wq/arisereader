// Files a teacher can add to the Exemplar Makers (SPED Exemplar Maker, Kha ELA): what is accepted, and how much.
/** Files (and photos) at a time for the AI tools that read uploads (Grade Plans, Retakes, worksheets, quizzes,
 *  exemplars). Each file can be up to 6 MB, and all of them together up to 30 MB (so a request fits the server). */
export const UPLOAD_LIMITS = { files: 10, photos: 10, fileBytes: 6_000_000, totalBytes: 30_000_000 } as const;
/** For <input type="file" accept>. Older Word/Excel/PowerPoint files (.doc .xls .ppt) are not read: save as .docx/.xlsx/.pptx. */
export const UPLOAD_ACCEPT = ".pdf,.docx,.xlsx,.pptx,.csv,.tsv,.txt,.md,.html,.htm,.png,.jpg,.jpeg,.webp";
export type UploadedFile = { name: string; data: string };
