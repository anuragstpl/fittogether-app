# FitTogether

Plan workouts with friends, see each other's daily progress, and get meals and moves that fit
your health. One codebase for Android and iOS (Tauri 2): the same screens, the same Rust
engine and the same Supabase backend on both phones.

## How it fits together

| Part | Where | What it does |
| --- | --- | --- |
| Screens | `src/` (TypeScript, no framework) | Sign-in, onboarding (you, about you, food & health, goals, your plan), Today, Crew, Daily log, Plan, For you, workout player, progress, profile, tips, recommended resources, Pro |
| Engine | `crates/fittogether-core` (Rust, unit-tested) | Calorie plan (BMI, Mifflin-St Jeor, TDEE, deficit scenarios), health-aware meals for several diets and fasting windows, the personal workout plan (1–7 days, focus areas, warm-up/workout/cool-down), move swaps, templates, rings, streaks |
| Admin | `admin/index.html` (served at /fittogether/admin/) | Health tips and recommended products; only emails in `public.admins` can change anything |
| App shell | `src-tauri` | Tauri commands that expose the engine to the screens |
| Native bits | `plugins/mobilekit` | One plugin, two halves: Kotlin (Android) and Swift (iOS) for safe areas, share sheet, sign-in sheet, Sign in with Apple, steps, subscriptions |
| Backend | `supabase/` | Tables with row-level security, crew functions, `send-invite` and `delete-account` edge functions |

Health details, weight and daily logs are readable only by their owner. Crew members see
progress through database functions that respect each person's sharing switches: from the
daily log, only the metrics someone shares, and only once they submit that day's log
(`crew_logs`). See `docs/feedback-2026-12-31.md` for the 1.1 changes and
`supabase/tests/daily_log_privacy_check.sql` for the privacy check.

## One version, both stores

```
node scripts/version.mjs 1.0.1   # new version + build number (YYMMDDHH, Singapore time)
git commit -am "1.0.1" && git push
```

Android's `versionCode` and the App Store's `CFBundleVersion` come from the same number in
`src-tauri/tauri.conf.json`. Every push to `main` runs the **Build (Android + iOS)** workflow:
engine tests and the type-checked screens once, then the Android APK and the iOS simulator
build from that same commit.

Release builds:

- **Google Play**: the **Release build** workflow makes the unsigned `.aab`; it is signed
  outside GitHub with the upload key.
- **App Store**: on the Mac, `bash ios-release.sh fittogether --upload` builds, signs and
  uploads the same commit with the same build number.

## Develop

```
npm ci
npm run dev                      # screens in a browser (the engine falls back to a JS copy)
npm run tauri android dev        # on an Android phone or emulator
npm run ios:init && npm run tauri ios dev
cargo test --manifest-path crates/fittogether-core/Cargo.toml
```

Advice in the app is general guidance from public health sources, not medical advice.
