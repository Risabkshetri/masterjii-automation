# Instagram setup (live mode)

By default the app runs with `IG_MODE=simulator`: no Meta calls are made. This guide connects it to a real
Instagram professional account. It was last done for `@masterjii.demo` on 2026-12-30 and works end to end.

## Concepts that save hours

- **New Meta apps use "Unified login"** (Instagram API with Facebook Login for Business). Calls go to
  `graph.facebook.com/v27.0`, and the token is a Business Integration *system user* token that does not expire.
  The account ID comes from `/me/assigned_instagram_accounts`. Legacy "Instagram login" apps use
  `graph.instagram.com`; both are supported with `IG_GRAPH_HOST` / `IG_API_VERSION`.
- **The app must be Published (Live) to receive webhooks**, even for testing.
- **Who can trigger the bot:** until App Review grants Advanced Access, only accounts with a role on the app
  (admin, developer, tester) reach the webhook. After App Review, **anyone** who comments does: testers are a
  development-stage limit, not how the product works.
- **Meta's messaging rules:** one private reply per comment, within 7 days. Further DMs only within 24 h of the
  user's last message. The flow is built around both (see CONVERSATION.md).
- Real DMs arrive as `entry[].messaging[]`; the dashboard's "Test" button sends `entry[].changes[field=messages]`.
  Comments carry `value.comment_id` (the Test button uses `value.id`). The webhook handles all of these.

## Steps

1. **Accounts.** An Instagram *Professional* (Creator or Business) account for the persona, linked to a Facebook Page
   in a Business portfolio. Plus a second Instagram account to test from.
2. **Meta app** (developers.facebook.com): create a Business app and add the *Instagram* product with Unified login.
   Permissions: `instagram_business_basic`, `instagram_business_manage_comments`,
   `instagram_business_manage_messages`, `instagram_business_content_publish`.
   - App settings → Basic: set the privacy policy URL to `<PUBLIC_BASE_URL>/privacy` and the icon to
     `public/app-icon-1024.png`.
   - Redirect URL, if asked: `<PUBLIC_BASE_URL>/auth/callback`.
   - App roles → add the test account as an *Instagram Tester*. Accept the invite in that account, under
     Settings → Website permissions → Apps and websites → Tester invites (on the website; the mobile app may not show it).
3. **Instagram app setting:** in the persona account, Settings → Messages → Connected tools → turn on
   **Allow access to messages**.
4. **Tunnel.** `ngrok config add-authtoken <token>` once, then `npm run tunnel` (keep it running). Set `NGROK_DOMAIN`
   to a free static domain so the webhook URL never changes.
5. **Secrets in `.env`:** `INSTAGRAM_ACCESS_TOKEN` (API setup → Generate token, choosing the persona account) and
   `META_APP_SECRET` (App settings → Basic). Paste them yourself; no script prints them.
6. **`npm run ig:check`** creates `IG_VERIFY_TOKEN`, finds and saves `IG_ID`, and checks that the webhook answers
   through the tunnel. In the Meta app → Webhooks: set the callback URL it prints and the verify token, and subscribe
   to `comments` and `messages`. Then run `npm run ig:check -- --subscribe` once.
7. **Publish the app** (App Dashboard → Publish), and set `IG_MODE=live`.
8. **Post a Reel:** from the Studio (`/admin/studio` → Post Reel), or `npm run ig:publish -- --reel 1 --dry-run`, then
   without `--dry-run`. This is public, and the tunnel must be running so Instagram can fetch the video. It records
   the media ID in `IG_MEDIA_MAP`. Reels posted by hand get mapped with `npm run ig:check -- --write`, which reads the
   "Comment ARCH" line in the caption.
9. **Test:** comment `ARCH` on the Reel from the tester account. You should get a public reply, a DM, and buttons on
   the next question. `/admin/inbox` shows the conversation live.

## Going to production (Frido's account)

1. Create the app under Frido's Business portfolio (or transfer it), and connect Frido's creator account.
2. **App Review:** request Advanced Access for `instagram_business_manage_comments` and
   `instagram_business_manage_messages`, with a screencast of the comment → DM flow and the privacy URL. After
   approval, every commenter is served, no tester roles.
3. Deploy the app on a stable host (not a laptop + ngrok), point the webhook there, and move SQLite to Postgres if
   running more than one instance.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Webhook verification fails | `npm run ig:check`: the tunnel must be up, `npm run dev` running, and the verify token in Meta must equal `IG_VERIFY_TOKEN` |
| Test button works, real comments or DMs never arrive | App not Published; the account not subscribed (`ig:check -- --subscribe`); the sender has no app role (before App Review); "Allow access to messages" is off |
| `401 Invalid signature` in the log | `META_APP_SECRET` belongs to a different app |
| DM send fails with a window / permission error | The message is outside the 24-hour window, or the comment already got its one private reply |
| Buttons do not show | The webhook falls back to numbered text automatically; look for `quick replies rejected` in the log |
| `ig:publish` stuck in `IN_PROGRESS` | Instagram is still fetching the video through the tunnel. It must stay up; the script polls for 5 min |
| `/admin` returns 404 through the tunnel | Intended: open `/admin?key=<ADMIN_KEY>` once (sets a cookie), or use localhost |
