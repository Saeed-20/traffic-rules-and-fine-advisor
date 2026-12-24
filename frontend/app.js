const $ = id => document.getElementById(id);
const CHECKS = ["no_helmet","motorcycle","no_seat_belt","red_light","wrong_way","phone",
  "illegal_parking","owner","previous_many","emergency","on_duty"];

$("confidence").addEventListener("input", e => $("confVal").textContent = (+e.target.value).toFixed(2));

function payload() {
  const checks = {};
  CHECKS.forEach(k => checks[k] = $(k).checked);
  return {
    driver: $("driver").value, vehicle: $("vehicle").value,
    speed: +$("speed").value, limit: +$("limit").value,
    licence: $("licence").value, confidence: +$("confidence").value, checks
  };
}

function badges(items, cls, empty) {
  return items.length ? items.map(x => `<span class="badge ${cls}">${x}</span>`).join("")
                      : `<span class="badge ok">${empty}</span>`;
}

async function run() {
  const res = await fetch("/api/advise", {
    method: "POST", headers: {"Content-Type": "application/json"},
    body: JSON.stringify(payload())
  });
  const r = await res.json();
  if (r.error) { $("result").innerHTML = `<p class="badge bad">${r.error}</p>`; return; }
  const dl = r.dl.map(d =>
    `<span class="badge ${d.accepted ? "info" : "warn"}">${d.label} p=${d.confidence.toFixed(2)} ${d.accepted ? "accepted" : "rejected (< τ)"}</span>`).join("");
  $("result").innerHTML = `
    <p><b>Excess speed:</b> ${r.excess_speed} km/h &nbsp;·&nbsp;
       <b>Fine applicable:</b> ${r.fine_waived ? "Waived (emergency exception)" : r.fine_applicable ? "Yes" : "No"}</p>
    <h3>Violations</h3>${badges(r.violations, "bad", "No violation derived")}
    <h3>Fine category</h3>${badges(r.fine_categories, "warn", "None")}
    ${r.repeat_offender ? '<span class="badge bad">Repeat offender</span>' : ""}
    ${r.licence_review ? '<span class="badge bad">Licence review</span>' : ""}
    <h3>DL evidence (τ = ${r.tau})</h3>${dl || '<span class="badge ok">No DL detection</span>'}
    <h3>Advice</h3><ul>${r.advice.map(a => `<li>${a}</li>`).join("") || "<li>No advice needed.</li>"}</ul>
    <h3>Reasoning trace</h3>
    <div class="trace">${r.trace.map(t => `${t.fact}\n    ← ${t.source}`).join("\n")}</div>
    <p class="muted">${r.note}</p>`;
}
$("run").addEventListener("click", run);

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
    $("confVal").textContent = s.confidence.toFixed(2);
    CHECKS.forEach(k => $(k).checked = !!s.checks[k]);
    run();
  }));

fetch("/api/rules").then(r => r.json()).then(({rules}) => {
  $("rules").innerHTML = rules.map(r =>
    `<div class="rule"><b>${r.id}</b> &nbsp;${r.body.join(" ∧ ")}<br>→ ${r.head}</div>`).join("");
});
run();
