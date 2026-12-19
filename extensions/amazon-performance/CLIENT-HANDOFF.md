# OLOG Amazon plugin — client test checklist

Use **Chrome** (not an embedded IDE browser). Extension version **1.6.0+**.

## One-time setup

1. Open `chrome://extensions` → **Developer mode** → **Load unpacked** → folder `extensions/amazon-performance`.
2. Click **Reload** on the OLOG Amazon Import card (confirm version **1.6.0**).
3. Open the extension popup:
   - **OLOG URL**: your site (`https://olog-logistics.netlify.app` or `http://localhost:3000` for demo).
   - Sign in with **Company admin** or **Supervisor** (same company as Amazon station).
4. In another tab, stay signed in to **https://logistics.amazon.com** (WNY2 station).

## Full sync (do this before the walkthrough)

1. Open OLOG → **Amazon station** → **Sync all from Amazon**  
   *(or extension popup → **Sync now**)*.
2. Leave Chrome open **5–15 minutes** (package-scan meal pass is slow).
3. When finished, hard-refresh OLOG (`Ctrl+Shift+R`).

## Load Out (same day)

1. **Sync → Routes** (today’s routes file).
2. **Sync → Meal breaks** (scans only routes on today’s board + compliance summary).
3. Optional: **Sync → DVIC**, **End of day**.

## What to verify

| Screen | Expect |
|--------|--------|
| **Amazon station** | Cards show numbers/dates, not **Not opened** for fleet reports after sync |
| **Performance** | Week scorecard + driver files |
| **Vans and assets** | Roster count + Week EFR; **Sync fleet from Amazon** works |
| **Load Out** | Today’s routes on board; meal columns after step 2 above |
| **Lunch / DVIC pages** | Imported summaries |

## Known Amazon limits

- **Invoices / rate card**: shown as *No Amazon access* if this login cannot open them in Amazon.
- **Escalations**: only appear if Amazon lists that report for your account.

## If sync fails

- Re-sign in on the plugin popup.
- Confirm Amazon tab is signed in.
- Run **Sync now** again after **Routes** if meal columns are empty.