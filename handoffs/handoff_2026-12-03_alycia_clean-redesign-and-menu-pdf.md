# Handoff: Clean redesign, welcome steps, How it works page, menu PDF upload

**Name:** Alycia
**Date:** 2026-12-03
**AI tool used:** Claude
**Branch:** claude/project-thread-8zyaeh

## Summary
Alycia felt the site "looked really AI". This session gave every page a calm, minimal look using her color reference
(cream, sage, dark olive, charcoal), one font, and no emojis. It also added the required first-visit steps
(cross-contamination disclosure, then Diner or Restaurant), a new "How it works" page, and a menu PDF upload for restaurants.

## Work done
- **One look everywhere:** new `css/styles.css`. One font (Lora, from Google Fonts) for headings, text, buttons and forms.
  Palette lives in `:root`: cream `#f3f1e7`, olive `#4c5a3f`, sage `#a3b39a`, charcoal `#2f302b`. Flat cards, thin lines, no shadows.
- **No emojis:** removed every emoji (allergen icons in `js/data.js`, nav icons, page headings, check marks, warning signs).
  Star ratings now show as "4.5 / 5". The phone menu button says "Menu".
- **Same header on all 8 pages,** with the new "How it works" link. Footer now has "Allergy disclosure" and
  "Switch diner / restaurant" links.
- **Welcome steps (every page, first visit only)** in `js/common.js`:
  1. Cross-contamination disclosure. The visitor must tick "I have read and understand" before Continue works.
  2. "How will you use TrustBites?" Diner or Restaurant.
  3. Then they are sent to `trust.html` and have the full site.
  Both answers are saved in the browser (`trustbites.disclosureAccepted`, `trustbites.role`), so returning visitors skip it.
  Elements with `data-role-only="diner"` or `"restaurant"` only show for that choice (used on the home page buttons).
- **New page `trust.html`** ("Why trust TrustBites / How it works"): why you can trust it, the key numbers (moved from the
  home page), step-by-step for diners and for restaurants, and "What we don't promise".
- **Home page simplified:** headline, search, one button row that depends on diner/restaurant, three short points.
- **Menu PDF upload** on `list-restaurant.html`, code in `js/menu-pdf.js`:
  - Uses pdf.js (Mozilla, loaded from cdnjs only when someone uploads) to read the PDF's text in the browser.
  - Finds lines that end in a price, treats them as dishes, and uses the lines under them as descriptions. Skips section headings.
  - Guesses allergens from keywords (cheese = milk, shrimp = shellfish, bun = wheat + gluten, and so on), respects
    "GF", "gluten-free", "vegan", "corn tortillas", and ticks "can be made without" for phrases like "gluten-free bun available".
  - Fills in the dish forms so the restaurant can check and fix everything before publishing.
  - `samples/sample-menu.pdf` is a made-up 2-page menu for demos. Tested: it finds all 13 dishes with prices.

## Files changed
| File | What changed |
|------|--------------|
| `css/styles.css` | Rewritten: palette, one font, minimal style, welcome step and upload styles |
| `js/common.js` | Welcome steps (disclosure, then role), role-based display, removed emoji text |
| `js/menu-pdf.js` | New: reads a menu PDF and turns it into dishes |
| `js/list-restaurant.js` | PDF upload, drag and drop, dishes can be pre-filled |
| `js/data.js`, `js/find.js`, `js/restaurant.js` | Removed emojis, rating as "x / 5" |
| `trust.html` | New "Why trust TrustBites / How it works" page |
| `index.html` | Simpler home page, old disclaimer box removed (the welcome step replaces it) |
| All other pages | New shared header and footer, Lora font link, emojis removed |
| `samples/sample-menu.pdf` | New sample menu for testing the upload |
| `README.md` | Pages table and design rules updated |

`chloe-home.html` was not touched.

## Decisions and reasoning
- **Decision:** Brand name stays **TrustBites** (main was renamed in PR #6).
- **Decision:** One serif font (Lora) for everything.
  **Why:** Alycia asked for one consistent font, and her reference uses an elegant serif. Lora stays readable at small sizes.
- **Decision:** Read PDFs in the browser with pdf.js.
  **Why:** There is no server or database yet. **Rejected:** sending PDFs to an AI service (needs a backend and an API key).
- **Decision:** Allergen detection only suggests; the restaurant confirms. **Why:** a wrong "no allergens" would be unsafe.

## Open issues / blockers
- Scanned/photo menus have no text, so they can't be read yet (would need OCR, for example Tesseract.js). The page says so.
- Unusual menu layouts (two columns, prices before names) may be read imperfectly. The restaurant can edit or remove dishes.
- Everything is still saved only in the visitor's own browser.

## Next steps
1. Review the Netlify deploy preview on the PR and merge if the team likes it.
2. Try the upload with a real (permission-given) menu PDF from one of the interviewed restaurants.
3. Optional: OCR for scanned menus, and a backend so profiles are shared between visitors.

## Notes for the next AI session
- Plain HTML/CSS/JS, no build step. Run locally with `python3 -m http.server` in the repo folder and open http://localhost:8000.
- To see the welcome steps again: footer links, or clear the site's data in the browser (localStorage).
- Live site: https://imaginative-pixie-afea43.netlify.app (deploys from main). Netlify builds a preview for each PR.
- Header and footer are copied into every page. Change them in all 9 pages (not `chloe-home.html`).
