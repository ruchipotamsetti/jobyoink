const DEFAULT_TEMPLATE = `Tailor my resume for the job below. Keep everything truthful to my experience, mirror the posting's key skills and language where they genuinely apply, and keep it to one page.

Role: {{title}}
Company: {{company}}
Location: {{location}}
Link: {{url}}

--- JOB DESCRIPTION ---
{{description}}`;

const $ = (id) => document.getElementById(id);
let job = { title: "", company: "", location: "", url: "", description: "" };

function fill(template, data) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, k) => (data[k] ?? "").toString() || "(not found)");
}

async function copy(text, label) {
  await navigator.clipboard.writeText(text);
  $("status").textContent = `✓ ${label} yoinked — paste it into Claude.`;
  setTimeout(() => window.close(), 900);
}

async function init() {
  const { template } = await chrome.storage.sync.get("template");
  $("template").value = template || DEFAULT_TEMPLATE;
  $("template").addEventListener("input", () => chrome.storage.sync.set({ template: $("template").value }));

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractJobDescription,
    });
    job = result;
  } catch (e) {
    job.url = tab.url || "";
    $("meta").textContent = "Can't read this page (browser pages and the Web Store are blocked).";
  }

  $("title").textContent = job.title || "Job description";
  if (job.source) {
    $("meta").textContent = [job.company, job.location].filter(Boolean).join(" · ") + `  (from ${job.source})`;
  }
  $("jd").value = job.description || "";
}

$("copy").addEventListener("click", () => copy($("jd").value, "Job description"));
$("copyPrompt").addEventListener("click", () =>
  copy(fill($("template").value, { ...job, description: $("jd").value }), "Prompt")
);

init();
