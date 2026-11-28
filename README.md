# FSelf-social-automation

Social Media Automation Hub hỗ trợ Tiệm Cá Lưới Sài Gòn chuẩn bị nội dung từ ảnh và video. Bản mock hiện chạy cục bộ và kiểm thử được luồng nhập dữ liệu, xử lý media, tạo bản nháp theo kênh, duyệt và xếp lịch dry-run.

## Chạy thử

Tạo một file `.env` ở thư mục gốc từ [mẫu cấu hình](.env.example). Điền mật khẩu PostgreSQL, khóa nội bộ và thông tin thương hiệu. Dùng WSL để chạy Docker Compose từ thư mục gốc.

```bash
docker compose config --quiet
docker compose up -d --build postgres social-service
docker compose exec social-service sh -c 'node dist/scripts/migrate.js && node dist/scripts/seed-brand.js'
docker compose ps
```

Để kiểm thử trên Windows với Node.js 24, Corepack, WSL Ubuntu và Docker, chạy từ thư mục gốc.

```powershell
cd app
corepack pnpm install --frozen-lockfile
corepack pnpm check
powershell -ExecutionPolicy Bypass -File scripts/test-integration.ps1
```

Các bước kiểm thử video, sao lưu và hướng dẫn vận hành mock có trong [hướng dẫn ứng dụng](app/README.md).

## Bắt đầu với ChatGPT Work
1. Giải nén ZIP vào thư mục riêng. Cung cấp toàn bộ thư mục cho Work hoặc đưa các tài liệu vào workspace; nếu giao diện chỉ nhận file, ưu tiên `WORK_MASTER_PROMPT.md`, `AGENTS.md`, `README.md`, sau đó các file trong docs theo thứ tự.
2. Gửi nội dung `WORK_MASTER_PROMPT.md` làm nhiệm vụ chính. Yêu cầu Work đọc `AGENTS.md`, `docs/INDEX.md`, `work/implementation-plan.md` và `work/acceptance-gates.md` trước khi tạo code.
3. Work phải kiểm tra môi trường thực tế, tạo source code, Docker Compose, migrations, workflow n8n JSON, test, runbook. Không giả định cloud computer truy cập được WSL/local máy bạn. Nếu không có quyền môi trường, xuất source + lệnh để chạy local; ghi nhận kiểm thử chưa chạy.
4. Khởi động bằng mock/dry-run. Sau khi qua test, người vận hành thiết lập credentials và cho phép thử publish trên tài khoản của mình. Không tự bật billing, không đăng bài thật trước khi có phê duyệt.

## Quyết định khóa
| Hạng mục | Baseline |
|---|---|
| Input | Telegram bot private chat; media + caption; /done |
| Orchestration | n8n Community self-hosted, Docker WSL2; ưu tiên polling outbound |
| Runtime helper | Node.js TypeScript service với FFmpeg/FFprobe/Sharp, PostgreSQL |
| Lưu media | Thư mục local thường; R2 private Standard chỉ staging |
| AI | Gemini Developer API project Free không billing; keyword-first; fallback manual/template |
| Output | Threads, Facebook Page, Instagram Professional qua API; Facebook profile thủ công |
| Approval | Semi-auto mặc định; dry-run khi mới cài |
| Cost | Fail-closed; không tự dùng dịch vụ trả phí; không bảo đảm tuyệt đối $0 với R2 |
| Timezone | Asia/Ho_Chi_Minh; DB UTC |
| Security | Whitelist chat/user, secrets local, không public bucket, URL signed GET ngắn hạn |

## Đọc tài liệu

- `docs/INDEX.md`: bản đồ đọc và thứ tự ưu tiên.
- `docs/product/`: PRD, use cases, business rules, scope, keyword và content.
- `docs/architecture/`: sơ đồ, decisions, topology, data flow/state.
- `docs/technical/`: model dữ liệu, API nội bộ, media, quota, jobs, config.
- `docs/integrations/`: Telegram, R2, Gemini, Meta/Facebook/Instagram/Threads.
- `docs/workflows/`: node-level specs cho 12 workflow.
- `docs/operations/`, `docs/quality/`: deployment, security, recovery, testing.
- `prompts/`, `brands/`, `examples/`: dữ liệu mẫu, quy tắc thương hiệu, prompts.
- `work/`: staged implementation, gates, questions, task tracker, handover.

## Điều chưa hoàn thành
Bản hiện tại dùng chế độ mock và `PUBLISH_MODE=dry_run`, với R2 tắt. Kiểm thử với Telegram, Gemini, R2, Meta và Threads thật vẫn đang chờ. Giữ các workflow n8n ở trạng thái inactive trong lúc hoàn thiện và xác minh tích hợp. Xem [trạng thái nghiệm thu](app/reports/final-acceptance.md).


## v1.1 — Strict Telegram input (mandatory)
Follow `docs/product/keyword-system.md` (relative to repository root) as the normative input contract: `/new` → one product/metadata set per album or single media, structured `KEY: VALUE` caption → validate each group → `/done`. No free-text proximity binding or idle auto-seal. Invalid groups block batch; explicit ID/reply corrections only. This overrides earlier loose caption examples; existing cost/approval/publish gates remain mandatory.
