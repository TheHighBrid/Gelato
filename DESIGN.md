# MELATO HOUSE RECREATED — DESIGN CONTRACT

## Brand overview
Melato is a premium independent fashion house spanning ready-to-wear, accessories, objects, fragrance, editorial chapters and pop-up culture. The audience is design-literate, fashion-aware and comfortable with luxury restraint, but expects the site to remain fast, clear and shoppable on mobile.

The storefront should feel controlled, editorial, tactile and culturally specific. It must never read as a generic Shopify luxury skin or a streetwear template.

## Design thesis
A fashion-house editorial system where imagery carries authority, commerce stays quiet until needed, and every interface element feels intentionally cut rather than decorated.

## Colors
- House ink: `#090909`, token `--melato-ink`, primary text and deep surfaces.
- House cream: `#F0E8D9`, token `--melato-cream`, warm shell and navigation surface.
- Paper: `#F7F4ED`, token `--house-paper`, mobile PDP and quiet content surfaces.
- White: `#FFFFFF`, token `--house-white`, product-image and purchase surfaces.
- Burnt orange: `#9D4918`, token `--melato-burnt-orange`, restrained brand punctuation.
- Oxblood: `#54111B`, token `--melato-oxblood`, optional editorial accent.
- Product accent: product/metafield-derived, reserved for selected states, ATC emphasis and product-aware details.

## Typography
- Primary UI: Helvetica Neue / Arial fallback, 400–700, used for navigation, product names, prices and controls.
- Editorial serif: Iowan Old Style / Baskerville / Times fallback, 400–600, used sparingly for campaign and Living Book statements.
- Metadata: DM Mono / monospace fallback, 400–500, used for labels and technical metadata only.
- Display headings: responsive `clamp()`, tight 0.92–1.05 line-height, negative tracking only at large scale.
- Body: 14–17px, 1.5–1.7 line-height, approximately 35–45 characters per line on mobile and 55–75 on desktop.
- ALL CAPS belongs to short labels, navigation and compact product UI, not paragraphs.

## Spacing and composition
- Mobile gutter: 14–18px.
- Tablet gutter: 24–32px.
- Desktop gutter: 32–56px.
- Primary section rhythm: 64–150px depending on editorial weight.
- Border radius: 0 on commerce, navigation, controls, cards and accordions. Product imagery may use no radius unless the creative itself demands one.
- Shadows: none by default. Depth comes from contrast, crop and layering.
- Product grid: image authority first, sparse metadata below.
- PDP desktop: approximately 65/35 media-to-commerce.
- PDP mobile: image-first, then purchase controls, specifications, editorial media, recommendations.
- Never create dead bands between media and content.

## Components
- Header: compact, centered Melato signature, text-first utilities, no pill controls. On mobile PDP, Menu / logo / Bag only and it must not obscure product imagery.
- Navigation: full-screen editorial drawer/search treatment, keyboard-accessible, no application-menu ARIA.
- Primary button: rectangular, high-contrast, uppercase compact label, no rounded capsule.
- Secondary button/link: text or thin rule, rectangular if boxed.
- Variant control: native radio semantics, square visual state, visible selected/focus state.
- Product card: image-led, no shadow, no card chrome, minimal name/price/color metadata.
- PDP gallery: large primary image, clean thumbnails, no forced viewport-height black gap.
- PDP purchase rail: clear title, price, variant, quantity and add-to-bag hierarchy. No floating mobile purchase slab covering downstream content.
- PDP accordions: flat, rectangular, 1px rules, readable ink/muted text on light mobile surface.
- Editorial media: deliberate crops that show detail, texture or alternate view rather than repeating the same catalogue composition.
- Recommendations / Most Wanted: same House typography and surfaces as the PDP. No unrelated display font or pill cards.
- Footer: one brand signature only. Giant MELATO masthead is authoritative; any legacy image-logo setting remains nonvisual compatibility data.
- Forms: visible labels, rectangular fields, clear error/focus states.
- Cart: editorial drawer/page, quiet reassurance, no payment-logo wall.

## Dos and Don'ts
### Do
- Let product and campaign imagery carry the page.
- Keep commerce obvious but visually restrained.
- Preserve product metafields, variants, matching-set logic, accessibility and structured data.
- Use product-aware accents only where they clarify state or identity.
- Keep mobile layout optical, compact and obstruction-free.
- Use one coherent typography system across PDP, recommendations and footer.
- Prefer source-level fixes over stacked emergency overrides.

### Don't
- Do not add rounded chips, pill CTAs, floating slabs or card shadows.
- Do not force black backgrounds behind white product photography on mobile.
- Do not duplicate the Melato logo in the same viewport region.
- Do not introduce a new display font for one isolated module.
- Do not hide important product specifications.
- Do not use scroll-jacking, excessive parallax or animated decoration.
- Do not invent product facts or hardcode merchant data.

## Motion philosophy
Motion should feel like physical handling, not animation for its own sake. Use short opacity and transform transitions, subtle image crossfades, controlled drawers and accordions, and small image-scale changes no greater than roughly 1.015. Respect reduced-motion preferences. No scroll-jacking and no motion that delays shopping.
