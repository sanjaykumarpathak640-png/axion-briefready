import type { LensId } from "./types";

export interface LensDefinition {
  id: LensId;
  label: string;
  shortTitle: string;
  briefTitle: string;
  description: string;
  missingChecklist: Array<{
    title: string;
    detail: string;
    whyItMatters: string;
    category: "technology" | "design" | "budget" | "deadline" | "responsibility" | "revision" | "acceptance" | "deliverable";
    question: string;
    priority: "high" | "medium" | "low";
  }>;
  sampleText?: string;
}

export const LENSES: LensDefinition[] = [
  {
    id: "auto",
    label: "Auto-detect",
    shortTitle: "Auto-detect",
    briefTitle: "Final developer-ready brief",
    description: "Automatically selects the right checks for your client's project request.",
    missingChecklist: [],
  },
  {
    id: "web_dev",
    label: "Web & app",
    shortTitle: "Web & app development",
    briefTitle: "Final developer-ready brief",
    description: "Checks hosting, CMS, auth, integrations, page count, responsiveness, and maintenance.",
    sampleText:
      "Hi! We run a yoga studio in Pune. Build us a modern website quickly with a login system and a professional design. We have a 20 day deadline and ₹2,00,000 budget. Members should be able to book classes. Make it look premium, like the big fitness brands.",
    missingChecklist: [
      {
        title: "Hosting, domain & deployment ownership",
        detail: "The request does not state who provides and pays for hosting, domain DNS, and SSL.",
        whyItMatters: "Prevents launch blockers and surprise infrastructure costs.",
        category: "technology",
        question: "Who will own and pay for the domain, hosting, and production environment?",
        priority: "medium",
      },
      {
        title: "Revision rounds & feedback turnaround",
        detail: "Number of included design/development revision rounds is not specified.",
        whyItMatters: "Protects the schedule and prevents endless tweak cycles.",
        category: "revision",
        question: "How many revision rounds should be included, and what is your target review turnaround time?",
        priority: "medium",
      },
      {
        title: "Acceptance & sign-off criteria",
        detail: "No objective condition defines when the project is considered complete and ready to launch.",
        whyItMatters: "Creates a clear milestone for final approval and handover.",
        category: "acceptance",
        question: "What specific checks or devices must pass for you to sign off on launch?",
        priority: "high",
      },
      {
        title: "Content, copy & media assets",
        detail: "It is unclear whether final text, logos, and photography are ready or need to be created.",
        whyItMatters: "Missing client assets are the #1 cause of launch delays.",
        category: "responsibility",
        question: "Are the final copy, logo, photos, and legal pages ready today, or when will they be delivered?",
        priority: "high",
      },
      {
        title: "Page count & screen inventory",
        detail: "The exact list of pages, views, or user flows is not specified.",
        whyItMatters: "Page count directly drives design, build, and QA effort.",
        category: "deliverable",
        question: "Which exact pages or screens do you expect in v1 (e.g., Home, About, Pricing, Contact, Dashboard)?",
        priority: "high",
      },
    ],
  },
  {
    id: "creator",
    label: "Creator sponsorship",
    shortTitle: "Creator sponsorship",
    briefTitle: "Sponsorship deliverables brief",
    description: "Checks deliverables count, usage rights, exclusivity, FTC disclosures, payment, and approval.",
    sampleText:
      "Loved your feed! Can you post 2 aesthetic reels for our skincare launch next week? We will send free products.",
    missingChecklist: [
      {
        title: "Paid usage & whitelisting rights",
        detail: "No mention of whether the brand can reuse or boost the content as paid ads.",
        whyItMatters: "Usage rights significantly impact sponsorship pricing and licensing terms.",
        category: "scope_constraint" as "acceptance",
        question: "Will this be organic posting only, or do you need paid ad usage / whitelisting rights (and for how long)?",
        priority: "high",
      },
      {
        title: "Monetary compensation & payment terms",
        detail: "No cash fee or invoice schedule is specified beyond any gifted product.",
        whyItMatters: "Clarifies whether the partnership is paid, gifted-only, or affiliate.",
        category: "budget",
        question: "Is there a sponsorship fee in addition to the product, and what are the payment terms (e.g., 50% upfront, Net 15)?",
        priority: "high",
      },
      {
        title: "Exclusivity window",
        detail: "No mention of competitor exclusivity duration or restricted categories.",
        whyItMatters: "Prevents losing other paid brand partnerships.",
        category: "responsibility",
        question: "Do you require competitor exclusivity, and if so, for which category and duration?",
        priority: "medium",
      },
      {
        title: "Draft approval & revision limit",
        detail: "No review deadline or maximum rounds of edits are specified.",
        whyItMatters: "Protects posting dates and creative autonomy.",
        category: "revision",
        question: "When should drafts be submitted for review, and how many rounds of edits are included?",
        priority: "medium",
      },
    ],
  },
  {
    id: "video_editor",
    label: "Video editing",
    shortTitle: "Video editing",
    briefTitle: "Video production brief",
    description: "Checks aspect ratios, runtime, captions, music licensing, raw footage delivery, and revisions.",
    sampleText:
      "Need a dynamic hype recap video from 4 hours of conference footage ASAP.",
    missingChecklist: [
      {
        title: "Target runtime & aspect ratios",
        detail: "Final length and export formats (16:9, 9:16, 1:1) are not mentioned.",
        whyItMatters: "Vertical cuts and long-form cuts require completely different pacing and edits.",
        category: "deliverable",
        question: "What final duration and aspect ratios do you need (e.g., 2-min 16:9 YouTube cut + 60s 9:16 Reels)?",
        priority: "high",
      },
      {
        title: "Captions, graphics & brand assets",
        detail: "No mention of subtitles, lower thirds, logo stingers, or motion graphics.",
        whyItMatters: "Captions and custom graphics add significant post-production time.",
        category: "design",
        question: "Do you need burned-in captions, animated titles, or brand intro/outro graphics included?",
        priority: "medium",
      },
      {
        title: "Music licensing & audio source",
        detail: "No mention of approved music tracks or licensing responsibility.",
        whyItMatters: "Unlicensed music can trigger copyright claims on client channels.",
        category: "responsibility",
        question: "Will you provide licensed music, or should I source tracks from a royalty-free library?",
        priority: "medium",
      },
      {
        title: "Revision rounds & delivery deadline",
        detail: "Exact delivery date and included edit rounds are missing.",
        whyItMatters: "Prevents open-ended re-cuts and rush delivery misunderstandings.",
        category: "revision",
        question: "What is the exact delivery date you need for the first cut, and how many revision rounds should we budget?",
        priority: "high",
      },
    ],
  },
  {
    id: "designer",
    label: "Brand & design",
    shortTitle: "Brand & design",
    briefTitle: "Brand & design brief",
    description: "Checks deliverable formats, source files, slide count, brand guidelines, and concept rounds.",
    sampleText:
      "We need a clean, luxury logo and pitch deck for our startup.",
    missingChecklist: [
      {
        title: "Concept directions & revision rounds",
        detail: "The number of initial logo directions and follow-up revisions is unspecified.",
        whyItMatters: "Sets clear expectations for creative exploration vs refinement.",
        category: "revision",
        question: "How many initial logo concepts and revision rounds would you like included?",
        priority: "high",
      },
      {
        title: "Final source files & formats",
        detail: "Deliverable formats (SVG, PDF, Figma, PowerPoint/Keynote) are not specified.",
        whyItMatters: "Editable slide decks and print-ready vector files affect tooling choices.",
        category: "deliverable",
        question: "Which final file formats do you need (e.g., Figma, editable PPTX/Google Slides, SVG, PNG, print PDF)?",
        priority: "high",
      },
      {
        title: "Slide count & copy readiness",
        detail: "No pitch deck slide count or note on whether narrative copy is written.",
        whyItMatters: "Designing 10 slides from finished copy differs drastically from writing and designing 25 slides.",
        category: "responsibility",
        question: "Roughly how many slides will the pitch deck have, and will your team supply the final text and data?",
        priority: "high",
      },
      {
        title: "Budget & target launch date",
        detail: "Neither a budget range nor a pitch/launch date is stated.",
        whyItMatters: "Ensures scope and timeline are mutually realistic before starting.",
        category: "budget",
        question: "What is your target budget range and exact deadline for the first presentation?",
        priority: "high",
      },
    ],
  },
];

export function getLensById(id: LensId): LensDefinition {
  return LENSES.find((l) => l.id === id) ?? LENSES[0];
}

export function detectLensFromText(text: string): Exclude<LensId, "auto"> {
  const lower = text.toLowerCase();
  const scores: Record<Exclude<LensId, "auto">, number> = {
    web_dev: 0,
    creator: 0,
    video_editor: 0,
    designer: 0,
  };

  if (/\b(website|web app|app|login|booking|cms|ecommerce|store|dashboard|react|next|wordpress|shopify|landing page|frontend|backend|api|database|seo|mobile responsive|redesign)\b/.test(lower)) {
    scores.web_dev += 3;
  }
  if (/\b(reel|reels|tiktok|sponsorship|sponsor|influencer|ugc|gifted|brand deal|post on|feed|story|stories|skincare|affiliate|whitelisting)\b/.test(lower)) {
    scores.creator += 3;
  }
  if (/\b(video|footage|edit|recap|youtube|b-roll|premiere|color grade|thumbnail|captions|subtitles|conference footage|reel edit|cut)\b/.test(lower)) {
    scores.video_editor += 3;
  }
  if (/\b(logo|brand identity|branding|pitch deck|slides|brochure|typography|packaging|poster|flyer|style guide|brand guidelines|luxury logo)\b/.test(lower)) {
    scores.designer += 3;
  }

  let best: Exclude<LensId, "auto"> = "web_dev";
  let bestScore = scores.web_dev;
  for (const k of ["creator", "video_editor", "designer"] as const) {
    if (scores[k] > bestScore) {
      best = k;
      bestScore = scores[k];
    }
  }
  return best;
}
