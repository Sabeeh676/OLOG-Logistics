# OLOG Amazon plugin — client test (DriveIQ Daily Sync parity)

Use **Chrome**. Extension **1.14.1**.

## One-time setup

1. `chrome://extensions` → **Load unpacked** → `extensions/amazon-performance` → **Reload** (version **1.14.1**).
2. Extension popup → sign in to **OLOG** (admin/supervisor).
3. Stay signed in on **https://logistics.amazon.com** (WNY2).
4. OLOG → **Settings → Company → Daily sync**:
   - Click **Apply DriveIQ WNY2 preset (from your screenshots)**.
   - **Save**.
   - (Optional for automation test) Turn **Daily sync on** + extension **Let this computer run Daily Sync jobs**.

## What the preset matches (your DriveIQ screenshots)

| Job | On in preset | When |
|-----|--------------|------|
| Fleet roster | Yes | First sync of the day |
| Demand / route targets | Yes | First sync |
| Daily performance | Yes | First sync |
| Dispatch routes | Yes | First sync / manual Import routes |
| DVIC pre / post trip | Yes | 30 min after each **wave** start / end (waves from OLOG Settings → Waves) |
| Amazon data feeds (4) | Yes | First sync · 4/4/7/5 windows |
| Amazon reports (8) | Yes | **1:30 PM** station time (+ manual Sync all) |
| End of day | Off | Would run 60 min after last wave (ask first) |
| Extra routes | Off | Would run 12:00 / 2:00 / 4:00 PM |
| Meal breaks | Off | Would run after EOD |
| Weekly perf / Invoice recon | Off | Manual or enable in Daily sync |

Master switch default is **off** (same as DriveIQ) so nothing runs until you turn it on.

## Test path A — Manual (safest first send)

1. **Import routes** (popup) → **Load Out** shows today’s routes.
2. **Sync fleet** → **Vans and assets** updates.
3. Popup → **Sync all enabled jobs** (5–15 min; package sweep only if Meal breaks is enabled).
4. **Settings → Company → Run log** (or Amazon station) should show new import lines.

## Test path B — First sync bundle (DriveIQ “first sync of the day”)

1. Turn **Daily sync on** in OLOG and the extension laptop toggle **on**.
2. Run **Import routes** or **Sync fleet** once before noon.
3. Expect activity log: **First sync bundle** (fleet → routes → demand → daily perf → feeds when enabled).

## Test path C — Wave DVIC (needs real wave times)

1. Confirm **Settings → Company → Waves** match Bath (WNY2).
2. With Daily sync **on**, leave Chrome open; ~30 min after wave in/out, activity log should show scheduled **dvic_pretrip** / **dvic_posttrip**.

## Test path D — Reports at 1:30 PM

1. Daily sync **on**, extension toggle **on**, QuickSight **Allow** if prompted.
2. Around **1:30 PM** Eastern, scheduled Amazon reports job runs (or use **Sync all** anytime).

## Screens to verify

| Screen | Expect |
|--------|--------|
| Load Out | Routes, DVIC columns when those jobs ran |
| Vans / EFR | Fleet roster + fleet payment feed |
| Performance | Daily + weekly when imported |
| Scheduling / Routes | Capacity from feeds |
| Settings → Run log | Rows after each import |

## If something fails

- Re-sign in on plugin popup.
- **Refresh settings** in popup after changing Daily sync in OLOG.
- Run **Import routes** before **Package sweep** / meal columns.
- Empty run log usually means **no import ran yet** or Daily sync master is **off** and no manual sync was done.

See `CATALOG-PLUGIN-STATUS.md` for job-level detail.