// The job details block. "Yoink JD" copies this; the prompt template wraps it.
const JOB_BLOCK = `Role: {{title}}
Company: {{company}}
Location: {{location}}
Location Type: {{location_type}}
Employment Type: {{employment_type}}
Department: {{department}}
Compensation: {{compensation}}
Job ID: {{job_id}}
Link: {{url}}

--- JOB DESCRIPTION ---
{{description}}`;

const DEFAULT_TEMPLATE = `Tailor my resume for the job below. Keep everything truthful to my experience, mirror the posting's key skills and language where they genuinely apply, and keep it to one page.

${JOB_BLOCK}`;

const FIELDS = ["location", "locationType", "employmentType", "department", "compensation", "jobId"];
const $ = (id) => document.getElementById(id);
let job = { title: "", company: "", url: "", description: "" };

// Every placeholder gets a value; anything missing says "Not listed",
// so a missing field is distinguishable from an extraction failure.
function values() {
  const v = (x) => (x || "").trim() || "Not listed";
  const f = (k) => $("f-" + k).value;
  return {
    title: v(job.title), company: v(job.company), url: v(job.url),
    location: v(f("location")), location_type: v(f("locationType")), employment_type: v(f("employmentType")),
    department: v(f("department")), compensation: v(f("compensation")), job_id: v(f("jobId")),
    description: $("jd").value.trim() || "Not listed",
  };
}
const fill = (template) => { const data = values(); return template.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in data ? data[k] : m)); };

async function copy(text, label) {
  await navigator.clipboard.writeText(text);
  $("status").className = "";
  $("status").textContent = `✓ ${label} yoinked. Paste it into Claude.`;
  setTimeout(() => window.close(), 900);
}

async function init() {
  const { template } = await chrome.storage.sync.get("template");
  $("template").value = template || DEFAULT_TEMPLATE;
  if (template && !template.includes("{{location_type}}")) {
    $("status").className = "info";
    $("status").textContent = "Your saved prompt predates the new fields. Use “Reset to default” under Edit prompt template to add them.";
  }
  $("template").addEventListener("input", () => {
    const t = $("template").value;
    if (t === DEFAULT_TEMPLATE) chrome.storage.sync.remove("template"); else chrome.storage.sync.set({ template: t });
  });
  $("reset").addEventListener("click", () => {
    $("template").value = DEFAULT_TEMPLATE;
    chrome.storage.sync.remove("template");
    $("status").className = "info";
    $("status").textContent = "Prompt reset to default.";
  });

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractJobDescription });
    job = result;
  } catch (e) {
    job.url = tab.url || "";
    $("meta").textContent = "Can't read this page (browser pages and the Web Store are blocked).";
  }

  $("title").textContent = job.title || "Job description";
  $("meta").textContent = [job.company, job.location].filter(Boolean).join(" · ");
  if (job.source) $("source").textContent = `Read from ${job.source}`;
  for (const k of FIELDS) {
    const input = $("f-" + k);
    input.value = job[k] || "";
    input.title = input.value; // long values (e.g. a pay sentence) show in full on hover
    input.addEventListener("input", () => { input.title = input.value; });
  }
  $("jd").value = job.description || "";
}

$("copy").addEventListener("click", () => copy(fill(JOB_BLOCK), "Job description"));
$("copyPrompt").addEventListener("click", () => copy(fill($("template").value), "Prompt"));

init();
