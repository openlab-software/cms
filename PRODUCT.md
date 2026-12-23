# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary: content editors.** They write, arrange and publish pages in the admin.
- **Primary: agencies and freelancers.** They build and maintain sites with the CMS.
- **Secondary: developers.** The product must also offer options for them, such as creating plugins and connecting external data. They are supported, but are not the focus group.

## Product Purpose

OpenLab CMS is a modular CMS for dynamic sites, from institutional sites to stores. It covers page building, editorial review, publishing, structured content, media and plugins. It is being built as a real, finished product, not a prototype.

## Positioning

- **Plugins that do it all (main difference).** One install can create the connection, mapping, collection, data sources, blocks and published pages. If a step fails, everything already created is undone.
- **A complete visual editor (intended second difference).** The owner wants the editor to be complete enough to set the product apart. This is a goal; see the open gaps below.

## Operating Context

- **Admin** (`apps/admin`): the panel for pages, the visual editor, reviews, fragments, redirects, collections, connections, media and plugins.
- **Public site** (`apps/site`): renders published pages.
- **Editorial flow:** draft, review, approved, then scheduled or published. Approval can be required by content type.
- **Plugin flow:** open the store, fill in settings, accept permissions, install.

## Capabilities and Constraints

- The editor has a block palette, drag and drop, a canvas per screen size (Celular, Tablet, Desktop), an inspector, undo/redo and autosave.
- Not in the editor yet: translation editing, an integrated media picker and editable templates.
- There is no login or access control yet, so for now it is meant for a local machine or internal network only.
- Not built yet: roles and permissions, multi-step approval, email notifications, preview by link and plugin-specific admin screens.

## Brand Commitments

- **OpenLab UI is binding.** README rules: radius 0, Geist Mono only, no shadow at rest, red only for errors and destructive actions.
- New admin screens use the component layer in `apps/admin/src/ui/components.tsx`, with no custom CSS for buttons, fields, tables or dialogs. Admin colors come from the OpenLab brand manual (deep green, mint, forest night, mist) and are defined only in `apps/admin/src/ui/theme.css.ts`; the owner asked for this because the monochrome admin was too black and white.
- The public site's colors, fonts, spacing and corners come from the theme in use, edited in the admin (Aparência → Temas). Options, defaults, the ready-made catalog and the generated CSS live only in `packages/layout-engine/src/theme.ts`; blocks read the `--cms-*` variables. Catalog themes must have no contrast warnings.
- **All interface text is in Brazilian Portuguese.**

## Evidence on Hand

- Working example plugins: Cursos (`plugins/courses`) and Mural de novidades (`plugins-remote/updates`).
- Sample courses API: `tools/mock-courses-api`.
- No testimonials, customer names, usage figures or pricing were found in the README. Do not invent them.

## Product Principles

1. Put content editors, agencies and freelancers first; keep developer options available.
2. Treat plugin installation as one complete, reversible result.
3. Treat the visual editor as a core strength, not a secondary screen.
4. Build on OpenLab UI rather than around it.

## Open Decisions

- No accessibility standard has been set.
