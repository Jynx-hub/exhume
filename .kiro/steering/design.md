---
inclusion: fileMatch
fileMatchPattern: "app/**"
---

# Design rules

These rules apply to every file under `app/`. Follow them strictly; never invent visual conventions not listed here.

## Palette

- Background: `--bg: #0b0b0f`
- Foreground: `--fg: #e8e6e3`
- Muted foreground: `--fg-muted: #9a98a3`
- Accent: `--accent: #E9A23B`, use **only** on (1) the cause of death on autopsy pages, (2) the single filled primary button per view, and (3) focus rings. Nowhere else.
- Primary button text: `#0b0b0f` on the accent background.
- Secondary buttons: plain text or a 1 px alpha border `rgb(255 255 255 / 0.14)`.

## Badges and status labels

- Status badges (lapsed, expired, abandoned) and the "Sample record" badge: neutral, `--fg-muted` text with a 1 px alpha border and no coloured background.
- Statute labels (§101, §102, §103, §112): `--fg`, not red.
- Never invent a coloured badge for anything not listed here.

## Typography

- Display and headings: EB Garamond, weight 700.
- Body: Source Serif 4, weight 400 and 600.
- Buttons and inputs: `font: inherit`.
- Dates and counts: `font-variant-numeric: tabular-nums`.
- Headings: `text-wrap: balance`.
- All heading and label text: sentence case. No text-transform uppercase, no all-caps, no letter-spacing small caps.

## No-list

Never use any of the following:
- Em dashes in UI copy, use a comma, colon, or rephrased wording instead.
- Glows, drop shadows, or blur effects on any element.
- Eyebrow pills, decorative icons before headings, or icon cards.
- Fade-in or slide-in animations. The only animation allowed is `button:active { scale: 0.97 }` with `transition: scale 150ms ease-out`.
- Emoji in UI copy.
- Invented statistics or patent data. Never display a number or patent fact that is not read from real or fixture data.
- Box borders around text sections (use spacing to group content instead).

## Surfaces

- Quoted claim text: subtle `--bg-raised` background, 2 px left border, padding. No other bordered cards.
- Sections group by spacing only.

## Disclaimer

Every page that shows an autopsy report must include the disclaimer line: "This report is research support, not legal advice." Place it as a plain muted line directly under the certificate header with no coloured box or warning icon.

## Sample record badge

Any search result or detail page whose patent has `sample: true` must show a "Sample record" badge. It is a neutral badge as described above. It must be visible and unambiguous.

## Invented data

The UI must never display patent numbers, titles, or statistics that are not read from an actual data source (fixture or live). Do not hardcode example values in rendered output.
