# JobYoink 🫳

**Yoink any job description in one click, ready to paste into Claude (or any AI) to tailor your resume.**

![JobYoink popup in light and dark mode](docs/screenshot.png)

No more dragging your cursor through "See more" buttons, sidebars and cookie banners. Click the icon, and you get the job title, company, location and a clean description on your clipboard, optionally already wrapped in your resume-tailoring prompt.

No servers, no accounts, no tracking. Everything runs locally in your browser.

## Why JobYoink?

- **Works on almost any career site**, not just a handful of job boards. Tested on Ashby, Greenhouse, Lever, Workable, Workday and Rippling, and most other career pages embed the job as structured data that JobYoink reads directly.
- **Built-in prompt for AI.** Write your resume-tailoring prompt once; every yoink drops the job into it.
- **Tiny and private.** No host permissions, no network requests, a few hundred lines of plain JavaScript you can read in five minutes.

## How to use it

1. Open a job posting and click the JobYoink icon (or press **Alt+J**).
2. Check the preview. The info fields and the description are all editable.
3. Click **Yoink JD** for the plain description, or **Yoink with prompt** to copy it wrapped in your prompt.
4. Paste into Claude.

## What you get

```
Role: Software Engineer
Company: Baseten
Location: San Francisco
Location Type: Hybrid
Employment Type: Full time
Department: EPD
Compensation: $200K – $400K
Job ID: Not listed
Link: https://jobs.ashbyhq.com/baseten/...

--- JOB DESCRIPTION ---
...
• Competitive salary and meaningful equity
...
```

A field the page doesn't show says **Not listed**, so you can tell a missing field from a failed grab. Anything guessed from the description text rather than read from a labelled field is marked, like `Hybrid (from description)` or `$92,800 - $139,200 (from description)`.

Location Type always uses the same three words (Remote, Hybrid, On-site), so "100% Remote" becomes Remote. Company is the name shown on the page, not a legal entity from hidden data ("The Hartford", not "Hartford Fire Ins. Co").

## How it finds the info fields

1. **Site-specific spots**: Lever's header row, Workable's header, Rippling's details panel, Greenhouse's pay block and job ID in the link, Workday's job details (ignoring the job list beside it).
2. **Labels on the page**: "Location Type: Hybrid", "Job requisition ID: JR123" and similar.
3. **Structured data**: used after the visible page, because some sites get it wrong (Ashby marks hybrid jobs as remote there).
4. **Text near the title, then the description**: keywords like Remote/Hybrid/Full-time and pay ranges like "$120,000 - $150,000".

## How it finds the description

In order:

1. **Your selection.** If you've highlighted text on the page, that wins.
2. **Structured data.** The schema.org `JobPosting` that most career sites embed for search engines. If that copy has lost its formatting (Workday), the formatted page version is used instead.
3. **Known sites.** Selectors for LinkedIn, Indeed, Greenhouse, Lever, Workday, Ashby, Glassdoor and Wellfound.
4. **Best guess.** The text block that looks most like a job description (length plus words like "responsibilities" and "qualifications").

If it yoinks the wrong thing, highlight the description on the page and click the icon again.

## Install (developer mode)

1. Download or clone this repo.
2. Go to `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this folder.
4. Pin JobYoink to your toolbar.

Works in Chrome, Edge, Brave, Arc and other Chromium browsers.

## Customize the prompt

Open the popup and expand **Edit prompt template**. Your template saves automatically and syncs across your browsers. Available placeholders:

`{{title}}` `{{company}}` `{{location}}` `{{location_type}}` `{{employment_type}}` `{{department}}` `{{compensation}}` `{{job_id}}` `{{url}}` `{{description}}`

**Reset to default** restores the built-in prompt (handy after an update adds new fields).

## Permissions

- `activeTab` + `scripting`: read the current tab, only when you click the icon.
- `storage`: save your prompt template.

That's all.

## Contributing

Job sites change their markup often. If a site doesn't yoink well, open an issue with the URL, or add an entry to the `SITES` list in `extract.js` and send a PR.

## Design

The look is "classifieds": newsprint, ink and a highlighter, like clipping a job ad out of the paper. The popup follows your system's light or dark mode automatically.

## Credits

The grab-hand and scissors icons are from [Tabler Icons](https://tabler.io/icons) (MIT License).

## License

MIT
