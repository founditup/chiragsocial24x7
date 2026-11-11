# RevenueCat setup

Breaksy uses RevenueCat as the source of truth for Premium access. The app may cache a verified entitlement for offline use, but it never creates an entitlement locally.

## Dashboard configuration

- Project: `Breaksy`
- Entitlement: `premium`
- Current offering: `default`
- Weekly package: `$rc_weekly` -> `breaksy_weekly`
- Monthly package: `$rc_monthly` -> `breaksy_monthly_790` (USD 7.90 in Test Store)
- Annual package: `$rc_annual` -> `breaksy_yearly`

The existing products use RevenueCat Test Store. Replace the development key with platform public SDK keys before release. Apple and Google product identifiers should match the identifiers attached to the offering, or the offering should be updated to the production products.

## Environment

Set the public key for each shipped platform:

```dotenv
EXPO_PUBLIC_REVENUECAT_IOS_API_KEY=appl_...
EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY=goog_...
EXPO_PUBLIC_REVENUECAT_WEB_API_KEY=rcb_...
EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID=premium
```

`EXPO_PUBLIC_REVENUECAT_TEST_API_KEY` is only for local development and test builds. Real purchases require an Expo development build or production native build; Expo Go uses RevenueCat Preview API Mode.

## Hosted web funnel

RevenueCat hosted Funnels and Purchase Links require Stripe, Paddle, or RevenueCat Billing. Connect the selected payment provider in RevenueCat, then create the hosted Funnel and set its successful checkout destination to the Breaksy app. This financial-account connection must be completed by the account owner.
