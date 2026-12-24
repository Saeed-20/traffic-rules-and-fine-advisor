const $ = id => document.getElementById(id);
const PAGES = ["home", "advisor", "rules", "how", "about"];
const CHECKS = ["no_helmet","motorcycle","no_seat_belt","red_light","wrong_way","phone",
  "illegal_parking","owner","previous_many","emergency","on_duty"];
const scrollMemory = {};
let currentPage = "home";

/* ---------- multi-page routing (hash pages, Back returns to same place) ---------- */
function showPage(page) {
  if (!PAGES.includes(page)) page = "home";
  scrollMemory[currentPage] = window.scrollY;
  currentPage = page;
  PAGES.forEach(p => $("page-" + p).hidden = p !== page);
  document.querySelectorAll("[data-nav]").forEach(a =>
    a.classList.toggle("active", a.dataset.nav === page));
  window.scrollTo(0, scrollMemory[page] || 0);
}
window.addEventListener("hashchange", () =>
  showPage(location.hash.replace("#", "") || "home"));
showPage(location.hash.replace("#", "") || "home");

/* ---------- live hints so a new user always knows what will happen ---------- */
function updateHints() {
  const speed = +$("speed").value || 0, limit = +$("limit").value || 0;
  const over = speed - limit;
  $("speedHint").innerHTML = over <= 0
    ? "Within the limit — no overspeeding violation from speed alone."
    : over >= 30
      ? `<b>${over} km/h over the limit</b> — this counts as severe overspeeding (major fine category).`
      : `<b>${over} km/h over the limit</b> — this counts as overspeeding (moderate fine category).`;
  const conf = +$("confidence").value;
  $("confVal").textContent = conf.toFixed(2);
  $("confHint").innerHTML = conf >= 0.70
    ? "At or above the 0.70 threshold — detections will be accepted as facts and the rules will apply."
    : "<b>Below the 0.70 threshold</b> — detections will be rejected as too uncertain, so no violation can come from them.";
}
["speed", "limit", "confidence"].forEach(id =>
  $(id).addEventListener("input", updateHints));
updateHints();

/* ---------- advisor ---------- */
function payload() {
  const checks = {};
  CHECKS.forEach(k => checks[k] = $(k).checked);
  return {
    driver: $("driver").value, vehicle: $("vehicle").value,
    speed: +$("speed").value, limit: +$("limit").value,
    licence: $("licence").value, confidence: +$("confidence").value, checks
  };
}
const pretty = s => s.replaceAll("_", " ");
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let lastOutputText = "";
function badges(items, cls, empty) {
  return items.length
    ? items.map(x => `<span class="badge ${cls}">${pretty(x)}</span>`).join("")
    : `<span class="badge ok">${empty}</span>`;
}

async function run(scrollToOutput = false) {
  const input = payload();
  $("result").innerHTML = '<p class="muted">Applying the 25 rules…</p>';
  let r;
  try {
    const res = await fetch("/api/advise", {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify(input)
    });
    r = await res.json();
  } catch {
    $("result").innerHTML = '<p class="badge bad">Backend not reachable — start the server and try again.</p>';
    return;
  }
  if (r.error) { $("result").innerHTML = `<p class="badge bad">${esc(r.error)}</p>`; return; }

  const fineStatus = r.fine_waived ? "Fine waived (exception)"
    : r.fine_applicable ? "Fine applies" : "No fine";
  const verdict = r.fine_waived
    ? `<div class="verdict waived"><h3>Violation recorded — fine waived</h3>
       <p>The emergency-vehicle exception applies, so no fine is charged in this case.</p></div>`
    : r.violations.length
      ? `<div class="verdict bad"><h3>${r.violations.length} violation${r.violations.length > 1 ? "s" : ""} found — fine applies</h3>
         <p>Excess speed: ${r.excess_speed} km/h. Full output is below.</p></div>`
      : `<div class="verdict ok"><h3>No violation — all clear</h3>
         <p>Nothing in this case breaks a rule, so no fine applies.</p></div>`;

  const dl = r.dl.map(d =>
    `<span class="badge ${d.accepted ? "info" : "warn"}">${pretty(d.label)} · p=${d.confidence.toFixed(2)} · ${d.accepted ? "accepted" : "rejected (below 0.70)"}</span>`).join("");
  const traceSteps = r.trace.map((t, i) =>
    `<li><code>${esc(t.fact)}</code><small>${esc(t.source)}</small></li>`).join("");
  const facts = r.facts.map(f => `<code class="fact-chip">${esc(f)}</code>`).join("");

  lastOutputText = [
    "TRAFFIC RULES AND FINE ADVISOR - OUTPUT",
    "========================================",
    `Driver / vehicle : ${r.driver} / ${r.vehicle}`,
    `Speed            : ${input.speed} km/h (limit ${input.limit} km/h, excess ${r.excess_speed} km/h)`,
    `Licence          : ${input.licence}`,
    `Detection conf.  : p=${Number(input.confidence).toFixed(2)} (threshold tau = ${r.tau})`,
    "",
    "[Detection evidence]",
    ...(r.dl.length ? r.dl.map(d => `  ${d.accepted ? "ACCEPT" : "REJECT"}  ${d.label}  p=${d.confidence.toFixed(2)}${d.accepted ? "" : "  (< tau, uncertain - no fact asserted)"}`) : ["  No detection in this case."]),
    "",
    "[Result]",
    `  Violations      : ${r.violations.length ? r.violations.join(", ") : "none"}`,
    `  Fine status     : ${fineStatus}`,
    `  Fine categories : ${r.fine_categories.length ? r.fine_categories.join(", ") : "none"}`,
    `  Repeat offender : ${r.repeat_offender ? "YES" : "no"}`,
    `  Licence review  : ${r.licence_review ? "YES" : "no"}`,
    "",
    "[Advice]",
    ...(r.advice.length ? r.advice.map(a => `  - ${a}`) : ["  - No advice needed - keep driving safely."]),
    "",
    `[Reasoning trace - ${r.trace.length} steps]`,
    ...r.trace.map((t, i) => `  ${i + 1}. ${t.fact}\n       <- ${t.source}`),
    "",
    `Note: ${r.note}`
  ].join("\n");

  $("result").innerHTML = `
    ${verdict}
    <h3 class="out-title">Case summary</h3>
    <div class="output-summary">
      <div><small>Driver / vehicle</small><strong>${esc(r.driver)} / ${esc(r.vehicle)}</strong></div>
      <div><small>Speed</small><strong>${input.speed} / ${input.limit} km/h${r.excess_speed ? ` (+${r.excess_speed})` : ""}</strong></div>
      <div><small>Licence</small><strong>${esc(pretty(input.licence))}</strong></div>
      <div><small>Confidence</small><strong>p=${Number(input.confidence).toFixed(2)} (τ = ${r.tau})</strong></div>
      <div><small>Fine status</small><strong>${fineStatus}</strong></div>
      <div><small>Violations</small><strong>${r.violations.length}</strong></div>
      <div><small>Repeat offender</small><strong>${r.repeat_offender ? "Yes" : "No"}</strong></div>
      <div><small>Licence review</small><strong>${r.licence_review ? "Yes" : "No"}</strong></div>
    </div>
    <h3 class="out-title">1 · Violations</h3>${badges(r.violations, "bad", "No violation derived")}
    <h3 class="out-title">2 · Fine category</h3>${badges(r.fine_categories, "warn", "None")}
    ${r.repeat_offender ? '<span class="badge bad">Repeat offender</span>' : ""}
    ${r.licence_review ? '<span class="badge bad">Licence review</span>' : ""}
    <h3 class="out-title">3 · Detection evidence (threshold τ = ${r.tau})</h3>
    ${dl || '<span class="badge ok">No detection in this case</span>'}
    <h3 class="out-title">4 · Advice for the driver</h3>
    <ul class="advice">${r.advice.map(a => `<li>${esc(a)}</li>`).join("") || "<li>No advice needed — keep driving safely.</li>"}</ul>
    <h3 class="out-title">5 · Reasoning trace — why (${r.trace.length} steps)</h3>
    <ol class="trace-steps">${traceSteps}</ol>
    <h3 class="out-title">6 · All facts derived (${r.facts.length})</h3>
    <div class="facts">${facts}</div>
    <h3 class="out-title">7 · Program output</h3>
    <pre class="console-output">${esc(lastOutputText)}</pre>
    <button type="button" class="btn ghost copy-output" id="copyOutput">Copy output</button>
    <p class="muted" style="margin-top:14px">${esc(r.note)}</p>`;
  $("copyOutput").addEventListener("click", async e => {
    try { await navigator.clipboard.writeText(lastOutputText); e.target.textContent = "Copied"; }
    catch { e.target.textContent = "Select the output above to copy"; }
    setTimeout(() => e.target.textContent = "Copy output", 1800);
  });
  if (scrollToOutput) $("result").scrollIntoView({behavior: "smooth", block: "start"});
}
$("caseForm").addEventListener("submit", e => { e.preventDefault(); run(true); });

const SAMPLES = {
  speed:     {driver:"driver1", vehicle:"car1", speed:95, limit:60, licence:"valid", confidence:0.94, checks:{previous_many:true}},
  helmet:    {driver:"rider1", vehicle:"bike1", speed:40, limit:60, licence:"valid", confidence:0.91, checks:{no_helmet:true, motorcycle:true}},
  emergency: {driver:"medic1", vehicle:"ambulance1", speed:85, limit:60, licence:"valid", confidence:0.93, checks:{emergency:true, on_duty:true}},
  uncertain: {driver:"owner3", vehicle:"car3", speed:50, limit:60, licence:"valid", confidence:0.64, checks:{illegal_parking:true, owner:true}}
};
document.querySelectorAll("[data-sample]").forEach(btn =>
  btn.addEventListener("click", () => {
    const s = SAMPLES[btn.dataset.sample];
    $("driver").value = s.driver; $("vehicle").value = s.vehicle;
    $("speed").value = s.speed; $("limit").value = s.limit;
    $("licence").value = s.licence; $("confidence").value = s.confidence;
    CHECKS.forEach(k => $(k).checked = !!s.checks[k]);
    updateHints();
    run(true);
  }));

/* ---------- rules page: plain words + formal logic, filterable ---------- */
const RULE_TEXT = {
  R1:["violation","If the vehicle is above the speed limit, the driver commits overspeeding."],
  R2:["violation","If the vehicle is far above the limit (30+ km/h over), it is severe overspeeding."],
  R3:["violation","Riding a motorcycle without a helmet is a violation."],
  R4:["violation","Driving without a seat belt is a violation."],
  R5:["violation","Crossing a red light is a violation."],
  R6:["violation","Driving the wrong way is a violation."],
  R7:["violation","Using a phone while driving is a violation."],
  R8:["violation","Driving with no licence is a violation."],
  R9:["violation","Driving with an expired licence is a violation."],
  R10:["violation","Illegal parking is charged to the vehicle owner."],
  R11:["fine","Any violation makes a fine applicable."],
  R12:["fine","Overspeeding falls in the moderate fine category."],
  R13:["fine","Severe overspeeding falls in the major fine category."],
  R14:["fine","Crossing a red light falls in the major fine category."],
  R15:["fine","No helmet falls in the minor fine category."],
  R16:["fine","A fine plus many previous violations makes a repeat offender."],
  R17:["fine","A repeat offender gets an enhanced fine category."],
  R18:["fine","A repeat offender with severe overspeeding faces licence review."],
  R19:["fine","Driving with no licence leads to licence review."],
  R20:["exception","An emergency vehicle on duty has its fine waived."],
  R21:["exception","When a fine and a waiver conflict, the exception wins — and it is recorded."],
  R22:["advice","No helmet → advice: wear a helmet on every ride."],
  R23:["advice","Overspeeding → advice: reduce speed and stay within the limit."],
  R24:["advice","Phone use → advice: do not use a phone while driving."],
  R25:["advice","Fine applicable → advice: pay the fine and follow the traffic rules."]
};
const CAT_LABEL = {violation:"Violation", fine:"Fine", exception:"Exception", advice:"Advice"};
let allRules = [];
function renderRules(filter) {
  const list = allRules.filter(r => filter === "all" || RULE_TEXT[r.id][0] === filter);
  $("rules").innerHTML = list.map(r => `
    <article class="rule">
      <div class="rule-top"><span class="rule-id">${r.id}</span>
      <span class="rule-cat">${CAT_LABEL[RULE_TEXT[r.id][0]]}</span></div>
      <p>${RULE_TEXT[r.id][1]}</p>
      <code>${r.body.join(" ∧ ")} → ${r.head}</code>
    </article>`).join("");
}
document.querySelectorAll("[data-filter]").forEach(btn =>
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-filter]").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    renderRules(btn.dataset.filter);
  }));
run(); /* pre-filled example verdict so a new user sees the result format instantly */
fetch("/api/rules").then(r => r.json()).then(({rules}) => {
  allRules = rules;
  renderRules("all");
}).catch(() => {
  $("rules").innerHTML = '<p class="muted">Rules could not be loaded — is the backend running?</p>';
});
