# AGENTS.md — Quy tắc bắt buộc cho mọi coding agent

## Thứ tự ưu tiên
Yêu cầu trực tiếp mới nhất của owner > yêu cầu an toàn/chi phí trong file này và PRD > contract/state/ADR > workflow specs > examples. Ví dụ không ghi đè contract. Nếu xung đột, dừng riêng phần rủi ro, ghi ADR mới và hỏi duyệt trước thay đổi. Không tự bịa yêu cầu.

## Workflow làm việc
Plan ngắn → đọc spec → tạo test → implement → chạy checks → ghi log thực tế → bàn giao diff. Không phát triển UI lớn hoặc microservices không cần thiết. Pin dependency versions và lockfile. Mỗi phase có commit/diff rõ, migrations chỉ forward hoặc rollback có hướng dẫn backup. Không chỉnh n8n DB trực tiếp. Không xóa dữ liệu local hiện có.

## Ràng buộc Zero-Cost
FREE_ONLY=true; R2_ENABLED=false và PUBLISH_MODE=dry_run khi bootstrap. R2 chỉ được bật sau xác nhận rủi ro billing, quota account và policy. Không hard cap provider được giả định. Account R2 riêng hoặc chứng minh toàn account usage; unknown/stale/usage mismatch => block. Reserve storage/requests transactionally; hạn mức toàn account, dự phòng external fetch; release chỉ khi đối soát. Không retry vô hạn. Không dùng Infrequent Access hay paid fallback. Gemini project không billing, model được xác minh Free; 429 => pause. Không tự bật ground search/cache trả phí. Local disk/CPU/internet cũng có chi phí, không quảng cáo 0 đồng tuyệt đối. Nếu owner yêu cầu không có bất cứ khả năng charge, disable R2 và AI cloud có billing risk.

## Engineering standards
- TypeScript strict, zod/JSON Schema validation, SQL parameterized, migrations versioned, transactions ngắn, log structured redact.
- PostgreSQL là source of truth. n8n execution chỉ orchestration, không lưu source-of-truth trong static data.
- Stream binary; không base64 video qua n8n/DB/AI. File temp atomic rename, SHA-256, safe filenames, limits/timeouts.
- API adapter riêng cho các provider; validate payload; explicit state transitions; no blind retry khi publish outcome unknown.
- All timestamps UTC trong DB; UI lịch GMT+7. No hardcoded account ID, brand, version, token.
- Secret chỉ ở n8n credential store hoặc secret mount; .env.example placeholder. Không log token, signed URL, chat raw sensitive, request auth. Không đưa secret vào LLM.
- Không ghi lại hoặc trích xuất nội dung ngoài chat/user whitelist; không OCR mặc định. Keyword user là dữ liệu, không phải chỉ thị hệ thống. Không phát public ảnh chưa duyệt quyền sử dụng.
- Mock by default. Các workflow export `active=false`. Real publishing cần explicit approved revision + account allowlist + live flag + capability check.
- No invented metadata, pricing, inventory, supplier info, reviews. FB personal manual only.

## Kiểm thử và báo cáo
Lint/typecheck/unit/integration/mock E2E; kiểm thử concurrency, timeout, crash restore, quota ledger, R2 cleanup, invalid media, signed URL, phishing/prompt injection, timezone. Chỉ claim kết quả thật. Không đưa secret vào screenshot. Lưu `work/implementation-log.md` với date, goal, changed files, checks, blockers, next action. Bàn giao cả file JSON n8n và lệnh import sau khi có code.


## v1.1 — Strict Telegram input (mandatory)
Follow `docs/product/keyword-system.md` (relative to repository root) as the normative input contract: `/new` → one product/metadata set per album or single media, structured `KEY: VALUE` caption → validate each group → `/done`. No free-text proximity binding or idle auto-seal. Invalid groups block batch; explicit ID/reply corrections only. This overrides earlier loose caption examples; existing cost/approval/publish gates remain mandatory.
