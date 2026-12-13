# ctrlaltalex-stats

Live follower and view counts for [www.ctrlaltalex.com](https://www.ctrlaltalex.com).

`data/stats.json` is refreshed every 6 hours by `.github/workflows/update-stats.yml`,
which runs `scripts/update-stats.mjs`. The website fetches the file straight from

```
https://raw.githubusercontent.com/ControlAltAlex/ctrlaltalex-stats/main/data/stats.json
```

so the counters update without a site deploy. That matters because each Netlify
production deploy costs credits on the free plan. GitHub serves the file with
`Access-Control-Allow-Origin: *` and a 5-minute cache.

The site's own HTML carries fallback numbers, so it still shows sensible counts if
this file can't be reached.

## Sources

| Platform | Source | Needs a secret? |
| --- | --- | --- |
| TikTok | public profile page | no |
| YouTube subs | public channel page, rounded to the nearest 10 | no |
| YouTube exact subs + lifetime views | YouTube Data API v3 | `YOUTUBE_API_KEY` |
| Instagram | Graph API | `IG_USER_ID` + `IG_ACCESS_TOKEN` |

Add secrets under **Settings → Secrets and variables → Actions**. A source that fails
keeps the previous value, so a blocked request never zeroes a count.

`instagram.reach30d` and `topVideo.views` have no automatic source; edit them here by hand.

## Instagram token (one-time setup)

Without a token Instagram blocks the job, so the follower count only changes when
edited by hand. Once both secrets are set it updates every 6 hours. If the token
ever stops working (a Facebook password change or a removed permission can do
that), the run fails and GitHub emails you. Repeat these steps and replace the
secret.

The token below is a **Page access token, which never expires** when it is made
from a long-lived user token. It needs your Instagram to be a Creator or Business
account linked to a Facebook Page.

1. At [developers.facebook.com](https://developers.facebook.com/apps/) create an
   app (any name, e.g. "ctrlaltalex stats"). It can stay in development mode
   because it only reads your own account.
2. Open the [Graph API Explorer](https://developers.facebook.com/tools/explorer/),
   pick that app, choose **User Token** and add the permissions
   `pages_show_list`, `pages_read_engagement`, `instagram_basic` and
   `business_management`. Click **Generate Access Token** and tick your Page and
   Instagram account.
3. Paste that token into the
   [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/)
   and click **Extend Access Token**. Copy the long-lived token it gives you.
4. Back in the Explorer, paste the long-lived token into the token box and run
   `GET me/accounts?fields=name,access_token,instagram_business_account`.
   From your Page's entry, take:
   - `access_token` → secret **`IG_ACCESS_TOKEN`**
   - `instagram_business_account.id` → secret **`IG_USER_ID`**
5. Check that token in the debugger: **Expires** should say **Never**.
6. Add both under **Settings → Secrets and variables → Actions**, or from a terminal:

   ```
   gh secret set IG_USER_ID -R ControlAltAlex/ctrlaltalex-stats
   gh secret set IG_ACCESS_TOKEN -R ControlAltAlex/ctrlaltalex-stats
   ```

   Each one asks you to paste the value, so it never ends up in your shell history.
7. Run **Refresh social counts** from the Actions tab. The log should say
   `ok instagram  NNNNN followers`.

Run it locally with `node scripts/update-stats.mjs`, or trigger it from the Actions tab.
