# FULANI AI — فولاني للذكاء الاصطناعي

> **معاً نحفظ لغتنا، ونبني مستقبلها، ونمنحها مكانتها في العالم الرقمي.**

A global, 4-language (Arabic RTL, English, French, Fulfulde) linguistic preservation platform, multilingual Fulfulde lexicon, dialect explorer, open corpus repository, financial transparency portal, and editorial dashboard.

## Features
- **Multilingual UI (AR / EN / FR / FF)** with full RTL & LTR support.
- **Smart Fulfulde Dictionary**: Search across Latin UNESCO-1966 orthography, Ajami Arabic script, IPA phonology, and English/Arabic/French glosses.
- **Regional Dialect Continuum**: Covers Fuuta Tooro, Fuuta Jalon, Maasina, Adamawa, Sudan (Fellata), and Borgu.
- **Open Datasets**: JSON and CSV exports under CC BY-SA 4.0 / CC BY 4.0.
- **Community Support & Financial Transparency**: Bank of Khartoum account copy control, direct WhatsApp integration, and live admin-managed financial totals, disbursements, milestones, and reports backed by Cloud Firestore (zero fabricated numbers).
- **Editorial Admin Dashboard**: Manage dictionary entries, review community submissions, update bank/WhatsApp details, and publish transparency records.

## Local Development & Deployment (GitHub + Vercel)
1. Install dependencies: `npm install`
2. Run unit tests: `npx --yes tsx --test src/lib/search/dictionarySearch.test.ts src/lib/validation/entryValidation.test.ts`
3. Build for production: `npm run build`
4. Push to GitHub and import into **Vercel** (`vercel.json` is configured for SPA rewrites).
