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

Set up 13 Dec 2026. The job reads the exact follower count every 6 hours through
the Meta app **CtrlAltAlex Stats** (app ID 1145727101661270, development mode, read-only
permissions `instagram_basic`, `pages_show_list`, `pages_read_engagement`), using a
token for the **Ctrlaltalex** Facebook Page (ID 923929844129385), which @ctrlaltalex
is linked to.

- `IG_USER_ID` is the Instagram account ID, 17841468385923061. It isn't a credential.
- `IG_ACCESS_TOKEN` is the Page's access token. It never expires, but Meta stops it
  reading data about 90 days after you last approved the app (first cut-off:
  **13 Mar 2027**).

You get an email from GitHub (a failed run) in two cases:
- two weeks before that cut-off;
- if the token stops working early, for example after a Facebook password change.

Either way, make a new token:

1. Open the [Graph API Explorer](https://developers.facebook.com/tools/explorer/?app_id=1145727101661270)
   (app **CtrlAltAlex Stats**). The three permissions above should be listed; add
   any that are missing.
2. Click **Generate Access Token**, then tick the Ctrlaltalex Page and @ctrlaltalex.
3. Click the **ⓘ** at the left of the token box, then **Open in Access Token Tool**.
   At the bottom of the page, click **Extend Access Token** and copy the long-lived token.
4. In this folder run `node scripts/set-ig-token.mjs` and press Enter. It reads the
   token from the clipboard and finds the Page. Then it checks that the Page token
   can read your followers and saves both secrets.
   - If the GitHub CLI isn't signed in, it puts the Page token on your clipboard and
     opens GitHub's "New secret" page. Name it `IG_ACCESS_TOKEN`, paste it, save it,
     then copy something else.
5. Run **Refresh social counts** from the Actions tab. The log should say
   `ok instagram  NNNNN followers`.

`me/accounts` comes back empty for this Page because it sits in a business portfolio,
which is why the helper asks for the Page by ID instead.

Run it locally with `node scripts/update-stats.mjs`, or trigger it from the Actions tab.
