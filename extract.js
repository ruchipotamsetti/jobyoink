// This function is injected into the job page. It must be fully self-contained.
//
// Description, in order:
//   1. Text the user has selected (they know best)
//   2. schema.org JobPosting JSON-LD (Ashby, Lever, Workday, many company sites)
//   3. Known selectors for popular job sites
//   4. Heuristic: the largest text block that looks like a job description
//
// Info fields (location, location type, employment type, department, pay, job ID), in order:
//   1. Site-specific spots (Lever header, Greenhouse pay block, ...)
//   2. Labelled values shown on the page ("Location Type" -> "Hybrid")
//   3. JSON-LD (lower priority: e.g. Ashby marks hybrid jobs as TELECOMMUTE there)
//   4. Keywords in the header near the job title, then pay ranges in the description
function extractJobDescription() {
  const clean = (s) => (s || "").replace(/[ \t ]+/g, " ").replace(/\n[ \t]+/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const oneLine = (s) => clean(s).split("\n").map((l) => l.trim()).filter(Boolean).join("; ");

  // Things that are never part of a job description or its info panel.
  const EXCLUDE = "script, style, noscript, svg, button, iframe, form, nav, footer, label, select, option, input, textarea, " +
    "[role='button'], [role='navigation'], [role='dialog'], [role='combobox'], [role='listbox'], [aria-hidden='true']";
  const JUNK_TEXT = /^(apply( now| today| here| for this (job|position|role))?|easy apply|save( job)?|share( this job)?|privacy( policy| notice)?|cookie (policy|settings|preferences)|terms( of (use|service))?|back to (all )?jobs|view all jobs|powered by .{0,30})$/i;
  const JUNK_CLASS = /(^|[\s_-])(apply|footer|cookie|share)([\s_-]|$)/i;

  // Convert DOM to readable plain text, keeping paragraphs and "• bullet" lines.
  function nodeToText(root) {
    const BLOCK = /^(P|DIV|SECTION|ARTICLE|ASIDE|H[1-6]|UL|OL|DL|DT|DD|TABLE|TR|BR|HR|HEADER|BLOCKQUOTE|PRE)$/;
    let out = "";
    (function walk(n, isRoot) {
      if (n.nodeType === 3) { out += n.nodeValue.replace(/\s+/g, " "); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (!isRoot) {
        if (n.matches(EXCLUDE)) return;
        if (JUNK_CLASS.test(n.getAttribute("class") || "")) return;
        if (tag === "A" && JUNK_TEXT.test((n.textContent || "").trim())) return;
      }
      if (tag === "LI") out += "\n• ";
      else if (BLOCK.test(tag) && !/•\s*$/.test(out)) out += "\n"; // keep "• text" on one line
      for (const c of n.childNodes) walk(c, false);
      if (BLOCK.test(tag) || tag === "LI") out += "\n";
    })(root, true);
    return clean(out)
      .replace(/•[ \t]*\n+[ \t]*/g, "• ")   // safety net: never leave a bullet alone on its line
      .replace(/^•\s*$/gm, "")              // drop empty bullets
      .replace(/\n\s*\n(?=• )/g, "\n")      // no blank lines between bullets
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }
  const htmlToText = (html) => nodeToText(new DOMParser().parseFromString(html, "text/html").body);
  const $ = (sel, root = document) => { try { return root.querySelector(sel); } catch (e) { return null; } };
  const textOf = (sel, root) => { const el = $(sel, root); return el ? clean(el.innerText) : ""; };

  const result = {
    title: "", company: "", location: "", url: location.href, description: "", source: "",
    locationType: "", employmentType: "", department: "", compensation: "", jobId: "",
  };
  const FIELDS = ["location", "locationType", "employmentType", "department", "compensation", "jobId"];
  const fields = {};                       // final picks
  const offer = (field, value) => {        // first good value wins
    value = oneLine(value || "").replace(/\s*\/$/, "").trim();
    if (!fields[field] && value && value.length <= 250) fields[field] = value;
  };

  const host = location.hostname;
  const SITES = [
    { host: /linkedin\.com/, desc: ".jobs-description__content, .jobs-box__html-content, .show-more-less-html__markup, #job-details",
      title: ".job-details-jobs-unified-top-card__job-title, .top-card-layout__title, h1",
      company: ".job-details-jobs-unified-top-card__company-name, .topcard__org-name-link",
      scope: ".jobs-search__job-details, .job-view-layout, .jobs-details, .top-card-layout",
      header: ".job-details-jobs-unified-top-card__container--two-pane, .jobs-unified-top-card, .job-details-jobs-unified-top-card__primary-description-container, .job-details-fit-level-preferences, .top-card-layout__entity-info, .description__job-criteria-list" },
    { host: /indeed\./, desc: "#jobDescriptionText", title: "[data-testid='jobsearch-JobInfoHeader-title'], h1",
      company: "[data-testid='inlineHeader-companyName']",
      scope: "#jobsearch-ViewjobPaneWrapper, .jobsearch-JobComponent, #viewJobSSRRoot",
      header: ".jobsearch-JobInfoHeader-title-container, [data-testid='jobsearch-CompanyInfoContainer'], #salaryInfoAndJobType, #jobDetailsSection",
      get: () => offer("location", textOf("[data-testid='inlineHeader-companyLocation'], [data-testid='job-location']")) },
    { host: /greenhouse\.io/, desc: ".job__description, #content", title: ".job__title h1, .app-title, h1", company: ".company-name",
      get: () => {
        offer("location", textOf(".job__location") || textOf(".location"));
        // Pay block: "Annual Salary:" then "$320,000 - $405,000 USD" (one per location on some jobs)
        const ranges = [...document.querySelectorAll(".pay-range")].map((pr) => {
          const amount = [...pr.querySelectorAll("p, div")].reverse().find((p) => /\d/.test(p.innerText) && /[$£€]|USD|CAD|GBP|EUR/.test(p.innerText) && p.innerText.length < 120);
          const where = textOf(".title", pr);
          return amount ? (where ? where + ": " : "") + clean(amount.innerText) : "";
        }).filter(Boolean);
        offer("compensation", ranges.join("; "));
        if (!result.company) { const m = document.title.match(/ at (.+?)\s*$/); if (m) result.company = clean(m[1]); }
      } },
    { host: /lever\.co/, desc: ".posting-page .section-wrapper, .content", title: ".posting-headline h2", company: "",
      get: () => {
        offer("location", textOf(".posting-categories .location"));
        offer("department", textOf(".posting-categories .department"));
        offer("employmentType", textOf(".posting-categories .commitment"));
        offer("locationType", textOf(".posting-categories .workplaceTypes"));
        offer("compensation", textOf("[data-qa='salary-range'] .posting-requirements, [data-qa='salary-range'] div, [data-qa='salary-range']"));
      } },
    { host: /myworkdayjobs\.com|workday\.com/, desc: "[data-automation-id='jobPostingDescription']", title: "[data-automation-id='jobPostingHeader']", company: "",
      scope: () => { // Workday shows the job list beside the job; only look inside the open job
        const h = $("[data-automation-id='jobPostingHeader']"), d = $("[data-automation-id='jobPostingDescription']");
        let a = h; while (a && d && !a.contains(d)) a = a.parentElement; return a;
      },
      get: (scope) => {
        const dd = (id) => textOf(`[data-automation-id='${id}'] dd`, scope);
        offer("location", dd("locations")); offer("employmentType", dd("time"));
        offer("locationType", dd("remoteType")); offer("jobId", dd("requisitionId"));
      } },
    { host: /ashbyhq\.com/, desc: "[class*='descriptionText'], ._descriptionText", title: "h1", company: "" },
    { host: /glassdoor\./, desc: "[class*='JobDetails_jobDescription'], #JobDescriptionContainer", title: "[data-test='job-title'], h1", company: "[data-test='employer-name']",
      header: "[class*='JobDetails_jobDetailsHeader'], [data-test='job-details-header']" },
    { host: /wellfound\.com|angel\.co/, desc: "[class*='description']", title: "h1", company: "" },
  ];
  const site = SITES.find((s) => s.host.test(host)) || {};
  let scope = document.body;
  if (typeof site.scope === "function") scope = site.scope() || scope;
  else if (site.scope) scope = $(site.scope) || scope;

  // ---------- JSON-LD JobPosting ----------
  let ld = null;
  function findJobPosting(obj) {
    if (!obj || typeof obj !== "object") return null;
    if (Array.isArray(obj)) { for (const o of obj) { const r = findJobPosting(o); if (r) return r; } return null; }
    const t = obj["@type"];
    if (t === "JobPosting" || (Array.isArray(t) && t.includes("JobPosting"))) return obj;
    if (obj["@graph"]) return findJobPosting(obj["@graph"]);
    return null;
  }
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try { ld = findJobPosting(JSON.parse(s.textContent)); if (ld && ld.description) break; } catch (e) { /* ignore malformed */ }
  }
  let ldPlain = false;
  if (ld && ld.description) {
    result.title = clean(ld.title);
    const org = ld.hiringOrganization;
    // Workday uses legal entities like "2100 NVIDIA USA"; drop the leading code.
    result.company = clean(typeof org === "string" ? org : org && org.name).replace(/^\d+\s+/, "");
    let d = ld.description;
    if (/&lt;\w/.test(d)) d = new DOMParser().parseFromString(d, "text/html").documentElement.textContent;
    ldPlain = !/<[a-z][^>]*>/i.test(d); // flattened text with no paragraphs or bullets (e.g. Workday)
    result.description = htmlToText(d);
    result.source = "structured data";
  }

  // ---------- Description: selection, site selectors, heuristic ----------
  const sel = clean(String(window.getSelection()));
  if (sel.length > 150) { result.description = sel; result.source = "your selection"; }

  let descEl = site.desc ? $(site.desc, scope) || $(site.desc) : null;
  // Prefer the formatted page copy when the structured copy lost its formatting.
  if (descEl && result.source === "structured data" && ldPlain && (descEl.innerText || "").length > result.description.length * 0.6) {
    result.description = "";
  }
  if (!result.description && descEl) {
    result.description = nodeToText(descEl);
    result.source = host.replace(/^www\./, "");
  }
  if (!result.description) {
    const KEYWORDS = /responsibilit|requirement|qualification|what you('|’)ll do|about the role|experience|you will|benefits|nice to have|about you/gi;
    let best = null, bestScore = 0;
    for (const el of document.querySelectorAll("main, article, section, div")) {
      if (el.closest("nav, footer, form, [role='navigation']")) continue;
      const txt = el.innerText || "";
      if (txt.length < 400 || txt.length > 30000) continue;
      const hits = (txt.match(KEYWORDS) || []).length;
      if (hits < 2) continue;
      const linkText = [...el.querySelectorAll("a")].reduce((n, a) => n + (a.innerText || "").length, 0);
      const score = hits * 300 + Math.min(txt.length, 8000) - linkText * 2 - Math.max(0, txt.length - 12000);
      if (score > bestScore) { bestScore = score; best = el; }
    }
    if (best) { descEl = best; result.description = nodeToText(best); result.source = "best guess"; }
  }

  if (!result.title) result.title = (site.title && textOf(site.title, scope)) || textOf("h1") || clean(document.title);
  if (!result.company && site.company) result.company = textOf(site.company);

  // ---------- Info fields ----------
  // 1. Site-specific
  if (site.get) try { site.get(scope); } catch (e) { /* keep going */ }

  // 2. Labelled values on the page: "Location Type" + "Hybrid", "Job ID: R123", <dt>time type</dt><dd>Full time</dd>
  const LABELS = {
    location: /^(job |work |office )?locations?$|^offices?$|^based in$/i,
    locationType: /^(location|workplace|remote|work|work location) type$|^workplace$|^work (arrangement|model|setting|style|mode)$|^remote( status| policy| work)?$|^(on-?site|remote) ?\/ ?(remote|hybrid|on-?site)$/i,
    employmentType: /^(employment|job|time|contract|worker|position|engagement) type$|^commitment$|^employment$|^schedule$|^job schedule$/i,
    department: /^(department|team|function|division|business unit|org(anization)?|category)$/i,
    compensation: /^(compensation|salary|pay|pay range|salary range|base salary|base pay|base pay range|compensation range|annual salary|hourly rate|pay rate|salary information|pay transparency|estimated salary)$/i,
    jobId: /^(job|req|requisition|job requisition|posting|reference|ref|vacancy|position|job reference|opening)\s*(id|#|no\.?|number|code)$|^requisition$|^job code$/i,
  };
  const labelFor = (s) => { s = s.replace(/\s*[:：]\s*$/, "").trim(); return Object.keys(LABELS).find((f) => LABELS[f].test(s)); };
  const looksLikeLabel = (s) => !!labelFor(s);
  function valueAfter(el) {
    if (el.tagName === "DT") { const dd = el.nextElementSibling; return dd && dd.tagName === "DD" ? dd.innerText : ""; }
    if (el.tagName === "TH") { const td = el.nextElementSibling; return td ? td.innerText : ""; }
    let sib = el.nextElementSibling;
    while (sib && !(sib.innerText || "").trim()) sib = sib.nextElementSibling;
    if (sib && !sib.matches(EXCLUDE)) { const t = sib.innerText.trim(); if (t.length <= 250 && !looksLikeLabel(t)) return t; return ""; }
    // Label and value share a parent: "<p><b>Location:</b> NYC</p>"
    const p = el.parentElement, pt = p ? (p.innerText || "").trim() : "", lt = (el.innerText || "").trim();
    if (pt.length < 300 && pt.startsWith(lt)) return pt.slice(lt.length).replace(/^[\s:：-]+/, "");
    return "";
  }
  if (scope) {
    for (const el of scope.querySelectorAll("dt, th, h1, h2, h3, h4, h5, h6, strong, b, span, p, div, li")) {
      const tc = el.textContent || "";
      if (tc.length > 200 || !tc.trim()) continue;
      if (el.closest(EXCLUDE)) continue;
      const raw = (el.innerText || "").trim();
      if (!raw) continue;
      const f = raw.length <= 40 && labelFor(raw);
      if (f) { if (!fields[f]) offer(f, valueAfter(el)); continue; }
      // "Label: value" inside one short element (no nested blocks)
      const m = raw.match(/^([^:\n]{2,30})[:：]\s*([^\n]{1,160})$/);
      if (m && el.querySelectorAll("p, div, li").length === 0) { const g = labelFor(m[1]); if (g) offer(g, m[2]); }
      if (FIELDS.every((k) => fields[k])) break;
    }
  }

  // 3. JSON-LD fields
  if (ld) {
    const loc = [].concat(ld.jobLocation || [])[0];
    const a = loc && loc.address;
    if (a) offer("location", [a.addressLocality, a.addressRegion, a.addressCountry && (a.addressCountry.name || a.addressCountry)].filter((x) => x && typeof x === "string").join(", "));
    const ET = { FULL_TIME: "Full time", PART_TIME: "Part time", CONTRACTOR: "Contract", TEMPORARY: "Temporary", INTERN: "Internship", VOLUNTEER: "Volunteer", PER_DIEM: "Per diem" };
    const et = [].concat(ld.employmentType || []).map((e) => ET[String(e).toUpperCase().replace(/[- ]/g, "_")] || e);
    offer("employmentType", et.join(", "));
    const bs = ld.baseSalary;
    if (bs && bs.value) {
      const SYM = { USD: "$", GBP: "£", EUR: "€", CAD: "CA$", AUD: "A$", INR: "₹" };
      const cur = bs.currency || bs.value.currency || "";
      const sym = SYM[cur] || (cur ? cur + " " : "");
      const fmt = (n) => (n == null || isNaN(n) ? "" : n >= 1000 && n % 1000 === 0 ? sym + n / 1000 + "K" : sym + Number(n).toLocaleString("en-US"));
      const v = bs.value;
      const amount = typeof v === "number" ? fmt(v) : v.minValue != null && v.maxValue != null ? `${fmt(v.minValue)} – ${fmt(v.maxValue)}` : fmt(v.value ?? v.minValue ?? v.maxValue);
      const unit = { YEAR: "per year", HOUR: "per hour", MONTH: "per month", WEEK: "per week", DAY: "per day" }[String(v.unitText || bs.unitText || "").toUpperCase()];
      if (amount) offer("compensation", amount + (unit ? " " + unit : ""));
    }
    const id = ld.identifier && (typeof ld.identifier === "object" ? ld.identifier.value : ld.identifier);
    // Only IDs a person would see (skip internal UUIDs and long database keys).
    if (id && /^[A-Za-z0-9][\w.\-#]{1,19}$/.test(String(id)) && !/^[0-9a-f-]{20,}$/i.test(String(id))) offer("jobId", String(id));
  }

  // 4. Inference from text near the title, the location string, then the description
  const WORKPLACE = /\b(remote|hybrid|on-?site|in[- ]office|in[- ]person)\b/i;
  const EMPLOYMENT = /\b(full[- ]time|part[- ]time|contract(?:or)?|internship|temporary|freelance|seasonal)\b/i;
  const AMT = String.raw`(?:[$£€₹]\s?\d[\d,]*(?:\.\d+)?\s?[kKmM]?|\d[\d,]*(?:\.\d+)?\s?[kK]?\s?(?:USD|CAD|GBP|EUR|AUD))(?:\s?(?:\/|per|an?)\s?(?:hour|hr|year|yr|annum|month))?`;
  const MONEY_RANGE = new RegExp(AMT + String.raw`\s*(?:-|–|—|to)\s*(?:[$£€₹]\s?)?\d[\d,]*(?:\.\d+)?\s?[kKmM]?(?:\s?(?:USD|CAD|GBP|EUR|AUD))?(?:\s?(?:\/|per|an?)\s?(?:hour|hr|year|yr|annum|month))?`);
  const tidyWorkplace = (w) => ({ "remote": "Remote", "hybrid": "Hybrid" }[w.toLowerCase()] || "On-site");

  let headerText = "";
  if (site.header) headerText = [...document.querySelectorAll(site.header)].map((e) => e.innerText).join("\n");
  if (!headerText) {
    let h = $(site.title || "h1", scope) || $("h1");
    while (h && h.parentElement && (h.parentElement.innerText || "").length < 700 && h.parentElement !== document.body) h = h.parentElement;
    headerText = h ? h.innerText : "";
  }
  if (!fields.locationType) {
    const m = (fields.location || "").match(WORKPLACE) || result.title.match(WORKPLACE) || headerText.match(WORKPLACE);
    if (m) offer("locationType", tidyWorkplace(m[1]));
  }
  if (!fields.locationType && result.description) {
    // Only when the description mentions exactly one arrangement, and say where it came from.
    const kinds = new Set((result.description.match(/\b(remote|hybrid|on-?site|in[- ]office)\b/gi) || []).map(tidyWorkplace));
    if (kinds.size === 1) offer("locationType", [...kinds][0] + " (from description)");
  }
  if (!fields.employmentType) { const m = headerText.match(EMPLOYMENT); if (m) offer("employmentType", m[1].replace(/^./, (c) => c.toUpperCase()).replace("-", " ")); }
  if (!fields.compensation) { const m = headerText.match(MONEY_RANGE); if (m) offer("compensation", m[0]); }
  if (!fields.compensation && result.description) {
    // Use the sentence that states the range, if short; otherwise just the range.
    const sentences = result.description.split(/\n|(?<=[.!?])\s+(?=[A-Z])/);
    const s = sentences.find((x) => MONEY_RANGE.test(x));
    if (s) offer("compensation", s.length <= 200 ? s.replace(/^•\s*/, "") : s.match(MONEY_RANGE)[0]);
  }

  for (const k of FIELDS) result[k] = fields[k] || "";
  if (!result.company) {
    const og = document.querySelector('meta[property="og:site_name"]');
    result.company = og ? clean(og.content) : "";
  }
  return result;
}
