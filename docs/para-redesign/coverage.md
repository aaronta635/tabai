# Route and surface coverage

53 records from the original 45 and 8 current-main or review surfaces. **27 redesigned directly**, **14 covered by shared components**, **11 excluded with reason**, **1 blocked**. Browser checks use a local synthetic database. Results describe the listed check, not every role action on the route.

| Role | Route or surface | Main task | Redesign treatment | Implementation file | Verification evidence/status |
| --- | --- | --- | --- | --- | --- |
| Shared pre-app | `/` | Marketing before role entry | **Excluded** · Public brand reference | `app/(marketing)/page.tsx` | E01 · Existing landing E2E passed |
| Teacher | `/login/teacher` | Sign in to the correct role | **Direct** · Role choice, labelled sign-in and status feedback | `components/auth/login-form.tsx` | E02 · Chromium EN and VI; E2E |
| Teacher | `/signup/teacher` | Create role-specific account | **Direct** · Teacher entry and persistent password labels | `components/auth/signup-form.tsx` | E04 · Chromium EN and VI; E2E |
| Teacher | `/onboarding` | Complete role-specific setup | **Direct** · Bounded setup sheet and labelled choices | `app/onboarding/page.tsx` | E06 · Synthetic teacher session |
| Student | `/login/student` | Sign in to the correct role | **Direct** · Student role choice and error/reset notices | `components/auth/login-form.tsx` | E03 · Chromium, WebKit; E2E |
| Student | `/signup/student` | Create role-specific account | **Direct** · Student entry and confirmation labels | `components/auth/signup-form.tsx` | E05 · Chromium EN; class-link redirect |
| Student | `/onboarding` | Complete role-specific setup | **Direct** · Separate student setup and class-code stage | `app/onboarding/page.tsx` | E07 · Synthetic student session |
| Guest / student | `/join/[code]` | Join a class by code | **Excluded** · Redirect-only on current main | `app/join/[code]/page.tsx` | P01 · Valid guest code resolved to student signup |
| Guest / student | `/l/[code]` | View piece and send first recording | **Direct** · Bounded task sheet, reference and upload | `app/l/[code]/page.tsx` | P02 · Chromium synthetic piece and video |
| Teacher | `/teacher` | Class-first home and work needing attention | **Direct** · Unanswered takes first; lessons and activity secondary | `app/teacher/page.tsx` | T01 · EN desktop, VI mobile and ultrawide |
| Teacher | `/teacher/classes` | Find or create a class | **Shared** · Class cards and existing creation dialog | `components/studio/group-card.tsx; application.css` | T02 · Chromium desktop class list; existing dialog unit tests |
| Teacher | `/teacher/classes/[id]` | Manage class members and work | **Direct** · Class context, code and separated invite, work and roster sections | `app/teacher/classes/[id]/page.tsx` | T03 · Chromium desktop synthetic class |
| Teacher | `/teacher/curriculum` | Maintain parts and pieces; assign work | **Direct** · Curriculum workbench and dense piece actions | `app/teacher/curriculum/page.tsx; application.css` | T04 · Chromium desktop; assignment journey |
| Teacher | `/teacher/curriculum/[id]` | Piece resources and assignment | **Direct** · Identity, sharing bar, instructions, resources and existing diagnostics | `app/teacher/curriculum/[id]/page.tsx; components/teacher/assign-dialog.tsx` | T05 · Chromium desktop; assignment persisted |
| Teacher | `/teacher/submissions` | Find recordings by class/student/status | **Direct** · Compact inbox rows, status and filters | `components/teacher/submission-cabinet.tsx; application.css` | T06 · Chromium EN and VI mobile; inbox to review |
| Teacher | `/teacher/submissions/[id]` | Review recording and send teacher response | **Direct** · Media and observations beside feedback editor | `components/teacher/queue-client.tsx; fact-bars.tsx` | T07 · Chromium keyboard seek, draft and send; WebKit layout |
| Teacher | `/teacher/roster` | Find learner and class membership | **Direct** · Roster table, approval and report links | `app/teacher/roster/page.tsx; application.css` | T08 · Chromium desktop synthetic roster |
| Teacher | `/teacher/schedule` | Create/manage lessons and attendance | **Shared** · Scrollable week grid, session sheet and attendance controls | `components/schedule/week-calendar.tsx; application.css` | T09 · Chromium teacher week grid |
| Teacher | `/teacher/search?q=…` | Find class, learner or piece | **Direct** · Bounded result groups and readable row links | `app/teacher/search/page.tsx` | T10 · Chromium search results |
| Teacher | `/teacher/profile` | Edit teaching profile | **Shared** · Profile form, avatar and fields | `components/profile/profile-editor.tsx; application.css` | T11 · Chromium desktop |
| Teacher | `/teacher/settings` | Appearance, delivery and voice samples | **Direct** · Appearance, delivery, voice settings and destructive group | `app/teacher/settings/page.tsx` | T12 · Chromium desktop |
| Student | `/student` | Find assigned piece and recent reply | **Direct** · Assigned task above optional examples and activity | `app/student/page.tsx` | S01 · Chromium 390px VI; menu and task |
| Student | `/student/classes` | Find joined classes | **Shared** · Joined classes and existing join disclosure | `components/studio/group-card.tsx; application.css` | S02 · Chromium 390px VI |
| Student | `/student/classes/[id]` | See assigned pieces in a class | **Shared** · Leading assigned piece and grouped work/lessons | `app/student/classes/[id]/page.tsx; application.css` | S03 · Chromium 390px VI |
| Student | `/student/work` | Find current assigned work | **Direct** · Class-grouped assignment rows and action | `app/student/work/page.tsx; application.css` | S04 · Chromium 390px VI |
| Student | `/student/work/[code]` | Understand task and select/record/send take | **Direct** · Title and instructions above reference/recording and history | `app/student/work/[code]/page.tsx; student/upload-form.tsx` | S05 · Chromium file-selection and send journey; WebKit layout |
| Student | `/student/takes` | Read own recording history | **Direct** · Recording history with compact status rows | `app/student/takes/page.tsx; application.css` | S06 · Chromium 390px VI |
| Student | `/student/takes/[id]` | Watch own take and read latest reply | **Direct** · Native playback and opaque reply surface, optional grade | `app/student/takes/[id]/page.tsx` | S07 · 390px VI with and without grade; WebKit dark; reply verified |
| Student | `/student/progress` | Read activity counts and frequency | **Direct** · Existing counts and 28-day activity, readable numeric spacing | `app/student/progress/page.tsx; application.css` | S08 · Chromium 390px VI |
| Student | `/student/schedule` | See teacher-set lesson schedule | **Shared** · Read-only week and existing mobile details | `components/schedule/session-panel.tsx; application.css` | S09 · Chromium 390px VI; dialog unit coverage |
| Student | `/student/search?q=…` | Find own class or assigned work | **Direct** · Bounded groups and long-search titles | `app/student/search/page.tsx` | S10 · Chromium 390px VI |
| Student | `/student/profile` | Edit own details | **Shared** · Profile controls and class entry disclosure | `components/profile/profile-editor.tsx; application.css` | S11 · Chromium 390px VI |
| Student | `/student/settings` | Choose theme; delete account with consent | **Direct** · Appearance, replay tour and account deletion group | `app/student/settings/page.tsx` | S12 · Chromium mobile; back navigation |
| Token report recipient | `/r/[token]` | Read shared weekly report, not a parent workspace | **Direct** · Token report reading and navigation surfaces | `app/r/[token]/page.tsx; application.css` | R01 · Chromium synthetic token report |
| Internal admin | `/admin` | Separate internal metrics and teacher utilities | **Shared** · Restricted operational shell and sign-in | `app/admin/layout.tsx; application.css` | A01 · Chromium admin and unauthenticated gate |
| Internal admin | `/admin/voices` | Internal voice/reply curation | **Shared** · Existing voice forms under restricted shell | `app/admin/voices/page.tsx; application.css` | A02 · Chromium desktop; read only |
| Shared | `/login` | Compatibility entry, not an additional screen | **Excluded** · Compatibility redirect without screen | `app/login/page.tsx` | X01 · Redirect source traced; entry E2E |
| Shared | `/signup` | Compatibility entry, not an additional screen | **Excluded** · Compatibility redirect without screen | `app/signup/page.tsx` | X02 · Redirect source traced; entry E2E |
| Shared | `/auth` | Compatibility entry, not an additional screen | **Excluded** · Compatibility redirect without screen | `app/auth/page.tsx` | X03 · Redirect source traced; entry E2E |
| Guest / student | `/c/[code]` | Compatibility entry, not an additional screen | **Excluded** · Compatibility redirect without screen | `app/c/[code]/page.tsx` | X04 · Route definition checked against main |
| Student | `/s/[token]` | Compatibility entry, not an additional screen | **Excluded** · Compatibility redirect without screen | `app/s/[token]/page.tsx` | X05 · Route definition checked against main |
| Teacher | `/t/[invite]` | Compatibility entry, not an additional screen | **Excluded** · Compatibility redirect without screen | `app/t/[invite]/route.ts` | X06 · Route definition checked against main |
| Teacher | `/teacher/pieces` | Compatibility entry, not an additional screen | **Excluded** · Compatibility redirect without screen | `app/teacher/pieces/page.tsx` | X07 · Route definition checked against main |
| Teacher | `/teacher/queue` | Compatibility entry, not an additional screen | **Excluded** · Compatibility redirect without screen | `app/teacher/queue/page.tsx` | X08 · Route definition checked against main |
| Teacher | `/teacher/schedule/[id]` | Compatibility entry, not an additional screen | **Excluded** · Compatibility redirect without screen | `app/teacher/schedule/[id]/page.tsx` | X09 · Route definition checked against main |
| Student | `/student/work/[code]/practice` | Reference, capture and practice history | **Direct** · Practice stage panes, recording controls and long-title wrapping | `components/student/practice-session.tsx; application.css` | S13 · Chromium 390px VI; recorder unit cases |
| Internal admin | `/admin/submissions` | Find demo submissions | **Shared** · Bounded group/row presentation within restricted shell | `app/admin/submissions/page.tsx; application.css` | A03 · Chromium synthetic demo take list |
| Internal admin | `/admin/submissions/[id]` | Review a demo take | **Shared** · Shared recording review under existing admin guard | `app/admin/submissions/[id]/page.tsx; queue-client.tsx` | A04 · Chromium synthetic demo take detail |
| Shared | `App unavailable / 404` | Recover from invalid or inaccessible routes | **Direct** · Product-only unavailable sheet and existing return link | `app/not-found.tsx` | U01 · Synthetic invalid link |
| Teacher / student | `Mobile drawer and workspace tour` | Navigate or resume existing guidance | **Shared** · Scoped navigation, independent focus ring and existing dialog | `components/studio-shell.tsx; studio/studio-tour.tsx` | U02 · Drawer Escape and focus return; tour unit tests |
| Teacher / student | `Loading and status surfaces` | Recognise pending, empty and failure states | **Shared** · Existing skeletons, labelled errors and status treatments | `app/student/loading.tsx; app/teacher/loading.tsx; application.css` | U03 · Pending render and unit tests; no production worker |
| Teacher / student | `Zalo recovery dialog` | Recover account link | **Blocked** · Inherited field/button/dialog presentation | `components/account/zalo-recovery-card.tsx; application.css` | U04 · Component tests passed. Provider-authenticated browser state requires staging account |
| Internal reviewer | `/redesign-preview` | Inspect primitive states | **Shared** · Reused existing P0 branch preview; product commands remain separate | `app/(dev)/redesign-preview/page.tsx` | U05 · Local synthetic preview |

## Component request reconciliation

- **R01–R07, R29, R31–R32** use the existing geometry and sprite, scoped palette, role-based shell, layout, auth primitives and short interaction states.
- **R08–R17, R24–R27** map to setup, list and class patterns, existing assignment/media forms, filters, schedules, settings and share controls.
- **R18–R23, R28, R30 and R37–R38** cover review, observation/timestamp distinctions, Save draft, Send and Take back, independent student reply, optional grade, statuses, counts and diagnostic panes.
- **R33–R34** retire student-wide texture from rendering and retain stored assets and compatibility paths. **R35–R36** cover the existing token report and restricted operational screens.
