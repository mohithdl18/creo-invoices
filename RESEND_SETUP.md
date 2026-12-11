# Sending invoices with Resend: step by step

CREO Invoices sends every invoice and bill email, including the automatic monthly ones, through **Resend** (resend.com). This guide starts from nothing and ends with an invoice arriving in your inbox. It takes about 20 minutes, plus a short wait for your domain to verify.

**What you'll end up with**
- Invoices arrive from an address on your own domain, for example **accounts@creocreators.in**, with the PDF attached.
- When a client replies, the reply goes to your normal inbox (the **Email** in the app's Settings, for example admin@creocreators.in).
- Each invoice shows whether its email was **delivered**, **bounced** or **marked as spam**, on the invoice page and on the Status board.
- Optionally, a BCC copy of every invoice email lands in your own inbox.

**Free plan limits:** 3,000 emails a month and 100 a day. Every To, Cc and BCC address counts as one email, so an invoice with one Cc and a BCC copy to yourself counts as 3. If you ever need more, the Pro plan removes the daily limit.

---

## Step 1. Create a Resend account

1. Go to <https://resend.com> and click **Get Started**.
2. Sign up with your work email (or GitHub / Google) and confirm your email address.
3. If it asks for a team name, use **CREO CREATORS**.

## Step 2. Add your domain

Resend can only send from a domain you prove you own.

1. In Resend, open **Domains** → **Add Domain**.
2. Enter **`creocreators.in`**.
   - Resend also suggests sending from a sub-domain (for example `mail.creocreators.in`) to keep your sending reputation separate. Either works. If you choose a sub-domain, your from-address becomes something like `accounts@mail.creocreators.in`. The rest of this guide uses `creocreators.in`.
3. **Region:** choose the one closest to you that's offered (for example Tokyo, `ap-northeast-1`). This only affects speed slightly.
4. Click **Add**. Resend now shows a list of **DNS records**. Keep this page open.

## Step 3. Add the DNS records where your domain is managed

Your DNS is managed wherever you bought `creocreators.in` (GoDaddy, Hostinger, BigRock, Namecheap and so on), or at Cloudflare if you moved it there. Log in there and open **DNS / DNS Management** for `creocreators.in`.

Add **every record** Resend shows, copying each value exactly. You'll usually see three:

| Type | Name / Host | Value | What it's for |
|---|---|---|---|
| **TXT** | `resend._domainkey` | a long `p=MIGf...` key | DKIM: proves the emails really come from you |
| **MX** | `send` | `feedback-smtp.<region>.amazonses.com` (priority 10) | Handles bounces |
| **TXT** | `send` | `v=spf1 include:amazonses.com ~all` | SPF: allows Resend to send for you |

> Newer Resend domains may show **CNAME** records instead of the MX/TXT pair. Add exactly what *your* Resend page lists.

**Tips that prevent most problems:**
- In the **Name / Host** box, type only the part before your domain: `send`, not `send.creocreators.in`. Most providers add the domain automatically.
- If the provider says priority **10** is already in use, use **20**.
- **These records don't affect your Google Workspace email.** They live on `send.` and `resend._domainkey.`, while Google's records stay on the main domain, so your inbox keeps working exactly as before.
- **Optional but recommended:** if you don't have a DMARC record yet, add a **TXT** record named `_dmarc` with the value `v=DMARC1; p=none;`.

## Step 4. Verify

1. Back in Resend, click **Verify DNS Records** on your domain.
2. It usually verifies within about 15 minutes. Some DNS providers take a few hours. Wait until the status shows **Verified** (green).

If it doesn't verify after a few hours, check each record's **Name** (just `send` or `resend._domainkey`) and that the **Value** was pasted exactly, with no extra spaces or quotes.

## Step 5. Create an API key

1. In Resend, open **API Keys** → **Create API Key**.
2. Fill in:
   - **Name:** `CREO Invoices`
   - **Permission:** **Sending access**
   - **Domain:** `creocreators.in`
3. Click **Add** and **copy the key now**. It starts with `re_`, and Resend shows it only once.

> 🔒 Treat this key like a password. Don't email it, don't paste it in chat, and don't upload it to GitHub. If it ever leaks, delete it in Resend and create a new one.

---

## Step 6. Connect Resend to the app on your computer

1. Open the project folder and edit **`.env.local`** (create it from `.env.example` if you haven't yet. See SUPABASE_SETUP.md, Step 5).
2. Add these two lines (remove any old `SMTP_...` lines from the Google setup):

```bash
RESEND_API_KEY=re_your_key_from_step_5
EMAIL_FROM="CREO CREATORS <accounts@creocreators.in>"
```

- `EMAIL_FROM` must use the domain you verified. The part before `@` can be anything (`accounts`, `billing`, `invoices`…), and it doesn't need to be a real mailbox, because replies go to the Reply-To address below.

3. Update the code packages and database (needed once after this update):

```bash
npm install
npm run db:setup
npm run dev
```

4. Open <http://localhost:3000> → **Settings**:
   - The top of the page should read **"Email sending: connected to Resend · sending as CREO CREATORS <accounts@creocreators.in>"**.
   - **Email (clients reply here):** set this to the inbox you read, for example `admin@creocreators.in`. Every invoice email uses it as the Reply-To.
   - **Always BCC a copy to (optional):** for example `accounts@creocreators.in` or `admin@creocreators.in`, if you want a copy of every invoice in your own inbox.
   - Click **Save settings**.

## Step 7. Send a test invoice

1. **Clients → Add client:** create a test client using **your own email address**.
2. **New GST invoice** → add a line → **Generate invoice**.
3. On the next page, check the email details on the right and press **Send**.
4. Check your inbox. The email comes from `CREO CREATORS <accounts@creocreators.in>` with the PDF attached.
5. Reload the invoice page. Under **Details** you'll see **Email status: Email delivered**, and the card on the **Status board** shows **✓ Email delivered**.
6. In Resend, **Emails** lists the message with its full delivery timeline.

Didn't arrive? See *Troubleshooting* below.

---

## Step 8. Add Resend to your live site (Vercel)

1. In Vercel, open **Project → Settings → Environment Variables**.
2. **Delete** the old `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` and `SMTP_PASS` variables if you added them earlier.
3. Add:

| Name | Value |
|---|---|
| `RESEND_API_KEY` | your `re_...` key |
| `EMAIL_FROM` | `CREO CREATORS <accounts@creocreators.in>` |

4. Push the updated code to GitHub, or go to **Deployments → ⋯ → Redeploy**. Environment-variable changes only take effect after a new deployment.
5. Run `npm run db:setup` once from your computer (with `DIRECT_URL` in `.env.local` pointing at Supabase) if you haven't already, so the new email-tracking columns exist.
6. Send yourself a test invoice from the live site.

**Automatic monthly invoices** use the same Resend connection, so nothing else is needed. The daily job also refreshes the delivery status of emails sent in the last 7 days.

---

## How delivery status works

| Status in the app | Meaning | What to do |
|---|---|---|
| Email sent | Resend accepted it and is delivering | Nothing. It changes within minutes. |
| ✓ Email delivered | The client's mail server accepted it | Nothing |
| ✓ Email opened | The client opened it (only if open tracking is on for the domain in Resend) | Nothing |
| Delivery delayed | The client's server is temporarily refusing it | Resend retries automatically |
| ✕ Email bounced | The address doesn't exist or the mailbox is full | Fix the client's email in **Clients**, then **Send again** |
| ✕ Marked as spam | The client marked it as spam | Contact the client directly |

The status refreshes each time you open the invoice, and once a day for recent emails.

**Double-click protection:** if Send is pressed twice with the same content within a minute, Resend sends it only once.

---

## Troubleshooting

| What you see | What to do |
|---|---|
| Yellow banner "Email isn't set up yet" | `RESEND_API_KEY` or `EMAIL_FROM` is missing. Add both to `.env.local` (and Vercel), then restart `npm run dev` or redeploy. |
| `Email failed: API key is invalid` | Copy the key again from Resend (create a new one if lost). Check for extra spaces. |
| `Email failed: The creocreators.in domain is not verified` | Finish Steps 3–4 and wait for **Verified**. Also check that `EMAIL_FROM` uses exactly the verified domain. |
| `Email failed: You can only send testing emails to your own email address` | You're using Resend's test sender (`onboarding@resend.dev`). Set `EMAIL_FROM` to your verified domain. |
| `Email failed: ... daily quota` | You hit the free plan's 100-a-day limit (each To/Cc/BCC counts). Wait until tomorrow or upgrade in Resend. |
| Email went to the client's spam folder | Make sure the domain shows **Verified**, add the `_dmarc` record (Step 3), and keep the subject and message plain. |
| Status stays "Email sent" for hours | Open the email in Resend → **Emails** to see its timeline. Some company mail servers are slow to report back. |
| Client says they didn't get it, but the status shows Delivered | It reached their server. Ask them to check spam or quarantine, or add your address to their safe senders. |

---

## What changed from the Google Workspace setup

- The app no longer uses SMTP, so remove `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` and `SMTP_PASS`.
- Your Google Workspace mailbox is untouched and still receives client replies.
- You can delete the Google **App Password** you created earlier: <https://myaccount.google.com/apppasswords>.
