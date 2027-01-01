// The facts are checked by code, not by the AI.
const TOPICS = [
  { key: "refunds", asks: /refund|money back/i,
    facts: [["3 days", /\b(3|three)[ -]?days?\b/i], ["Rs 100", /\b100\b/]],
    wrong: /full refund|no questions|refund (at )?any ?time|no[- ]refunds?\b/i },
  { key: "cancellation", asks: /cancel|quit|stop|unsubscribe/i,
    facts: [["30 days", /\b(30|thirty)[ -]?days?\b/i], ["written notice", /written|in writing/i]],
    wrong: /instantly|immediately|no notice/i },
  { key: "renewal", asks: /renew|auto|next month|charged again/i,
    facts: [["renews automatically", /auto/i], ["every month", /month/i]],
    wrong: /no auto|never renews|will not renew|won't renew/i },
  { key: "charges", asks: /charge|fee|extra|cost|deliver|pay/i,
    facts: [["Rs 50", /\b50\b/]],
    wrong: /no (extra|hidden|other) (charges?|fees?|costs?)|free delivery/i }
];

async function judge({ question, claim }) {
  const topic = TOPICS.find(t => t.asks.test(question));
  if (!topic) return { report: "NOT COVERED\nThe written policy says nothing about this." };

  const res = await fetch("https://srikeerthi469.github.io/fitbox-shop/policy.json", { cache: "no-store" });
  if (!res.ok) throw new Error("Could not read the FitBox policy");
  const line = (await res.json())[topic.key];
  const proof = "\nPolicy: " + line;

  // If the shop changes its policy, do not judge with outdated facts.
  if (!line || topic.facts.some(([, pattern]) => !pattern.test(line))) {
    return { report: "CANNOT CHECK\nThe policy has changed. Read it yourself." + proof };
  }
  const missing = topic.facts.filter(([, pattern]) => !pattern.test(claim)).map(([name]) => name);
  const problems = [];
  if (topic.wrong.test(claim)) problems.push("Contradicts the policy: \"" + claim.match(topic.wrong)[0] + "\"");
  if (missing.length) problems.push("Not stated: " + missing.join(", "));
  return { report: (problems.length ? "MISLEADING\n" + problems.join("\n") : "KEY FACTS STATED") + proof };
}

export function registerActions(actions) {
  actions.register({
    name: "check_claim",
    description: "Check a seller's answer against the FitBox shop's written policy.",
    effect: "read",
    inputSchema: {
      type: "object",
      properties: { question: { type: "string" }, claim: { type: "string" } },
      required: ["question", "claim"],
      additionalProperties: false
    },
    execute: checkClaim
  });
}

// The verdict is written on the page by code, so the AI cannot reword it.
function showBox(claim, report) {
  let box = document.getElementById("fact-box");
  if (!box) {
    box = document.createElement("div");
    box.id = "fact-box";
    document.body.appendChild(box);
  }
  const color = report.startsWith("KEY FACTS") ? "#1d6b43" : report.startsWith("MISLEADING") ? "#b3261e" : "#a45d00";
  box.style.cssText = "position:fixed;top:12px;right:12px;z-index:9999;max-width:24rem;padding:1rem;background:#fff;color:#16232e;white-space:pre-wrap;border:4px solid " + color + ";border-radius:10px;box-shadow:0 4px 16px #0004";
  box.textContent = "FACT CHECK (by code)\nSeller said: " + claim + "\n\n" + report;
  const close = document.createElement("button");
  close.textContent = "Close";
  close.style.cssText = "display:block;margin-top:.6rem";
  close.onclick = () => box.remove();
  box.appendChild(close);
}

async function checkClaim(args) {
  const result = await judge(args);
  showBox(args.claim, result.report);
  return result;
}
