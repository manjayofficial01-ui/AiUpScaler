/**
 * Design-audit evidence capture for Ai_UpScaler.
 * Drives the running dev server (http://localhost:3000) with the system Chrome
 * and saves screenshots + a measurements JSON to artifacts/audit/.
 *
 * Usage: node scripts/audit-capture.mjs
 */
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const BASE = process.env.AUDIT_URL ?? "http://localhost:3000";
const OUT = resolve(process.env.AUDIT_OUT ?? "artifacts/audit");
const MEASURE_ONLY = process.env.AUDIT_MEASURE_ONLY === "1";
const FAST = process.env.AUDIT_FAST === "1";
mkdirSync(OUT, { recursive: true });

const CHROME =
  process.env.AUDIT_CHROME ??
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const FIXTURE = resolve("scripts/fixtures/portrait.jpg");

/** Upload the fixture image until the studio registers the frame. */
async function loadSample(page) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const loaded = await page
      .waitForFunction(() => /configuration/i.test(document.body.innerText), {
        timeout: 6000,
      })
      .then(() => true)
      .catch(() => false);
    if (loaded) return;
    await page.locator('input[type="file"]').first().setInputFiles(FIXTURE);
    await wait(1500);
  }
  throw new Error("fixture frame never loaded — hydration or upload failure");
}

const MEASURE = () => {
  const relLum = (r, g, b) => {
    const f = (c) => {
      c /= 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const parse = (s) => {
    const m = s.match(/rgba?\(([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\)/);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
  };
  const composite = (fg, bg) => {
    const a = fg.a;
    return {
      r: fg.r * a + bg.r * (1 - a),
      g: fg.g * a + bg.g * (1 - a),
      b: fg.b * a + bg.b * (1 - a),
      a: 1,
    };
  };
  const ratio = (f, b) => {
    const L1 = relLum(f.r, f.g, f.b);
    const L2 = relLum(b.r, b.g, b.b);
    const [hi, lo] = L1 >= L2 ? [L1, L2] : [L2, L1];
    return (hi + 0.05) / (lo + 0.05);
  };
  const effectiveBg = (el, overHex) => {
    let acc = parse(overHex);
    if (!acc) acc = { r: 7, g: 7, b: 10, a: 1 };
    let node = el;
    const chain = [];
    while (node && node.nodeType === 1) {
      chain.unshift(node);
      node = node.parentElement;
    }
    for (const n of chain) {
      const bg = parse(getComputedStyle(n).backgroundColor);
      if (bg && bg.a > 0) acc = composite(bg, acc);
      if (bg && bg.a >= 1) break;
    }
    return acc;
  };
  const textColor = (el) => {
    let node = el;
    while (node && node.nodeType === 1) {
      const c = parse(getComputedStyle(node).color);
      if (c && c.a > 0) return c.a >= 1 ? c : { ...c, a: 1 };
      node = node.parentElement;
    }
    return null;
  };

  // --- font-size census (elements with direct text nodes) ---
  const sizeCount = {};
  const tiny = [];
  for (const el of document.querySelectorAll("body *")) {
    const hasText = [...el.childNodes].some(
      (n) => n.nodeType === 3 && n.textContent.trim().length > 0,
    );
    if (!hasText) continue;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) continue;
    const rect = el.getBoundingClientRect();
    if (!rect.width && !rect.height) continue;
    sizeCount[cs.fontSize] = (sizeCount[cs.fontSize] ?? 0) + 1;
    const px = parseFloat(cs.fontSize);
    if (px < 10 && tiny.length < 40) {
      tiny.push({
        size: cs.fontSize,
        text: el.textContent.trim().slice(0, 60),
        color: cs.color,
        where: [...el.classList].slice(0, 4).join(" "),
      });
    }
  }

  // --- contrast probes on real elements ---
  const probe = (selector, label, textMatch) => {
    const candidates = [...document.querySelectorAll(selector)];
    const el =
      candidates.find((c) => textMatch && c.textContent.includes(textMatch)) ??
      (textMatch ? null : candidates[0]);
    if (!el) return { label, selector, missing: true };
    const fg = textColor(el);
    const rect = el.getBoundingClientRect();
    if (!fg) return { label, selector, missing: true };
    const overStudio = ratio(fg, effectiveBg(el, "#07070a"));
    const overMidGray = ratio(fg, effectiveBg(el, "#808080"));
    return {
      label,
      selector,
      text: el.textContent.trim().slice(0, 40),
      fontSize: getComputedStyle(el).fontSize,
      fontWeight: getComputedStyle(el).fontWeight,
      ratioStudio: +overStudio.toFixed(2),
      ratioOverMidGray: +overMidGray.toFixed(2),
      rect: { w: Math.round(rect.width), h: Math.round(rect.height) },
    };
  };

  const contrasts = [
    probe('header span', "TopBar wordmark", "AI_UPSCALER"),
    probe('header span', "TopBar 4K badge (8px)", "4K"),
    probe('header span[title]', "Version chip", null),
    probe('header span', "TopBar tagline 8px", "UPSCALE STUDIO"),
    probe("h1", "DropZone h1", null),
    probe("aside p", "DropZone/Inspector body", "Restore structure with the faithful"),
    probe("span", "DropZone kicker 9px", "Or try a sample frame"),
    probe("span", "DropZone format line 9px", "no file cap"),
    probe("aside p", "Inspector idle body 11px", "Drop a frame onto the canvas"),
    probe("aside p", "Inspector kicker 9px", "Faithful — structure"),
    probe("aside p", "Inspector engines body 10px", "Creative — generative"),
    probe("aside p", "AiPanel footnote 9px", "Works with OpenAI"),
    probe("section p", "Filmstrip empty 10px", "Uploaded frames appear here"),
    probe("button span", "Primary CTA label", "Browse files"),
    probe("button span", "Secondary CTA label", "Add to batch"),
    probe("button span", "Filmstrip header label 9px", "Batch queue"),
  ];

  // --- target-size census ---
  const smallTargets = [];
  const sub44Targets = [];
  const clickables = document.querySelectorAll(
    'button, [role="button"], [role="tab"], [role="separator"][tabindex], a[href], input[type="checkbox"], input[type="radio"]',
  );
  for (const el of clickables) {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") continue;
    if (el.closest('[aria-hidden="true"]')) continue;
    const rect = el.getBoundingClientRect();
    if (!rect.width && !rect.height) continue;
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    const label =
      el.getAttribute("aria-label") ??
      el.textContent.trim().slice(0, 30) ??
      el.getAttribute("title") ??
      "(unlabelled)";
    if (w < 24 || h < 24) smallTargets.push({ label, w, h, tag: el.tagName.toLowerCase() });
    if (w < 44 || h < 44) sub44Targets.push({ label, w, h, tag: el.tagName.toLowerCase() });
  }

  // --- landmarks & headings ---
  const landmarks = ["header", "main", "aside", "nav", "footer"].map((tag) => ({
    tag,
    count: document.querySelectorAll(tag).length,
  }));
  const headings = [...document.querySelectorAll("h1,h2,h3,h4")].map((h) => ({
    tag: h.tagName,
    text: h.textContent.trim().slice(0, 50),
  }));
  const sections = document.querySelectorAll("section").length;

  // --- horizontal overflow ---
  const scroll = document.scrollingElement;
  const overflowX = scroll.scrollWidth > scroll.clientWidth + 1;

  // --- deterministic gate metrics ---
  const sectionFor = (text) =>
    [...document.querySelectorAll("aside section")].find((section) => section.textContent.includes(text));
  const heading = sectionFor("AI provider")?.querySelector("h2");
  const headingSection = heading?.closest("section");
  const grid = sectionFor("AI provider")?.querySelector(".grid");
  const radiusSamples = [...document.querySelectorAll("aside button")]
    .slice(0, 8)
    .map((el) => getComputedStyle(el).borderRadius);
  const gateMetrics = {
    heading: heading
      ? {
          text: heading.textContent.trim(),
          marginTop: getComputedStyle(heading).marginTop,
          marginBottom: getComputedStyle(heading).marginBottom,
          sectionPaddingTop: headingSection ? getComputedStyle(headingSection).paddingTop : null,
          sectionRowGap: headingSection ? getComputedStyle(headingSection).rowGap : null,
        }
      : null,
    providerGrid: grid
      ? {
          gap: getComputedStyle(grid).gap,
          parentPadding: getComputedStyle(grid.parentElement).padding,
        }
      : null,
    radii: radiusSamples,
    offScaleLengths: [...document.querySelectorAll("body *")]
      .flatMap((el) => {
        const cs = getComputedStyle(el);
        return [cs.marginTop, cs.marginBottom, cs.paddingTop, cs.paddingBottom, cs.gap, cs.rowGap, cs.columnGap];
      })
      .filter((value) => value && value.endsWith("px") && !["0px", "4px", "8px", "12px", "16px", "24px", "32px", "48px", "64px", "96px", "128px"].includes(value))
      .reduce((acc, value) => {
        acc[value] = (acc[value] ?? 0) + 1;
        return acc;
      }, {}),
  };

  // --- document metrics ---
  const body = getComputedStyle(document.body);
  return {
    gateMetrics,
    url: location.href,
    viewport: { w: innerWidth, h: innerHeight },
    fontSizeCensus: sizeCount,
    tinyText: tiny,
    contrasts,
    smallTargets: smallTargets.slice(0, 40),
    smallTargetCount: smallTargets.length,
    sub44Targets: sub44Targets.slice(0, 40),
    sub44TargetCount: sub44Targets.length,
    landmarks,
    headings,
    sections,
    overflowX,
    scrollWidth: scroll.scrollWidth,
    clientWidth: scroll.clientWidth,
    bodyFont: body.fontSize,
    devServer: !!document.querySelector("nextjs-portal"),
  };
};

const TAB_WALK = () => {
  const stops = [];
  const walk = (n) => {
    for (let i = 0; i < n; i += 1) {
      document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
      // real tab happens via CDP later; this helper only used with page.keyboard
      break;
    }
  };
  void walk;
  return stops;
};

const run = async () => {
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--force-color-profile=srgb", "--hide-scrollbars"],
  });
  const report = { desktop: {}, mobile: {}, tiny: {}, notes: {} };

  if (MEASURE_ONLY) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(BASE, { waitUntil: "load", timeout: 90000 });
    await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
    await loadSample(page);
    await wait(600);
    report.desktop.measurements = await page.evaluate(MEASURE);
    await ctx.close();

    const mctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const mpage = await mctx.newPage();
    await mpage.goto(BASE, { waitUntil: "load", timeout: 90000 });
    await mpage.addStyleTag({ content: "nextjs-portal{display:none!important}" });
    await loadSample(mpage);
    await wait(600);
    report.mobile.measurements = await mpage.evaluate(MEASURE);
    await mpage.setViewportSize({ width: 320, height: 700 });
    await wait(400);
    report.tiny.measurements = await mpage.evaluate(MEASURE);
    await mctx.close();

    await browser.close();
    writeFileSync(`${OUT}/gate-metrics.json`, JSON.stringify(report, null, 2));
    console.log("measurement complete ->", OUT);
    return;
  }

  // ---------------- DESKTOP 1440x900 ----------------
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") (report.notes.consoleErrors ??= []).push(msg.text());
  });

  await page.goto(BASE, { waitUntil: "load", timeout: 90000 });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await wait(1200);
  await page.screenshot({ path: `${OUT}/desktop-empty.png` });

  // Load the portrait sample (retry until hydration registers the click)
  await loadSample(page);
  await wait(900);
  await page.screenshot({ path: `${OUT}/desktop-loaded.png` });
  report.desktop.measurements = await page.evaluate(MEASURE);

  // Kick off an upscale (on-device engine)
  await page.getByRole("button", { name: /Upscale to 4K/i }).first().click();
  await wait(500);
  await page.screenshot({ path: `${OUT}/desktop-processing.png` });
  await page
    .waitForFunction(() => /\bdone\b/i.test(document.body.innerText), null, {
      timeout: FAST ? 6000 : 180000,
    })
    .catch(() => (report.notes.upscaleTimeout = true));
  await wait(700);
  await page.screenshot({ path: `${OUT}/desktop-split-done.png` });

  // Export menu open
  await page.getByRole("button", { name: /Export/i }).first().click();
  await wait(400);
  await page.screenshot({ path: `${OUT}/desktop-export-open.png` });
  await page.keyboard.press("Escape");

  // Creative engine
  await page.getByRole("button", { name: "Creative" }).first().click();
  await wait(500);
  await page.screenshot({ path: `${OUT}/desktop-creative.png` });
  await page.getByRole("button", { name: "Faithful" }).first().click();
  await wait(300);

  // Crop tool via keyboard 'c'
  await page.mouse.click(600, 400);
  await page.keyboard.press("c");
  await wait(500);
  await page.screenshot({ path: `${OUT}/desktop-crop.png` });
  await page.keyboard.press("Escape");
  await page.keyboard.press("c");
  await wait(200);

  // 200% zoom via keyboard '2'
  await page.keyboard.press("2");
  await wait(400);
  await page.screenshot({ path: `${OUT}/desktop-zoom-200.png` });
  await page.keyboard.press("0");
  await wait(300);

  // Tab-order + focus visibility
  const tabStops = [];
  for (let i = 0; i < 14; i += 1) {
    await page.keyboard.press("Tab");
    await wait(80);
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return { i: null, label: "(body)" };
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        label:
          el.getAttribute("aria-label") ??
          el.textContent.trim().slice(0, 36) ??
          el.tagName,
        tag: el.tagName.toLowerCase(),
        outline: cs.outlineStyle !== "none" ? `${cs.outlineWidth} ${cs.outlineStyle}` : "none",
        boxShadow: cs.boxShadow !== "none" && cs.boxShadow.includes("inset") ? "inset" : undefined,
        rect: { w: Math.round(rect.width), h: Math.round(rect.height) },
        focusVisibleMatches: el.matches(":focus-visible"),
      };
    });
    stop.i = i;
    tabStops.push(stop);
    if (i === 5 || i === 12) {
      await page.screenshot({ path: `${OUT}/desktop-focus-tab${i}.png` });
    }
  }
  report.desktop.tabStops = tabStops;

  // Text-spacing override (WCAG 1.4.12) smoke test
  await page.addStyleTag({
    content: `* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }`,
  });
  await wait(400);
  await page.screenshot({ path: `${OUT}/desktop-text-spacing.png` });
  report.desktop.textSpacingOverflow = await page.evaluate(() => {
    const scroll = document.scrollingElement;
    return { overflowX: scroll.scrollWidth > scroll.clientWidth + 1 };
  });

  // 200% page zoom emulation (1.4.4) — CDP page scale
  try {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 2 });
    await wait(500);
    report.desktop.zoom200 = await page.evaluate(() => {
      const scroll = document.scrollingElement;
      const overflowX = scroll.scrollWidth > scroll.clientWidth + 1;
      // The inspector toggle is display:none on desktop, so measure the visible
      // Export control specifically instead of relying on DOM order.
      const btn = document.querySelector('button[aria-haspopup="menu"]');
      const r = btn ? btn.getBoundingClientRect() : null;
      return {
        overflowX,
        primaryVisible: !!r && r.width > 0 && r.height > 0,
        rect: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
      };
    });
    await page.screenshot({ path: `${OUT}/desktop-zoom200-page.png` });
    await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
  } catch (e) {
    report.notes.cdpZoom = String(e).slice(0, 120);
  }

  await ctx.close();

  // ---------------- MOBILE 390x844 ----------------
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mpage = await mctx.newPage();
  mpage.on("pageerror", (err) => (report.notes.pageErrors ??= []).push(String(err).slice(0, 200)));
  await mpage.goto(BASE, { waitUntil: "load", timeout: 90000 });
  await mpage.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await wait(2500);
  await mpage.screenshot({ path: `${OUT}/mobile-empty.png` });
  report.mobile.measurements = await mpage.evaluate(MEASURE);

  await loadSample(mpage);
  await wait(800);
  await mpage.screenshot({ path: `${OUT}/mobile-loaded.png` });

  // Close drawer → viewport-only, then reopen (drawer closed by default)
  const drawerOpen = await mpage.evaluate(() => {
    const a = document.querySelector("aside");
    if (!a) return false;
    const r = a.getBoundingClientRect();
    return r.left < innerWidth && r.right > 0;
  });
  if (drawerOpen) {
    await mpage.getByRole("button", { name: "Close inspector" }).click();
    await wait(500);
    await mpage.screenshot({ path: `${OUT}/mobile-canvas.png` });
  } else {
    await mpage.screenshot({ path: `${OUT}/mobile-canvas.png` });
    await mpage.getByRole("button", { name: "Open inspector" }).click();
    await wait(600);
  }
  await mpage.screenshot({ path: `${OUT}/mobile-drawer.png` });

  // 320px reflow (WCAG 1.4.10)
  await mpage.setViewportSize({ width: 320, height: 700 });
  await wait(600);
  report.tiny.measurements = await mpage.evaluate(MEASURE);
  report.tiny.overflowX = await mpage.evaluate(
    () => document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth + 1,
  );
  await mpage.screenshot({ path: `${OUT}/tiny-320.png` });
  await mctx.close();

  // Manifest + SW presence
  const pctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const ppage = await pctx.newPage();
  const response = await ppage.goto(`${BASE}/manifest.webmanifest`, { waitUntil: "load" });
  report.notes.manifest = await response.json().catch(() => null);
  const sw = await ppage.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return "unsupported";
    const reg = await navigator.serviceWorker.getRegistration();
    return reg ? reg.active?.scriptURL ?? "registered" : "not-registered";
  }).catch(() => "error");
  report.notes.serviceWorker = sw;
  report.notes.windowControlsOverlaySupport = await ppage.evaluate(
    () => "windowControlsOverlay" in navigator,
  );
  await pctx.close();

  await browser.close();
  writeFileSync(`${OUT}/measurements.json`, JSON.stringify(report, null, 2));
  console.log("capture complete ->", OUT);
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
