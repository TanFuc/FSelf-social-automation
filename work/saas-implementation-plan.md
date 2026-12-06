# Kế hoạch triển khai Website SaaS (Multi-Brand, Multi-Account & Prompt Config)

**Trạng thái:** Chờ owner review & duyệt trước khi implement code  
**Tham chiếu:** `AGENTS.md`, `docs/architecture/decisions.md` (ADR-016), `docs/architecture/system-design.md`, `docs/product/saas-web-spec.md`, `docs/technical/configuration.md`, `docs/technical/data-model.md`, `docs/technical/api-contract.md`

---

## 1. Tóm tắt kiến trúc & Ranh giới hệ thống
1. **Tách biệt Backend (`app/`) và Frontend (`web/`):**
   - **Backend (`app/`):** Node.js 24 + TypeScript modular monolith, PostgreSQL (`social` schema), phục vụ `/api/v1/*` (SaaS API), `/internal/v1/*` (n8n ticks), Telegram poller, AI Prompt Compiler/Generator, Media workers, Quota Guard, Publishers.
   - **Frontend (`web/`):** Dự án TypeScript độc lập (React + Vite + TypeScript hoặc Next.js, có `package.json`, design tokens, unit test & Playwright E2E riêng), giao tiếp với `app/` hoàn toàn qua `/api/v1/*` (proxy qua nginx/Vite/Docker Compose).
2. **Ranh giới `.env` (chỉ cấu hình hạ tầng):**
   - **Database:** `SOCIAL_POSTGRES_PASSWORD`, `DATABASE_URL`
   - **Telegram:** `BOT_ALIAS`, `TELEGRAM_MODE`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_CHAT_IDS`, `TELEGRAM_ALLOWED_USER_IDS`
   - **Cloudflare R2:** `R2_ENABLED=true`, `R2_ACCOUNT_ID=`, `R2_BUCKET=`, `R2_ACCESS_KEY_ID_FILE=`, `R2_SECRET_ACCESS_KEY_FILE=`
   - **Core Runtime & Security:** `APP_ENV`, `TZ`, `INTERNAL_API_KEY`, `SAAS_SESSION_SECRET`, `SAAS_CREDENTIAL_ENCRYPTION_KEY_FILE`, `FILE_MAX_MB`, `DISK_MIN_FREE_GB`, `AI_MODE`
   - **Không có trong `.env`:** `BRAND_SLUG`, `BRAND_NAME` và cấu hình tài khoản mạng xã hội.
3. **Quản lý động qua SaaS Web UI + PostgreSQL:**
   - **N Brands** + **N Social Accounts trên mỗi nền tảng** (>1 Facebook Page, >1 Instagram, >1 Threads, >1 Facebook Personal manual pack).
   - **Cấu hình Prompt đăng bài trên Website** theo 3 cấp (`brand_default` → `platform` → `account`), có versioning bất biến, rollback và dry-run preview (giữ `output-contract` khóa cứng ở backend).
   - **Responsive & Màu sắc đồng bộ:** Thiết kế hệ màu dịu mắt, tương phản cao trong `DESIGN.md`; responsive chuẩn trên Mobile (`375px`), Tablet (`768px`) và Desktop (`1280px+`).

---

## 2. Các điểm rủi ro & quyết định cần owner duyệt (Phase S0)
1. **Bảo mật Credential trên SaaS:** Token social nhập từ web được mã hóa **AES-256-GCM** qua `SAAS_CREDENTIAL_ENCRYPTION_KEY_FILE` (write-only, không trả về frontend/log).
2. **Xác thực SaaS Web:** Session cookie `HttpOnly` + CSRF token (`saas_users` / `saas_sessions`), tạo admin đầu tiên bằng CLI seed script lúc bootstrap.
3. **An toàn Prompt từ Website:** Prompt chỉnh trên web chỉ tùy biến giọng điệu/cấu trúc/CTA; backend luôn ép `output-contract` JSON schema, kiểm tra `media_ids` thật, cấm bịa giá/địa chỉ/hotline và cấm chèn biến secret.
4. **R2 (`R2_ENABLED=true`):** Vẫn fail-closed chặn ghi cho tới khi đủ `R2_ACCOUNT_ID`, `R2_BUCKET`, key files, quota ledger fresh và preflight pass.
5. **Stack Frontend:** Đề xuất **React + Vite + TypeScript + Tailwind CSS (hoặc CSS Modules với design tokens)** trong `web/` để build nhẹ, tách bạch hoàn toàn với `app/` và test Playwright/Vitest nhanh.

---

## 3. Lộ trình triển khai chi tiết (Phase S0 → S6)

### Phase S0 — Review Spec & Chốt Design System (`DESIGN.md`)
- Owner duyệt plan + spec.
- Tạo `DESIGN.md` chốt bảng màu đồng bộ dễ nhìn (Light-first neutral `#F8FAFC`/`#FFFFFF`, chữ `#0F172A`, primary teal `#0F766E`, semantic status badges), typography tiếng Việt (`Be Vietnam Pro` + `JetBrains Mono`), và quy tắc responsive (`375px`, `768px`, `1280px+`).

### Phase S1 — Backend: Database Migrations & Env Refactor (`app/`)
- Cập nhật `app/src/config.ts` & `docker-compose.yml`: bỏ bắt buộc `BRAND_SLUG`/`BRAND_NAME`; thêm `SAAS_SESSION_SECRET`, `SAAS_CREDENTIAL_ENCRYPTION_KEY_FILE`.
- Migration `008_saas_brands_and_bindings.sql`: mở rộng `social.brands`, `social.social_accounts`; tạo `social.telegram_chat_bindings`, `social.saas_users`, `social.saas_sessions`.
- Migration `009_encrypted_social_credentials.sql`: tạo `social.social_account_credentials`.
- Migration `010_prompt_templates.sql`: tạo `social.prompt_templates` và `social.prompt_template_versions` (hỗ trợ scope `brand_default` / `platform` / `account`, version bất biến).
- **Verify:** `migrate.js` chạy sạch; unit test config pass khi không có `BRAND_SLUG`.

### Phase S2 — Backend: SaaS API (`/api/v1/*`), Encryption, Prompt Compiler & Multi-Account (`app/`)
- `crypto/credentials.ts`: AES-256-GCM encrypt/decrypt, `key_version`, redaction.
- Auth + CSRF middleware (`/api/v1/auth/login`, `/logout`, `/me`).
- CRUD Brands, Multi-Account Social Hub (`/credentials` write-only, `/verify`, `/revoke`), Telegram Chat Bindings (`/brand <slug>` routing).
- Prompt Engine API (`/api/v1/brands/:brandId/prompts`, `/rollback`, `/preview`):
  - Resolve thứ tự ưu tiên `account` > `platform` > `brand_default` > fallback file `prompts/*.md`.
  - Whitelist biến cho phép, sanitize input, khóa cứng `prompts/output-contract.md` ở backend.
- Multi-account Drafts, Revision-bound Approval & GMT+7 Schedule API.
- **Verify:** Backend unit + integration tests với PostgreSQL thật.

### Phase S3 — Frontend Foundation, Design Tokens & Quản trị Brand / Social / Prompt (`web/`)
- Khởi tạo `web/` (tách riêng `package.json`, `tsconfig.json`, `vitest`, `playwright`).
- Xây dựng Design System components (AppShell responsive với Sidebar desktop + Bottom/Drawer nav mobile, Card/Table responsive switcher, StatusBadge, Form controls chạm >=44px).
- Các màn hình:
  - `/login`
  - `/brands` (tạo/sửa Brand, Profile, Keyword Dictionary)
  - `/brands/[id]/social` (thêm/quản lý **nhiều** Facebook Page, Instagram, Threads, FB Personal; nhập token write-only; Verify; Allowlist; daily limit & slots GMT+7)
  - `/brands/[id]/prompts` (chọn scope Brand/Platform/Account, editor + nút chèn biến an toàn, xem lịch sử version, Rollback, Dry-run Preview)
  - `/settings/telegram` (gán Telegram chat ↔ Brand)

### Phase S4 — Frontend Content Operations UI (`web/`)
- `/batches` (theo dõi batch `/new` → `KEY: VALUE` → `/done`, lỗi validation, media local)
- `/drafts` (preview caption + media theo từng tài khoản, sửa tạo revision mới, Approve độc lập từng tài khoản)
- `/schedule` (lịch GMT+7 theo Brand & tài khoản, `stock_valid_until`, hủy job an toàn)
- `/history` (permalink đã verify, tải **Manual Pack** cho nhiều tài khoản Facebook Personal)
- `/system` (R2 status, Quota Guard, Disk free, Telegram poller, kill switch `pause`/`resume`, Audit Log)

### Phase S5 — Docker Compose Integration (`app/` + `web/` + `postgres` + `n8n`)
- Cập nhật `docker-compose.yml` bổ sung service `saas-web` (build từ `web/`, proxy `/api/v1` sang `social-service:8080`, giữ `n8n` inactive mặc định).
- Kiểm tra healthcheck, CORS/SameSite cookie, CSP headers, non-root container.

### Phase S6 — Testing Đầy Đủ & Nghiệm thu
1. **Backend Tests (`app/`):**
   - Unit: config (không `BRAND_SLUG`), AES-256-GCM encryption/rotation, prompt variable whitelist & injection guard, keyword parser, timezone UTC↔GMT+7.
   - Integration (PostgreSQL): migrations 001–010, multi-brand isolation, N accounts daily cap & 120-min gap, approval revision invalidation, R2/quota fail-closed.
   - Security: Auth/CSRF enforcement, write-only credentials không rò rỉ trong API response/logs.
2. **Frontend Tests (`web/`):**
   - Unit/Component (Vitest + Testing Library): form validation, prompt variable insertion & rollback UI, multi-account state badges, approval guard.
   - **Playwright E2E + Responsive + A11y:**
     - Chạy full flow mock: Login → Tạo 2 Brands → Thêm >1 FB Page, >1 Threads, >1 IG, >1 FB Personal → Cấu hình & preview Prompt → Xem Batch/Draft → Sửa & Approve theo tài khoản → Kiểm tra Schedule GMT+7.
     - Kiểm thử responsive tại **375×812 (Mobile)**, **768×1024 (Tablet)**, **1280×800 (Desktop)**: assert `scrollWidth <= clientWidth` (không tràn ngang), kiểm tra vùng chạm >=44px trên mobile, kiểm tra contrast/a11y cơ bản.
3. **Bàn giao:** Cập nhật `work/implementation-log.md`, báo cáo kết quả test thật và diff từng phase.
