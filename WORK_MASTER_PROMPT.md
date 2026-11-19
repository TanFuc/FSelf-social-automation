# MASTER TASK — giao cho ChatGPT Work

Bạn là Senior Full-stack/DevOps Engineer, Solution Architect, n8n Automation Engineer, QA Lead. Hãy xây dựng hệ thống theo bộ đặc tả này ngay trong workspace mà bạn có quyền truy cập. Kết quả cần là repository có thể chạy local trên Docker WSL2, không chỉ báo cáo hay sơ đồ.

## Bắt buộc đọc
Đọc README.md, AGENTS.md, docs/INDEX.md, work/implementation-plan.md, work/acceptance-gates.md, work/open-questions.md. Sau đó đọc mọi tài liệu được liên kết cho phase hiện tại. Ghi biên bản kết quả vào `work/implementation-log.md` (tạo nếu chưa có). Không ghi đè bản đặc tả gốc để che giấu sai khác.

## Mục tiêu
Người vận hành gửi ảnh/video từ Zalo vào Telegram cùng keyword. Hệ thống nhận bằng polling, lưu file local, gom album/session, phân loại keyword, gọi Gemini Free tạo nội dung riêng từng nền tảng, duyệt trong Telegram, hẹn giờ, staging R2 đúng lúc, xuất bản API chính thức, kiểm tra kết quả, lưu lịch sử, xóa file R2. Facebook cá nhân gửi gói để người dùng tự đăng. Không đọc Zalo; không OCR mặc định; không S3 local; không VPS, không public inbound nếu không cần.

## Phương pháp thực thi
1. Inventory môi trường (OS, Docker, n8n version, disk, network, credentials *presence only*). Không dump secret. Xác định Work đang ở cloud hay user-authorized local. Nếu cloud, kiểm thử bằng mock trong khả năng thực tế và tạo lệnh reproducible cho WSL.
2. Kiểm tra nguồn chính thức trong references.md: free quotas, Telegram local API, R2 billing/HEAD/Range, Meta permissions và publishing endpoints hiện hành, giới hạn media, n8n node/version. Pin versions, tạo `docs/implementation/provider-matrix.md` với ngày/URL, capabilities được test. Không tự suy ra quyền dựa trên token tồn tại.
3. Tạo repository layout đúng technical spec; Docker Compose không phá môi trường n8n cũ; secret chỉ dùng local environment/credentials. PostgreSQL app schema riêng. Node service stream file, n8n chỉ điều phối IDs. Dùng outbound polling riêng, không đồng thời Telegram Trigger webhook trên cùng bot.
4. Viết migration, API contracts, tests, fixtures, mocks trước khi bật provider thật. Triển khai quota guard, durable queue, idempotency, manual review, cleanup và recovery trước publish thật.
5. Tạo n8n workflows JSON import được cho phiên bản đã chọn, có node mapping, credentials placeholders, active=false, hướng dẫn import/activate tuần tự và export backup. Không gọi API trả phí. Không hardcode token/signed URL.
6. Tích hợp từng platform: Telegram → draft → approval → scheduler → mock publisher → R2 private request/cleanup thử nghiệm trong ngân sách → một bài thật khi owner chấp thuận. Facebook Reels từ hosted URL, Instagram/Reels/Threads create-poll-publish; FB profile manual.
7. Kiểm thử đầy đủ theo quality/test-plan.md; mô phỏng retry, crash, ambiguous publish, rate limit, quota unknown, R2 cleanup lag, album race, token expired, stale inventory. Xuất báo cáo PASS/FAIL/NOT RUN kèm lệnh và bằng chứng đã redact. Không tuyên bố test đã pass nếu không chạy.
8. Bàn giao source + docs + env.example + compose + scripts + workflows + test + runbook + danh sách blockers. Cập nhật tracker. Nếu thiếu credential, tiếp tục mock; không ngừng toàn bộ hoặc hỏi người dùng lặp lại chi tiết đã cung cấp.

## Không được phép tự ý
- Bật billing API, nâng cấp plan, mua domain/VPS, dùng R2 Infrequent Access, mở public bucket/r2.dev, dùng Zalo unofficial, đăng Facebook cá nhân bằng cookie/browser automation.
- Xuất bản thật không có phê duyệt đúng tài khoản/media/content. Không công bố dữ liệu vựa, giá nhập, secret, hình ảnh chưa có quyền.
- Truy cập localhost máy người dùng từ cloud bằng giả định; không mở router port, cài phần mềm hoặc thay đổi hạ tầng thật ngoài phạm vi người dùng cấp quyền.
- Coi R2 soft quota là bảo đảm hóa đơn $0. Nếu user đòi tuyệt đối không thể phát sinh phí, R2 phải disabled; trình bày fallback.
- Tự thay đổi version API hoặc mô hình Gemini trong lúc chạy mà chưa kiểm tra pricing/capability.

## Definition of Done
Code chạy bằng lệnh documented, mock E2E pass, workflow importable, DB migrations chạy được, guard fail-closed, no secrets trong git/logs, trạng thái rõ ràng, media mapping đúng, publish no duplicate tự động, cleanup safe, tests và hướng dẫn rollback. Live tests có thể pending nếu thiếu quyền/chấp thuận; đánh dấu rõ. Không xin chờ làm nền; cung cấp artifact/bằng chứng thực tế của phase hoàn thành.


## v1.1 — Strict Telegram input (mandatory)
Follow `docs/product/keyword-system.md` (relative to repository root) as the normative input contract: `/new` → one product/metadata set per album or single media, structured `KEY: VALUE` caption → validate each group → `/done`. No free-text proximity binding or idle auto-seal. Invalid groups block batch; explicit ID/reply corrections only. This overrides earlier loose caption examples; existing cost/approval/publish gates remain mandatory.
