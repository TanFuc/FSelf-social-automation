# User journeys / Telegram interaction

## UC-01: Nhập cá mỗi sáng
Owner gửi `/new`, rồi gửi album 3 ảnh + caption `SP: Cá mòi` + newline + `TAG: hàng hôm nay, #noprice`, video `SP: Cá hố` + newline + `TAG: hàng hôm nay, #reels`; gửi `/done`. Bot trả receipt cho từng batch: media count, labels, missing keywords, rights pending. Owner xác nhận quyền đăng lần đầu hoặc qua action per batch. Hệ thống chờ album drain trước close, tạo snapshot. Bot gửi draft từng platform + media preview và giờ dự kiến. Owner duyệt một/all. Scheduler tự đăng trong time window. Bot báo từng kênh với link; FB profile có caption/media để bấm copy và tự đăng.

## UC-02: Thiếu keyword, nhiều loài trong album
Bot hiển thị `asset short ID`; `/tag <group_id>` + newline + `SP: Cá nục gốc` + newline + `TAG: hàng hôm nay`. Không áp dụng caption toàn album nếu có conflict, yêu cầu tag per asset. /done chặn toàn bộ batch nếu còn nhóm chưa hợp lệ hoặc chưa đủ media; assets trễ sau seal cần review. Không gán dựa vào tin liền kề khác không có association.

## UC-03: Video lớn
Cloud API getFile cap: nếu file trên 20 MB, bot hướng dẫn chế độ Local Bot API đã cấu hình hoặc copy file vào mounted inbox + manifest; không silently bỏ file. Upload dạng document để giữ chất lượng nếu cần. ffprobe → pass-through hoặc re-encode → verify size/duration. Nếu vượt platform rules, đề xuất split/trim nhưng cần duyệt nội dung mới, không crop mất sản phẩm.

## UC-04: Approval
Callback chứa opaque short token, không caption/URL. Bot kiểm tra owner/chat/revision/expiry. Approve all tạo approval từng draft; edit qua `/edit <id>` + follow-up. Reject kết thúc draft; /rewrite tạo revision + AI budget guard. `/publish <id>` chỉ queue approved draft, không bypass live gate. `/cancel <job_id>` hủy nếu chưa gửi; ambiguous chuyển reconcile.

## UC-05: Quota hoặc token lỗi
Bot báo reason code, lượng quota hữu dụng, action chờ reset/dọn file/reauth. Không tự yêu cầu thanh toán. Owner có thể `/resume` sau kiểm tra; nếu stock expired, cần batch mới/refresh. Không xóa history để 'reset quota'.

## UC-06: Kết quả lẫn lộn
Threads PUBLISHED, Page FAILED_RETRYABLE, IG UNKNOWN, Facebook manual READY. Bot báo riêng. Giữ media tới khi mọi remote references terminal hoặc owner reconcile. Không retry unknown publish. Khi success verified và không có job còn tham chiếu, cleanup cloud sau grace. Manual package lấy từ local hoặc Telegram file_id, không giữ R2.

## Commands
| Command | Ý nghĩa |
|---|---|
| /start /help | Hướng dẫn, list quyền |
| /new | Tạo batch mới (không seal batch khác tự động) |
| /done | Yêu cầu seal batch hiện tại |
| /tag | Gán keyword cho asset/album |
| /rights | Xác nhận quyền tái sử dụng |
| /stock | Xác nhận hạn tồn kho/giá bán đã duyệt |
| /status | Batch/jobs/quota status |
| /drafts | Danh sách draft |
| /rewrite /edit | Tạo revision mới |
| /approve /reject | Duyệt/từ chối revision |
| /schedule | Đề xuất đổi giờ; kiểm tra deadline |
| /publish /cancel | Queue/stop đúng quyền |
| /pause /resume | Kill switch có audit; resume sau preflight |
| /manual_done | Xác nhận đăng FB profile; optional link |

Các command phải parse deterministic và check permission. Không yêu cầu token qua chat.


## v1.1 — Strict Telegram input (mandatory)
Follow `docs/product/keyword-system.md` (relative to repository root) as the normative input contract: `/new` → one product/metadata set per album or single media, structured `KEY: VALUE` caption → validate each group → `/done`. No free-text proximity binding or idle auto-seal. Invalid groups block batch; explicit ID/reply corrections only. This overrides earlier loose caption examples; existing cost/approval/publish gates remain mandatory.
