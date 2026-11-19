# Business rules

- BR01: Media từ Zalo chỉ do owner chủ động gửi; cần quyền sử dụng lại. Ghi `rights_status` unknown/approved/rejected. Không publish unknown/rejected.
- BR02: Keyword bắt buộc cho media sản phẩm, có thể trong caption nhóm album. Nếu keyword thiếu, bot hỏi gắn nhãn hoặc đưa review; không đoán loài cá chắc chắn bằng vision.
- BR03: Giá mặc định không hiển thị. Giá nhập luôn internal-only. Chỉ xuất giá bán VND đã xác nhận, có unit, thời hạn và owner approval. Không tự cộng markup. `#noprice` thắng mọi flag giá.
- BR04: `#homnay`/`#hangmoi` là owner assertion cần timestamp; stock chỉ hợp lệ tới `stock_valid_until`, mặc định cuối ngày local hoặc cutoff owner xác nhận. Không tự nhận 'ghe vừa về', 'còn hàng', 'tươi nhất' nếu thiếu dữ kiện.
- BR05: Media cũ chỉ dùng evergreen nếu rights approved, owner đánh dấu reusable. Không diễn đạt là hàng hiện tại. Mỗi bài bán hàng cần gắn batch/stock facts.
- BR06: Ngôn ngữ tự nhiên, ít emoji, không spam, tránh hashtag loãng, không tạo phản hồi khách giả. Các bài không giống nhau một cách máy móc.
- BR07: AI chỉ được chọn media_id trong allowlist thuộc brand/batch; không lấy ảnh web, không tạo URL, không tự chọn sở hữu ảnh ngoài input.
- BR08: Content và media revision bất biến sau approve. Edit caption/media/account/schedule nếu tác động stock expiry → invalidate approval và duyệt lại. Không regenerate tự động sau duyệt.
- BR09: Mọi output là organic. Không boost hoặc quảng cáo trả phí. FB profile manual, không đánh dấu PUBLISHED nếu user chưa xác nhận.
- BR10: Một content plan có nhiều jobs độc lập. Lỗi Instagram không khiến Facebook đăng lại. Partial success báo rõ. R2 asset giữ khi còn job/pending/unknown cần file.
- BR11: Bài hết hạn bỏ qua hoặc đưa review; không tự đăng bù ngày hôm sau với nội dung 'hôm nay'. Quiet hours và giới hạn bài do brand config.
- BR12: Không dùng URL ký sẵn như link khách hàng lâu dài; URL là credential tạm, không log. Không lộ giá nhập, người gửi, vị trí/EXIF, nhãn vựa chưa cho phép.
- BR13: Ngắt R2 nếu không xác minh account quota, discrepancy hoặc chưa bật policy. Không tự nâng plan. Nếu absolute-zero-risk mode, chuyển manual hoặc upload trực tiếp được hỗ trợ sau duyệt.
- BR14: Khi file hết hạn local nhưng job chưa terminal, giữ file; nếu mất file thì block và yêu cầu resend. Không chỉ dựa vào Telegram URL cũ.
- BR15: Hủy job trước send có hiệu lực ngay; sau khi sent phải reconcile. Không tự xóa bài đã publish. Owner có thể xác nhận external ID hoặc resubmit rõ ràng.


## v1.1 — Strict Telegram input (mandatory)
Follow `docs/product/keyword-system.md` (relative to repository root) as the normative input contract: `/new` → one product/metadata set per album or single media, structured `KEY: VALUE` caption → validate each group → `/done`. No free-text proximity binding or idle auto-seal. Invalid groups block batch; explicit ID/reply corrections only. This overrides earlier loose caption examples; existing cost/approval/publish gates remain mandatory.
