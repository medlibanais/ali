# End-to-end tests (Detox)

`journey.e2e.ts` walks a brand-new user through the app on a real
Android emulator:

1. Launch, tap **Create account**, register with a fresh email and a password
   that meets the rules (8+ chars, upper, number, symbol).
2. Confirm the email (the test reads the confirmation mail from the local
   mail catcher and opens the link), then sign in.
3. Go through the onboarding interview, which asks one question per screen:
   start, type a name, pick the focus pillar, keep the suggested answer to one
   goal, skip the next one, then tap **Skip the rest** to jump to the last
   question and type a unique username. The full interview has 19 screens, or
   18 when the prayer question does not apply.
4. Pick **Design it by hand instead**, roll the dice 3 times, save.
5. On Today, note the XP, tick the first quest.
6. Check the XP on screen went up, and that `gamification.total_xp` in the
   database matches it.

It also checks the database after onboarding (`onboarding_completed`,
`username`, `focus_pillar`) and after the avatar (`avatar_config` saved). All database reads
use the test user's own session, so RLS applies as in the app.

## Why local Supabase

Every run creates a real account, so the tests use the local stack, never the
live project. The build script refuses a `*.supabase.co` URL unless
`E2E_ALLOW_REMOTE=1` is set. Local Supabase has email confirmation on (like
production), and its mail catcher (Mailpit, port 54324) is how the test gets
the confirmation link. Test accounts pile up locally; `npm run db:reset`
from the repo root clears them.

## One-time setup

- Docker running, then from the repo root: `npm install` and `npm run db:start`.
- **Android** (Windows, macOS or Linux): Android Studio with an emulator,
  **JDK 17** (`JAVA_HOME`; Gradle 8.8 cannot run on Java 22+) and
  `ANDROID_HOME` set (`setx ANDROID_HOME "$env:LOCALAPPDATA\Android\Sdk"` in
  PowerShell). Use an **API 34 emulator**: Detox 20.28's test runner crashes
  on Android 37 (`InputManager.getInstance` was removed).
  The default AVD name is `Pixel_7_API_34`; use yours with
  `set DETOX_AVD=<name>` (Windows) or `export DETOX_AVD=<name>`.
  `emulator -list-avds` lists them. `ANDROID_HOME` must be set.

## Run

From `mobile/`:

```
npm run e2e:build:android   # once per app change, ~10 min the first time
npm run e2e:test:android

```

The build is a **Release** build made just for tests (`e2e/scripts/build.js`):
it runs `expo prebuild --clean` with `DETOX_E2E=1`, which makes
`app.config.js` add the Detox native harness (`@config-plugins/detox`), then
builds natively. The Supabase URL and key come from `supabase status`
(the Android app uses `10.0.2.2`, the emulator's name for your computer).
The script checks the built bundle contains that URL before it finishes.
Your normal dev client and EAS builds do not get any Detox code.

Failing steps save a screenshot and the device log in `e2e/artifacts/`.

## Notes

- Detox's automatic idle-waiting is off: the app has never-ending
  animations (ambient background, breathing avatar), so every step waits for
  its own element instead.
- The test finds things by `testID`, never by text, so it works in English, French and Arabic. If you rename or remove one of these,
  update the test: `login-create-account`, `login-email`, `login-password`,
  `login-submit`, `register-email`, `register-password`, `register-submit`,
  `verify-title`, `verify-back-to-sign-in`, `onboarding-step-1` to `onboarding-step-6`, `onboarding-scroll`, `onboarding-continue`,
  `onboarding-skip`, `onboarding-skip-rest`, `interview-focus-family`,
  `onboarding-first-name`, `onboarding-username`, `ai-avatar-design-by-hand`,
  `avatar-randomize`, `avatar-save`, `today-scroll`, `quest-complete`,
  `today-total-xp`.
- On Android the test grants the notification permission, turns off Google autofill, and before each step checks which window has focus (`e2e/support/android.ts`). If a system prompt took it, the test logs which window and presses Back.
- `npm run typecheck:e2e` typechecks the test files.
