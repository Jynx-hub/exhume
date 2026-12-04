import { z } from 'zod';

export const StatuteSectionSchema = z.enum(['§101', '§102', '§103', '§112']);

export const StatutoryFindingSchema = z.object({
  section: StatuteSectionSchema,
  finding: z.enum(['found', 'inferred']),
  explanation: z.string(),
  detail: z.string(),
});

export const WeakClaimShapeSchema = z.object({
  claimNumber: z.number().int().nonnegative(),
  shape: z.string(),
  description: z.string(),
  claimText: z.string(),
});

export const ExaminerObjectionSchema = z.object({
  date: z.string(),
  statute: z.string(),
  text: z.string(),
});

export const AutopsyReportSchema = z.object({
  patentNumber: z.string(),
  summary: z.string(),
  statutory: z.array(StatutoryFindingSchema),
  weakClaimShapes: z.array(WeakClaimShapeSchema),
  examinerObjections: z.array(ExaminerObjectionSchema),
  prosecutionRecordAvailable: z.boolean(),
  generatedAt: z.string(),
});

export type AutopsyReport = z.infer<typeof AutopsyReportSchema>;
export type StatutoryFinding = z.infer<typeof StatutoryFindingSchema>;
export type WeakClaimShape = z.infer<typeof WeakClaimShapeSchema>;
export type ExaminerObjection = z.infer<typeof ExaminerObjectionSchema>;
export type StatuteSection = z.infer<typeof StatuteSectionSchema>;
