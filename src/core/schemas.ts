import { z } from "zod";

const authorUrn = z.string().regex(/^urn:li:(person|organization):[A-Za-z0-9_-]+$/, "Expected a LinkedIn person or organization URN");
const base64 = z.string().min(1).max(20_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/, "Expected base64 image data");

export const ImageSchema = z.object({
  dataBase64: base64,
  mimeType: z.enum(["image/jpeg", "image/png", "image/gif"]),
  altText: z.string().min(1).max(4086),
  title: z.string().min(1).max(200).optional(),
});

export const ArticleSchema = z.object({
  source: z.string().url(),
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(1000),
});

export const DraftSchema = z.object({
  authorUrn: authorUrn.optional(),
  commentary: z.string().min(1).max(3000),
  article: ArticleSchema.optional(),
  image: ImageSchema.optional(),
  disableReshare: z.boolean().default(false),
});

export const PublishRequestSchema = z.object({
  draft: DraftSchema,
  campaignId: z.string().uuid().optional(),
  approvalFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  idempotencyKey: z.string().min(8).max(200),
});

export const ScheduleRequestSchema = PublishRequestSchema.extend({
  scheduleId: z.string().min(8).max(200),
  scheduledAt: z.string().datetime({ offset: true }),
});

export type DraftInput = z.input<typeof DraftSchema>;
export type Draft = z.output<typeof DraftSchema>;
export type PublishRequest = z.output<typeof PublishRequestSchema>;
export type ScheduleRequest = z.output<typeof ScheduleRequestSchema>;

export function resolveDraft(input: DraftInput, defaultAuthorUrn?: string): Draft {
  const parsed = DraftSchema.parse(input);
  const authorUrn = parsed.authorUrn ?? defaultAuthorUrn;
  if (!authorUrn) throw new Error("authorUrn is required when LINKEDIN_DEFAULT_AUTHOR_URN is not set");
  return DraftSchema.parse({ ...parsed, authorUrn });
}
