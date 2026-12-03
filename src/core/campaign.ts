import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";

export const BrandProfileSchema = z.object({
  name: z.string().min(1).max(120),
  website: z.string().url().optional(),
  description: z.string().min(1).max(1200),
  audience: z.array(z.string().min(1).max(120)).min(1).max(10),
  services: z.array(z.string().min(1).max(160)).max(20).default([]),
  tone: z.array(z.string().min(1).max(80)).min(1).max(10),
  defaultCta: z.string().min(1).max(300),
  prohibitedClaims: z.array(z.string().min(1).max(300)).max(30).default([]),
});

export const CampaignBriefSchema = z.object({
  topic: z.string().min(3).max(500),
  sourceUrl: z.string().url().optional(),
  sourceNotes: z.string().max(8000).optional(),
  language: z.enum(["bg", "en"]),
  objective: z.enum(["launch", "educate", "thought_leadership", "event", "case_study"]),
  plannedAt: z.string().datetime({ offset: true }).optional(),
  audience: z.string().min(1).max(200).optional(),
  cta: z.string().min(1).max(300).optional(),
});

export const CampaignContentSchema = z.object({
  article: z.object({
    title: z.string().min(1).max(200),
    seoTitle: z.string().min(1).max(200),
    description: z.string().min(1).max(500),
    intro: z.string().min(1).max(2000),
    takeaways: z.array(z.string().min(1).max(500)).min(2).max(8),
    sections: z.array(z.object({
      heading: z.string().min(1).max(200),
      body: z.string().min(1).max(5000),
    })).min(2).max(12),
  }),
  linkedIn: z.object({
    commentary: z.string().min(1).max(3000),
    hashtags: z.array(z.string().regex(/^#[\p{L}\p{N}_]+$/u)).max(5),
  }),
  visual: z.object({
    headline: z.string().min(1).max(120),
    concept: z.string().min(1).max(1000),
    altText: z.string().min(1).max(1000),
  }),
  sources: z.array(z.object({
    label: z.string().min(1).max(200),
    url: z.string().url(),
  })).max(30).default([]),
});

export const CampaignGenerationRequestSchema = z.object({
  brand: BrandProfileSchema,
  brief: CampaignBriefSchema,
});

export const CampaignPackSchema = z.object({
  id: z.string().uuid(),
  createdAt: z.string().datetime({ offset: true }),
  generator: z.enum(["demo", "webhook"]),
  brand: BrandProfileSchema,
  brief: CampaignBriefSchema,
  content: CampaignContentSchema,
});

export type BrandProfile = z.output<typeof BrandProfileSchema>;
export type CampaignBrief = z.output<typeof CampaignBriefSchema>;
export type CampaignContent = z.output<typeof CampaignContentSchema>;
export type CampaignGenerationRequest = z.output<typeof CampaignGenerationRequestSchema>;
export type CampaignPack = z.output<typeof CampaignPackSchema>;

export interface CampaignGenerator {
  generate(request: CampaignGenerationRequest): Promise<CampaignPack>;
}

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

export function fingerprintCampaign(pack: CampaignPack): string {
  return createHash("sha256").update(stable(pack)).digest("hex");
}

function hashtags(topic: string, language: "bg" | "en"): string[] {
  const topicTag = topic
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return [language === "bg" ? "#ДигиталнаТрансформация" : "#ContentOps", "#OpenSource", ...(topicTag ? [`#${topicTag}`] : [])].slice(0, 5);
}

export class DemoCampaignGenerator implements CampaignGenerator {
  async generate(input: CampaignGenerationRequest): Promise<CampaignPack> {
    const request = CampaignGenerationRequestSchema.parse(input);
    const { brand, brief } = request;
    const bg = brief.language === "bg";
    const cta = brief.cta ?? brand.defaultCta;
    const audience = brief.audience ?? brand.audience.join(", ");
    const source = brief.sourceUrl ? [{ label: bg ? "Изходен материал" : "Source material", url: brief.sourceUrl }] : [];
    const content: CampaignContent = {
      article: {
        title: bg ? `${brief.topic}: практичен подход` : `${brief.topic}: a practical approach`,
        seoTitle: bg ? `${brief.topic} | Практическо ръководство` : `${brief.topic} | Practical guide`,
        description: bg
          ? `Практичен преглед на ${brief.topic}, съобразен с нуждите на ${audience}.`
          : `A practical look at ${brief.topic}, designed for ${audience}.`,
        intro: bg
          ? `${brand.name} разглежда темата „${brief.topic}“ като работен процес, а не като еднократна публикация. Този демонстрационен draft показва структурата на campaign pack и трябва да бъде редактиран и проверен преди реална употреба.`
          : `${brand.name} treats “${brief.topic}” as an operational workflow, not a one-off post. This demonstration draft shows the campaign-pack structure and must be edited and verified before real use.`,
        takeaways: bg
          ? ["Започнете от конкретен бизнес резултат.", "Поставете човешко одобрение преди външно действие.", "Измерете резултата и използвайте наученото в следващата кампания."]
          : ["Start with a concrete business outcome.", "Keep human approval before external action.", "Measure the result and feed the learning into the next campaign."],
        sections: bg
          ? [
              { heading: "Проблемът", body: `За ${audience} трудността рядко е само създаването на текст. Истинският проблем е координацията между източници, проверка, одобрение, публикуване и измерване.` },
              { heading: "Работният процес", body: `Една тема се превръща в структуриран campaign pack: статия, LinkedIn текст, визуална концепция, източници и ясна следваща стъпка. ${cta}` },
              { heading: "Контролът", body: "Преди публикуване съдържанието трябва да бъде прегледано като едно цяло. Одобрението се отнася до точната версия, а повторните заявки не трябва да създават дубликати." },
            ]
          : [
              { heading: "The problem", body: `For ${audience}, the hard part is rarely text generation alone. The real challenge is coordinating sources, verification, approval, publication, and measurement.` },
              { heading: "The workflow", body: `One topic becomes a structured campaign pack: article, LinkedIn copy, visual concept, sources, and a clear next action. ${cta}` },
              { heading: "The control layer", body: "Before publication, the campaign is reviewed as one unit. Approval applies to the exact version, and retries must not create duplicates." },
            ],
      },
      linkedIn: {
        commentary: bg
          ? `Най-трудната част на content automation не е генерирането на текст.\n\nТя е да свържем източниците, проверката, човешкото одобрение и публикуването в един надежден процес.\n\nПодготвихме campaign pack за „${brief.topic}“: статия, LinkedIn версия, визуална концепция и точна approval граница.\n\n${cta}`
          : `The hardest part of content automation is not generating text.\n\nIt is connecting sources, verification, human approval, and publication into one reliable workflow.\n\nWe prepared a campaign pack for “${brief.topic}”: an article, a LinkedIn version, a visual concept, and an exact approval boundary.\n\n${cta}`,
        hashtags: hashtags(brief.topic, brief.language),
      },
      visual: {
        headline: bg ? "От идея до одобрена кампания" : "From idea to approved campaign",
        concept: bg
          ? "Хоризонтална схема с пет стъпки: източник, campaign pack, проверка, човешко одобрение и публикация. Използвайте цветовете на бранда и четливи етикети без декоративен текст."
          : "A horizontal five-step diagram: source, campaign pack, verification, human approval, and publication. Use the brand palette and legible labels without decorative copy.",
        altText: bg
          ? `Схема на работния процес за ${brief.topic}: от източник до одобрена публикация.`
          : `Workflow diagram for ${brief.topic}, from source to approved publication.`,
      },
      sources: source,
    };
    return CampaignPackSchema.parse({
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      generator: "demo",
      brand,
      brief,
      content,
    });
  }
}

export class WebhookCampaignGenerator implements CampaignGenerator {
  constructor(
    private readonly url: string,
    private readonly apiKey?: string,
    private readonly request: typeof fetch = fetch,
  ) {}

  async generate(input: CampaignGenerationRequest): Promise<CampaignPack> {
    const payload = CampaignGenerationRequestSchema.parse(input);
    const response = await this.request(this.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
      },
      body: JSON.stringify({ schemaVersion: "1", ...payload }),
    });
    if (!response.ok) throw new Error(`Campaign generator failed with HTTP ${response.status}`);
    const content = CampaignContentSchema.parse(await response.json());
    return CampaignPackSchema.parse({
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      generator: "webhook",
      ...payload,
      content,
    });
  }
}

export function createCampaignGenerator(options: { mode: "demo" | "webhook"; url?: string; apiKey?: string }): CampaignGenerator {
  if (options.mode === "demo") return new DemoCampaignGenerator();
  if (!options.url) throw new Error("Campaign generator URL is required");
  return new WebhookCampaignGenerator(options.url, options.apiKey);
}
