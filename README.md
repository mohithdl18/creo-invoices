# CREO Invoices

A simple invoicing app for CREO CREATORS, built with Next.js:

- **GST invoices and Non-GST bills.** Bills never charge GST, and their PDF is headed *BILL · Non-GST Bill*.
- **Invoice numbers like `CREO-SC-002006`.** `SC` is the client code, `002` means it's that client's 2nd invoice, and `006` means it's the 6th invoice from your business overall. GST invoices and Non-GST bills share the counts.
- **Status board (Kanban).** Every new invoice appears under **Generated**, moves to **Sent**, and you drag it to **Received** when the money arrives (you can set the date). Money collected for the month and the financial year is totalled from the Received column.
- **Invoices.** Create an invoice, pick items from your price list or type anything, then email the PDF straight to the client in one click.
- **Auto invoices.** Choose a client, the items and a day of the month (for example the 1st). Every month on that day the invoice is created and emailed automatically. Each schedule produces at most one invoice per month, and a missed day is caught up the next day.
- **Branded PDF.** The top 15% of each page is a black band holding the white CREO CREATORS logo and the invoice details. The bottom 5% is a black footer with your website and clickable **Terms & Conditions** and **Privacy Policy** links. Every invoice also has a payment-details box with a UPI QR code (the amount is filled in), a Note only when you write one, a large *Thank You*, and a round company seal with the signature inside.
- **Terms & Privacy pages.** These are public pages at `/terms` and `/privacy` (no sign-in needed) that you can edit in Settings → Legal pages. The PDF footer links point to them. The old addresses `/terms-and-conditions` and `/privacy-policy` redirect to them. The logos are built in (`src/brand`), and you can replace them in Settings.
- **Everything is editable.** Every price, quantity, tax %, discount, due date and invoice number can be changed. So can your logo, colours, business details, bank and UPI details, notes, terms, and the email subject and message.
- **Rupees only.** Everything is in INR with the ₹ symbol, including the PDFs. GST invoices use CGST + SGST, IGST, or zero-rated (LUT).
- **Status tracking.** Generated → Sent → Received (or Void), with overdue invoices highlighted.

The stack is Next.js 16 (App Router, Server Actions), PostgreSQL (Supabase), Resend for email, and pdf-lib.

---

> **Setting up with Supabase? Follow [SUPABASE_SETUP.md](SUPABASE_SETUP.md) — a complete step-by-step guide from unzipping to live.**

## 1. What you need

| Thing | Free option | Why |
|---|---|---|
| A PostgreSQL database | [Supabase](https://supabase.com) (free plan) | Stores clients, invoices and settings |
| [Resend](https://resend.com) account (free plan) | 3,000 emails a month | Emails invoices to clients, with delivery tracking. See [RESEND_SETUP.md](RESEND_SETUP.md) |
| Hosting | [Vercel](https://vercel.com) (Hobby plan) | Runs the app and the daily auto-invoice job |
| Node.js 22.12 or newer | [nodejs.org](https://nodejs.org) | Only needed to run it on your own computer |

## 2. Set up email (Resend)

Follow **[RESEND_SETUP.md](RESEND_SETUP.md)**: verify `creocreators.in` in Resend, create an API key, and set `RESEND_API_KEY` and `EMAIL_FROM`.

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
   - `RESEND_API_KEY`, `EMAIL_FROM`: from step 2
4. Click **Deploy**.
5. Create the tables once, from your computer:
   ```bash
   npm install
   DATABASE_URL="your-connection-string" npm run db:setup
   ```
   (On Windows PowerShell: `$env:DATABASE_URL="your-connection-string"; npm run db:setup`)
6. Add `APP_URL` (your app's address, for example `https://billing.creocreators.in`) in Vercel so the Terms and Privacy links in PDFs point to the right place. On Vercel the production address is used automatically if you skip it.
7. Open your Vercel URL, sign in with `ADMIN_PASSWORD`, and go to **Settings** to add your logo, GSTIN, bank and UPI details, invoice number format and email message.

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

1. **Clients:** add each client with the email the invoice goes to (plus optional Cc), their address, GSTIN and GST type.
2. **Price list:** add your services and prices. On an invoice you pick them from a dropdown, and you can still change the price on that invoice.
3. **New GST invoice / New Non-GST bill:** choose the client, add lines, then press **Generate invoice** (or **Generate bill**). The PDF opens with the email details beside it. Nothing is sent until you press **Send**, which emails the PDF and moves the invoice to **Sent**. Replies go to your Settings email.
4. **When the client pays:** on the **Status board**, drag the card to **Received** (or press **Received ✓**), confirm the date the money arrived, and optionally add the UTR / reference number. The *Collected* totals update straight away. If you made a mistake, use **← Sent** to move it back.
5. **Auto invoices:** choose **New auto invoice**, pick the client, the day of the month and the items, and leave *Email it to the client automatically* ticked. Use **Send now** if you want this month's invoice immediately. It won't be sent a second time on the scheduled day.

The invoice number format is set in Settings. The default is `CREO-{CLIENT}-{CN}{N}` with 3 digits, which gives `CREO-SC-002006`:
- `{CLIENT}` is the client code. It's made automatically from the client's name (The Soya Chaap Co. → `SC`), and you can change it on the client's page.
- `{CN}` is that client's invoice count.
- `{N}` is the invoice count for your whole business.
- Other tokens: `{FY}`, `{YYYY}`, `{YY}`, `{MM}`.

You can set where each count continues from: the business count in Settings, and each client's count on the client's page.

## Project layout

```
db/schema.sql              database tables (run with npm run db:setup)
src/app/(app)/             pages: dashboard, invoices, recurring (auto invoices), clients, items (price list), settings
src/app/actions.ts         all form actions (save, email, mark paid, run auto invoices…)
src/app/api/cron/          daily auto-invoice job (protected by CRON_SECRET)
src/app/api/invoices/[id]/pdf/   invoice PDF
src/lib/pdf.ts             invoice PDF layout
src/lib/email.ts           sending email via Resend + delivery status
src/lib/recurring.ts       auto-invoice logic
src/lib/money.ts           totals and tax (integer paise maths, no rounding drift)
```

## Notes

- There is one admin login (the `ADMIN_PASSWORD`). Change it in your hosting environment variables whenever you need to.
- PDFs embed the Poppins font (in `src/fonts`, SIL Open Font License) so the ₹ symbol prints correctly.
- Back up the database from your Supabase dashboard. Everything, including your logo, lives there.
