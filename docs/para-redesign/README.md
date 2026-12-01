# PARA application redesign review

Branch `henry/para-full-app-ui-refresh`, based on `origin/main` at `50e36e3be55a32b4991385653f1580f48114f2d5`. The original checkout and its untracked resource brief are separate from this worktree.

## Before and after

The images use synthetic users, classes, observations, replies and a generated 35-second recording. The before images use the base commit. The teacher after image was captured with the observation selected by keyboard.

| Experience | Before | After |
| --- | --- | --- |
| Teacher recording review · 1440px English | [Before](teacher-before.jpg) | [After](teacher-after.jpg) |
| Student feedback with a grade · 390px Vietnamese | [Before](student-before.jpg) | [After](student-after.jpg) |

The mobile student Figma board was available. The teacher and component boards were inaccessible through Figma after a rate limit and an empty-node response. The written approved specifications drove those layouts. Exact comparison against these two Figma frames remains for review.

## Scope and shared-component risks

The [coverage matrix](coverage.md) reconciles the 45 original screen and entry records and the 38 resource requests against current main. The two P0 commits are Aaron’s existing token and primitive work. The redesign uses those tokens and form primitives, with the existing PARA sprite and logo. Task surfaces use local Jakarta 600 and Be Vietnam Pro, neutral light/dark pairs, independent 3px focus, compact lists, and bounded reading text.

- StudioShell serves teacher, student and restricted admin. Mobile menu, theme, role destinations, search, profile links and tours use the existing components. Layout rules are scoped to `.para-rd`. Marketing does not opt in. The unavailable page branches on the existing product-path helper.
- Teacher review keeps media and timed observations together and gives the letter a separate desktop pane. Selecting an observation seeks and plays. Native playhead updates and keyboard focus are independent of the selected observation. Choosing a report moment remains a separate action. The media cache is read after hydration to keep the server and initial client render consistent.
- Current main adds Save draft, current-session practice capture and preview, Zalo recovery and operational demo submissions. Save draft persists a letter without releasing it. Send makes it visible to the student. Existing approval, Take back, deletion confirmations, pitch displays and media permissions remain in the handlers.
- Student feedback gives the reply a reading surface and omits the grade chip when absent. The assignment title only takes priority within the existing submit-access condition. File selection and recording preview precede the existing submit action. Role/session gates, copy dictionaries, storage and API contracts stay with their current implementations.
- Valid class-code links lead to the existing role onboarding path or enter the signed-in class. The guest join form in the brief is obsolete. Independent help and verification pages were absent from the route tree. Verification email, recovery and errors use existing entry screens and callbacks.

## Verification

- **Passed** · project lint, TypeScript without incremental output, Vitest 446 tests, Next production build and the 7 existing Playwright tests. The auth tests now use the active Vietnamese dictionary and distinguish password from confirmation. Two existing test fixtures were corrected for strict TypeScript. The build reports the existing missing Next ESLint-plugin warning.
- **Passed** · isolated PostgreSQL plus a loopback Storage substitute. The app visited teacher curriculum, assigned a piece to an existing class and persisted it. It opened the submission from the inbox, sought 0:24 by keyboard, preserved selected observation/focus after moving the playhead to 0:30, saved without publishing, then sent. The student drawer restored focus on Escape. File selection left the submission count unchanged. Explicit send created a new take after transfer, and student history fetched the teacher’s reply without an empty grade slot. Settings, back navigation and the opposite-role guard were exercised.
- **Passed** · 50 Chromium route and state renders at 390, 768, 1440 and 2560px, bilingual and both themes. Production-pass captures include browser-resolved local font families. 8 WebKit smoke renders include mobile Vietnamese dark mode and reduced motion. Both visual matrices completed with no horizontal overflow. Screenshot sets and local fixture scripts are in `tmp/para-review/` in the worktree. The full captures are local test output.
- **Limits** · External sign-in, verification/reset delivery, real Supabase, real microphone/camera, worker responses and destructive operational actions need an isolated staging account. The browser used signed synthetic application sessions. Both onboarding layouts, the product 404, component preview, tour replay and cancel of Take back were also exercised. One WebKit Load failed event occurred during the final teacher review navigation even though the page rendered. Recheck signed-media load and seek in Safari with the staging Storage service.
- **Deployment** · GitHub Actions builds PRs and main. The repo’s Cloud Build comments describe a worker trigger restricted to `dev`. The app uses Vercel according to those comments. Git-connected preview configuration is outside this checkout. Review CI and any automatically generated preview separately. There are no migrations or hosting configuration changes in this branch.

## Review locally

Open [the component preview](http://localhost:3018/en/redesign-preview) on the local development server, or run `npm ci` then `npm run dev -- --port 3018` from this worktree with isolated development environment variables. The actual route screenshots above can be inspected without a session. For live role pages, use an isolated teacher/student account and the existing login paths.

Before merge, compare the teacher and primitive boards in Figma, check live provider recovery and physical-device recording with isolated staging accounts, review the role coverage and CI, and obtain Aaron’s code review.
