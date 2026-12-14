# Electrical Maintenance and Research Club (EMRC) Website

Welcome to the official GitHub repository for the Electrical Maintenance and Research Club (EMRC) at Govt. Engineering College, Sreekrishnapuram.

## About

This repository contains the source code and assets for the EMRC GEC Palakkad official website. The website serves as the primary online platform for the club, providing information about its activities, events, committee members, and more.

## Features

- **Immersive 3D Scroll backdrop**: A full-screen vanilla Three.js and GSAP ScrollTrigger canvas that maps user scrolls to cinematic camera tracking along a 3D spline. Includes floating ambient particle fields (electrons), rotating typographic reactor cores, procedural motherboards, and hoverable floating workshop modules.
- **Web Audio API Sound Engine**: A procedural synthesizer that generates mechanical ticks, hums, and success chimes dynamically in real time without loading external audio files. Controlled via a smart volume HUD toggle that fades on scroll.
- **Adaptive Light/Dark Themeing**: A MutationObserver-driven color synchronizer that adjusts WebGL ambient light, fog, spotlight parameters, and material blend modes instantly between dark cyber-neon and clean, high-contrast light-blue styles.
- **Expandable HUD Panels**: Modernized UI layouts built with custom glassmorphism styles (`.hud-panel`), status indicators, and metallic corner brackets. Major forms (Join Club & Maintenance Order Dispatch) expand smoothly in-place.
- **Performance Budget Capping**: Caps canvas pixel ratios on retina displays, scales down particle counts, and disables heavy graphics blending on mobile viewports to guarantee 60 FPS across all chips.
- **Diagnostics Monitor**: Development-only canvas-based FPS tracker to monitor layout rendering health.

## Website

View the website at: [EMRC Website](https://emrcgecpkd.vercel.app)

## Environment Variables

Create `.env.local` (or `.env`) with the required values:

```bash
# Server-only: never prefix these with NEXT_PUBLIC_.
SUPABASE_URL=https://jfgkhseftiwquikjuhcv.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service_role_key>

# Public: safe to ship to the browser.
NEXT_PUBLIC_SUPABASE_URL=https://jfgkhseftiwquikjuhcv.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable_key>
```

The service role key bypasses Row Level Security. It is only read by server code
(`src/lib/supabaseAdmin.js`, which throws if imported into a browser bundle) and
by the image sync scripts. Do not expose it to client components.

## Database Setup

The database is Supabase (project ref `jfgkhseftiwquikjuhcv`). Schema and access
rules live in `supabase/migrations/` and are applied in filename order — that
directory is the source of truth. `schema.sql` is deprecated and must not be
run; it describes the old, permissive grants.

Access model after the migrations:

| Table | anon / authenticated | service_role |
| --- | --- | --- |
| `news`, `committee` | `SELECT` (RLS: public read) | full |
| `newsletter_subscribers`, `members`, `maintenance_requests`, `rate_limit_events` | no access | full |

All writes go through Next.js API routes (`/api/subscribe`, `/api/join-club`,
`/api/maintenance`), which validate input, enforce per-IP throttling via the
Postgres-backed `consume_rate_limit` function, and insert with the
`service_role` key. The browser never holds a key that can write.

### Applying migrations

Requires the [Supabase CLI](https://supabase.com/docs/guides/cli) (Docker is
needed for local stacks and `db diff`):

```bash
supabase link --project-ref jfgkhseftiwquikjuhcv
supabase db push            # apply pending migrations
supabase db diff --linked   # generate a new migration from a live change
```

The production project was hardened before this directory existed, so some
versions are already in its history and some are missing. Mark the missing ones
as applied once instead of re-running them:

```bash
supabase migration repair --status applied \
  20260715000000 20260801000000 20260816175328
```

Run `supabase migration list` first; anything already listed as applied (for
example `20260715110729`, `20261214104800`, `20261214105948`,
`20261214110005`) must not be repaired again.

A brand-new project only needs `supabase db push`.

## License

All rights reserved. The content of this repository is the property of the Electrical Maintenance and Research Club (EMRC) at Govt. Engineering College, Sreekrishnapuram. Unauthorized copying, distribution, or modification of any files is strictly prohibited without prior written permission from the club.

## Contact

For questions, feedback, or inquiries about the EMRC website, feel free to contact us:

- **Email**: [emrc@gecskp.ac.in](mailto:emrc@gecskp.ac.in)
- **GitHub**: [github.com/SiMoNRiLeY-141](https://github.com/SiMoNRiLeY-141)

Visit our social media:

- [Instagram](https://instagram.com/emrc_gec)
- [LinkedIn](https://linkedin.com/company/emrc-gecpkd)
