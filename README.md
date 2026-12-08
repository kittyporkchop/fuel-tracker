# Fuel

A photo-first calorie and macro tracker that installs on a phone (Android or iPhone) and runs on desktop.

- **Scan:** snap a nutrition label, a tub, or the cafeteria's ingredient list, plus a photo of your plate. Claude reads the labels, looks up the macros (USDA, Open Food Facts, or the web), estimates the portion of each item from the plate photo, and checks a portion you state ("about half a cup").
- **Describe:** type what you ate ("2 eggs and wheat toast") and get the same itemized estimate.
- **Search:** look up a food directly and log it by servings or grams. Recent items are one tap away.
- **Goals:** daily calories, protein, carbs, fat and fiber, with a ring and bars showing how the day is going.

Every estimate shows its source and confidence, and you can adjust any portion before saving.

## Run it locally

```bash
npm install
cp .env.example .env.local   # add ANTHROPIC_API_KEY
npm run dev
```

Open http://localhost:3000. Without Supabase settings, your log stays in this browser.

## Deploy (Vercel)

1. Import this repo at vercel.com/new.
2. Add the environment variables from `.env.example` (at least `ANTHROPIC_API_KEY`).
3. Deploy, open the site on your phone, and use **Add to Home screen** (Chrome on Android, Share menu in Safari on iPhone).

## Accounts and sync (Supabase, optional)

1. Create a free project at supabase.com.
2. In the SQL editor, run `supabase/schema.sql`.
3. In Authentication > Email Templates > Magic Link, include `{{ .Token }}` so the email carries a 6-digit code (the installed app signs in with a code, not a link).
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` and redeploy.

The `shares` table lets one person give another read access to their log, which the partner view will use.

## Tech

Next.js (App Router) + TypeScript + Tailwind, Claude (`claude-opus-5-5`) with vision, a food-database tool and web search for meal analysis, USDA FoodData Central and Open Food Facts for nutrition data, Supabase for auth and storage.

```bash
npm test        # unit tests
npm run lint
npm run build
```
