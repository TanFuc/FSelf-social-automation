# Social Media Automation Hub — Zero-Cost Edition

**Bộ đặc tả triển khai v1.0 | 19/11/2026 | Tiếng Việt | Trạng thái: design baseline, chưa triển khai**

Dự án tự động tạo và xuất bản nội dung Tiệm Cá Lưới Sài Gòn. Người vận hành tải ảnh/video từ Zalo bằng tay, gửi Telegram kèm tên cá/keyword. Từ đó hệ thống local tự tải media, phân loại, viết nội dung, duyệt, hẹn giờ, upload và báo kết quả. Không tích hợp Zalo API. Không cần S3 local. R2 chỉ trung chuyển media trước khi publish, không lưu trữ vĩnh viễn.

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

- Chạy thử bản mock theo [app/README.md](app/README.md). Docker Compose và mẫu `.env.example` nằm ở thư mục gốc. Tạo một file `.env` tại đó rồi chạy các lệnh Compose từ thư mục gốc.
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
Đây là bộ tài liệu để Work thực thi, KHÔNG phải source code chạy được hay workflow JSON đã import. Không kèm secret. Chưa xác minh Docker, Meta app, quota thực tế, signed URL với Meta, quyền đăng, các giới hạn video ở phiên bản API được chọn. Xem `docs/integrations/references.md`. Quy tắc cost guard là thiết kế nội bộ, không phải hard cap chính thức của R2. Nếu yêu cầu chi phí tuyệt đối bằng 0 không chấp nhận rủi ro, phải tắt R2 và dùng upload trực tiếp nơi hỗ trợ hoặc đăng thủ công.


## v1.1 — Strict Telegram input (mandatory)
Follow `docs/product/keyword-system.md` (relative to repository root) as the normative input contract: `/new` → one product/metadata set per album or single media, structured `KEY: VALUE` caption → validate each group → `/done`. No free-text proximity binding or idle auto-seal. Invalid groups block batch; explicit ID/reply corrections only. This overrides earlier loose caption examples; existing cost/approval/publish gates remain mandatory.
