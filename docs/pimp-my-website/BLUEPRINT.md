# Pimp My Website

## Goal

Rework Melato into a distinctive, image-led designer fashion storefront. Keep the existing Shopify commerce engine, product truth and bilingual experience. Work lives on `pimp-my-website`. Production publication is outside this branch's scope.

## Objectives

- Give campaign imagery the dominant role on entry, with restrained typography and clear shopping paths.
- Make collection browsing, product inspection and purchasing coherent across mobile and desktop.
- Preserve product data, accessibility, translations and native Shopify commerce behavior.
- Make each change independently previewable, testable and reversible.

## Design direction

Use Casablanca Paris as a reference for campaign-led presentation, Zara for restrained fashion navigation, and SSENSE for the relationship between editorial stories and shopping. Adapt the principles to Melato's own visual identity. Avoid copying artwork, brand marks or distinctive page designs.

Use large photographic surfaces, quiet navigation, generous spacing and readable typography. Keep marketing copy short. Preserve the existing theme's design tokens where possible. Avoid dashboard cards, decorative panels and unnecessary labels.

## Architecture

The production surface is Shopify Liquid with JSON templates, sections, assets and locales. The Next.js material in the repository is experimental. Use native Shopify sections and theme editor settings for redesign work. Keep the default homepage untouched until a reviewed preview is ready.

## Acceptance

Each milestone needs a scoped diff, tests, a mobile and desktop preview, keyboard and reduced-motion checks, and a handoff. Use the Product Page Bible for any product-facing changes. Preserve the historical reconciliation manifest and record current guarded checksums separately.
