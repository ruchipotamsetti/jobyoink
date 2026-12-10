// This function is injected into the job page. It must be fully self-contained.
// Strategy, in order:
//   1. Text the user has selected (they know best)
//   2. schema.org JobPosting JSON-LD (used by most ATSs: Greenhouse, Lever, Workday, Ashby, Indeed...)
//   3. Known selectors for popular job sites
//   4. Heuristic: the largest text block that looks like a job description
function extractJobDescription() {
  const clean = (s) => (s || "").replace(/[ \t ]+/g, " ").replace(/\n[ \t]+/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

  // Convert DOM to readable plain text, keeping paragraphs and bullet points.
  function nodeToText(root) {
    const BLOCK = /^(P|DIV|SECTION|ARTICLE|H[1-6]|UL|OL|TABLE|TR|BR|HR|HEADER|FOOTER)$/;
    let out = "";
    (function walk(n) {
      if (n.nodeType === 3) { out += n.nodeValue.replace(/\s+/g, " "); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (/^(SCRIPT|STYLE|NOSCRIPT|SVG|BUTTON|IFRAME)$/.test(tag)) return;
      if (n.getAttribute && n.getAttribute("aria-hidden") === "true") return;
      if (tag === "LI") out += "\n• ";
      else if (BLOCK.test(tag)) out += "\n";
      for (const c of n.childNodes) walk(c);
      if (BLOCK.test(tag) || tag === "LI") out += "\n";
    })(root);
    return clean(out).replace(/\n\s*\n(?=• )/g, "\n");
  }
  const htmlToText = (html) => {
    const doc = new DOMParser().parseFromString(html, "text/html");
    return nodeToText(doc.body);
  };
  const textOf = (sel) => { const el = document.querySelector(sel); return el ? clean(el.innerText) : ""; };

  const result = { title: "", company: "", location: "", url: location.href, description: "", source: "" };

  // 2. JSON-LD JobPosting
  function findJobPosting(obj) {
    if (!obj || typeof obj !== "object") return null;
    if (Array.isArray(obj)) { for (const o of obj) { const r = findJobPosting(o); if (r) return r; } return null; }
    const t = obj["@type"];
    if (t === "JobPosting" || (Array.isArray(t) && t.includes("JobPosting"))) return obj;
    if (obj["@graph"]) return findJobPosting(obj["@graph"]);
    return null;
  }
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const jp = findJobPosting(JSON.parse(s.textContent));
      if (jp && jp.description) {
        result.title = clean(jp.title);
        const org = jp.hiringOrganization;
        result.company = clean(typeof org === "string" ? org : org && org.name);
        const loc = [].concat(jp.jobLocation || [])[0];
        const a = loc && loc.address;
        if (a) result.location = clean([a.addressLocality, a.addressRegion, a.addressCountry && (a.addressCountry.name || a.addressCountry)].filter(Boolean).join(", "));
        if (!result.location && jp.jobLocationType === "TELECOMMUTE") result.location = "Remote";
        // Descriptions are often HTML, sometimes HTML-escaped HTML.
        let d = jp.description;
        if (/&lt;\w/.test(d)) d = new DOMParser().parseFromString(d, "text/html").documentElement.textContent;
        result.description = htmlToText(d);
        result.source = "structured data";
        break;
      }
    } catch (e) { /* ignore malformed JSON-LD */ }
  }

  // 1. Selection overrides the description (but keep metadata from JSON-LD).
  const sel = clean(String(window.getSelection()));
  if (sel.length > 150) { result.description = sel; result.source = "your selection"; }

  // 3. Site-specific selectors
  if (!result.description) {
    const SITES = [
      { host: /linkedin\.com/, desc: ".jobs-description__content, .jobs-box__html-content, .show-more-less-html__markup, #job-details",
        title: ".job-details-jobs-unified-top-card__job-title, .top-card-layout__title, h1",
        company: ".job-details-jobs-unified-top-card__company-name, .topcard__org-name-link" },
      { host: /indeed\./, desc: "#jobDescriptionText", title: "[data-testid='jobsearch-JobInfoHeader-title'], h1", company: "[data-testid='inlineHeader-companyName']" },
      { host: /greenhouse\.io/, desc: "#content, .job__description", title: ".app-title, h1", company: ".company-name" },
      { host: /lever\.co/, desc: ".posting-page .section-wrapper, .content", title: ".posting-headline h2", company: "" },
      { host: /myworkdayjobs\.com/, desc: "[data-automation-id='jobPostingDescription']", title: "[data-automation-id='jobPostingHeader']", company: "" },
      { host: /ashbyhq\.com/, desc: "[class*='descriptionText'], ._descriptionText", title: "h1", company: "" },
      { host: /glassdoor\./, desc: "[class*='JobDetails_jobDescription'], #JobDescriptionContainer", title: "[data-test='job-title'], h1", company: "[data-test='employer-name']" },
      { host: /wellfound\.com|angel\.co/, desc: "[class*='description']", title: "h1", company: "" },
    ];
    const site = SITES.find((s) => s.host.test(location.hostname));
    if (site) {
      const el = document.querySelector(site.desc);
      if (el) {
        result.description = nodeToText(el);
        result.title = result.title || textOf(site.title);
        result.company = result.company || (site.company ? textOf(site.company) : "");
        result.source = location.hostname.replace(/^www\./, "");
      }
    }
  }

  // 4. Heuristic fallback: score blocks by length + job-ish keywords.
  if (!result.description) {
    const KEYWORDS = /responsibilit|requirement|qualification|what you('|’)ll do|about the role|experience|you will|benefits|nice to have|about you/gi;
    let best = null, bestScore = 0;
    for (const el of document.querySelectorAll("main, article, section, div")) {
      const txt = el.innerText || "";
      if (txt.length < 400 || txt.length > 30000) continue;
      const hits = (txt.match(KEYWORDS) || []).length;
      if (hits < 2) continue;
      // Prefer tight containers: penalise lots of links (nav/sidebars) and huge wrappers.
      const linkText = [...el.querySelectorAll("a")].reduce((n, a) => n + (a.innerText || "").length, 0);
      const score = hits * 300 + Math.min(txt.length, 8000) - linkText * 2 - Math.max(0, txt.length - 12000);
      if (score > bestScore) { bestScore = score; best = el; }
    }
    if (best) { result.description = nodeToText(best); result.source = "best guess"; }
  }

  if (!result.title) result.title = textOf("h1") || clean(document.title);
  if (!result.company) {
    const og = document.querySelector('meta[property="og:site_name"]');
    result.company = og ? clean(og.content) : "";
  }
  return result;
}
