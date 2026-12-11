import space from "@/assets/class-space.webp.asset.json";
import general from "@/assets/class-general.webp.asset.json";

const p = (n: string) => `/lamby/classes/${n}.webp`;

// Ordered: first match wins. More specific subjects come before broad ones.
const SUBJECTS: Array<[RegExp, string]> = [
  [/psych|mental|behavio|cognit|neuro|sociolog/i, p("psychology")],
  [/nurs|health|medic|anatom|physiolog|pharm|clinic|public health/i, p("health")],
  [/\blaw\b|legal|constitution|criminal|\btorts?\b|contracts?\b|jurisprud/i, p("law")],
  [/econ|business|account|financ|market|manage|entrepreneur|commerce/i, p("business")],
  [/comput|\bcs\b|\bcse?\s?\d|program|coding|software|informatic|data struct|algorithm|\bai\b|machine learning/i, p("cs")],
  [/geograph|earth|cartograph|\bgis\b|urban|environment/i, p("geography")],
  [/philosoph|ethic|logic|religio|theolog/i, p("history")],
  [/history|histor|civiliz|\bhist\b|politic|government|anthropolog/i, p("history")],
  [/physic|mechanic|thermo/i, p("physics")],
  [/biolog|\bbio\b|botany|zoolog|ecolog|genetic|microb/i, p("biology")],
  [/astro|space/i, space.url],
  [/math|stat|algebra|calcul|geometr|trig/i, p("math")],
  [/english|read|liter|script|writing|composition|poetry/i, p("reading")],
  [/music|band|orchestra|choir/i, p("music")],
  [/art|design|paint|draw/i, p("art")],
  [/spanish|french|german|italian|chinese|japanese|korean|latin|portuguese|language/i, p("languages")],
  [/science|chem|geo/i, p("science")],
];

export function classArtFor(title: string): string {
  return SUBJECTS.find(([re]) => re.test(title))?.[1] ?? general.url;
}

/** Every tile image a class can show. Warmed at sign-in so tiles never pop in. */
export const CLASS_ART: string[] = [...new Set([...SUBJECTS.map(([, url]) => url), space.url, general.url])];
