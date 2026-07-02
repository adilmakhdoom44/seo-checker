/* SEO Checker - script.js
   Author: Adil Makhdoom (https://theadil.me)
   License: MIT

   Architecture:
     1. Fetch raw HTML via allorigins CORS proxy
     2. Parse with DOMParser for on-page checks
     3. Probe specific URLs (robots.txt, sitemap.xml, favicon, bad-URL 404)
     4. Call Google PageSpeed Insights API (no key required)
     5. Render results and compute overall score
*/

"use strict";

/* ------------------------------------------------------------------ */
/*  Constants                                                           */
/* ------------------------------------------------------------------ */

const PROXY     = "https://api.allorigins.win/get?url=";
const PSI_API   = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
const TIMEOUT   = 12000; // ms per fetch

/* ------------------------------------------------------------------ */
/*  DOM refs                                                            */
/* ------------------------------------------------------------------ */

const urlInput  = document.getElementById("url-input");
const auditBtn  = document.getElementById("audit-btn");
const loader    = document.getElementById("loader");
const loaderMsg = document.getElementById("loader-msg");
const results   = document.getElementById("results");
const errorBox  = document.getElementById("error-box");

/* ------------------------------------------------------------------ */
/*  Utility helpers                                                     */
/* ------------------------------------------------------------------ */

function normalizeUrl(raw) {
  raw = raw.trim();
  if (!raw) return null;
  if (!/^https?:\/\//i.test(raw)) raw = "https://" + raw;
  try {
    const u = new URL(raw);
    // strip trailing slash for consistency
    return u.origin + u.pathname.replace(/\/$/, "") + u.search + u.hash;
  } catch (_) {
    return null;
  }
}

function origin(url) {
  try { return new URL(url).origin; } catch (_) { return url; }
}

async function fetchWithTimeout(url, options = {}, ms = TIMEOUT) {
  const ctrl = new AbortController();
  const tid  = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    clearTimeout(tid);
    return res;
  } catch (err) {
    clearTimeout(tid);
    throw err;
  }
}

async function proxyFetch(targetUrl) {
  const encoded = encodeURIComponent(targetUrl);
  const res = await fetchWithTimeout(PROXY + encoded);
  if (!res.ok) throw new Error("Proxy fetch failed: " + res.status);
  const json = await res.json();
  return json; // { contents, status: { http_code } }
}

function parseHtml(html) {
  return new DOMParser().parseFromString(html, "text/html");
}

function countWords(doc) {
  const text = (doc.body && doc.body.innerText) || doc.body.textContent || "";
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/* ------------------------------------------------------------------ */
/*  Individual check functions                                          */
/* ------------------------------------------------------------------ */

/* --- Technical SEO --- */

function checkHttps(url) {
  const pass = url.startsWith("https://");
  return {
    label: "HTTPS Enabled",
    status: pass ? "pass" : "fail",
    value: pass ? "Site uses HTTPS" : "Site is using HTTP",
    tip: pass ? null : "Migrate to HTTPS by installing an SSL certificate. Most hosts provide free SSL via Let's Encrypt.",
  };
}

async function checkRobots(baseUrl) {
  const url = origin(baseUrl) + "/robots.txt";
  try {
    const data = await proxyFetch(url);
    const code = data.status && data.status.http_code;
    const pass = code >= 200 && code < 400 && data.contents && data.contents.length > 0;
    return {
      label: "robots.txt Accessible",
      status: pass ? "pass" : "fail",
      value: pass ? "Found at /robots.txt" : ("HTTP " + (code || "error") + " returned"),
      tip: pass ? null : "Create a robots.txt file at your site root. It tells crawlers which pages to index or skip.",
    };
  } catch (_) {
    return { label: "robots.txt Accessible", status: "fail", value: "Could not reach /robots.txt", tip: "Create a robots.txt file at your domain root." };
  }
}

async function checkSitemap(baseUrl) {
  const url = origin(baseUrl) + "/sitemap.xml";
  try {
    const data = await proxyFetch(url);
    const code = data.status && data.status.http_code;
    const pass = code >= 200 && code < 400 && data.contents && data.contents.includes("<url");
    return {
      label: "sitemap.xml Accessible",
      status: pass ? "pass" : "fail",
      value: pass ? "Found at /sitemap.xml" : ("HTTP " + (code || "error") + " returned"),
      tip: pass ? null : "Generate an XML sitemap and submit it in Google Search Console to improve crawl coverage.",
    };
  } catch (_) {
    return { label: "sitemap.xml Accessible", status: "fail", value: "Could not reach /sitemap.xml", tip: "Generate and host a sitemap.xml at your domain root." };
  }
}

function checkCanonical(doc) {
  const el  = doc.querySelector('link[rel="canonical"]');
  const href = el && el.getAttribute("href");
  const pass = !!href;
  return {
    label: "Canonical Tag Present",
    status: pass ? "pass" : "fail",
    value: pass ? href : "No canonical tag found",
    tip: pass ? null : 'Add <link rel="canonical" href="YOUR_URL"> in the <head> to prevent duplicate content issues.',
  };
}

function checkViewport(doc) {
  const el   = doc.querySelector('meta[name="viewport"]');
  const content = el && el.getAttribute("content");
  const pass = content && content.includes("width=device-width");
  return {
    label: "Viewport Meta Tag",
    status: pass ? "pass" : "fail",
    value: pass ? content : (el ? content || "present but incomplete" : "Not found"),
    tip: pass ? null : 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> for mobile-friendly rendering.',
  };
}

async function checkFavicon(baseUrl, doc) {
  // Check link tags first
  const link = doc.querySelector('link[rel~="icon"]') || doc.querySelector('link[rel="shortcut icon"]');
  if (link) {
    return { label: "Favicon Present", status: "pass", value: link.getAttribute("href") || "/favicon.ico", tip: null };
  }
  // Fallback: probe /favicon.ico
  try {
    const data = await proxyFetch(origin(baseUrl) + "/favicon.ico");
    const code = data.status && data.status.http_code;
    const pass = code >= 200 && code < 400;
    return {
      label: "Favicon Present",
      status: pass ? "pass" : "fail",
      value: pass ? "/favicon.ico found" : "No favicon detected",
      tip: pass ? null : "Add a favicon.ico or <link rel=\"icon\"> tag. It builds brand trust and improves CTR in browser tabs.",
    };
  } catch (_) {
    return { label: "Favicon Present", status: "warn", value: "Could not verify favicon", tip: "Ensure a favicon.ico exists or a <link rel=\"icon\"> tag is in your <head>." };
  }
}

async function check404(baseUrl) {
  const badUrl = origin(baseUrl) + "/this-page-definitely-does-not-exist-seo-checker-probe-xyz";
  try {
    const data = await proxyFetch(badUrl);
    const code = data.status && data.status.http_code;
    const pass = code === 404;
    return {
      label: "404 Handling",
      status: pass ? "pass" : "warn",
      value: "Non-existent URL returned HTTP " + (code || "unknown"),
      tip: pass ? null : "Configure your server to return a proper 404 status for missing pages. A 200 response for bad URLs can confuse crawlers.",
    };
  } catch (_) {
    return { label: "404 Handling", status: "warn", value: "Could not verify 404 behavior", tip: "Ensure your server returns a 404 status for missing pages." };
  }
}

/* --- On-Page SEO --- */

function checkTitle(doc) {
  const el   = doc.querySelector("title");
  const text = el ? el.textContent.trim() : "";
  const len  = text.length;
  let status, tip;
  if (!text) {
    status = "fail";
    tip    = "Add a unique, descriptive <title> tag (50-60 characters) to every page.";
  } else if (len < 50) {
    status = "warn";
    tip    = "Title is too short (" + len + " chars). Aim for 50-60 characters to maximize SERP real estate.";
  } else if (len > 60) {
    status = "warn";
    tip    = "Title is too long (" + len + " chars). Google truncates titles over ~60 characters in search results.";
  } else {
    status = "pass";
    tip    = null;
  }
  return {
    label: "Meta Title",
    status,
    value: text ? '"' + text + '" (' + len + " chars)" : "Not found",
    tip,
  };
}

function checkDescription(doc) {
  const el   = doc.querySelector('meta[name="description"]');
  const text = el ? (el.getAttribute("content") || "").trim() : "";
  const len  = text.length;
  let status, tip;
  if (!text) {
    status = "fail";
    tip    = "Add a meta description (150-160 characters) to improve click-through rates from search results.";
  } else if (len < 150) {
    status = "warn";
    tip    = "Meta description is short (" + len + " chars). Aim for 150-160 characters to fill SERP snippet space.";
  } else if (len > 160) {
    status = "warn";
    tip    = "Meta description is too long (" + len + " chars). Google truncates after ~160 characters.";
  } else {
    status = "pass";
    tip    = null;
  }
  return {
    label: "Meta Description",
    status,
    value: text ? '"' + text.substring(0, 80) + (text.length > 80 ? "..." : "") + '" (' + len + " chars)" : "Not found",
    tip,
  };
}

function checkH1(doc) {
  const h1s = doc.querySelectorAll("h1");
  const count = h1s.length;
  let status, value, tip;
  if (count === 0) {
    status = "fail"; value = "No H1 found";
    tip = "Add exactly one H1 tag per page that clearly describes the page topic.";
  } else if (count === 1) {
    status = "pass"; value = '"' + h1s[0].textContent.trim().substring(0, 60) + '"';
    tip = null;
  } else {
    status = "warn"; value = count + " H1 tags found";
    tip = "Multiple H1 tags can confuse crawlers. Keep exactly one H1 per page.";
  }
  return { label: "H1 Tag", status, value, tip };
}

function checkImages(doc) {
  const imgs    = doc.querySelectorAll("img");
  const total   = imgs.length;
  if (total === 0) {
    return { label: "Image Alt Text", status: "info", value: "No images found on page", tip: null };
  }
  let missing = 0;
  imgs.forEach(img => {
    const alt = img.getAttribute("alt");
    if (alt === null || alt.trim() === "") missing++;
  });
  const pct  = Math.round(((total - missing) / total) * 100);
  const pass = missing === 0;
  return {
    label: "Image Alt Text",
    status: pass ? "pass" : (missing / total > 0.5 ? "fail" : "warn"),
    value: pct + "% of " + total + " images have alt text (" + missing + " missing)",
    tip: pass ? null : missing + " image(s) are missing alt attributes. Alt text improves accessibility and helps Google understand image content.",
  };
}

function checkWordCount(doc) {
  const count = countWords(doc);
  const pass  = count >= 500;
  return {
    label: "Word Count",
    status: pass ? "pass" : "warn",
    value: count + " words estimated",
    tip: pass ? null : "Pages with 500+ words tend to rank better. Consider expanding your content with helpful, relevant information.",
  };
}

function checkInternalLinks(doc, baseUrl) {
  const base    = origin(baseUrl);
  const anchors = doc.querySelectorAll("a[href]");
  let internal  = 0;
  anchors.forEach(a => {
    const href = a.getAttribute("href");
    if (!href) return;
    if (href.startsWith("/") || href.startsWith(base)) internal++;
  });
  const pass = internal >= 5;
  return {
    label: "Internal Links",
    status: pass ? "pass" : "warn",
    value: internal + " internal link(s) found",
    tip: pass ? null : "Add more internal links (aim for 5+) to distribute PageRank and help crawlers discover other pages.",
  };
}

/* --- Social and Schema --- */

function checkOpenGraph(doc) {
  const og = {
    title: doc.querySelector('meta[property="og:title"]'),
    desc:  doc.querySelector('meta[property="og:description"]'),
    img:   doc.querySelector('meta[property="og:image"]'),
  };
  const found   = Object.values(og).filter(Boolean).length;
  const missing = ["og:title", "og:description", "og:image"].filter((k, i) => !Object.values(og)[i]);
  const pass = found === 3;
  return {
    label: "Open Graph Tags",
    status: pass ? "pass" : (found > 0 ? "warn" : "fail"),
    value: pass ? "og:title, og:description, og:image all present" : "Missing: " + missing.join(", "),
    tip: pass ? null : "Add the missing Open Graph tags so your pages render rich previews when shared on Facebook, LinkedIn, etc.",
  };
}

function checkTwitterCard(doc) {
  const card  = doc.querySelector('meta[name="twitter:card"]');
  const title = doc.querySelector('meta[name="twitter:title"]');
  const pass  = !!(card && title);
  return {
    label: "Twitter Card Tags",
    status: pass ? "pass" : (card || title ? "warn" : "fail"),
    value: pass ? "twitter:card and twitter:title present" : "Missing " + (!card ? "twitter:card" : "") + (!title ? " twitter:title" : ""),
    tip: pass ? null : 'Add <meta name="twitter:card"> and <meta name="twitter:title"> for rich Twitter/X link previews.',
  };
}

function checkSchema(doc) {
  const jsonLd  = doc.querySelector('script[type="application/ld+json"]');
  const itemtype = doc.querySelector("[itemtype]");
  const pass    = !!(jsonLd || itemtype);
  const type    = jsonLd ? "JSON-LD" : (itemtype ? "Microdata (itemtype)" : null);
  return {
    label: "Schema Markup",
    status: pass ? "pass" : "warn",
    value: pass ? type + " schema detected" : "No schema markup found",
    tip: pass ? null : "Add JSON-LD schema markup (e.g. Organization, WebPage, Article) to help Google display rich results.",
  };
}

/* --- Performance (PageSpeed) --- */

async function checkPageSpeed(url) {
  const apiUrl = PSI_API + "?url=" + encodeURIComponent(url) + "&strategy=mobile";
  try {
    const res  = await fetchWithTimeout(apiUrl, {}, 30000);
    if (!res.ok) throw new Error("PSI API error " + res.status);
    const data = await res.json();

    const cats    = data.lighthouseResult && data.lighthouseResult.categories;
    const audits  = data.lighthouseResult && data.lighthouseResult.audits;
    const score   = cats && cats.performance ? Math.round(cats.performance.score * 100) : null;

    const lcp = audits && audits["largest-contentful-paint"];
    const cls = audits && audits["cumulative-layout-shift"];
    const tbt = audits && audits["total-blocking-time"];

    function psiStatus(val, green, orange) {
      if (val === null || val === undefined) return "warn";
      return val <= green ? "pass" : val <= orange ? "warn" : "fail";
    }

    const results = [];

    // Overall score
    results.push({
      label: "PageSpeed Score (Mobile)",
      status: score === null ? "warn" : score >= 90 ? "pass" : score >= 50 ? "warn" : "fail",
      value: score !== null ? score + "/100" : "Could not retrieve",
      tip: score !== null && score < 90 ? "Run Lighthouse or PageSpeed Insights to find specific opportunities to improve your score." : null,
    });

    // LCP
    if (lcp) {
      const lcpMs = lcp.numericValue;
      results.push({
        label: "Largest Contentful Paint (LCP)",
        status: psiStatus(lcpMs, 2500, 4000),
        value: lcp.displayValue || (Math.round(lcpMs / 100) / 10 + "s"),
        tip: lcpMs > 2500 ? "Reduce LCP by optimizing images (use WebP, lazy-load below-fold), improving server response times, and removing render-blocking resources." : null,
      });
    }

    // CLS
    if (cls) {
      const clsVal = cls.numericValue;
      results.push({
        label: "Cumulative Layout Shift (CLS)",
        status: psiStatus(clsVal, 0.1, 0.25),
        value: cls.displayValue || clsVal.toFixed(3),
        tip: clsVal > 0.1 ? "Reduce CLS by always setting width and height on images/videos and avoiding dynamically injected content above existing content." : null,
      });
    }

    // TBT
    if (tbt) {
      const tbtMs = tbt.numericValue;
      results.push({
        label: "Total Blocking Time (TBT)",
        status: psiStatus(tbtMs, 200, 600),
        value: tbt.displayValue || (Math.round(tbtMs) + "ms"),
        tip: tbtMs > 200 ? "Reduce TBT by code-splitting large JavaScript bundles, removing unused JS, and deferring non-critical scripts." : null,
      });
    }

    return results;
  } catch (err) {
    return [{
      label: "PageSpeed (Mobile)",
      status: "warn",
      value: "Could not reach PageSpeed API",
      tip: "Check manually at pagespeed.web.dev",
    }];
  }
}

/* ------------------------------------------------------------------ */
/*  Run all checks                                                      */
/* ------------------------------------------------------------------ */

async function runAudit(url) {
  const allChecks = { technical: [], onpage: [], social: [], performance: [] };

  setLoader("Fetching page content...");

  /* Fetch HTML via proxy */
  let doc = null;
  let fetchOk = false;
  try {
    const data = await proxyFetch(url);
    if (data.contents) {
      doc = parseHtml(data.contents);
      fetchOk = true;
    }
  } catch (err) {
    console.warn("Proxy fetch error:", err);
  }

  /* Technical SEO */
  setLoader("Running technical SEO checks...");
  allChecks.technical.push(checkHttps(url));
  allChecks.technical.push(await checkRobots(url));
  allChecks.technical.push(await checkSitemap(url));
  if (doc) {
    allChecks.technical.push(checkCanonical(doc));
    allChecks.technical.push(checkViewport(doc));
    allChecks.technical.push(await checkFavicon(url, doc));
  } else {
    ["Canonical Tag Present", "Viewport Meta Tag", "Favicon Present"].forEach(label => {
      allChecks.technical.push({ label, status: "warn", value: "Could not fetch page HTML", tip: "Check your page manually." });
    });
  }
  allChecks.technical.push(await check404(url));

  /* On-Page SEO */
  setLoader("Analyzing on-page SEO...");
  if (doc) {
    allChecks.onpage.push(checkTitle(doc));
    allChecks.onpage.push(checkDescription(doc));
    allChecks.onpage.push(checkH1(doc));
    allChecks.onpage.push(checkImages(doc));
    allChecks.onpage.push(checkWordCount(doc));
    allChecks.onpage.push(checkInternalLinks(doc, url));
  } else {
    ["Meta Title", "Meta Description", "H1 Tag", "Image Alt Text", "Word Count", "Internal Links"].forEach(label => {
      allChecks.onpage.push({ label, status: "warn", value: "Could not fetch page HTML", tip: "Check your page manually." });
    });
  }

  /* Social and Schema */
  setLoader("Checking social and schema tags...");
  if (doc) {
    allChecks.social.push(checkOpenGraph(doc));
    allChecks.social.push(checkTwitterCard(doc));
    allChecks.social.push(checkSchema(doc));
  } else {
    ["Open Graph Tags", "Twitter Card Tags", "Schema Markup"].forEach(label => {
      allChecks.social.push({ label, status: "warn", value: "Could not fetch page HTML", tip: "Check your page manually." });
    });
  }

  /* Performance */
  setLoader("Running PageSpeed Insights (this may take 10-20 seconds)...");
  const psiResults = await checkPageSpeed(url);
  allChecks.performance.push(...psiResults);

  return allChecks;
}

/* ------------------------------------------------------------------ */
/*  Score calculation                                                   */
/* ------------------------------------------------------------------ */

function calcScore(checks) {
  const all = [
    ...checks.technical,
    ...checks.onpage,
    ...checks.social,
    ...checks.performance,
  ];
  const total = all.length;
  let pts = 0;
  let pass = 0, warn = 0, fail = 0;
  all.forEach(c => {
    if      (c.status === "pass") { pts += 1;   pass++; }
    else if (c.status === "warn") { pts += 0.5; warn++; }
    else if (c.status === "info") { pts += 1;   pass++; }
    else                          { fail++; }
  });
  return {
    score: Math.round((pts / total) * 100),
    pass, warn, fail, total,
  };
}

/* ------------------------------------------------------------------ */
/*  Rendering                                                           */
/* ------------------------------------------------------------------ */

function statusHtml(status) {
  const map = {
    pass: { cls: "st-pass", text: "&#10003;" },
    fail: { cls: "st-fail", text: "&#10007;" },
    warn: { cls: "st-warn", text: "!" },
    info: { cls: "st-info", text: "i" },
  };
  const { cls, text } = map[status] || map.info;
  return '<div class="check-status ' + cls + '">' + text + "</div>";
}

function checkRowHtml(check) {
  const tipClass = check.status === "fail" ? "tip-red" : "";
  return (
    '<div class="check-row">' +
      statusHtml(check.status) +
      '<div class="check-body">' +
        '<div class="check-label">' + escHtml(check.label) + "</div>" +
        '<div class="check-value">' + escHtml(check.value || "") + "</div>" +
        (check.tip ? '<div class="check-tip ' + tipClass + '">' + escHtml(check.tip) + "</div>" : "") +
      "</div>" +
    "</div>"
  );
}

function sectionHtml(id, title, icon, checks) {
  const pass  = checks.filter(c => c.status === "pass" || c.status === "info").length;
  const total = checks.length;
  const ratio = pass / total;
  const tallyClass = ratio === 1 ? "tally-good" : ratio >= 0.6 ? "tally-mid" : "tally-bad";
  return (
    '<div class="section-card">' +
      '<div class="section-head">' +
        '<div class="section-icon">' + icon + "</div>" +
        "<h3>" + title + "</h3>" +
        '<span class="section-tally ' + tallyClass + '">' + pass + "/" + total + " passed</span>" +
      "</div>" +
      checks.map(checkRowHtml).join("") +
    "</div>"
  );
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderResults(url, checks) {
  const { score, pass, warn, fail } = calcScore(checks);

  // SVG ring: circumference = 2 * PI * 46 = ~289
  const circ  = 289;
  const offset = circ - (score / 100) * circ;
  const ring   = document.getElementById("score-ring");
  ring.style.strokeDashoffset = offset;
  ring.style.stroke = score >= 80 ? "#0d9e6e" : score >= 50 ? "#c97d0a" : "#d63b3b";

  document.getElementById("score-num").textContent = score;
  document.getElementById("score-url").textContent = url;

  const rating = score >= 80 ? "Good SEO Health" : score >= 50 ? "Needs Improvement" : "Poor SEO Health";
  document.getElementById("score-rating").textContent = rating;

  document.getElementById("stat-pass").textContent = pass + " passed";
  document.getElementById("stat-warn").textContent = warn + " warnings";
  document.getElementById("stat-fail").textContent = fail + " failed";

  document.getElementById("section-technical").innerHTML = sectionHtml("technical", "Technical SEO", "&#128270;", checks.technical);
  document.getElementById("section-onpage").innerHTML    = sectionHtml("onpage",    "On-Page SEO",   "&#128196;", checks.onpage);
  document.getElementById("section-social").innerHTML    = sectionHtml("social",    "Social and Schema", "&#128279;", checks.social);
  document.getElementById("section-perf").innerHTML      = sectionHtml("perf",      "Performance",   "&#9889;",   checks.performance);
}

/* ------------------------------------------------------------------ */
/*  CSV export                                                          */
/* ------------------------------------------------------------------ */

function exportCsv(url, checks) {
  const rows = [["Section", "Check", "Status", "Value", "Fix Tip"]];
  const sections = { technical: "Technical SEO", onpage: "On-Page SEO", social: "Social and Schema", performance: "Performance" };
  Object.entries(sections).forEach(([key, label]) => {
    (checks[key] || []).forEach(c => {
      rows.push([
        label,
        c.label,
        c.status.toUpperCase(),
        c.value || "",
        c.tip  || "",
      ]);
    });
  });
  const csv  = rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const a    = document.createElement("a");
  a.href     = URL.createObjectURL(blob);
  a.download = "seo-audit-" + new URL(url).hostname + ".csv";
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ------------------------------------------------------------------ */
/*  UI helpers                                                          */
/* ------------------------------------------------------------------ */

function setLoader(msg) {
  loaderMsg.textContent = msg;
}

function showLoader() {
  loader.style.display  = "block";
  results.style.display = "none";
  errorBox.style.display = "none";
}

function hideLoader() {
  loader.style.display = "none";
}

function showResults() {
  results.style.display = "block";
  results.scrollIntoView({ behavior: "smooth", block: "start" });
}

function showError(msg) {
  errorBox.textContent   = msg;
  errorBox.style.display = "block";
  loader.style.display   = "none";
}

function resetForm() {
  urlInput.value         = "";
  results.style.display  = "none";
  errorBox.style.display = "none";
  urlInput.focus();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ------------------------------------------------------------------ */
/*  Main entry point                                                    */
/* ------------------------------------------------------------------ */

let lastChecks = null;
let lastUrl    = null;

async function handleAudit() {
  const raw = urlInput.value;
  const url = normalizeUrl(raw);

  if (!url) {
    showError("Please enter a valid website URL (e.g. https://example.com).");
    return;
  }

  auditBtn.disabled = true;
  showLoader();
  setLoader("Starting audit...");

  try {
    const checks = await runAudit(url);
    lastChecks = checks;
    lastUrl    = url;
    renderResults(url, checks);
    hideLoader();
    showResults();
  } catch (err) {
    showError("Audit failed: " + err.message + ". Please check the URL and try again.");
  } finally {
    auditBtn.disabled = false;
  }
}

/* ------------------------------------------------------------------ */
/*  Event listeners                                                     */
/* ------------------------------------------------------------------ */

auditBtn.addEventListener("click", handleAudit);

urlInput.addEventListener("keydown", e => {
  if (e.key === "Enter") handleAudit();
});

document.getElementById("reset-btn").addEventListener("click", resetForm);

document.getElementById("export-btn").addEventListener("click", () => {
  if (lastChecks && lastUrl) exportCsv(lastUrl, lastChecks);
});

