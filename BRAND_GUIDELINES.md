# BRANDORA — Phase 1: Brand Identity Guidelines

**Version:** 1.0  
**Scope:** Phase 1 Brand Identity System (Strategy, Logo Architecture, Colour System, Typography, and Brand Applications)  
**Tagline:** *Discover. Compare. Connect. Shop.*

---

## 1. Company Overview & Brand Strategy

### 1.1 Vision & Purpose
**BRANDORA** is a global brand discovery and shopping technology platform where customers can discover authentic brands, explore curated products, compare verified offers, and visit official brand websites — all in one unified destination.

### 1.2 Ecosystem & Audiences
BRANDORA operates as a high-trust global marketplace layer connecting five core constituencies:

| Audience | Core Value Proposition | Brand Experience Cue |
| :--- | :--- | :--- |
| **Online Shoppers** | Discover global and emerging labels, compare verified pricing/offers, and shop directly from official sources. | Effortless clarity, calm minimalism, zero visual clutter. |
| **Global Brands** | Present flagship collections in a prestige, editorial-grade environment alongside direct official-site routing. | Precision, luxury-compatible restraint, brand respect. |
| **Small Businesses** | Gain international visibility and credible placement on equal footing with established global houses. | Approachable authority, fair comparison hierarchy. |
| **Advertisers** | Reach high-intent discovery audiences through native, non-intrusive, brand-safe placements. | Clean performance metrics, structured visual framing. |
| **Product Discovery Audiences** | Explore trends, category benchmarks, and curated edits across borders. | Intelligent curation, editorial confidence. |

### 1.3 Brand Positioning & Personality
BRANDORA looks and feels like an established international technology company at the intersection of **Apple’s hardware clarity**, **Stripe’s geometric infrastructure precision**, **Google’s effortless usability**, and **modern luxury marketplace editorial restraint**.

* **Premium:** Generous negative space, deliberate typography, and restrained Champagne Gold (`#C9A45C`) accents.
* **Modern & Innovative:** Architectural geometry, high-clarity Cobalt (`#315CF5`) action cues, and native light/dark parity.
* **Trustworthy:** High-contrast legibility, verified official-source framing, and transparent comparison structure.
* **Global & Customer-Focused:** Universal geometric symbolism, language-neutral monogram, and human-centered hierarchy.

### 1.4 Verbal Identity & Tagline Usage
* **Primary Tagline:** `Discover. Compare. Connect. Shop.`
* **Inline Separated Format (Editorial / Lockups):** `DISCOVER · COMPARE · CONNECT · SHOP`
* **Tone of Voice:** Confident, concise, transparent, editorial. Avoid hype, excessive exclamation points, and discount-cliché language.

---

## 2. Logo & Monogram Architecture

### 2.1 Concept: The Brandora Portal-B
The **B Monogram** is constructed from two interlocking architectural modules on a strict `64 × 64` geometric grid:

1. **Upper Discovery Wing (`#315CF5` Cobalt):** Represents forward discovery, curation, and innovation. Separated by a crisp diagonal miter cut at the spine and a `3.6`-unit horizontal portal channel at the waist.
2. **Lower Foundation Anchor (`#111111` Obsidian / `#FFFFFF` Dark Mode):** Represents structural trust, global scale, and official brand authenticity. Slightly wider lower bowl creates natural optical stability.

**Why it works:**
* Zero shopping-cart or price-tag clichés.
* Immediately legible as **B** from `16 × 16 px` favicons up to architectural signage.
* Preserves its signature portal silhouette in 1-color monochrome black or white.

### 2.2 Logo Deliverables & Usage Matrix

| Deliverable | File | Intended Use |
| :--- | :--- | :--- |
| **Primary Logo (Light)** | [`logos/brandora-primary-light.svg`](logos/brandora-primary-light.svg) | Default horizontal lockup for light surfaces (`#FFFFFF`, `#F5F6F8`). |
| **Primary Logo (Dark)** | [`logos/brandora-primary-dark.svg`](logos/brandora-primary-dark.svg) | Horizontal lockup for dark UI, keynotes, and dark-mode headers (`#0B0D12`, `#111111`). |
| **Secondary Logo (Light)** | [`logos/brandora-secondary-light.svg`](logos/brandora-secondary-light.svg) | Vertical stacked lockup with Champagne Gold rule & tagline for brand covers, splash screens, and print. |
| **Secondary Logo (Dark)** | [`logos/brandora-secondary-dark.svg`](logos/brandora-secondary-dark.svg) | Vertical stacked lockup for dark presentation covers and dark splash screens. |
| **B Monogram (Light)** | [`logos/brandora-monogram.svg`](logos/brandora-monogram.svg) | Standalone icon for avatars, watermarks, compact headers, and loading indicators on light surfaces. |
| **B Monogram (Dark)** | [`logos/brandora-monogram-dark.svg`](logos/brandora-monogram-dark.svg) | Standalone icon on dark surfaces (`#4B74FF` + `#FFFFFF`). |
| **Black & White (Black)** | [`logos/brandora-bw-black.svg`](logos/brandora-bw-black.svg) | Pure `#111111` horizontal lockup for single-ink print, embossing, legal docs, and monochrome stamps. |
| **Black & White (White)** | [`logos/brandora-bw-white.svg`](logos/brandora-bw-white.svg) | Pure `#FFFFFF` horizontal lockup for photography overlays, Cobalt backgrounds, and dark apparel. |
| **Monogram Mono (Black/White)** | [`logos/brandora-monogram-mono-black.svg`](logos/brandora-monogram-mono-black.svg) / [`logos/brandora-monogram-mono-white.svg`](logos/brandora-monogram-mono-white.svg) | Single-color icon marks for foil stamping, engraving, and high-contrast overlays. |
| **Website Favicon** | [`logos/favicon.svg`](logos/favicon.svg) | Rounded-square `#315CF5` tile with optical-scaled white B monogram, tested down to `16 × 16 px`. |
| **Mobile App Icon** | [`logos/app-icon.svg`](logos/app-icon.svg) | `1024 × 1024` adaptive squircle icon with subtle depth lighting and centered white B monogram. |

### 2.3 Clear Space & Minimum Sizes
* **Clear Space (`X`):** Define `X` as the cap-height of the `BRANDORA` wordmark (or `0.5 ×` the height of the B monogram). Maintain at least **`1X` clear space** on all four sides of any lockup.
* **Minimum Digital Width:**
  * Primary Horizontal Lockup: `120 px` wide (`29 px` height)
  * Secondary Stacked Lockup: `140 px` wide
  * Standalone B Monogram: `16 × 16 px`
* **Minimum Print Width:**
  * Primary Horizontal Lockup: `30 mm`
  * Standalone B Monogram: `6 mm`

### 2.4 Logo Misuse Rules (Do Not)
* Do not stretch, skew, or alter the aspect ratio of the monogram or wordmark.
* Do not recolor the monogram with unapproved gradients, neon tones, or drop shadows.
* Do not replace the custom-drawn vector wordmark with unkerned system fonts.
* Do not place the light-mode Obsidian wordmark onto dark or busy photography without an overlay scrim.
* Do not rotate the monogram or insert generic e-commerce symbols around it.

---

## 3. Complete Colour System

Machine-readable tokens are available in [`tokens/brand-tokens.json`](tokens/brand-tokens.json) and [`tokens/brand-tokens.css`](tokens/brand-tokens.css).

### 3.1 Core Brand Palette

| Role | Token Name | Hex | RGB | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Primary Background** | `--brand-white` | `#FFFFFF` | `255, 255, 255` | Primary canvas, product cards, light-mode workspace |
| **Primary Text** | `--brand-obsidian` | `#111111` | `17, 17, 17` | Headlines, primary body copy, dark UI buttons |
| **Secondary Background** | `--brand-mist` | `#F5F6F8` | `245, 246, 248` | Section surfaces, input fields, subtle panels, table headers |
| **Primary Accent** | `--brand-cobalt` | `#315CF5` | `49, 92, 245` | Primary CTAs, active navigation, links, brand discovery highlights |
| **Premium Accent** | `--brand-gold` | `#C9A45C` | `201, 164, 92` | Verified brand seals, luxury edits, editorial dividers, premium badges |
| **Secondary Text** | `--brand-slate` | `#6B7280` | `107, 114, 128` | Subtitles, metadata, captions, placeholder labels |

### 3.2 Extended Surface, Border & Interactive States (Light Mode)

#### Backgrounds
* **Primary Canvas (`--bg-primary`):** `#FFFFFF`
* **Secondary Surface (`--bg-secondary`):** `#F5F6F8`
* **Tertiary / Hover Surface (`--bg-tertiary`):** `#ECEEF2`
* **Cobalt Soft Tint (`--bg-accent-soft`):** `#EEF2FF` (active filter pills, discovery tags)
* **Champagne Soft Tint (`--bg-gold-soft`):** `#FAF6EE` (verified partner badges, flagship labels)

#### Borders
* **Subtle Divider (`--border-subtle`):** `#ECEEF2`
* **Default Input / Card Border (`--border-default`):** `#E2E5EB`
* **Strong / Hover Border (`--border-strong`):** `#CBD0D9`
* **Focus Ring Border (`--border-focus`):** `#315CF5` (paired with `0 0 0 3px rgba(49, 92, 245, 0.24)`)
* **Premium Gold Hairline (`--border-gold`):** `rgba(201, 164, 92, 0.45)`

#### Buttons & Interactive States

| Variant | Default Background | Text | Border | Hover | Active |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Primary CTA (Cobalt)** | `#315CF5` | `#FFFFFF` | None | `#244CE0` | `#1B3EC2` |
| **Secondary Dark (Obsidian)** | `#111111` | `#FFFFFF` | None | `#262626` | `#000000` |
| **Secondary Subtle** | `#F5F6F8` | `#111111` | `#E2E5EB` | Bg `#ECEEF2` / Border `#CBD0D9` | `#E2E5EB` |
| **Ghost / Quiet** | `transparent` | `#111111` | None | `#F5F6F8` | `#ECEEF2` |
| **Premium Verified (Gold)** | `#C9A45C` | `#111111` | None | `#B58E44` | `#9E7935` |
| **Disabled** | `#F5F6F8` | `#9CA3AF` | `#ECEEF2` | — | — |

### 3.3 Dark Mode Colour System (`[data-theme="dark"]`)
BRANDORA’s dark mode avoids flat `#000000` voids in favor of calibrated deep slate-obsidian layers with lifted accent luminance for WCAG AA+ readability:

* **Primary Canvas (`--bg-primary`):** `#0B0D12`
* **Secondary Surface (`--bg-secondary`):** `#12151C`
* **Elevated / Card Surface (`--bg-elevated`):** `#161A23`
* **Tertiary / Hover Surface (`--bg-tertiary`):** `#1A1E28`
* **Primary Text (`--text-primary`):** `#F8FAFC`
* **Secondary Text (`--text-secondary`):** `#9CA3AF`
* **Tertiary Text (`--text-tertiary`):** `#6B7280`
* **Lifted Cobalt Accent (`--accent-primary`):** `#4B74FF` (Hover: `#5E84FF`; Solid CTA Fill: `#315CF5` -> Hover `#4B74FF`)
* **Lifted Champagne Gold (`--accent-gold`):** `#D4B26E` (Hover: `#E0C284`)
* **Borders:** Subtle `#1E2330` · Default `#2A3040` · Strong `#3C4459` · Focus `#4B74FF`

### 3.4 Semantic Status Colours
* **Success (In Stock / Verified Match):** `#10B981` (Light tint `#ECFDF5` / Dark tint `rgba(16, 185, 129, 0.14)`)
* **Warning (Limited Stock / Price Alert):** `#F59E0B` (Light tint `#FFFBEB` / Dark tint `rgba(245, 158, 11, 0.14)`)
* **Error (Unavailable / Validation):** `#EF4444` (Light tint `#FEF2F2` / Dark tint `rgba(239, 68, 68, 0.14)`)
* **Info (Official Redirect / New Arrival):** `#315CF5` (Light tint `#EEF2FF` / Dark tint `rgba(49, 92, 245, 0.16)`)

---

## 4. Typography System

### 4.1 Typeface Architecture
* **Display & Headings:** **Plus Jakarta Sans** (`600 SemiBold`, `700 Bold`) — Geometric clarity with subtle humanist warmth, echoing Stripe and modern luxury-tech editorial design. *(Approved geometric fallback: `Manrope`)*
* **Body & UI:** **Inter** (`400 Regular`, `500 Medium`, `600 SemiBold`) — Benchmark screen legibility across high-density product comparisons, pricing tables, and multi-language UI.
* **Buttons & Interactive Controls:** **Inter Medium (`500`)** — Crisp optical weight on `#315CF5`, `#111111`, and `#F5F6F8` button surfaces without visual bloat.
* **Tabular Data & Codes (Optional Utility):** **JetBrains Mono** / `font-variant-numeric: tabular-nums` on Inter for price comparisons, SKU codes, and analytics dashboards.

### 4.2 Complete Hierarchy & Scale

| Token | Role | Font | Size (`rem` / `px`) | Weight | Line Height | Letter Spacing |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `displayXL` | Hero / Keynote Title | Plus Jakarta Sans | `3.5rem` (`56px`) | `700` | `1.08` | `-0.03em` |
| `displayLG` | Feature / Campaign Headline | Plus Jakarta Sans | `2.75rem` (`44px`) | `700` | `1.12` | `-0.025em` |
| `h1` | Page / Section Title | Plus Jakarta Sans | `2.25rem` (`36px`) | `700` | `1.18` | `-0.02em` |
| `h2` | Major Category Heading | Plus Jakarta Sans | `1.75rem` (`28px`) | `600` | `1.24` | `-0.015em` |
| `h3` | Card Group / Panel Title | Plus Jakarta Sans | `1.375rem` (`22px`) | `600` | `1.30` | `-0.01em` |
| `h4` | Component / Card Heading | Plus Jakarta Sans | `1.125rem` (`18px`) | `600` | `1.38` | `-0.005em` |
| `bodyLG` | Editorial Intro / Lead Copy | Inter | `1.125rem` (`18px`) | `400` | `1.60` | `0em` |
| `bodyMD` | Default Body Copy | Inter | `1rem` (`16px`) | `400` | `1.60` | `0em` |
| `bodySM` | Secondary Copy / Descriptions | Inter | `0.875rem` (`14px`) | `400` | `1.55` | `0em` |
| `buttonLG` | Hero / Primary CTA | Inter | `1rem` (`16px`) | `500` | `1.25` | `-0.005em` |
| `buttonMD` | Standard UI Button | Inter | `0.875rem` (`14px`) | `500` | `1.25` | `0em` |
| `buttonSM` | Compact Pill / Table Action | Inter | `0.8125rem` (`13px`) | `500` | `1.20` | `+0.005em` |
| `caption` | Metadata / Price Source / Timestamp | Inter | `0.75rem` (`12px`) | `500` | `1.45` | `+0.01em` |
| `overline` | Eyebrow / Category Tag (Uppercase) | Inter | `0.6875rem` (`11px`) | `600` | `1.30` | `+0.10em` |

---

## 5. Brand Applications (10 Identity Mockups)

All 10 identity applications are visually rendered and inspectable in [`brand-book.html`](brand-book.html):

1. **Website Header:** Minimalist `64px` sticky identity bar on `#FFFFFF` with `1px solid #ECEEF2` bottom hairline, left-aligned Primary Logo, centered search pill (`#F5F6F8`), clean navigation links (`Discover`, `Brands`, `Compare`, `For Partners`), and right-aligned Cobalt CTA (`Get Started`).
2. **Website Favicon:** `16×16`, `32×32`, and `64×64` browser tab previews using [`logos/favicon.svg`](logos/favicon.svg) — crisp `#315CF5` rounded square with pure `#FFFFFF` B monogram for instant contrast in both light and dark browser chrome.
3. **Mobile Application Icon:** `1024×1024` adaptive squircle icon ([`logos/app-icon.svg`](logos/app-icon.svg)) in Cobalt primary and Obsidian Pro dark variant, shown in a mobile home-screen context.
4. **Social Media Profile:** Unified profile card featuring `#0B0D12` dark editorial cover banner with subtle architectural grid + Champagne Gold hairline, verified `B` monogram avatar, `@brandora` handle, and *"Discover. Compare. Connect. Shop. — The global platform connecting shoppers with official brands."*
5. **Business Card:** Double-sided `3.5" × 2"` executive card — Front: deep `#111111` matte stock with centered white/cobalt B monogram and subtle `#C9A45C` Champagne Gold edge accent; Back: `#FFFFFF` crisp card with left-aligned Primary Logo, Plus Jakarta Sans name, Inter contact details, and official URL.
6. **Email Signature:** Minimalist HTML-safe corporate signature with `130px` Primary Light Logo, name & title, `#C9A45C` vertical/horizontal accent bar, clickable contact metadata, and tagline footer.
7. **Advertising Banner:** Two cohesive campaign formats — (a) Dark luxury-tech leaderboard (`728×90` / wide) with high-contrast headline *"One platform. Every official brand."* and Cobalt CTA; (b) Clean `1:1` social discovery ad on `#F5F6F8` featuring curated offer comparison card framing.
8. **Brand Presentation Cover:** `16:9` Keynote / Investor Deck cover in `#0B0D12` Obsidian with subtle geometric grid, Secondary Dark Logo lockup, large `Plus Jakarta Sans` title, and Champagne Gold `BRAND IDENTITY · GLOBAL OVERVIEW` pill.
9. **Brand Dashboard:** Conceptual Merchant & Partner Discovery Analytics interface card demonstrating how `#FFFFFF` / `#F5F6F8` surfaces, `#315CF5` metrics, `#C9A45C` Verified Brand tier badges, and `Inter` tabular numerals unify inside the future platform.
10. **Loading Screen:** Mobile & web splash transition screen on `#0B0D12` (and `#FFFFFF` light variant) centering the B monogram inside a subtle Cobalt/Gold progress ring with tracked wordmark and tagline.

---

## 6. Phase 1 Deliverables Index

* **Strategy & Guidelines:** [`BRAND_GUIDELINES.md`](BRAND_GUIDELINES.md)
* **Interactive Brand Book & 10 Application Mockups:** [`brand-book.html`](brand-book.html)
* **Design Tokens:** [`tokens/brand-tokens.css`](tokens/brand-tokens.css) · [`tokens/brand-tokens.json`](tokens/brand-tokens.json)
* **Logo Suite (`12` Production SVGs):**
  * [`logos/brandora-primary-light.svg`](logos/brandora-primary-light.svg)
  * [`logos/brandora-primary-dark.svg`](logos/brandora-primary-dark.svg)
  * [`logos/brandora-secondary-light.svg`](logos/brandora-secondary-light.svg)
  * [`logos/brandora-secondary-dark.svg`](logos/brandora-secondary-dark.svg)
  * [`logos/brandora-monogram.svg`](logos/brandora-monogram.svg)
  * [`logos/brandora-monogram-dark.svg`](logos/brandora-monogram-dark.svg)
  * [`logos/brandora-monogram-mono-black.svg`](logos/brandora-monogram-mono-black.svg)
  * [`logos/brandora-monogram-mono-white.svg`](logos/brandora-monogram-mono-white.svg)
  * [`logos/brandora-bw-black.svg`](logos/brandora-bw-black.svg)
  * [`logos/brandora-bw-white.svg`](logos/brandora-bw-white.svg)
  * [`logos/favicon.svg`](logos/favicon.svg)
  * [`logos/app-icon.svg`](logos/app-icon.svg)
