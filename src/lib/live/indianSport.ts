// src/lib/live/indianSport.ts
//
// IS A SPORTS STORY INDIA'S? One answer, used for the sports card's two tabs (India / International) and for ranking: a story is India's when India is in it, and International otherwise, never both.
// A list of names can never be complete (a new player is in the news every day), so the answer is made in LAYERS, any one of which is enough:
//   1. THE WORDS OF THE HEADLINE AND SUMMARY: India itself and its adjectives; the bodies (BCCI, AIFF, IOA ...); the leagues and the home competitions (IPL, ISL, Ranji, Syed Mushtaq Ali Trophy, Guwahati Masters ...); every Indian State and Union Territory, the cities and the
//      home teams (Baroda, Andhra, Vidarbha ...); and the well-known Indian players, coaches and officials. (INDIA below.)
//   2. THE STORY'S OWN PAGE (pageFacts.ts, indianPage here): the paper's description and keywords for the story, and the opening paragraphs of the story itself. A story whose headline names only a player nobody has listed ("Safvan, Salam power Baroda ...", "Isharani Baruah overcomes in-form
//      Tanvi") still says "Syed Mushtaq Ali Trophy", "Guwahati" or "Indian" in its own text. India once in the description or the opening paragraphs, or three times in the keywords, is enough.
//   3. A STORY TOLD BY MANY PAPERS: the page of any one of the copies shown decides (the others are not read).
// A page that cannot be read (a paper that refuses, a timeout) leaves only the words, which is why the card names the papers it could not use; the next build reads it again. No rule is perfect: the aim is that a story whose own text says India is never shown as International.

/** Indian States and Union Territories, cities where sport is played, and the home teams of the domestic competitions. */
const PLACES = [
  "andhra", "arunachal", "assam", "bihar", "chhattisgarh", "goa", "gujarat", "haryana", "himachal", "jharkhand", "karnataka", "kerala", "madhya pradesh", "maharashtra", "manipur", "meghalaya", "mizoram", "nagaland", "odisha", "orissa", "punjab", "rajasthan", "sikkim", "tamil nadu", "telangana", "tripura",
  "uttar pradesh", "uttarakhand", "west bengal", "bengal", "delhi", "jammu", "kashmir", "ladakh", "puducherry", "chandigarh", "andaman", "lakshadweep",
  "mumbai", "chennai", "kolkata", "calcutta", "bengaluru", "bangalore", "hyderabad", "ahmedabad", "pune", "jaipur", "lucknow", "kanpur", "nagpur", "indore", "bhopal", "ranchi", "guwahati", "cuttack", "bhubaneswar", "kochi", "cochin", "thiruvananthapuram", "trivandrum", "visakhapatnam", "vizag", "vijayawada",
  "mohali", "dharamsala", "dharamshala", "rajkot", "baroda", "vadodara", "surat", "jamshedpur", "raipur", "patna", "kozhikode", "mysuru", "mysore", "hubballi", "coimbatore", "madurai", "dindigul", "tirunelveli", "siliguri", "imphal", "shillong", "agartala", "gwalior", "jodhpur", "udaipur", "amritsar", "ludhiana", "jalandhar", "dehradun", "noida", "gurugram", "gurgaon", "faridabad", "kalyani",
  "saurashtra", "vidarbha", "hyderabad cricket", "railways cricket", "services cricket", "wankhede", "eden gardens", "chinnaswamy", "chepauk", "feroz shah kotla", "arun jaitley stadium", "narendra modi stadium", "motera", "brabourne", "salt lake", "kalinga", "jln stadium", "jawaharlal nehru stadium", "major dhyan chand",
];

/** India and its adjectives, the governing bodies, the leagues and the home competitions, the teams. */
const BODIES_AND_EVENTS = [
  "india", "indian", "indians", "bharat", "team india", "men in blue", "women in blue", "bcci", "ipl", "wpl", "isl", "ranji", "duleep", "irani cup", "irani trophy", "deodhar", "syed mushtaq ali", "smat", "vijay hazare", "buchi babu", "cooch behar", "col c k nayudu", "ck nayudu", "mushtaq ali", "ranji trophy",
  "ioa", "aiff", "hockey india", "sports minister", "sports ministry", "olympic association", "football federation", "federation of india", "association of india", "sports authority of india", "wfi", "bfi", "afi", "ttfi", "kabaddi", "kho kho", "khelo india", "national games", "santosh trophy", "i-league", "i league", "indian super league", "durand cup", "federation cup",
  "pro kabaddi", "pkl", "ultimate kho kho", "hockey india league", "guwahati masters", "india open", "india masters", "syed modi", "odisha masters", "hyderabad open", "all india", "inter-state", "inter state", "csk", "rcb", "kkr", "srh", "lsg", "pbks", "mumbai indians", "chennai super kings", "royal challengers", "kolkata knight riders", "sunrisers", "lucknow super giants", "punjab kings", "delhi capitals", "rajasthan royals", "gujarat titans",
  "mohun bagan", "east bengal", "kerala blasters", "bengaluru fc", "fc goa", "odisha fc", "mumbai city", "chennaiyin", "jamshedpur fc", "northeast united", "hyderabad fc", "steel authority", "tata steel", "jindal", "reliance foundation", "olympic gold quest", "jsw", "sai",
];

/** Indian players, coaches and officials the papers write about (a name here is the quickest way to the India tab; the page of the story catches the rest). */
const PEOPLE = [
  // cricket, men
  "kohli", "rohit sharma", "bumrah", "dhoni", "shubman", "gill", "pant", "jadeja", "ashwin", "hardik", "pandya", "krunal", "surya", "suryakumar", "kl rahul", "shami", "siraj", "kuldeep", "chahal", "axar", "washington sundar", "jaiswal", "sanju", "samson", "abhishek sharma", "tilak varma", "rinku", "shreyas iyer", "iyer", "ishan kishan", "arshdeep", "prasidh", "nitish reddy", "harshit rana", "dube", "ruturaj", "gaikwad", "padikkal", "sarfaraz", "pathan", "yuvraj", "sehwag", "tendulkar", "sachin", "dravid", "ganguly", "kumble", "harbhajan", "zaheer", "gavaskar", "kapil dev", "shastri", "laxman", "raina", "rahane", "pujara", "shardul", "mayank yadav", "umran", "kuldeep yadav", "umesh yadav", "jitesh", "dhruv jurel", "kambli", "gambhir", "rasikh", "mukesh kumar", "avesh khan", "bhuvneshwar", "natarajan", "varun chakravarthy", "ravi bishnoi", "vaibhav suryavanshi", "devdutt", "abhimanyu easwaran", "musheer", "yashasvi", "ajinkya", "cheteshwar", "mithun manhas", "roger binny", "devajit saikia", "jay shah", "rajeev shukla",
  // cricket, women
  "mandhana", "harmanpreet", "shafali", "jemimah", "deepti sharma", "renuka", "richa ghosh", "mithali", "jhulan", "smriti", "amanjot", "radha yadav", "pooja vastrakar",
  // badminton, shooting, athletics, wrestling, boxing, hockey, others
  "sindhu", "saina", "srikanth", "lakshya sen", "satwik", "chirag shetty", "prannoy", "treesa jolly", "gayatri", "ashmita", "chaliha", "isharani", "baruah", "malvika bansod", "unnati hooda", "tanvi", "gopichand", "kidambi",
  "neeraj chopra", "chopra", "manu bhaker", "sarabjot", "avani lekhara", "mirabai", "chanu", "lovlina", "nikhat zareen", "amit panghal", "bajrang", "punia", "sakshi malik", "vinesh", "phogat", "aman sehrawat", "antim panghal", "sreejesh", "chhetri", "jhingan", "gurpreet sandhu", "mary kom", "abhinav bindra", "rathore", "sushil kumar", "yogeshwar", "dipa karmakar", "sreeshankar", "jyoti yarraji", "avinash sable", "kishore jena", "parul chaudhary", "anju bobby", "milkha", "pt usha", "usha", "narang", "bhutia", "bhaichung", "chaubey", "choubey", "tirkey", "harmanpreet singh", "pr sreejesh", "dilip tirkey", "sheetal devi", "sumit antil", "nishad kumar", "praveen kumar", "bhavina patel",
  // chess, tennis
  "gukesh", "praggnanandhaa", "vidit", "erigaisi", "humpy", "divya deshmukh", "vaishali", "anand", "leander paes", "bhupathi", "sania mirza", "bopanna", "sumit nagal", "yuki bhambri", "balaji",
];

const alt = (words: readonly string[]) => words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")).join("|");

/** The words that tell a story is India's (headline, summary, or the text of its page). */
export const INDIA = new RegExp(`\\b(?:${alt([...BODIES_AND_EVENTS, ...PLACES, ...PEOPLE])})\\b`, "i");
const INDIA_ALL = new RegExp(INDIA.source, "gi");

/** The papers' own names and search-engine keywords, which say "India" in every page and mean nothing about the story ("The Indian Express", "Times of India", "Hindustan Times", "Edition: India", the keywords "sports news India", "cricket news India" that a paper adds to a story about anything). */
const SITE_NAMES = /\b(?:the\s+)?(?:indian\s+express|times\s+of\s+india|hindustan\s+times|india\s+today|india\s+tv|indiatimes|economic\s+times|the\s+hindu|news18|firstpost|ndtv|espncricinfo|cricinfo|sportstar|timesofindia|indianexpress|edition[:\s]+india|all\s+rights\s+reserved)\b|\b(?:[a-z]+\s+){0,2}news\s+(?:in\s+)?india\b/gi;

const unTag = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/&(?:amp|quot|#39|#x27|apos|nbsp);/gi, " ").replace(/\s+/g, " ").trim();

/** What a page says ABOUT the story, outside its menus: the description the paper gives it, its keywords, and the text of its opening paragraphs. */
function aboutKeywordsAndLead(html: string): { description: string; keywords: string; lead: string } {
  const description: string[] = [], keywords: string[] = [];
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const key = /(?:name|property)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    if (!key) continue;
    const content = /content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(tag);
    const text = content ? (content[1] ?? content[2] ?? "") : "";
    if (/^(?:description|og:description|twitter:description)$/.test(key)) description.push(text);
    else if (/^(?:keywords|news_keywords|article:tag)$/.test(key)) keywords.push(text);
  }
  // (only the page's own <meta> tags and paragraphs: the page data that a news site embeds in its script also carries the headlines of OTHER stories, which say nothing of this one)
  const paras: string[] = [];
  for (const m of html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const t = unTag(m[1]);
    if (t.length >= 60) paras.push(t);
    if (paras.length >= LEAD_PARAGRAPHS) break;
  }
  return { description: unTag(description.join(" . ")), keywords: unTag(keywords.join(" , ")), lead: paras.join(" ") };
}

/** The paragraphs read as the story's opening: a story that is India's says so there (measured on a day's feeds, 7 Dec 2026: every Indian story had India in its description, its keywords or its first three paragraphs, and the foreign stories of the same papers had none; a word dropped later in a long piece, as in a story of Ronaldo's goals that remembers Chhetri, is not the story's subject). */
const LEAD_PARAGRAPHS = 3;
/** The keywords a paper gives a story are many; India is its subject when they name it this often. */
const KEYWORD_HITS = 3;

/** Does the story's own page say India? Once in its description, once in its opening three paragraphs, or three times among its keywords. Papers' own names and their "sports news India" keywords do not count (SITE_NAMES). */
export function indianPage(html: string): boolean {
  const { description, keywords, lead } = aboutKeywordsAndLead(html);
  const hits = (t: string) => (t.replace(SITE_NAMES, " ").match(INDIA_ALL) ?? []).length;
  return hits(description) >= 1 || hits(lead) >= 1 || hits(keywords) >= KEYWORD_HITS;
}

/** Is this story India's, from its headline and summary and (when the page was read) the page. */
export function isIndian(item: { title: string; summary?: string }, pageSaysIndia?: boolean): boolean {
  return !!pageSaysIndia || INDIA.test(`${item.title} ${item.summary ?? ""}`);
}
