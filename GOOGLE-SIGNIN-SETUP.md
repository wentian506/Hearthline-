# Turn on real "Continue with Google" (use your own Gmail)
Never share your Gmail password with anyone. You sign in on Google's own page; Hearthline only receives your name, email and photo.
Google's console menus change names now and then; the steps below follow the current layout.

## 1. Create the Google credentials (about 5 minutes)
1. Open https://console.cloud.google.com and sign in with your Gmail. Create a project named `hearthline`.
2. Open **APIs & Services -> OAuth consent screen** (may be called *Google Auth Platform*).
   - User type / audience: **External**. App name: Hearthline. Support email: your Gmail.
   - Keep publishing status on **Testing**, and add **your Gmail address under "Test users"**.
     (In Testing mode only listed test users can sign in. Otherwise Google shows "Access blocked".)
3. Open **APIs & Services -> Credentials -> Create credentials -> OAuth client ID** -> type **Web application**.
   - Authorized redirect URIs (add both):
     `http://localhost:3000/auth/google/callback`
     `https://YOUR-SITE-URL/auth/google/callback`   (add after you deploy)
4. Copy the **Client ID** and **Client secret**.

## 2. Run it locally with Google sign-in
Copy `.env.example` to `.env` and fill:
```
GOOGLE_CLIENT_ID=<your client id>
GOOGLE_CLIENT_SECRET=<your client secret>
BASE_URL=http://localhost:3000
SESSION_SECRET=<any long random text>
```
Run `npm start`, open http://localhost:3000/signin, press **Continue with Google**, pick your Gmail, allow access.
You land on the dashboard with your Google name and photo in the header. (The demo name/email form is switched off automatically.)

## 3. Production (Elastic Beanstalk)
Add the same four values as environment properties, with `BASE_URL=https://YOUR-SITE-URL`.
Google requires **HTTPS** for any redirect URI that is not localhost, so add an HTTPS listener (see DEPLOY.md) first.
Then add `https://YOUR-SITE-URL/auth/google/callback` to the client's redirect URIs in Google Cloud.
To let anyone sign in (not only test users), press **Publish app** on the consent screen.

## 4. Troubleshooting
| Symptom | Fix |
|---|---|
| `redirect_uri_mismatch` | The redirect URI in Google Cloud must exactly equal `BASE_URL` + `/auth/google/callback` (http vs https, port, no trailing slash). |
| "Access blocked: app has not completed verification" | Add your Gmail as a Test user (step 1.2). |
| Redirected to `/signin?error=1` | Wrong client secret, expired code, or BASE_URL mismatch. The server log prints the reason. |
| Signed out after every restart | Set a fixed `SESSION_SECRET`. |
| Still see the name/email demo form | GOOGLE_CLIENT_ID / SECRET are not set in the running server's environment. |
