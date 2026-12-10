# JobYoink 🫳

**Yoink any job description in one click, ready to paste into Claude (or any AI) to tailor your resume.**

No more dragging your cursor through "See more" buttons, sidebars and cookie banners. Click the icon, and you get the job title, company, location and a clean description on your clipboard, optionally already wrapped in your resume-tailoring prompt.

No servers, no accounts, no tracking. Everything runs locally in your browser.

## Why JobYoink?

- **Works on almost any career site**, not just a handful of job boards. Most applicant tracking systems (Greenhouse, Lever, Workday, Ashby and countless company career pages) quietly embed the job as structured data, and JobYoink reads it directly.
- **Built-in prompt for AI.** Write your resume-tailoring prompt once; every yoink drops the job into it.
- **Tiny and private.** No host permissions, no network requests, a few hundred lines of plain JavaScript you can read in five minutes.

## How to use it

1. Open a job posting and click the JobYoink icon (or press **Alt+J**).
2. Check the preview; edit it if you like.
3. Click **Yoink JD** for the plain description, or **Yoink with prompt** to copy it wrapped in your prompt.
4. Paste into Claude.

## How it finds the description

In order:

1. **Your selection.** If you've highlighted text on the page, that wins.
2. **Structured data.** The schema.org `JobPosting` that most career sites embed for search engines. This is the most reliable source.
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

`{{title}}` `{{company}}` `{{location}}` `{{url}}` `{{description}}`

## Permissions

- `activeTab` + `scripting`: read the current tab, only when you click the icon.
- `storage`: save your prompt template.

That's all.

## Contributing

Job sites change their markup often. If a site doesn't yoink well, open an issue with the URL, or add a selector to the `SITES` list in `extract.js` and send a PR.

## License

MIT
