import { createHash } from "node:crypto";
import type { Draft } from "./schemas.js";

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export interface DraftPreview {
  authorUrn: string;
  commentary: string;
  article?: Draft["article"];
  image?: { mimeType: string; altText: string; title?: string; sha256: string; bytes: number };
  disableReshare: boolean;
}

export function previewDraft(draft: Draft): DraftPreview {
  const image = draft.image
    ? {
        mimeType: draft.image.mimeType,
        altText: draft.image.altText,
        title: draft.image.title,
        sha256: createHash("sha256").update(Buffer.from(draft.image.dataBase64, "base64")).digest("hex"),
        bytes: Buffer.byteLength(draft.image.dataBase64, "base64"),
      }
    : undefined;

  return {
    authorUrn: draft.authorUrn!,
    commentary: draft.commentary,
    article: draft.article,
    image,
    disableReshare: draft.disableReshare,
  };
}

export function fingerprintDraft(draft: Draft): string {
  return createHash("sha256").update(stable(previewDraft(draft))).digest("hex");
}
