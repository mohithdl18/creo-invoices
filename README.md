# CREO Invoices

The in-house billing app of **CREO CREATORS LLP**.

## About CREO Creators

CREO Creators is a creative advertising company based in Bengaluru, founded in 2022, working with brands across India and Dubai. *Ideas before algorithms.*
We work across **Strategy × Creative × Production**: content production and shoots, monthly social media management, website design and development, and paid ads. Our clients span hospitality, food & beverage, real estate, lifestyle and fashion, industrial and senior care.

[creocreators.in](https://creocreators.in) · admin@creocreators.in · Instagram [@creocreators_](https://instagram.com/creocreators_)

## About this project

A simple, private web app for creating invoices and emailing them straight to clients:

- **GST invoices and Non-GST bills** in ₹, with branded PDFs (QR payment box, seal and signature)
- **Email to clients in one click**, with delivery tracking (via Resend)
- **Auto invoices** for monthly retainers, sent on a chosen day each month
- **Status board** (Generated → Sent → Received) and a dashboard of money collected
- **Built-in Terms & Privacy pages**, linked in every PDF
- **Locked down:** 8-hour sessions, device blocking after wrong tries, optional two-step login

Built with Next.js, Supabase (Postgres) and Resend, and hosted on Vercel.

## Setup guides

| Guide | For |
|---|---|
| [SUPABASE_SETUP.md](SUPABASE_SETUP.md) | Database and first run, step by step |
| [RESEND_SETUP.md](RESEND_SETUP.md) | Sending emails from your domain |
| [SECURITY.md](SECURITY.md) | Password, two-step login, blocking and sessions |

Quick start: `npm install` → fill in `.env.local` (see `.env.example`) → `npm run db:setup` → `npm run dev`.

---

© CREO CREATORS LLP. Private project, not for redistribution.
