import { z } from 'zod';

export const RejectionSchema = z.object({
  office_action_date: z.string(),
  statute: z.string(),
  text: z.string(),
});

export const ProsecutionHistorySchema = z
  .object({
    rejections: z.array(RejectionSchema),
  })
  .nullable();

export const PatentStatusSchema = z.enum(['lapsed', 'expired', 'abandoned']);

export const PatentRecordSchema = z.object({
  patentNumber: z.string(),
  sample: z.boolean().optional(),
  title: z.string(),
  status: PatentStatusSchema,
  statusDate: z.string(),
  filingDate: z.string(),
  grantDate: z.string().nullable(),
  class: z.string(),
  abstract: z.string(),
  claims: z.array(z.string()),
  prosecutionHistory: ProsecutionHistorySchema,
});

export const IndexEntrySchema = z.object({
  patentNumber: z.string(),
  sample: z.boolean().optional(),
  title: z.string(),
  status: PatentStatusSchema,
  statusDate: z.string(),
  class: z.string(),
  abstract: z.string(),
  snippet: z.string(),
});

export type PatentRecord = z.infer<typeof PatentRecordSchema>;
export type IndexEntry = z.infer<typeof IndexEntrySchema>;
export type PatentStatus = z.infer<typeof PatentStatusSchema>;
export type Rejection = z.infer<typeof RejectionSchema>;
export type ProsecutionHistory = z.infer<typeof ProsecutionHistorySchema>;
