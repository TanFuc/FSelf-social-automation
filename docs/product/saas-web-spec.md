# SaaS Web Application Specification (`docs/product/saas-web-spec.md`)

## 1. Mục tiêu & Nguyên tắc (ADR-016)
Website SaaS là giao diện điều khiển trung tâm cho phép owner/operator chủ động tạo và quản lý **nhiều Brand (1..N)** và **nhiều tài khoản Social trên mỗi nền tảng (1..N Facebook Page, Instagram Professional, Threads, Facebook Personal manual pack)** mà không cần sửa `.env` hay restart container.

**Ranh giới cấu hình bắt buộc:**
- **`.env` chỉ cấu hình hạ tầng lõi:**
  - **Database:** `SOCIAL_POSTGRES_PASSWORD`, `DATABASE_URL`
  - **Telegram:** `BOT_ALIAS`, `TELEGRAM_MODE`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_CHAT_IDS`, `TELEGRAM_ALLOWED_USER_IDS`
  - **Cloudflare R2:** `R2_ENABLED=true`, `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID_FILE`, `R2_SECRET_ACCESS_KEY_FILE`
  - **Core Runtime & Security:** `APP_ENV`, `TZ`, `INTERNAL_API_KEY`, `SAAS_SESSION_SECRET`, `SAAS_CREDENTIAL_ENCRYPTION_KEY_FILE`, `FILE_MAX_MB`, `DISK_MIN_FREE_GB`, `AI_MODE`
- **SaaS Web UI + PostgreSQL quản lý toàn bộ dữ liệu nghiệp vụ:** Brands, Brand Profiles, Keyword Dictionaries, Telegram-to-Brand bindings, Social Accounts (N accounts/platform), Encrypted Social Credentials, Drafts, Approvals, Schedules, và Publish History.

---

## 2. Kiến trúc thông tin (Pages & Modules)

| Route | Mục đích | Quyền & Dữ liệu chính |
|---|---|---|
| `/login` | Đăng nhập SaaS | Email/username + password, HttpOnly cookie + CSRF token |
| `/` (Overview) | Tổng quan vận hành theo Brand đang chọn | Trạng thái R2/Quota/Disk/Telegram, bài chờ duyệt, lịch hôm nay (GMT+7), lỗi cần xử lý |
| `/brands` | Danh sách & tạo mới Brand | CRUD Brand (`slug`, `name`, `timezone`, `enabled`), Brand Profile (tone, emoji cap, price visibility, pillars), Keyword Dictionary editor |
| `/brands/[id]/social` | Social Accounts Hub (N accounts/platform) | Thêm/sửa/bật/tắt nhiều Facebook Page, Instagram, Threads, FB Personal; nhập/xoay vòng token (write-only); nút Verify Capability; toggle Allowlist; giới hạn bài/ngày & khung giờ GMT+7 |
| `/brands/[id]/prompts` | Cấu hình Prompt đăng bài (Versioning) | Soạn/chỉnh prompt theo Brand mặc định, theo từng nền tảng, hoặc từng tài khoản cụ thể; chèn biến an toàn (`{{product_name}}`, `{{size}}`, `{{tone}}`, ...); xem lịch sử version, rollback, chạy thử (Dry-run Preview) |
| `/settings/telegram` | Liên kết Telegram Chat ↔ Brand | Gán `chat_id` (trong allowlist) tới Brand mặc định hoặc bật chế độ chuyển Brand qua `/brand <slug>` |
| `/batches` | Quản lý Intake Batches & Input Groups | Xem danh sách batch từ Telegram (`/new` → `KEY: VALUE` → `/done`), lỗi validation, trạng thái media local |
| `/drafts` | Preview, Edit & Multi-Account Approval | Xem trước caption + media theo từng tài khoản đích, chỉnh sửa tạo revision mới, Approve gắn `(revision, content_hash, account_id)` |
| `/schedule` | Lịch đăng bài (GMT+7) | Calendar/timeline theo Brand & từng tài khoản, hiển thị `stock_valid_until`, trạng thái job, hủy job an toàn |
| `/history` | Lịch sử đăng & Manual Pack | Link bài đã verify (`permalink`), trạng thái từng attempt, tải gói ảnh + caption cho Facebook Personal |
| `/system` | System Health, R2 & Quota Guard | Trạng thái `R2_ENABLED`, `QUOTA_UNKNOWN` / usage ledger, disk free, kill switches (`pause`/`resume`), audit log |

---

## 3. Luồng nghiệp vụ Multi-Brand & Multi-Account

### 3.1 Thêm Brand mới trên SaaS
1. Owner vào `/brands` → "Thêm Brand".
2. Nhập `name`, `slug` (unique), `timezone` (mặc định `Asia/Ho_Chi_Minh`), `profile` (ngành hàng, tone giọng, giới hạn emoji, quy tắc không công khai giá, giờ hết hạn stock mặc định `23:59`).
3. Nhập hoặc import `keyword_dictionary` (ví dụ từ mẫu `brands/<slug>/keyword-dictionary.md`).
4. Brand mới sẵn sàng để gắn Telegram chat và thêm các tài khoản Social.

### 3.2 Thêm nhiều tài khoản Social (1..N per platform)
1. Owner chọn Brand → `/brands/[id]/social` → "Thêm tài khoản".
2. Chọn `platform`:
   - `facebook_page` (có thể thêm nhiều Fanpage khác nhau cho 1 Brand)
   - `instagram` (nhiều IG Professional)
   - `threads` (nhiều tài khoản Threads)
   - `facebook_personal` (nhiều profile cá nhân — chế độ `manual_pack`, không gọi API tự động)
3. Nhập `display_name`, `external_id` (Page ID / IG User ID / Threads User ID), `daily_post_limit`, và `slots_config` (khung giờ GMT+7).
4. **Mặc định an toàn khi tạo mới:** `publish_mode = 'dry_run'`, `allowlisted = false`, `enabled = true`.
5. Nhập token/credential (nếu không phải `facebook_personal`):
   - Backend mã hóa bằng **AES-256-GCM** với key từ `SAAS_CREDENTIAL_ENCRYPTION_KEY_FILE`, lưu vào `social.social_account_credentials`.
   - Frontend **không bao giờ** đọc lại được token gốc; chỉ thấy trạng thái (`Connected`, `Scopes`, `Expires at`, `Last verified`).
6. Bấm **Verify Capability** để kiểm tra quyền API và version (`META_API_VERSION` / `THREADS_API_VERSION`) trước khi cho phép `allowlisted = true` hoặc chuyển sang `semi_auto`.

### 3.3 Định tuyến Telegram khi có nhiều Brand
- Vì `.env` không còn `BRAND_SLUG`, khi Telegram bot nhận `/new` từ `chat_id` hợp lệ:
  - Tra cứu `social.telegram_chat_bindings` theo `(bot_alias, chat_id)`.
  - Nếu chat chỉ gắn 1 Brand (hoặc có `is_default = true`), batch tự động gắn với Brand đó.
  - Nếu owner dùng 1 chat cho nhiều Brand, hỗ trợ lệnh `/brand <slug>` (chỉ khi không có batch `OPEN`) để đổi Brand đích trước khi `/new`.

### 3.4 Sinh nội dung & Duyệt bài cho nhiều tài khoản
- Khi một batch được `/done` (sealed), generator có thể sinh draft cho **tất cả hoặc tập tài khoản được chọn** thuộc Brand (ví dụ: 2 Fanpage + 2 Threads + 1 IG + 1 FB Personal).
- Mỗi draft gắn chặt với `(plan_id, account_id, revision, content_hash)`.
- Approval là **độc lập theo từng tài khoản**: duyệt Fanpage A không tự động duyệt Fanpage B hay Threads A.
- Sửa caption trên SaaS UI luôn tạo `revision + 1`, tự động vô hiệu hóa approval cũ của draft đó.

### 3.5 Cấu hình Prompt đăng bài trên Website (`/brands/[id]/prompts`)
1. Owner có thể tùy biến prompt sinh nội dung ở 3 cấp độ ưu tiên (cấp cụ thể hơn ghi đè cấp chung):
   - **Account override** (riêng cho 1 Fanpage / 1 IG / 1 Threads cụ thể)
   - **Platform override** (chung cho tất cả tài khoản thuộc 1 nền tảng trong Brand)
   - **Brand default** (mặc định của Brand)
2. Mỗi lần lưu tạo một **version bất biến** (`prompt_template_versions`) kèm `change_note` và `created_by`, cho phép **Rollback** tức thì về bất kỳ version nào trước đó.
3. **Biến được phép chèn (Sanitized Variables):** `{{brand_name}}`, `{{product_name}}`, `{{size_raw}}`, `{{unit}}`, `{{tone}}`, `{{platform}}`, `{{emoji_limit}}`, `{{cta_style}}`, `{{recent_summaries}}`.
4. **Ranh giới an toàn Prompt (Locked in Backend):**
   - Website **không** cho phép tắt hoặc ghi đè `output-contract` (JSON schema bắt buộc, kiểm tra `media_ids` thật, cấm bịa giá/địa chỉ/hotline/review, cấm rò rỉ thông tin nhà cung cấp).
   - Có nút **Dry-run Preview** để test prompt với dữ liệu mẫu trước khi kích hoạt.

---

## 4. Yêu cầu bảo mật & An toàn chi phí (Non-negotiable)
1. **Zero-Cost & Fail-Closed:** `FREE_ONLY=true`, `ALLOW_PAID_SERVICES=false`, `PUBLISH_MODE=dry_run` mặc định. R2 chỉ ghi khi `R2_ENABLED=true` + đủ `R2_ACCOUNT_ID`, `R2_BUCKET`, secret key files + quota ledger fresh + preflight pass.
2. **Bảo mật Credential:** Không lưu plaintext token trong `social_accounts` hay `audit_log`. Không log `Authorization`, `access_token`, signed R2 URLs.
3. **Không bịa dữ liệu:** SaaS UI không được tự điền giá, địa chỉ, hotline, review hay số liệu tương tác giả.
4. **Hàng rào đăng bài:** Live publish trên từng tài khoản chỉ chạy khi: `PUBLISH_MODE != 'dry_run'` AND `account.allowlisted = true` AND `account.publish_mode = 'semi_auto'` AND có `approvals` khớp `revision/content_hash` AND `stock_valid_until > now()`.

---

## 5. Responsive & Hệ thống màu sắc đồng bộ (Design System)

### 5.1 Responsive đa thiết bị (Mobile-first & Desktop Operations)
- **Breakpoints chuẩn:**
  - Mobile (`< 768px`, kiểm thử tại `375×812`): thanh điều hướng bottom bar / drawer gọn, ẩn sidebar cố định; bảng dữ liệu (Batches, Accounts, Schedule, History) tự chuyển sang **Card layout** dễ chạm, không tràn ngang (`overflow-x: hidden`).
  - Tablet (`768px – 1023px`, kiểm thử tại `768×1024`): layout 2 cột vừa phải, drawer thu gọn.
  - Desktop (`>= 1024px`, kiểm thử tại `1280×800` & `1440×900`): Sidebar trái (Brand Switcher + Navigation) + vùng nội dung chính tối đa độ rộng đọc thoải mái.
- **Thao tác chạm & Tiện dụng:** Kích thước vùng bấm tối thiểu `44×44px` trên mobile; form dài (Prompt Editor, Brand Profile, Social Account Form) chia nhóm rõ ràng, nút hành động chính cố định dễ với tới.

### 5.2 Màu sắc đồng bộ, dễ nhìn (High-legibility Editorial/Ops Palette)
- Trước khi viết code UI, phải chốt bộ token trong `DESIGN.md` theo nguyên tắc:
  - **Nền dịu mắt (Light-first neutral surfaces):** Nền chính trắng ngà/xám ấm nhẹ (`#F8FAFC` / `#FFFFFF` card, viền `#E2E8F0`), chữ chính tương phản cao (`#0F172A`, đạt chuẩn WCAG AA >= 4.5:1), chữ phụ `#475569`.
  - **Màu nhấn (Primary Accent) đồng bộ:** Một tông xanh biển sâu/teal dịu mắt (ví dụ `#0F766E` / `#0D9488`) gợi sự tin cậy & sạch sẽ, dùng nhất quán cho CTA chính, active nav, focus ring.
  - **Màu trạng thái ngữ nghĩa (Semantic Status):**
    - `Approved / Ready / Healthy`: Xanh lá dịu (`#15803D` trên nền `#DCFCE7`)
    - `Dry-run / Pending / Warning`: Vàng hổ phách (`#B45309` trên nền `#FEF3C7`)
    - `Blocked / Error / Revoked`: Đỏ san hô rõ ràng (`#B91C1C` trên nền `#FEE2E2`)
    - `Manual Pack / Info`: Xanh dương dịu (`#1D4ED8` trên nền `#DBEAFE`)
  - **Font chữ tiếng Việt rõ dấu:** `Be Vietnam Pro` hoặc `Inter` + monospace (`JetBrains Mono`) cho slug, ID, prompt variables, timestamps GMT+7.

---

## 6. Tách biệt Backend / Frontend & Yêu cầu Testing
- **Tách riêng thư mục & tiến trình:**
  - `app/`: Backend API (`/api/v1/*`, `/internal/v1/*`), DB migrations, Telegram poller, AI & Media workers, Publishers.
  - `web/`: Frontend SaaS độc lập (`package.json`, `vite.config.ts` / `next.config.*`, design tokens, components, pages), build ra static/SSR service riêng trong `docker-compose.yml` và proxy `/api/v1/*` về `social-service`.
- **Testing đầy đủ (bắt buộc trước khi nghiệm thu):**
  - **Backend (`app/`):** Unit test (encryption, prompt compiler/sanitizer, keyword parser, config), Integration test với PostgreSQL thật (migrations, N brands isolation, N accounts cap, approval revision invalidation, R2/quota guard), Security test (CSRF, auth, no secret leak).
  - **Frontend (`web/`):** Unit/Component test (Vitest + React Testing Library cho form validation, prompt variable picker, approval states), **Playwright E2E + Responsive Visual Test** ở cả 3 kích thước `375px`, `768px`, `1280px` (không tràn ngang, kiểm tra contrast/a11y cơ bản, chạy full flow mock từ login → tạo brand → thêm nhiều social account → sửa prompt → duyệt bài → xem lịch GMT+7).
