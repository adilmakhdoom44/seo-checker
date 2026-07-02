# SEO Checker

A free, open-source SEO audit tool that gives you an instant pass/fail checklist and overall score for any website. No sign-up, no API key, no build step -- just open `index.html` in a browser.

**Live tool:** https://adilmakhdoom.github.io/seo-checker/

---

## What It Does

Enter any URL and get a complete SEO health report covering:

- Overall SEO score (0-100)
- Pass/fail result for every check
- The actual value found on the page
- A one-line "How to fix" tip for every failed item
- CSV export of the full report

---

## Checks Performed

### Technical SEO

| Check | Pass Condition |
|---|---|
| HTTPS Enabled | URL uses `https://` |
| robots.txt Accessible | `/robots.txt` returns 200 and has content |
| sitemap.xml Accessible | `/sitemap.xml` returns 200 and contains `<url` |
| Canonical Tag Present | `<link rel="canonical">` found in `<head>` |
| Viewport Meta Tag | `<meta name="viewport">` contains `width=device-width` |
| Favicon Present | `<link rel="icon">` found or `/favicon.ico` returns 200 |
| 404 Handling | A deliberately bad URL returns HTTP 404 |

### On-Page SEO

| Check | Pass Condition |
|---|---|
| Meta Title | Exists and is 50-60 characters |
| Meta Description | Exists and is 150-160 characters |
| H1 Tag | Exactly one H1 on the page |
| Image Alt Text | All images have non-empty `alt` attributes |
| Word Count | 500+ words estimated on the page |
| Internal Links | 5+ links pointing to the same domain |

### Social and Schema

| Check | Pass Condition |
|---|---|
| Open Graph Tags | `og:title`, `og:description`, and `og:image` all present |
| Twitter Card Tags | `twitter:card` and `twitter:title` both present |
| Schema Markup | JSON-LD `<script>` or `itemtype` attribute detected |

### Performance (via Google PageSpeed Insights)

| Check | Pass Condition |
|---|---|
| PageSpeed Score (Mobile) | Score >= 90 |
| Largest Contentful Paint (LCP) | <= 2.5 seconds |
| Cumulative Layout Shift (CLS) | <= 0.1 |
| Total Blocking Time (TBT) | <= 200 ms |

---

## How to Use

### Online

Visit **https://adilmakhdoom.github.io/seo-checker/**, enter a URL, and click **Run Audit**.

### Run Locally

1. Clone the repository:
   ```bash
   git clone https://github.com/adilmakhdoom/seo-checker.git
   cd seo-checker
   ```
2. Open `index.html` directly in any modern browser -- no server required:
   ```bash
   open index.html       # macOS
   start index.html      # Windows
   xdg-open index.html   # Linux
   ```

That is it. No Node.js, no npm, no build step.

---

## How It Works

| Step | Detail |
|---|---|
| HTML fetch | Uses the [allorigins](https://allorigins.win/) CORS proxy to fetch raw HTML for on-page analysis |
| DOM parsing | `DOMParser` converts the HTML string into a queryable document |
| URL probes | Directly fetches `/robots.txt`, `/sitemap.xml`, `/favicon.ico`, and a fake 404 URL via the same proxy |
| Performance | Calls the [Google PageSpeed Insights API v5](https://developers.google.com/speed/docs/insights/v5/get-started) (no API key needed) |

All logic runs client-side. Nothing is stored or sent to any server other than the two public APIs above.

---

## Tech Stack

- Pure HTML5
- Vanilla CSS (no frameworks)
- Vanilla JavaScript ES2020 (no frameworks, no build tools)

Zero dependencies. Zero npm. Works offline for the HTML analysis portion (PageSpeed requires internet).

---

## Export

Click **Export CSV** after an audit to download a spreadsheet with all check results: section, check name, status, value found, and fix tip.

---

## Contributing

Contributions are welcome.

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-check`
3. Make your changes in `script.js`, `style.css`, or `index.html`
4. Test by opening `index.html` in a browser and running a few audits
5. Open a Pull Request with a clear description of what you added or fixed

Ideas for new checks:
- Schema type detection (Article, Product, LocalBusiness, etc.)
- Hreflang tags for multilingual sites
- Structured data validation
- Core Web Vitals FCP check
- Security headers (X-Frame-Options, CSP, etc.)

---

## License

MIT -- see [LICENSE](LICENSE).

---

## Author

Created by [Adil Makhdoom](https://theadil.me/) -- Showit Website Designer and SEO Specialist.

If you found this useful, check out my work at [theadil.me](https://theadil.me/).
