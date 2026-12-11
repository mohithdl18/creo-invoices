# CREO Invoices

A simple invoicing app for CREO CREATORS, built with Next.js:

- **Invoices.** Create an invoice, pick items from your price list or type anything, then email the PDF straight to the client in one click.
- **Auto invoices.** Choose a client, the items and a day of the month (for example the 1st). Every month on that day the invoice is created and emailed automatically. Each schedule produces at most one invoice per month, and a missed day is caught up the next day.
- **Everything is editable.** Every price, quantity, tax %, discount, due date and invoice number can be changed. So can your logo, colours, business details, bank and UPI details, notes, terms, and the email subject and message.
- **Taxes.** Each client is billed with CGST + SGST, IGST, or no tax (for exports under LUT or non-GST bills). Amounts can be in any currency (INR, USD, AED and others).
- **Status tracking.** Draft → Sent → Paid (or Void), with overdue highlighted.

The stack is Next.js 16 (App Router, Server Actions), PostgreSQL, Nodemailer (SMTP) and pdf-lib.

---

> **Setting up with Supabase? Follow [SUPABASE_SETUP.md](SUPABASE_SETUP.md) — a complete step-by-step guide from unzipping to live.**

## 1. What you need

| Thing | Free option | Why |
|---|---|---|
| A PostgreSQL database | [Supabase](https://supabase.com) (free plan) | Stores clients, invoices and settings |
| An email account that can send via SMTP | Your Google Workspace / Gmail or Zoho Mail | Emails invoices to clients |
| Hosting | [Vercel](https://vercel.com) (Hobby plan) | Runs the app and the daily auto-invoice job |
| Node.js 20.12 or newer | [nodejs.org](https://nodejs.org) | Only needed to run it on your own computer |

## 2. Get your email password (SMTP)

**Google Workspace / Gmail** (for example admin@creocreators.in):
1. Turn on 2-Step Verification for the Google account.
2. Go to <https://myaccount.google.com/apppasswords>, create an App Password named "CREO Invoices", and copy the 16-character password.
3. Use `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER=admin@creocreators.in`, and the app password as `SMTP_PASS`.

**Zoho Mail (India):** use `SMTP_HOST=smtp.zoho.in` and `SMTP_PORT=465`, with your Zoho email and password (or a Zoho app-specific password).

Gmail allows roughly 500 emails a day, which is far more than invoicing needs.

## 3. Create the database

1. Create a Supabase project in the **Mumbai (ap-south-1)** region.
2. Click **Connect** and copy the **Transaction pooler** (port 6543) string → `DATABASE_URL`, and the **Session pooler** (port 5432) string → `DIRECT_URL`. Full details in [SUPABASE_SETUP.md](SUPABASE_SETUP.md).

## 4. Deploy to Vercel (recommended)

1. Put this folder in a GitHub repository (GitHub Desktop is the easiest way: **Add → Add existing repository → Publish**).
2. In Vercel, choose **Add New → Project** and import the repository.
3. Before you click Deploy, open **Environment Variables** and add every line from `.env.example`, filled in:
   - `DATABASE_URL`: the connection string from step 3
   - `ADMIN_PASSWORD`: the password you'll sign in with
   - `SESSION_SECRET` and `CRON_SECRET`: two different long random strings. Running `openssl rand -hex 32` gives you one.
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`: from step 2
4. Click **Deploy**.
5. Create the tables once, from your computer:
   ```bash
   npm install
   DATABASE_URL="your-connection-string" npm run db:setup
   ```
   (On Windows PowerShell: `$env:DATABASE_URL="your-connection-string"; npm run db:setup`)
6. Open your Vercel URL, sign in with `ADMIN_PASSWORD`, and go to **Settings** to add your logo, GSTIN, bank and UPI details, invoice number format and email message.

**Auto invoices on Vercel:** `vercel.json` sets up a daily cron at 03:30 UTC (about 9:00 am IST) that calls `/api/cron`. Vercel sends your `CRON_SECRET` automatically. You'll find it under **Project → Settings → Cron Jobs**. On the Hobby plan Vercel may run it at any point within that hour.

## 5. Run it on your computer

```bash
npm install
cp .env.example .env.local      # then fill in the values
npm run db:setup                # creates the tables (safe to run again)
npm run dev                     # http://localhost:3000
```

For production on your own server (VPS, Railway, Render and so on):

```bash
npm run build
npm start
```

If you're not on Vercel, call the daily job yourself with any cron service or a system crontab, once a day:

```bash
# crontab -e  (09:00 every day)
0 9 * * * cd /path/to/creo-invoices && APP_URL=https://your-domain npm run cron:run
```

or have any cron service (for example cron-job.org) call `GET https://your-domain/api/cron` with the header `Authorization: Bearer <CRON_SECRET>`.

## 6. Day-to-day use

1. **Clients:** add each client with the email the invoice goes to (plus optional Cc), their address, GSTIN, tax type and currency.
2. **Price list:** add your services and prices. On an invoice you pick them from a dropdown, and you can still change the price on that invoice.
3. **New invoice:** choose the client, add lines, then press **Save & email to client**. The client receives an email with the PDF attached, and replies go to your Settings email.
4. **When the client pays:** open the invoice and press **Mark as paid**.
5. **Auto invoices:** choose **New auto invoice**, pick the client, the day of the month and the items, and leave *Email it to the client automatically* ticked. Use **Send now** if you want this month's invoice immediately. It won't be sent a second time on the scheduled day.

Invoice number format is set in Settings. For example, `CREO/{FY}/` with 4 digits gives `CREO/26-27/0001`. Other tokens: `{YYYY}`, `{YY}`, `{MM}`.

## Project layout

```
db/schema.sql              database tables (run with npm run db:setup)
src/app/(app)/             pages: dashboard, invoices, recurring (auto invoices), clients, items (price list), settings
src/app/actions.ts         all form actions (save, email, mark paid, run auto invoices…)
src/app/api/cron/          daily auto-invoice job (protected by CRON_SECRET)
src/app/api/invoices/[id]/pdf/   invoice PDF
src/lib/pdf.ts             invoice PDF layout
src/lib/email.ts           sending email (SMTP)
src/lib/recurring.ts       auto-invoice logic
src/lib/money.ts           totals and tax (integer paise maths, no rounding drift)
```

## Notes

- There is one admin login (the `ADMIN_PASSWORD`). Change it in your hosting environment variables whenever you need to.
- PDFs use the built-in Helvetica font, which has no ₹ sign, so amounts print as `INR 44,840.00`. Emails and screens show ₹.
- Back up the database from your Supabase dashboard. Everything, including your logo, lives there.
