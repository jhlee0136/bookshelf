# 구글 로그인 + Supabase 설정 (무료)

여행일정관리서비스(핀데이)와 같은 방식입니다: **Supabase Auth의 Google 로그인**.
이 앱은 `.env`에 `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`가 없으면 로그인 없이 브라우저에만 저장하는 로컬 모드로 동작하고, 값을 넣으면 로그인 화면이 켜집니다.

## 1. Supabase 프로젝트
- 독서 서비스 전용 프로젝트를 쓰는 것을 권장합니다 (다른 서비스와 `profiles` 같은 테이블 이름이 겹칠 수 있음).
- SQL Editor에서 `supabase/schema.sql` 실행.
- Settings → API 에서 **Project URL** 과 **publishable key** 를 `.env` 에 넣습니다 (`.env.example` 참고).
  `service_role` / secret 키는 절대 넣지 않습니다.

## 2. Google Cloud (OAuth 클라이언트)
1. Google Cloud Console → API 및 서비스 → 사용자 인증 정보 → **OAuth 클라이언트 ID** 만들기 (웹 애플리케이션).
   기존에 핀데이용으로 만든 클라이언트를 재사용하려면, 같은 Supabase 프로젝트일 때만 그대로 쓰면 됩니다.
2. **승인된 리디렉션 URI**: `https://<프로젝트>.supabase.co/auth/v1/callback`
3. OAuth 동의 화면: 게시 상태가 *테스트 중*이면 등록한 테스트 사용자만 로그인됩니다. 누구나 쓰게 하려면 *프로덕션으로 게시* (기본 정보·이메일만 쓰면 별도 심사 없음).

## 3. Supabase에서 Google 켜기
- Authentication → Providers → **Google** 켜고 위 클라이언트 ID / 보안 비밀 입력.
- Authentication → URL Configuration
  - **Site URL**: 배포 주소 (`https://jhlee0136.github.io/bookshelf/`)
  - **Redirect URLs**: `http://localhost:5173/**`, `https://jhlee0136.github.io/bookshelf/**`

## 4. 사이트 올리기 (GitHub Pages)
- 저장소 Settings → Pages → Source 를 **GitHub Actions** 로 둡니다.
- Settings → Secrets and variables → Actions → **Variables** 에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` 를 넣습니다 (브라우저에 공개되는 값이라 Variables 에 둬도 됩니다).
- `main` 에 푸시하면 `.github/workflows/pages.yml` 이 빌드해서 올립니다.

## 5. 서버 함수 (Supabase Edge Functions)
책 검색(`book`)과 푸시 보내기(`push`) 두 개입니다. 코드는 `supabase/functions/` 에 있습니다.
- Supabase 대시보드 → Edge Functions → **Deploy a new function** → *Via Editor* 에서 함수 이름 `book`, `push` 로 각각 만들고 `index.ts` 내용을 붙여 넣습니다. **Verify JWT 는 끕니다** (book 은 누구나 부르고, push 는 비밀 값으로 확인합니다).
- Edge Functions → **Secrets** 에 `KAKAO_REST_KEY`, `NL_CERT_KEY`, `VAPID_PRIVATE_KEY`, `PUSH_SECRET` 을 넣습니다.
- 화면은 배포본에서 `https://<프로젝트>.supabase.co/functions/v1/book` 을 부릅니다. 개발 서버(`npm run dev`)는 `.env` 의 키로 같은 코드를 직접 돌립니다.

## 휴대폰 푸시 알림
1. Supabase SQL Editor 에서 `supabase/migration_015.sql` 을 실행한다.
2. 위 5번대로 `push` 함수를 올리고 Secrets 에 `VAPID_PRIVATE_KEY`, `PUSH_SECRET` 을 넣는다.
3. SQL Editor 에서 `public.push_config` 에 함수 주소(`https://<프로젝트>.supabase.co/functions/v1/push`)와 `PUSH_SECRET` 값을 넣는다.
- 값은 내 컴퓨터의 `push-keys.local.txt` 에 있다 (git 에 올라가지 않는다). 키를 새로 만들면 `src/push.ts` 와 `supabase/functions/push/index.ts` 의 공개 키도 함께 바꾼다.

## 계정 관리 · 차단·신고 (migration_017.sql)
`supabase/migration_017.sql` 을 SQL Editor 에 통째로 붙여넣어 실행합니다. 계정 삭제, 차단, 신고, 알림 종류별 끄기가 켜집니다.
- 신고 내용은 앱에서는 읽을 수 없습니다. Supabase 의 Table Editor 에서 `reports` 표를 열어 확인합니다.

## 도서관 정보나루 연동 (library 함수)
1. 정보나루(data4library.kr)에서 인증키를 발급받아 Supabase **Secrets** 에 `DATA4LIBRARY_KEY` 로 넣습니다.
2. Edge Functions 에 `library` 함수를 만들고 `supabase/functions/library/index.ts` 내용을 붙여넣어 배포합니다(Verify JWT 끔).
3. 읽고 싶은 책의 "도서관에서 찾기", 책 정보의 "함께 읽힌 책", 공용 서재의 "추천" 탭(함께 읽힌 책, 요즘 뜨는 책, 많이 빌려 읽는 책)이 켜집니다.
- 정보나루 표지 이미지는 화면 표시에만 쓰고 저장하지 않습니다(이용약관).

## 확인
로컬에서 `npm run dev` → "Google로 계속하기" → 로그인 후 책장 화면으로 돌아오면 성공입니다.
