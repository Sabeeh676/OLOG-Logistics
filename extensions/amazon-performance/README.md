# OLOG Amazon importer

Chrome extension **1.6.0**. A manager signs into OLOG in the plugin. While Amazon Logistics stays signed in, the plugin updates Performance, routes, vans, Load Out files, meal scans, DVIC, and station reports (auto ~15 min or **Sync now** / **Sync all from Amazon** on the site).

**Client testing:** see [CLIENT-HANDOFF.md](./CLIENT-HANDOFF.md).

It accepts these pages:

- Performance (weekly score)
- Routes / capacity
- Vans
- DVIC inspection times. On the Amazon report list, Import downloads the newest DVIC Excel and sends it to OLOG.
- Lunch clock-in and clock-out

## Install (unpacked)

1. Open Chrome → `chrome://extensions`
2. Turn on **Developer mode**
3. **Load unpacked** → choose this folder (`extensions/amazon-performance`)
4. If this plugin was already installed, click **Reload** on its card
5. In the popup, enter the OLOG URL and sign in with an **admin or supervisor** account
6. Open the Amazon page and click **Import this Amazon page**
7. Confirm it on OLOG → **Performance**, under Amazon imports
