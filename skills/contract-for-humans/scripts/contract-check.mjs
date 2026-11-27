#!/usr/bin/env node
// Check a contract against a clause checklist for its type (lease, job offer, terms of service).
// For each clause people usually care about it says: found (with line numbers and amounts) or
// not mentioned, how often it is negotiable, the wording worth asking about, and a question to ask.
// Usage: node scripts/contract-check.mjs <contract.txt|.md> [--type lease|job-offer|terms|general] [--out out]
// Only Node built-ins. Never sends anything anywhere. Prints a short summary.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const USAGE = "Usage: node scripts/contract-check.mjs <contract.txt|.md> [--type lease|job-offer|terms|general] [--out out]";
function fail(message) {
  console.error(`contract-check: ${message}`);
  console.error(USAGE);
  process.exit(1);
}

const args = process.argv.slice(2);
let inPath = null;
let forcedType = null;
let outDir = "out";
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--type") forcedType = args[++i];
  else if (a === "--out") outDir = args[++i];
  else if (a.startsWith("--")) fail(`unknown option ${a}.`);
  else if (!inPath) inPath = a;
  else fail(`unexpected argument ${a}.`);
}
if (!inPath) fail("need a contract file.");
if (!outDir) fail("--out needs a folder.");

let text;
try {
  text = readFileSync(inPath, "utf8");
} catch (e) {
  fail(`cannot read ${inPath}: ${e.message}`);
}
if (!text.trim()) fail(`${inPath} is empty.`);

// Sentences with the line they start on.
const lines = text.split(/\r?\n/);
const sentences = [];
lines.forEach((line, i) => {
  const t = line.trim();
  if (!t) return;
  for (const part of t.split(/(?<=[.!?;])\s+(?=[A-Z(0-9"])/)) {
    if (part.trim()) sentences.push({ line: i + 1, text: part.trim() });
  }
});

const MONEY = /[$€£]\s?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\b(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s?(?:dollars|USD)\b/gi;
const PERCENT = /\b\d+(?:\.\d+)?\s?%/g;
const PERIOD = /\b\d+\s+(?:business\s+|calendar\s+)?(?:hours?|days?|weeks?|months?|years?)\b/gi;

// negotiable: "often" = people commonly ask and get changes; "sometimes"; "rarely" = mostly take it or leave it.
const CHECKLISTS = {
  lease: [
    { id: "rent", label: "Rent amount and due date", find: /(?:monthly|base|annual) rent|^rent (?:is|of|shall be|will be)|rent (?:is|shall be|will be) (?:\$|due)/i, negotiable: "often", ask: "Is the rent firm, or is there room for a longer lease, an earlier move-in, or no broker fee?" },
    { id: "deposit", label: "Security deposit", find: /deposit/i, watch: /non-?refundable/i, watchNote: "part of the money is non-refundable", negotiable: "sometimes", ask: "When is the deposit returned, and what exactly can be deducted from it?" },
    { id: "late-fees", label: "Late fees and grace period", find: /late (?:fee|charge)|grace period|returned check/i, watch: /per day|each day|daily/i, watchNote: "the late fee keeps growing every day", negotiable: "sometimes", ask: "Is there a grace period before a late fee, and is there a cap on it?" },
    { id: "rent-increase", label: "Rent increases", find: /increase|adjust\w*.{0,30}rent|rent.{0,30}adjust/i, watch: /at any time|sole discretion|without (?:prior )?notice/i, watchNote: "rent can change without a set limit or notice", negotiable: "sometimes", ask: "How much can the rent go up at renewal, and how much notice will I get?" },
    { id: "term-renewal", label: "Lease length and renewal", find: /\bterm\b|renew|month[- ]to[- ]month/i, watch: /automatic\w* renew|renews? automatically/i, watchNote: "the lease renews by itself unless you give notice", negotiable: "often", ask: "What happens at the end of the term, and how much notice do I give to leave?" },
    { id: "early-exit", label: "Leaving early (breaking the lease)", find: /terminat|break(?:ing)? (?:the|this) lease|early (?:move|exit|termination)|vacat/i, watch: /remaining (?:rent|balance|term)|all rent (?:due|owed)/i, watchNote: "leaving early may cost all the rent left on the lease", negotiable: "sometimes", ask: "If I have to move out early, what does it cost, and can I find a replacement tenant instead?" },
    { id: "repairs", label: "Repairs and maintenance", find: /repair|maint/i, watch: /tenant (?:shall|is|will be) (?:solely )?responsible for (?:all )?repairs|all repairs/i, watchNote: "repairs fall on you", negotiable: "sometimes", ask: "Who pays for appliance, plumbing, and heating repairs, and how fast are they fixed?" },
    { id: "entry", label: "Landlord entry", find: /\benter\b|\bentry\b|access to the (?:unit|premises)|inspect/i, watch: /at any time|without (?:prior )?notice/i, watchNote: "the landlord can come in without notice", negotiable: "sometimes", ask: "How much notice will the landlord give before coming in, except for emergencies?" },
    { id: "pets", label: "Pets", find: /\bpets?\b|animal/i, watch: /pet (?:rent|fee)|non-?refundable pet/i, watchNote: "there are extra pet charges", negotiable: "often", ask: "Are pets allowed, and is any pet fee refundable?" },
    { id: "sublet", label: "Subletting and roommates", find: /sublet|sublease|assign|occupant|guest/i, negotiable: "sometimes", ask: "Can I sublet or add a roommate with the landlord's written approval?" },
    { id: "utilities", label: "Utilities", find: /utilit|electric|\bwater\b|\bgas\b|internet|trash/i, negotiable: "sometimes", ask: "Which utilities do I pay, and what do they usually cost per month?" },
    { id: "insurance", label: "Renters insurance", find: /insurance/i, negotiable: "rarely", ask: "Is renters insurance required, and what minimum coverage?" },
  ],
  "job-offer": [
    { id: "salary", label: "Base pay", find: /salary|base (?:pay|compensation)|per (?:year|hour|annum)|annual(?:ized)? (?:rate|pay)/i, negotiable: "often", ask: "Is there room on the base salary, given the role and the market rate?" },
    { id: "bonus", label: "Bonus or commission", find: /bonus|commission|incentive/i, watch: /sole discretion|discretionary|not guaranteed/i, watchNote: "the bonus is not guaranteed", negotiable: "often", ask: "How was the bonus paid out in past years, and what decides it?" },
    { id: "equity", label: "Equity and vesting", find: /equity|stock|options?\b|RSU|vest/i, watch: /cliff|repurchase|forfeit/i, watchNote: "there is a cliff or the shares can be taken back", negotiable: "often", ask: "How many shares out of how many in total, what is the vesting schedule, and how long do I have to buy options if I leave?" },
    { id: "start-date", label: "Start date", find: /start date|commence|first day|begin(?:ning)? (?:on|employment)/i, negotiable: "often", ask: "Can the start date move if I need time to give notice or take a break?" },
    { id: "title", label: "Title and manager", find: /\btitle\b|position of|report(?:s|ing)? to/i, negotiable: "sometimes", ask: "Can the title reflect the level of the work, and who will I report to?" },
    { id: "time-off", label: "Paid time off", find: /paid time off|\bPTO\b|vacation|holiday|sick (?:leave|days)/i, negotiable: "sometimes", ask: "Can I get more vacation days, or keep a trip I have already booked?" },
    { id: "benefits", label: "Health and retirement benefits", find: /benefit|health|medical|dental|401\(?k\)?|retirement|pension/i, negotiable: "rarely", ask: "When do benefits start, and what does the health plan cost me per month?" },
    { id: "at-will", label: "At-will employment", find: /at[- ]will/i, negotiable: "rarely", ask: "Is there any notice period or severance if the company ends the job?" },
    { id: "non-compete", label: "Non-compete", find: /non[- ]?compet|not (?:to )?compete|competing business/i, watch: /./, watchNote: "limits where you can work after you leave", negotiable: "sometimes", ask: "Can the non-compete be removed, shortened, or limited to direct competitors?" },
    { id: "non-solicit", label: "Non-solicitation", find: /non[- ]?solicit|solicit/i, negotiable: "sometimes", ask: "How long does the non-solicit last, and does it cover clients I bring with me?" },
    { id: "inventions", label: "Inventions and side projects", find: /invention|intellectual property|work product|moonlight|outside (?:work|activit)/i, watch: /whether or not during|at any time|outside (?:of )?(?:working|business) hours|all inventions/i, watchNote: "the company may own work you do on your own time", negotiable: "sometimes", ask: "Can I list my existing side projects as excluded, and does this cover work on my own time and equipment?" },
    { id: "repayment", label: "Paying money back", find: /repay|clawback|claw back|reimburse the company|return (?:the|any) (?:bonus|payment)/i, watch: /./, watchNote: "you may owe money back if you leave", negotiable: "sometimes", ask: "Can the repayment shrink each month I stay, or be dropped if I am let go?" },
    { id: "severance", label: "Severance", find: /severance|separation pay/i, negotiable: "sometimes", ask: "Is there severance if the role is eliminated?" },
    { id: "location", label: "Location and remote work", find: /remote|on-?site|in[- ]office|relocat|hybrid|work location/i, negotiable: "sometimes", ask: "Is the remote or hybrid arrangement written down, and can it change?" },
    { id: "conditions", label: "Conditions on the offer", find: /contingent|background check|drug (?:test|screen)|reference check|work authori[sz]ation/i, negotiable: "rarely", ask: "What checks are left, and when will the offer be final?" },
    { id: "accept-by", label: "Deadline to accept", find: /accept.{0,40}by|expires?|deadline|countersign/i, negotiable: "often", ask: "Can I have a few more days to decide?" },
  ],
  terms: [
    { id: "price", label: "Price and billing", find: /\bfees?\b|price|charge|billed|subscription/i, negotiable: "rarely", ask: "What will I be charged, how often, and is tax extra?" },
    { id: "auto-renewal", label: "Automatic renewal", find: /auto(?:matic(?:ally)?)?[- ]?renew|renews? automatically|until you cancel/i, watch: /./, watchNote: "you keep paying until you cancel", negotiable: "rarely", ask: "How do I turn off auto-renewal, and will I get a reminder before it renews?" },
    { id: "cancel-refund", label: "Cancelling and refunds", find: /cancel|refund/i, watch: /no refunds?|non-?refundable|not (?:be )?refund/i, watchNote: "you may not get money back", negotiable: "rarely", ask: "If I cancel partway through, do I get any money back?" },
    { id: "price-change", label: "Price changes", find: /change (?:the |our |its )?(?:price|fees)|price changes?|increase (?:the |our )?(?:price|fees)/i, negotiable: "rarely", ask: "How much notice do I get before a price change, and can I cancel without a fee when it happens?" },
    { id: "change-terms", label: "Changing these terms", find: /(?:may|can|reserve the right to) (?:change|modify|update|amend|revise)|sole discretion/i, watch: /without (?:prior )?notice|at any time|continued use/i, watchNote: "the terms can change, and using the service counts as agreeing", negotiable: "rarely", ask: "How will I be told about changes to these terms?" },
    { id: "data", label: "Your data and privacy", find: /personal (?:data|information)|privacy|your data|collect/i, watch: /\bsell\b|third[- ]part|advertis|partners/i, watchNote: "your data may be shared with or sold to others", negotiable: "rarely", ask: "Which settings let me opt out of data sharing and ads?" },
    { id: "content-license", label: "Rights to what you upload", find: /license|content you (?:post|upload|submit|provide)|user content/i, watch: /perpetual|irrevocable|royalty-free|worldwide|sublicens/i, watchNote: "they get broad, lasting rights to your content", negotiable: "rarely", ask: "Does the license end when I delete my content or my account?" },
    { id: "arbitration", label: "Arbitration instead of court", find: /arbitrat/i, watch: /./, watchNote: "disputes go to private arbitration, not a court", negotiable: "sometimes", ask: "Is there an arbitration opt-out, and by what date and address must I send it?" },
    { id: "class-action", label: "Class action waiver", find: /class action|class-wide|representative action/i, watch: /./, watchNote: "you cannot join a group lawsuit", negotiable: "rarely", ask: "Does opting out of arbitration also keep my right to join a class action?" },
    { id: "account-end", label: "They can close your account", find: /suspend|terminate (?:your )?(?:account|access)|close your account/i, watch: /any reason|sole discretion|without (?:prior )?notice/i, watchNote: "they can close your account without a reason", negotiable: "rarely", ask: "If they close my account, can I download my data first and get a refund for unused time?" },
    { id: "liability", label: "Limits on what they owe you", find: /limitation of liability|liab|"?as is"?|warrant/i, negotiable: "rarely", ask: "What is the most they would pay if the service fails or loses my data?" },
    { id: "law", label: "Which law and where disputes go", find: /governing law|jurisdiction|courts? (?:of|in|located)|venue/i, negotiable: "rarely", ask: "Would I have to travel to another state or country to resolve a dispute?" },
  ],
  general: [
    { id: "payment", label: "What you pay and when", find: /pay|fee|price|\$/i, negotiable: "sometimes", ask: "What is the full cost, and are there any fees not listed here?" },
    { id: "term", label: "How long it lasts", find: /\bterm\b|duration|expire|until/i, negotiable: "sometimes", ask: "When does this end?" },
    { id: "renewal", label: "Renewal", find: /renew/i, watch: /automatic\w* renew|renews? automatically/i, watchNote: "it renews by itself", negotiable: "sometimes", ask: "How do I stop it renewing?" },
    { id: "ending", label: "Ending it early", find: /terminat|cancel/i, negotiable: "sometimes", ask: "What does it cost to get out early?" },
    { id: "penalties", label: "Fees and penalties", find: /penalt|late (?:fee|charge)|liquidated/i, negotiable: "sometimes", ask: "Can any penalties be lowered or removed?" },
    { id: "liability", label: "Liability and waivers", find: /liab|indemnif|hold harmless|waive/i, watch: /indemnif|hold harmless/i, watchNote: "you may have to cover their legal costs", negotiable: "sometimes", ask: "Can the indemnity be made mutual, or limited to my own fault?" },
    { id: "disputes", label: "Disputes", find: /arbitrat|dispute|governing law|jurisdiction/i, negotiable: "rarely", ask: "Where and how are disputes settled?" },
    { id: "changes", label: "Changes to the agreement", find: /amend|modif|change these/i, watch: /sole discretion|without (?:prior )?notice/i, watchNote: "one side can change it alone", negotiable: "sometimes", ask: "Can changes require both sides to agree in writing?" },
  ],
};
const TYPES = Object.keys(CHECKLISTS);

// Guess the contract type from words it uses.
const SIGNALS = {
  lease: /\b(?:landlord|tenant|lessee|lessor|premises|security deposit|rent)\b/gi,
  "job-offer": /\b(?:salary|employment|employee|offer letter|start date|at-will|vesting|benefits|position)\b/gi,
  terms: /\b(?:terms of (?:service|use)|user agreement|your account|the service|subscription|privacy policy|we may)\b/gi,
};
const scores = Object.fromEntries(Object.entries(SIGNALS).map(([t, re]) => [t, (text.match(re) ?? []).length]));
let type = forcedType;
if (type && !TYPES.includes(type)) fail(`unknown --type ${type}. Use one of: ${TYPES.join(", ")}.`);
if (!type) {
  const [best, bestScore] = Object.entries(scores).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  type = bestScore >= 3 ? best : "general";
}

const short = (s) => (s.length > 300 ? s.slice(0, 297) + "..." : s);
const uniq = (arr) => [...new Set(arr)];

const found = [];
const missing = [];
const watch = [];
for (const item of CHECKLISTS[type]) {
  const hits = sentences.filter((s) => s.text.split(/\s+/).length >= 3 && item.find.test(s.text));
  if (!hits.length) {
    missing.push({ id: item.id, clause: item.label, negotiable: item.negotiable, ask: item.ask });
    continue;
  }
  const amounts = uniq(hits.flatMap((h) => [...(h.text.match(MONEY) ?? []), ...(h.text.match(PERCENT) ?? []), ...(h.text.match(PERIOD) ?? [])].map((m) => m.trim())));
  const entry = {
    id: item.id,
    clause: item.label,
    lines: uniq(hits.map((h) => h.line)),
    amounts,
    negotiable: item.negotiable,
    ask: item.ask,
    quote: short(hits[0].text),
  };
  found.push(entry);
  if (item.watch) {
    const w = hits.find((h) => item.watch.test(h.text));
    if (w) watch.push({ id: item.id, clause: item.label, why: item.watchNote, line: w.line, quote: short(w.text) });
  }
}

const negotiateFirst = found.filter((f) => f.negotiable === "often").map((f) => f.clause);

const result = {
  source: inPath,
  type,
  type_scores: scores,
  checked: CHECKLISTS[type].length,
  found_count: found.length,
  missing_count: missing.length,
  watch_count: watch.length,
  negotiate_first: negotiateFirst,
  watch,
  found,
  missing,
};

// Markdown checklist the reader can scan.
const typeName = { lease: "lease", "job-offer": "job offer", terms: "terms of service", general: "contract" }[type];
const md = [];
md.push(`# Clause checklist: ${typeName}`, "");
md.push(`Source: \`${inPath}\`. Checked ${CHECKLISTS[type].length} clauses: ${found.length} found, ${missing.length} not mentioned, ${watch.length} worth a closer look.`, "");
md.push("## Worth a closer look", "");
if (watch.length) for (const w of watch) md.push(`- **${w.clause}** (line ${w.line}): ${w.why}. "${w.quote}"`);
else md.push("- Nothing matched the usual warning wording. Still read the whole contract.");
md.push("", "## Clauses found", "", "| Clause | Lines | Amounts and periods | Negotiable? | Question to ask |", "| ------ | ----- | ------------------- | ----------- | --------------- |");
for (const f of found) md.push(`| ${f.clause} | ${f.lines.join(", ")} | ${f.amounts.join(", ") || "none"} | ${f.negotiable} | ${f.ask} |`);
md.push("", "## Not mentioned (ask about these)", "");
if (missing.length) for (const m of missing) md.push(`- **${m.clause}**: ${m.ask}`);
else md.push("- Every usual clause is covered.");
md.push("", "_Wording check only, not legal advice. Read the whole document; the script finds wording, not meaning._", "");

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "contract-check.json"), JSON.stringify(result, null, 2) + "\n");
writeFileSync(join(outDir, "contract-check.md"), md.join("\n"));

console.log(`contract-check: ${typeName}, ${CHECKLISTS[type].length} clauses checked.`);
console.log(`  found ${found.length}, not mentioned ${missing.length}, worth a closer look ${watch.length}`);
if (negotiateFirst.length) console.log(`  often negotiable: ${negotiateFirst.join(", ")}`);
console.log(`  wrote ${join(outDir, "contract-check.json")} and ${join(outDir, "contract-check.md")}`);
