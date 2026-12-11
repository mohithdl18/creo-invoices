# Connecting CREO Invoices to Supabase: step by step

This guide starts from the zip file and ends with the app live on the internet, storing everything in Supabase. Allow about 30–40 minutes the first time.

**What Supabase does here:** it's the database. Clients, invoices, auto-invoice schedules, the price list, your settings and your logo are all stored in Supabase's Postgres. The app connects with a **connection string**, a web-address-like line that includes your database password.

---

## Part A: on your computer

### Step 1. Install the tools (one time)

1. **Node.js:** download the **LTS** version from <https://nodejs.org> and install it.
   Check it worked by opening Terminal (Mac) or PowerShell (Windows) and typing:
   ```bash
   node -v
   ```
   You should see `v22.12` or higher.
2. **A code editor** (optional but helpful): VS Code, from <https://code.visualstudio.com>.

### Step 2. Unzip the project

1. Unzip `creo-invoices.zip` somewhere easy, for example `Documents/creo-invoices`.
2. Open a terminal **inside that folder**:
   - Mac: right-click the folder → *New Terminal at Folder*.
   - Windows: open the folder, click the address bar, type `powershell` and press Enter.
3. Install the app's packages:
   ```bash
   npm install
   ```

---

## Part B: create the Supabase database

### Step 3. Create a Supabase project

1. Go to <https://supabase.com> and sign up (signing in with GitHub is easiest).
2. Click **New project**.
3. Fill in:
   - **Organization:** your own (Supabase creates one on sign-up).
   - **Project name:** `creo-invoices`
   - **Database password:** click **Generate a password**, then **copy it somewhere safe** (a password manager). You need it in Step 4, and Supabase won't show it again.
     > Tip: a password made only of letters and numbers avoids problems later. If yours contains symbols like `@ # / ? %`, see *Special characters* in Step 4.
   - **Region:** **South Asia (Mumbai)**, `ap-south-1`. It's closest to Bengaluru, so the app is faster.
   - **Plan:** Free is fine to start.
4. Click **Create new project** and wait 1–2 minutes while it sets up.

### Step 4. Copy the two connection strings

1. In your project, click the **Connect** button at the top of the page.
2. Choose the **Connection string** tab, with type **URI**.
3. You'll see several options. You need two of them:

| Name in Supabase | Port | Put it in | What it's for |
|---|---|---|---|
| **Transaction pooler** | `6543` | `DATABASE_URL` | Used by the app every time it runs (best for Vercel) |
| **Session pooler** | `5432` | `DIRECT_URL` | Used once, to create the tables |

They look like this. Your project ref and host will differ, and the host may start with `aws-0-` or `aws-1-`, so always copy the exact text from the Connect panel:

```
Transaction pooler:
postgresql://postgres.abcdefghijklmnop:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres

Session pooler:
postgresql://postgres.abcdefghijklmnop:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:5432/postgres
```

4. In both strings, **replace `[YOUR-PASSWORD]`** (including the square brackets) with the database password from Step 3.

> **Don't use "Direct connection"** (`db.xxxx.supabase.co`). It needs IPv6, which most home and office networks in India and Vercel don't have. The two pooler strings work everywhere.

**Special characters in the password.** If the password contains any of these characters, replace each one in the connection string with its code:

| Character | Write it as |
|---|---|
| `@` | `%40` |
| `#` | `%23` |
| `/` | `%2F` |
| `?` | `%3F` |
| `%` | `%25` |
| `:` | `%3A` |
| `&` | `%26` |

For example, the password `Creo@2026#x` becomes `Creo%402026%23x` in the string. Alternatively, reset the password to letters and numbers only: **Project Settings → Database → Reset database password**.

---

## Part C: connect the app

### Step 5. Create your `.env.local` file

1. In the project folder, make a copy of `.env.example` and name it **`.env.local`**.
   - Mac/Linux: `cp .env.example .env.local`
   - Windows PowerShell: `Copy-Item .env.example .env.local`
2. Open `.env.local` in your editor and fill it in:

```bash
# --- Database (Supabase) ---
DATABASE_URL=postgresql://postgres.abcdefghijklmnop:YOUR_PASSWORD@aws-0-ap-south-1.pooler.supabase.com:6543/postgres
DIRECT_URL=postgresql://postgres.abcdefghijklmnop:YOUR_PASSWORD@aws-0-ap-south-1.pooler.supabase.com:5432/postgres

# --- Sign-in to the app ---
ADMIN_PASSWORD_HASH=from: npm run security -- hash   (see SECURITY.md)
SESSION_SECRET=from: npm run security -- secret
CRON_SECRET=paste-a-different-long-random-string

# --- Email (Resend — Step 6) ---
RESEND_API_KEY=re_your_key
EMAIL_FROM="CREO CREATORS <accounts@creocreators.in>"

APP_TIMEZONE=Asia/Kolkata
```

**Making the two random strings.** Run this twice and paste one result into each:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> 🔒 `.env.local` holds your passwords. Never email it, never upload it to GitHub (it's already listed in `.gitignore`), and never paste it into a chat.

### Step 6. Set up email sending (Resend)

Invoices are emailed through **Resend**. Follow **[RESEND_SETUP.md](RESEND_SETUP.md)**, Steps 1–5 (about 20 minutes). It covers creating the account, verifying `creocreators.in` and creating an API key. Then put the two values in `.env.local`:

```bash
RESEND_API_KEY=re_your_key
EMAIL_FROM="CREO CREATORS <accounts@creocreators.in>"
```

You can do this later. Without it the app works fully, but the **Send** button stays disabled.

### Step 7. Create the tables in Supabase

In the project folder, run:
```bash
npm run db:setup
```
You should see:
```
Database ready — 7 of 7 tables present.
```
This command is safe to run again later: it never deletes data. **If you update the app later, run it once more** so new columns are added (for example the Non-GST series).

**Check it in Supabase:** open **Table Editor** in the left sidebar. You should see `settings`, `clients`, `items`, `invoices`, `invoice_lines`, `recurring_invoices` and `recurring_lines`. Each one shows a **RLS enabled** badge. That's intentional: it stops anyone from reading your data through Supabase's public web API. The app itself is unaffected.

### Step 8. Run the app on your computer

```bash
npm run dev
```
Open <http://localhost:3000> and sign in with your password.

Then, in order:
1. **Settings:** add your logo, GSTIN, PAN, address, bank and UPI details, invoice number format (for example `CREO/{FY}/`), and the email subject and message. Click **Save settings**.
2. **Price list:** add your services and prices.
3. **Clients:** add a test client using **your own email address**.
4. **New GST invoice** (and try a **New Non-GST bill**): create one for the test client and click **Generate invoice**. The PDF appears with the email details on the right. Press **Send** and check that it arrives in your inbox with the PDF attached.
5. **Status board:** the invoice moved from **Generated** to **Sent** when you pressed Send. Drag it to **Received**, confirm the date and (optionally) the UTR number. *Collected* updates.
6. **Supabase → Table Editor → invoices:** your invoice is there. ✅

The app is now connected to Supabase.

---

## Part D: put it online (Vercel)

### Step 9. Upload the code to GitHub

1. Install **GitHub Desktop** (<https://desktop.github.com>) and sign in.
2. **File → Add local repository** → choose the `creo-invoices` folder. If it asks, click **create a repository**.
3. Click **Publish repository** and keep **Private** ticked.
   (`.env.local` is not uploaded, which is correct.)

### Step 10. Deploy on Vercel

1. Go to <https://vercel.com>, sign in with GitHub, then **Add New → Project** and import `creo-invoices`.
2. Open **Environment Variables** and add each of these, copying the values from your `.env.local`:

| Name | Value |
|---|---|
| `DATABASE_URL` | the **Transaction pooler** string (port 6543) |
| `ADMIN_PASSWORD_HASH` | same as local |
| `TOTP_SECRET` | same as local (if you turned on two-step login) |
| `SESSION_SECRET` | same as local |
| `CRON_SECRET` | same as local |
| `RESEND_API_KEY`, `EMAIL_FROM` | same as local |
| `APP_TIMEZONE` | `Asia/Kolkata` |

`DIRECT_URL` isn't needed on Vercel, because the tables already exist from Step 7.

3. Click **Deploy**. After about a minute you get a link like `https://creo-invoices.vercel.app`. Open it and sign in.
4. **Optional, your own domain:** in Vercel go to **Project → Settings → Domains**, add `invoices.creocreators.in`, and add the DNS record Vercel shows at your domain registrar.

### Step 11. Confirm the automatic monthly invoices are scheduled

The included `vercel.json` tells Vercel to run the auto-invoice job **every day at about 9:00 am IST**.

1. In Vercel, open **Project → Settings → Cron Jobs**. You should see `/api/cron` listed.
2. To test it straight away, go to **Auto invoices** in the app, create one for your test client with today's day of the month, and click **Send now**. The invoice should arrive in your inbox.

---

## Part E: good to know

**Keeping the free Supabase project awake.** Supabase may pause free projects after a week with no activity. The daily auto-invoice job reads the database every day, which normally counts as activity. If the project ever does pause, open it in Supabase and click **Restore**.

**Backups.** Free projects have limited backups. Once a month, export your data from **Table Editor → each table → Export → CSV**, or upgrade to the Pro plan for automatic daily backups.

**Changing the database password later:**
1. In Supabase, go to **Project Settings → Database → Reset database password**.
2. Update the password inside `DATABASE_URL` (and `DIRECT_URL`) in `.env.local` **and** in Vercel's Environment Variables.
3. In Vercel, open **Deployments → ⋯ → Redeploy**.

**Things you don't need from Supabase.** The app doesn't use Supabase Auth, Storage, or the `anon` / `service_role` API keys. It only uses the database connection string. Leave the API keys out of the app.

---

## Troubleshooting

| What you see | What to do |
|---|---|
| `password authentication failed` | The password in the connection string is wrong, or it has special characters that aren't encoded. See Step 4. |
| `getaddrinfo ENOTFOUND db.xxxx.supabase.co` | You copied the **Direct connection** string. Use the **Transaction pooler** and **Session pooler** strings instead. |
| `DATABASE_URL is not set` | The file must be named exactly `.env.local` and sit in the project folder (not inside `src`). |
| `Tenant or user not found` | The username must be `postgres.<project-ref>` (with the dot and ref), exactly as shown in the Connect panel. |
| `relation "settings" does not exist` | Run `npm run db:setup` (Step 7). |
| App works locally but not on Vercel | Check every variable in Vercel's Environment Variables, then **Redeploy**. Vercel doesn't pick up changes until you redeploy. |
| "Email isn't set up yet" banner | `RESEND_API_KEY` or `EMAIL_FROM` is missing. Add them, then restart (`npm run dev`) or redeploy. More help in RESEND_SETUP.md. |
| Auto invoice didn't send | In the app, **Auto invoices** shows the last error. In Vercel, **Logs** shows each `/api/cron` run. |
