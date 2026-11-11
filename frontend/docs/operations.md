# Frontend operations

Commands below run from the `frontend` directory. This is an Expo 54 app using Expo Router, React Native, and Metro; `app/` contains its routes.

## Developer setup

Install Node.js and npm, then install dependencies with `npm install`. The repository includes `package-lock.json`; `package.json` also declares Yarn 1.22.22. Installation runs the `scripts/cmd-guard.js --preinstall` hook. Android Studio and an emulator, or Xcode and an iOS simulator on macOS, are needed to run the corresponding simulators.

Copy `.env.example` to `.env.local` and replace the placeholders with values for your environment. Expo loads these values into the client bundle; `EXPO_PUBLIC_` values are public and must not contain secrets. Configure the backend URL to be reachable from the target device: `localhost` on a physical device refers to that device, not the development machine.

| Setting | Purpose |
| --- | --- |
| `EXPO_PUBLIC_BACKEND_URL` | Required backend API base URL. The example uses `http://localhost:3000`. |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Required Supabase project URL and publishable key. |
| `EXPO_PUBLIC_GOOGLE_AUTH_ENABLED` | Set to `true` to enable Google sign-in; the example defaults to `false`. |
| `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID`, `EXPO_PUBLIC_FIREBASE_APP_ID` | Firebase configuration for Google sign-in. |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` | Google OAuth client IDs for the relevant platforms. Native redirects use the `breaksy` scheme; web requires an authorized Firebase domain. |
| `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY`, `EXPO_PUBLIC_REVENUECAT_WEB_API_KEY` | Public RevenueCat SDK keys for the platforms using purchases. |
| `EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID` | Entitlement identifier; defaults to `premium`. |
| `EXPO_PUBLIC_REVENUECAT_TEST_API_KEY` | Development/test builds only; do not ship a Test Store key in production. |
| `EXPO_PUBLIC_TURN_URLS`, `EXPO_PUBLIC_TURN_USERNAME`, `EXPO_PUBLIC_TURN_CREDENTIAL` | Optional WebRTC relay settings; URLs are comma-separated. These values are exposed to clients. The app otherwise configures public STUN servers. |

See [revenuecat.md](revenuecat.md) for purchase configuration. The frontend requires a separately running backend and access to the configured Supabase project; this repository's frontend configuration does not start or provision either service.

```sh
npm start             # Expo development server
npm run web           # Expo web development server
npm run android       # Start and open Android
npm run ios           # Start and open iOS
```

Native functionality includes WebRTC and RevenueCat native modules. Use an appropriate development or production native build when testing features that Expo Go cannot provide. `npm run reset-project` runs the starter reset script and changes the app files; it is not a setup step for this project.

## Checks and tests

```sh
npm run lint
npx tsc --noEmit
node scripts/test-crush-engine.mjs
node --test public/breaksy-games/crush/engine.test.mjs
```

The package has no `test` script. The two game-engine commands cover the Crush game rather than the entire application. Browser checks also exist in `scripts/check-breaksy-games.cjs` and `public/breaksy-games/run/verify.mjs`; they require a running server, Playwright and Chrome, and the former also requires `pngjs`. Those packages are not declared as direct project dependencies. Their default URLs are `http://127.0.0.1:4187` and `http://127.0.0.1:8768`, respectively; override them with `BREAKSY_GAMES_URL` or `RUN_TEST_ORIGIN`. They write screenshots and results under the project-level `output/game-review` directory. `PLAYWRIGHT_MODULE` can select a Playwright module for the latter script.

For release checks, exercise authentication, backend connectivity, navigation and platform-specific functionality against the intended environment. Verify purchases and calls on the actual target platforms and credentials.

## Web build and deployment

```sh
npm run build:web
```

This runs `scripts/generate-seo.mjs` before `expo export --platform web`. The generator writes `public/sitemap.xml`, `public/robots.txt`, and `public/llms.txt`, with a hard-coded `https://breaksy-1.vercel.app` origin. Review these generated files and the origin when deploying elsewhere. The static export goes to `dist/`.

`vercel.json` specifies `npm run build:web`, `dist` as the output directory, clean URLs, and rewrites for dynamic call, chat, group, and group-room routes. For a Vercel deployment, configure the required and applicable optional `EXPO_PUBLIC_` values in the target environment before the build, deploy the frontend using this configuration, and verify direct navigation to those routes. The repository does not specify a CI workflow or a Vercel project-linking/deploy command.

## Native builds

`app.json` configures the `breaksy` scheme, iOS bundle ID and Android package `com.breaksy.app`, permissions, native plugins, and the EAS project. `eas.json` requires EAS CLI 16 or later and defines `preview` (internal distribution, Android APK, `preview` environment) and `production` (auto-increment, `production` environment) profiles. With EAS CLI installed, authenticated, and access to the configured EAS project and credentials:

```sh
eas build --platform android --profile preview
eas build --platform ios --profile preview
eas build --platform android --profile production
eas build --platform ios --profile production
```

Configure each EAS environment with the appropriate public values before building, including production RevenueCat keys for releases. Store signing credentials and store submission require the relevant account access; the checked-in EAS configuration does not define a submission profile or automate store release.
