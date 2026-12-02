# Ferry

Send any file between phones, computers and TV boxes, on any network.

The website and the Android app share the same code, so every device can talk to every other:
Android app, iPhone (website), PC or Mac (website), Android TV (website).

## What's in this folder

| Folder / file | What it is |
|---|---|
| `www/` | The website. This is what you upload to Cloudflare Pages. The Android app uses the same files. |
| `www/config.js` | The only file you edit: your website address and relay address. |
| `relay/relay-worker.js` | The relay helper you paste into a Cloudflare Worker. |
| `android/` | The Android app project. |
| `android/keystore/` | **Your app's signing key. Back it up and keep it private.** Every future update must be signed with this exact key, or phones will refuse to install it over the old version. |
| `Ferry-1.0.apk` | The ready-to-install Android app. |

## Step 1: Put the website online (free)

1. Create a free account at cloudflare.com.
2. In the dashboard, go to **Workers & Pages**, choose **Create**, then **Pages**, then **Upload assets**.
3. Name the project, for example `ferry-share`, then drag in the `www` folder and deploy.
4. Your site is now at `https://ferry-share.pages.dev`. You can attach your own domain later (about $10 a year).

## Step 2: Turn on the relay (free for the first 1,000 GB a month)

The relay is what makes transfers work between different networks, such as home Wi-Fi to mobile data.

1. In the Cloudflare dashboard, open **Realtime**, then **TURN Server**, and create a TURN key.
   Copy the **Key ID** and the **API token**. The token is shown once, so save it somewhere safe.
2. Go to **Workers & Pages**, choose **Create**, then **Worker**. Name it `ferry-relay` and deploy the starter code.
3. Choose **Edit code**, delete what's there, paste in everything from `relay/relay-worker.js`, and deploy.
4. In the Worker's **Settings**, under **Variables and Secrets**, add:
   - `TURN_KEY_ID`: your Key ID (type: Text)
   - `TURN_KEY_API_TOKEN`: your API token (type: Secret)
   - `ALLOWED_ORIGINS`: `https://ferry-share.pages.dev,https://localhost` (use your real site address; `https://localhost` is the Android app)
5. Your relay address is shown on the Worker page, for example `https://ferry-relay.yourname.workers.dev`.
   Open it in a browser. You should see a list of `iceServers`. If you see an error, check the two keys.

## Step 3: Connect the pieces

1. Open `www/config.js` in Notepad and fill in your two addresses:
   ```js
   SITE_URL: 'https://ferry-share.pages.dev',
   RELAY_URL: 'https://ferry-relay.yourname.workers.dev'
   ```
2. Upload the `www` folder again: in Cloudflare Pages, open your project and choose **Create deployment**.
3. Rebuild the Android app so it knows the addresses too (see below).

## Installing the Android app

Copy `Ferry-1.0.apk` to the phone (or send it with Ferry itself) and tap it.
Android will ask you to allow installs from that app (for example Files or Chrome). Allow it, then install.

To send something from the Gallery or Files app: tap **Share**, then pick **Ferry**.
Received photos go to `Pictures/Ferry`, videos to `Movies/Ferry`, music to `Music/Ferry`, and everything else to `Download/Ferry`.

## Rebuilding the Android app

Needs Node.js, JDK 21 and the Android SDK (Android Studio installs the last two).

```
npm install
npx cap sync android
cd android
gradlew assembleRelease        (on Mac/Linux: ./gradlew assembleRelease)
```

The new APK is `android/app/build/outputs/apk/release/app-release.apk`.
Before each release, raise `versionCode` (and `versionName`) in `android/app/build.gradle`.

## How it works

- **Pairing:** each device registers its 6-digit code with a pairing service (PeerJS's free public server).
  For a large public release, run your own pairing server (the free `peer` package from npm) and set
  `PEER_SERVER` in `config.js`, for example `PEER_SERVER: { host: 'pair.yourdomain.com', port: 443, path: '/', secure: true }`.
- **Transfer:** the devices then connect directly (WebRTC). If their networks block that, the data goes through your Cloudflare relay.
- **Privacy:** files are encrypted in transit and never stored on a server. Only someone with your current code can connect.
