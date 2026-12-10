# JobYoink
**Yoink any job description in one click**

A Chrome extension that copies a job posting's description and key details in one click, so you can paste them into Claude or ChatGPT and tailor your resume.

![JobYoink popup in light and dark mode](docs/screenshot.png)

No more dragging your cursor through "See more" buttons, sidebars and cookie banners. Click the icon, and you get the job title, company, location, pay and a clean description on your clipboard, optionally already wrapped in your resume-tailoring prompt.

No servers, no accounts, no tracking. Everything runs locally in your browser.

## Why I built this

Every application went the same way. Find a job I liked, open the posting, click "See more", drag my cursor from the job title down to the last bullet, accidentally grab the "Apply" button and half a cookie banner, clean it up, then paste it into Claude to tailor my resume. Then do it again for the next posting. And the one after that.

The worst part was the details that mattered most. Was the role remote or hybrid? What was the pay? That information sat in a sidebar or a header, away from the description, and I kept missing it.

So I built the thing I wanted: one click, everything on the clipboard, nothing important left behind. "Yoink" is the sound you make when you grab something quickly and a little cheekily, which felt about right for a job search.

## What makes it different

- **Works on almost any career site**, not just a handful of job boards. It's tested on Ashby, Greenhouse, Lever, Workable, Workday and Rippling, and most other career pages include the job as structured data that JobYoink reads directly.
- **Catches the details that hide outside the description.** Location type, pay, department and job ID often live in a header or sidebar. JobYoink puts them at the top, where you'll see them.
- **Built-in prompt for AI.** Write your resume-tailoring prompt once, and every yoink drops the job into it.
- **Small and private.** No host permissions, no network requests, and under 500 lines of plain JavaScript with no frameworks and no build step.

## How to use it

1. Open a job posting and click the JobYoink icon, or press Alt+J.
2. Check the preview. Every field and the description can be edited before you copy.
3. Click "Yoink JD" to copy the details and description, or "Yoink with prompt" to copy them inside your prompt.
4. Paste into Claude or ChatGPT.

If it yoinks the wrong thing, highlight the description on the page and click the icon again. Your selection always wins.

## What you get

Here's a real yoink from a Baseten posting on Ashby:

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

JobYoink would rather tell you it doesn't know than guess quietly. A field the page doesn't show says "Not listed", so you can tell a missing field from a failed grab. A value worked out from the description text, rather than read from a labelled field, is marked "(from description)".

It also tidies up the inconsistencies between sites. Location Type always reads Remote, Hybrid or On-site, so "100% Remote" becomes Remote. Company is the name shown on the page rather than a legal entity name ("The Hartford", not "Hartford Fire Ins. Co").

## Supported sites

Tested on Ashby, Greenhouse, Lever, Workable, Workday and Rippling. LinkedIn, Indeed, Glassdoor and Wellfound have selectors but haven't been tested yet. Most other career pages work too, because they include the job as schema.org `JobPosting` data for search engines.

## How it works

Every job site hides its details in a different place, and some of them hide the wrong details. JobYoink reads the visible page first and the hidden `JobPosting` data second, because the hidden data is sometimes wrong or incomplete. Ashby, for example, marks hybrid jobs as remote there, and Lever leaves out the last sections of a posting.

Each supported site has a small entry in the `SITES` list in `extract.js` that says where its fields live. On other sites, JobYoink looks for labels like "Location Type" or "Job ID", and as a last resort for the block of text that reads most like a job description.

## Install

1. Download the latest release zip and unzip it, or clone this repo.
2. Go to `chrome://extensions` and turn on Developer mode (top right).
3. Click "Load unpacked" and select the folder.
4. Pin JobYoink to your toolbar.

It also works in Edge, Brave, Arc and other Chromium browsers.

## Customizing the prompt

Open the popup and expand "Edit prompt template". Your template saves automatically and syncs across your browsers. These placeholders are available:

`{{title}}` `{{company}}` `{{location}}` `{{location_type}}` `{{employment_type}}` `{{department}}` `{{compensation}}` `{{job_id}}` `{{url}}` `{{description}}`

"Reset to default" brings back the built-in prompt, which is useful after an update adds new fields.

## Permissions

JobYoink asks for `activeTab` and `scripting` to read the tab you click it on, and `storage` to save your prompt template. It has no host permissions and doesn't send your data anywhere.

## Contributing

Job sites redesign their pages all the time, so a site that works today might need a fix next month. If a site doesn't yoink well, open an issue with the link. Better still, add an entry to `SITES` in `extract.js` and send a pull request.

## Credits

The look is based on newspaper classifieds: newsprint, ink and a highlighter, like circling a job ad in the Sunday paper. The grab-hand and scissors icons are from [Tabler Icons](https://tabler.io/icons) (MIT License).

## License

MIT