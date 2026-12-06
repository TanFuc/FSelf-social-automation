# Product Requirements Document (PRD)

## Problem / outcome
Hiện người bán nhận danh sách cá bằng ảnh/video và text trong Zalo. Cần giảm thao tác viết caption, chọn ảnh, lên lịch và đăng riêng nhiều mạng xã hội. Chọn ảnh/video từ Zalo là thủ công; phần còn lại automation local. Theo **ADR-016**, hệ thống vận hành qua **2 bề mặt song song**: Telegram bot (nhập liệu nhanh di động) và **Website SaaS nội bộ/tự host** để chủ động thêm/quản lý nhiều brand và nhiều tài khoản mạng xã hội trên mỗi nền tảng (>1 Facebook Page, >1 Instagram, >1 Threads, >1 Facebook cá nhân manual pack), duyệt bài, xem lịch GMT+7 và theo dõi quota/R2. `.env` chỉ cấu hình Database, Telegram, R2 và các khóa bảo mật/runtime lõi.

## Phạm vi và priority
| ID | Priority | Yêu cầu | Tiêu chí chính |
|---|---|---|---|
| FR-01 | P0 | Telegram private bot media + caption/keyword, album | Chỉ whitelist; dedup update; hỗ trợ /done |
| FR-02 | P0 | Local file workspace; ảnh/video metadata, hash | Không mất file khi restart; local path an toàn |
| FR-03 | P0 | Phân loại deterministic từ keyword | Không tự suy đoán giá, stock; phát hiện ambiguous |
| FR-04 | P0 | AI viết riêng từng platform | JSON schema; media IDs thật; brand voice |
| FR-05 | P0 | Preview/edit/regenerate/approve | Approval gắn revision + target account |
| FR-06 | P0 | Scheduler bền vững | Timezone VN; lease, stale stock check |
| FR-07 | P0 | Free-tier Guard | R2 disabled mặc định; quota unknown => stop |
| FR-08 | P0 | Private R2 just-in-time staging | GET signed URL; no duplicate object; cleanup |
| FR-09 | P0 | Facebook Page ảnh, video, Reels | Adapter official, verify published |
| FR-10 | P0 | Instagram ảnh, Reel, carousel | Create/poll/publish, verify permalink |
| FR-11 | P0 | Threads text/image/video/carousel | Create/poll/publish, verify |
| FR-12 | P0 | Facebook profile manual pack | Không API unsupported; manual confirmation |
| FR-13 | P0 | History, retry, alerts, audit, cleanup | Có status/error, không blind retry |
| FR-14 | P1 | Analytics organic | API authorized; không ads/billing |
| FR-15 | P1 | Multi-brand | Bảng brand/account tách; UI Telegram |
| FR-16 | P1 | Large Telegram files | Local Bot API hoặc owner đưa file local nếu cloud cap |
| FR-17 | P2 | Vision optional/Ollama | Chỉ khi cần; không ép model trả phí |
| FR-18 | P0 | SaaS Web UI quản lý N Brands | Tạo/sửa brand, profile, tone, keyword dictionary, timezone từ web; không cấu hình brand qua `.env` |
| FR-19 | P0 | SaaS Multi-Account Social Hub | Chủ động thêm/quản lý nhiều tài khoản trên mỗi nền tảng (>1 FB Page, >1 IG, >1 Threads, >1 FB Personal manual) cho từng brand |
| FR-20 | P0 | Quản lý credential & allowlist an toàn trong SaaS | Lưu token mã hóa AES-256-GCM tại DB (write-only), kiểm tra capability, revoke tức thì, mặc định `dry_run` + `allowlisted=false` |
| FR-21 | P0 | SaaS Preview, Approval, Schedule & Guard Monitor | Duyệt/sửa draft theo revision + target account, lịch đăng GMT+7, tải manual pack FB cá nhân, theo dõi R2/Quota/Disk |

## Nonfunctional
- NFR-01: chi phí dịch vụ mục tiêu 0; fail-closed nếu policy/quotas không rõ; R2 pay-as-you-go không bảo đảm zero tuyệt đối.
- NFR-02: mỗi batch 1–50 assets mặc định, trần 100; media 1 file tối đa 200 MB theo policy nội bộ; cloud Telegram chỉ 20 MB download. Giới hạn thay đổi bằng config có test.
- NFR-03: local disk reserve 5 GB hoặc 15% dung lượng, lấy mức lớn hơn; stop intake khi dưới ngưỡng; streaming, concurrency 1 xử lý FFmpeg, 2 job publish.
- NFR-04: mục tiêu tiếp nhận metadata dưới 5s khi local khỏe; AI/media processing có thể lâu, báo trạng thái; không SLA nhà cung cấp.
- NFR-05: restart tự phục hồi pending jobs; lease timeout và unknown outcome. Log có correlation IDs.
- NFR-06: dữ liệu riêng tư, private bucket, secret rotation, backup restore drill, no public ingress bắt buộc.
- NFR-07: tiếng Việt, mobile-friendly Telegram, ít thao tác.

## Ngoài phạm vi
Zalo API/cookie; tự động Facebook profile; ads/boost; trả lời bình luận tự động; scrap khách hàng; OCR mặc định; S3 local; paid SaaS thương mại hóa/resale n8n cho bên thứ ba; tự tạo ảnh/video AI; analytics giả định; lưu plaintext token trong DB hoặc trả token ra frontend.

## Thành công
Owner có thể gửi media một lần, sinh 4 bản caption, duyệt 3 kênh API + manual FB profile, thấy trạng thái từng bài và lịch sử, không mất dữ liệu khi restart, quota guard ngăn thao tác không phù hợp. Chỉ gọi live sau gate. Biện pháp chi phí không đồng nghĩa cam kết hóa đơn 0.


## v1.1 — Strict Telegram input (mandatory)
Follow `docs/product/keyword-system.md` (relative to repository root) as the normative input contract: `/new` → one product/metadata set per album or single media, structured `KEY: VALUE` caption → validate each group → `/done`. No free-text proximity binding or idle auto-seal. Invalid groups block batch; explicit ID/reply corrections only. This overrides earlier loose caption examples; existing cost/approval/publish gates remain mandatory.
