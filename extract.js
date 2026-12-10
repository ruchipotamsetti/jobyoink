// This function is injected into the job page. It must be fully self-contained.
//
// Description, in order:
//   1. Text the user has selected (they know best)
//   2. The page itself, on sites whose structured data is incomplete (Lever, Workable, Rippling, Workday)
//   3. schema.org JobPosting JSON-LD (Ashby and many company sites)
//   4. Known selectors for popular job sites
//   5. Heuristic: the largest text block that looks like a job description
//
// Info fields (location, location type, employment type, department, pay, job ID), in order:
//   1. Site-specific spots (Lever header, Workable header, Rippling panel, Greenhouse pay block, ...)
//   2. Labelled values shown on the page ("Location Type" -> "Hybrid")
//   3. JSON-LD (lower priority: e.g. Ashby marks hybrid jobs as TELECOMMUTE there)
//   4. Keywords near the job title, then the description (marked "(from description)")
function extractJobDescription() {
  const clean = (s) => (s || "").replace(/[ \t ]+/g, " ").replace(/\n[ \t]+/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const oneLine = (s) => clean(s).split("\n").map((l) => l.trim()).filter(Boolean).join("; ");
  const FROM_DESC = " (from description)";

  // Things that are never part of a job description or its info panel.
  const EXCLUDE = "script, style, noscript, svg, button, iframe, form, nav, footer, label, select, option, input, textarea, " +
    "[role='button'], [role='navigation'], [role='dialog'], [role='combobox'], [role='listbox'], [aria-hidden='true']";
  const JUNK_TEXT = /^(apply( now| today| here| for this (job|position|role))?|easy apply|save( job)?|share( (on|via|this( job| position| role)?|job))?:?|privacy( policy| notice)?|cookie (policy|settings|preferences)|terms( of (use|service))?|back to (all )?jobs|view all jobs|powered by .{0,30})$/i;
  const JUNK_CLASS = /(^|[\s_-])(apply|footer|cookie|share|social)([\s_-]|$)/i;
  const ATS_NAME = /rippling|greenhouse|lever|workable|workday|ashby|smartrecruiters|icims|jobvite|bamboohr|breezy|recruitee|teamtailor|personio|jazzhr|indeed|linkedin|glassdoor|wellfound/i;

  // Convert DOM to readable plain text, keeping paragraphs and "• bullet" lines.
  function nodeToText(root) {
    const BLOCK = /^(P|DIV|SECTION|ARTICLE|ASIDE|H[1-6]|UL|OL|DL|DT|DD|TABLE|TR|BR|HR|HEADER|BLOCKQUOTE|PRE)$/;
    let out = "";
    (function walk(n, isRoot) {
      if (n.nodeType === 3) { out += n.nodeValue.replace(/\\[nrt]/g, " ").replace(/\s+/g, " "); return; } // literal "\n" -> space
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (!isRoot) {
        if (n.matches(EXCLUDE)) return;
        if (JUNK_CLASS.test(n.getAttribute("class") || "")) return;
        const t = n.textContent || "";
        if (t.length < 40 && JUNK_TEXT.test(t.trim())) return;
        // A row made only of links ("About Us | Our Culture | Perks & Benefits") is site navigation.
        const links = n.querySelectorAll("a");
        if (links.length >= 2 && t.length < 300) {
          let rest = t; for (const a of links) rest = rest.replace(a.textContent, "");
          if (/^[\s|•·\/,–-]*$/.test(rest)) return;
        }
      }
      if (tag === "LI") out += "\n• ";
      else if (BLOCK.test(tag) && !/•\s*$/.test(out)) out += "\n"; // keep "• text" on one line
      for (const c of n.childNodes) walk(c, false);
      if (BLOCK.test(tag) || tag === "LI") out += "\n";
    })(root, true);
    return tidyText(out);
  }
  function tidyText(s) {
    return clean(s)
      .replace(/^[ \t]*[•·▪◦●‣][ \t]*(?=\S)/gm, "• ") // hand-typed bullets ("•Medical") -> "• Medical"
      .replace(/•[ \t]*\n+[ \t]*/g, "• ")            // never leave a bullet alone on its line
      .replace(/^•\s*$/gm, "")                       // drop empty bullets
      .replace(/\n\s*\n(?=• )/g, "\n")               // no blank lines between bullets
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }
  const htmlToText = (html) => nodeToText(new DOMParser().parseFromString(html, "text/html").body);
  const $ = (sel, root = document) => { try { return root.querySelector(sel); } catch (e) { return null; } };
  const $$ = (sel, root = document) => { try { return [...root.querySelectorAll(sel)]; } catch (e) { return []; } };
  const textOf = (sel, root) => { const el = $(sel, root); return el ? clean(el.innerText) : ""; };
  const titleCase = (slug) => slug.split(/[-_]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

  const result = {
    title: "", company: "", location: "", url: location.href, description: "", source: "",
    locationType: "", employmentType: "", department: "", compensation: "", jobId: "",
  };
  const FIELDS = ["location", "locationType", "employmentType", "department", "compensation", "jobId"];
  const fields = {};                       // final picks
  let pageCompany = "";                    // employer name as shown on the page
  const offer = (field, value) => {        // first good value wins
    value = oneLine(value || "").replace(/\s*\/$/, "").trim();
    if (!fields[field] && value && value.length <= 250) fields[field] = value;
  };

  // Two entries like "Uttar Pradesh, India" + "Noida, India" -> "Noida, Uttar Pradesh, India",
  // but only when one of them is a known state/province; otherwise list them all.
  const REGIONS = new Set((
    "alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|district of columbia|" +
    "alberta|british columbia|manitoba|new brunswick|newfoundland and labrador|nova scotia|ontario|prince edward island|quebec|québec|saskatchewan|" +
    "andhra pradesh|arunachal pradesh|assam|bihar|chhattisgarh|goa|gujarat|haryana|himachal pradesh|jharkhand|karnataka|kerala|madhya pradesh|maharashtra|manipur|meghalaya|mizoram|nagaland|odisha|punjab|rajasthan|sikkim|tamil nadu|telangana|tripura|uttar pradesh|uttarakhand|west bengal|delhi|jammu and kashmir|ladakh|puducherry|chandigarh|new south wales|queensland|south australia|" +
    "tasmania|victoria|western australia").split("|"));
  function mergeLocations(list) {
    list = [...new Set(list.map((l) => clean(l)).filter(Boolean))];
    if (list.length === 2) {
      const [a, b] = list.map((l) => l.split(/\s*,\s*/));
      if (a.length === 2 && b.length === 2 && a[1].toLowerCase() === b[1].toLowerCase()) {
        const aIsRegion = REGIONS.has(a[0].toLowerCase()), bIsRegion = REGIONS.has(b[0].toLowerCase());
        if (aIsRegion !== bIsRegion) return aIsRegion ? `${b[0]}, ${a[0]}, ${a[1]}` : `${a[0]}, ${b[0]}, ${a[1]}`;
      }
    }
    return list.join("; ");
  }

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
        const ranges = $$(".pay-range").map((pr) => {
          const amount = $$("p, div", pr).reverse().find((p) => /\d/.test(p.innerText) && /[$£€]|USD|CAD|GBP|EUR/.test(p.innerText) && p.innerText.length < 120);
          const where = textOf(".title", pr);
          return amount ? (where ? where + ": " : "") + clean(amount.innerText) : "";
        }).filter(Boolean);
        offer("compensation", ranges.join("; "));
        const m = document.title.match(/ at (.+?)\s*$/); if (m) pageCompany = clean(m[1]);
      } },
    { host: /lever\.co/, title: ".posting-headline h2", company: "",
      // Lever's structured data drops trailing sections (e.g. the AI disclaimer), so read the page:
      // every section from the top of the posting down to the Apply button.
      descEls: () => $$(".posting-page .section").filter((s) => !s.matches(".posting-header, .last-section-apply, [data-qa='btn-apply-bottom']")),
      get: () => {
        offer("location", textOf(".posting-categories .location"));
        offer("department", textOf(".posting-categories .department"));
        offer("employmentType", textOf(".posting-categories .commitment"));
        offer("locationType", textOf(".posting-categories .workplaceTypes"));
        offer("compensation", textOf("[data-qa='salary-range'] .posting-requirements, [data-qa='salary-range'] div, [data-qa='salary-range']"));
      } },
    { host: /workable\.com/, title: "[data-ui='overview-title'], [data-ui='job-title'], h1", company: "",
      // jobs.workable.com keeps Description / Requirements / Benefits together; apply.workable.com splits them.
      descEls: () => { const all = $$("[class*='jobBreakdown__job-breakdown']"); return all.length ? all : $$("[data-ui='job-description'], [data-ui='job-requirements'], [data-ui='job-benefits']"); },
      get: () => {
        offer("locationType", textOf("[data-ui='overview-workplace'], [data-ui='job-workplace']"));
        offer("location", textOf("[data-ui='overview-location'], [data-ui='job-location']"));
        offer("department", textOf("[data-ui='overview-department'], [data-ui='job-department']"));
        offer("employmentType", textOf("[data-ui='overview-employment-type'], [data-ui='job-type']"));
        pageCompany = textOf("[data-ui='overview-company']").replace(/^at\s+/i, "");
      } },
    { host: /rippling\.com/, title: "h1", company: "",
      descEls: () => $$(".ATS_htmlPreview").slice(0, 1),
      get: () => {
        // The details panel uses icons instead of text labels.
        const byIcon = (icon) => $$(`[data-icon='${icon}']`).map((i) => i.nextElementSibling && i.nextElementSibling.innerText.trim()).filter(Boolean);
        offer("department", byIcon("DEPARTMENTS_OUTLINE").join("; "));
        offer("location", mergeLocations(byIcon("LOCATION_OUTLINE")));
        const slug = location.pathname.split("/").filter(Boolean)[0] || "";
        pageCompany = textOf("nav[aria-label='Breadcrumb'] li a") || (slug ? titleCase(slug) : "");
      } },
    { host: /myworkdayjobs\.com|workday\.com/, desc: "[data-automation-id='jobPostingDescription']", title: "[data-automation-id='jobPostingHeader']", company: "",
      // The page copy can include a site-wide "About Us" block, so it's only used when the
      // structured copy has lost its formatting (see ldPlain below).
      scope: () => { // Workday shows the job list beside the job; only look inside the open job
        const h = $("[data-automation-id='jobPostingHeader']"), d = $("[data-automation-id='jobPostingDescription']");
        let a = h; while (a && d && !a.contains(d)) a = a.parentElement; return a;
      },
      get: (scope) => {
        const dd = (id) => textOf(`[data-automation-id='${id}'] dd`, scope);
        offer("location", dd("locations")); offer("employmentType", dd("time"));
        offer("locationType", dd("remoteType")); offer("jobId", dd("requisitionId"));
        // Workday's data has legal entities ("Hartford Fire Ins. Co"). The page's own name for the
        // employer matches the site address (thehartford.wd5... -> "The Hartford", nvidia -> "NVIDIA").
        const tenant = host.split(".")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
        const words = (textOf("[data-automation-id='jobPostingDescription']", scope) || "").split(/\s+/).map((w) => w.replace(/[^\w&'’]+$/, "").replace(/['’]s$/i, "").replace(/['’]$/, ""));
        outer: for (let i = 0; i < words.length; i++) {
          for (let n = 1; n <= 4 && i + n <= words.length; n++) {
            const phrase = words.slice(i, i + n);
            if (!/^[A-Z0-9]/.test(phrase[0])) break;
            if (phrase.join("").toLowerCase().replace(/[^a-z0-9]/g, "") === tenant) { pageCompany = phrase.join(" "); break outer; }
          }
        }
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
    result.company = clean(typeof org === "string" ? org : org && org.name).replace(/^\d+\s+/, "");
    let d = String(ld.description).replace(/\\r\\n|\\n|\\r/g, "\n").replace(/\\t/g, " "); // escaped newlines
    if (/&lt;\w/.test(d)) d = new DOMParser().parseFromString(d, "text/html").documentElement.textContent;
    ldPlain = !/<[a-z][^>]*>/i.test(d);
    result.description = htmlToText(d);
    // Some sites (Workable) keep requirements and benefits in separate fields.
    for (const [key, heading] of [["responsibilities", "Responsibilities"], ["qualifications", "Qualifications"], ["requirementsSection", "Requirements"], ["benefitsSection", "Benefits"]]) {
      const extra = ld[key] && typeof ld[key] === "string" ? htmlToText(ld[key]) : "";
      if (extra && !result.description.includes(extra.slice(0, 60))) result.description += `\n\n${heading}\n${extra}`;
    }
    result.source = "structured data";
  }

  // ---------- Description: page sections, selection, site selectors, heuristic ----------
  let descEl = null;
  const pageEls = site.descEls ? site.descEls().filter((e) => (e.innerText || "").trim()) : [];
  const pageText = pageEls.map(nodeToText).filter(Boolean).join("\n\n");
  if (pageText && (!result.description || pageText.length > result.description.length * 0.6)) {
    result.description = pageText;           // the page copy is complete and formatted
    result.source = host.replace(/^www\./, "");
    descEl = pageEls[0];
  }

  const sel = clean(String(window.getSelection()));
  if (sel.length > 150) { result.description = tidyText(sel); result.source = "your selection"; }

  if (!descEl && site.desc) descEl = $(site.desc, scope) || $(site.desc);
  if (descEl && result.source === "structured data" && ldPlain && (descEl.innerText || "").length > result.description.length * 0.6) {
    result.description = "";                // structured copy lost its formatting; use the page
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
    // Note: a bare "Remote" is a value, not a label.
    locationType: /^(location|workplace|remote|work|work location) type$|^workplace$|^work (arrangement|model|setting|style|mode)$|^remote (status|policy|work|eligibility)$|^(on-?site|remote) ?\/ ?(remote|hybrid|on-?site)$/i,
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
      const m = raw.match(/^([^:\n]{2,30})[:：]\s*([^\n]{1,160})$/);
      if (m && el.querySelectorAll("p, div, li").length === 0) { const g = labelFor(m[1]); if (g) offer(g, m[2]); }
      if (FIELDS.every((k) => fields[k])) break;
    }
  }

  // Job ID in the link: Greenhouse (/jobs/5501709008, or ?gh_jid=... on company career pages)
  {
    const m = (/greenhouse\.io/.test(host) && location.pathname.match(/\/jobs\/(\d{4,})/)) || location.search.match(/[?&]gh_jid=(\d{4,})/);
    if (m) offer("jobId", m[1]);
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
    if (id && /^[A-Za-z0-9][\w.\-#]{1,19}$/.test(String(id)) && !/^[0-9a-f-]{20,}$/i.test(String(id))) offer("jobId", String(id));
  }

  // 4. Inference from text near the title, the location string, then the description
  const WORKPLACE = /\b(remote|hybrid|on-?site|in[- ]office|in[- ]person)\b/i;
  const EMPLOYMENT = /\b(full[- ]time|part[- ]time|contract(?:or)?|internship|temporary|freelance|seasonal)\b/i;
  const AMT = String.raw`(?:[$£€₹]\s?\d[\d,]*(?:\.\d+)?\s?[kKmM]?|\d[\d,]*(?:\.\d+)?\s?[kK]?\s?(?:USD|CAD|GBP|EUR|AUD))(?:\s?(?:\/|per|an?)\s?(?:hour|hr|year|yr|annum|month))?`;
  const MONEY_RANGE = new RegExp(AMT + String.raw`\s*(?:-|–|—|to)\s*(?:[$£€₹]\s?)?\d[\d,]*(?:\.\d+)?\s?[kKmM]?(?:\s?(?:USD|CAD|GBP|EUR|AUD))?(?:\s?(?:\/|per|an?)\s?(?:hour|hr|year|yr|annum|month))?`);
  const tidyWorkplace = (w) => ({ "remote": "Remote", "hybrid": "Hybrid" }[w.toLowerCase()] || "On-site");

  let headerText = "";
  if (site.header) headerText = $$(site.header).map((e) => e.innerText).join("\n");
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
    // Only when the description mentions exactly one arrangement.
    const kinds = new Set((result.description.match(/\b(remote|hybrid|on-?site|in[- ]office)\b/gi) || []).map(tidyWorkplace));
    if (kinds.size === 1) offer("locationType", [...kinds][0] + FROM_DESC);
  }
  if (!fields.employmentType) { const m = headerText.match(EMPLOYMENT); if (m) offer("employmentType", m[1].replace(/^./, (c) => c.toUpperCase()).replace("-", " ")); }
  if (!fields.compensation) { const m = headerText.match(MONEY_RANGE); if (m) offer("compensation", m[0]); }
  if (!fields.compensation && result.description) {
    // Use the sentence that states the range, if short; otherwise just the range.
    const sentences = result.description.split(/\n|(?<=[.!?])\s+(?=[A-Z])/);
    const s = sentences.find((x) => MONEY_RANGE.test(x));
    if (s) offer("compensation", (s.length <= 200 ? s.replace(/^•\s*/, "") : s.match(MONEY_RANGE)[0]) + FROM_DESC);
  }

  // Same wording on every site: "100% Remote" -> "Remote", "Onsite" -> "On-site", "Hybrid remote" -> "Hybrid".
  if (fields.locationType) {
    const note = fields.locationType.endsWith(FROM_DESC) ? FROM_DESC : "";
    const v = fields.locationType.slice(0, fields.locationType.length - note.length).toLowerCase();
    const norm = /hybrid/.test(v) ? "Hybrid" : /remote|telecommut|work from home|wfh/.test(v) ? "Remote" : /on-?site|in[- ]office|in[- ]person|office[- ]based/.test(v) ? "On-site" : "";
    if (norm) fields.locationType = norm + note;
  }

  for (const k of FIELDS) result[k] = fields[k] || "";

  // Company: the name shown on the page beats legal entity names in hidden data.
  if (pageCompany) result.company = pageCompany;
  if (!result.company) {
    const og = document.querySelector('meta[property="og:site_name"]');
    if (og && og.content && !ATS_NAME.test(og.content)) result.company = clean(og.content);
  }
  return result;
}
