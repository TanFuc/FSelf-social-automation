# Content strategy and scheduling

## Brand baseline
Tiệm Cá Lưới Sài Gòn: cá biển từ miền Trung theo thông tin owner cung cấp, phục vụ Gò Vấp, hỗ trợ lựa cá, làm sạch, cấp đông, giao hàng theo khả năng xác nhận. Không tự điền địa chỉ/giờ nhận/giá ship/giờ chốt đơn chưa được owner xác nhận. Threads có thể dùng 'sốp', 'mấy ní' một cách tiết chế. Mỗi caption chỉ dùng 0–2 emoji mặc định, ưu tiên không emoji. Không lặp CTA.

| Platform | Objective | Suggested copy | Format |
|---|---|---|---|
| Threads | Conversation | 30–80 từ, hook tự nhiên, 0–1 hashtag/topic | text / image / video / carousel |
| Fanpage | Order conversion | 60–150 từ, rõ sản phẩm/dịch vụ/CTA | photo/multi-photo/Reel |
| Instagram | Visual brand | 30–100 từ, 0–5 hashtag liên quan | photo/carousel/Reel |
| FB personal | Trust | 40–120 từ như chủ tiệm nói | manual pack |

Các độ dài trên là mục tiêu style, không phải giới hạn API. Adapter phải kiểm tra limit thực tế, kể cả Unicode code points/UTF-16 nếu provider quy định.

## Content pillars (thử nghiệm)
Hàng hôm nay 30%; món ăn 20%; kiến thức chọn/bảo quản 15%; câu chuyện 15%; tương tác 10%; dịch vụ/ưu đãi 10%. Không cưỡng ép tỷ lệ nếu thiếu media/facts. Không bịa lời khách, không tự tạo hình minh họa hàng thật. Tránh nội dung dinh dưỡng mang tính điều trị.

## Initial slots GMT+7
Threads 07:00, 11:00, 13:00 (max 3/ngày); Page 08:30, 15:30 (max 2); IG 12:30 hoặc 20:00 (max 1); FB profile 16:00 (max 1). Không phải giờ tối ưu đã chứng minh. Quiet hours 21:00–06:30. Min gap cùng account 120 phút. Bài stock hết hạn thì skip. Missed slot không publish burst; tìm next slot trước expiry hoặc review. Cap brand/account/day dùng DB transaction.

## Reuse / history
Gửi 10–20 caption summaries/hash gần nhất cùng chủ đề cho generator, không gửi toàn bộ history. Chặn exact normalized caption trong configurable 14 ngày cùng account, flag similarity token/character n-gram khoảng >=0.85 để review, không coi threshold là semantic truth. Media exact hash dedup và usage ledger; cùng ảnh có thể dùng khác network, nhưng cùng account 7 ngày chỉ khi owner duyệt repeat. Evergreen media chỉ khi đánh dấu reusable.

## Feedback
Organic metrics sau 24–72h nếu permissions đủ; không so sánh view/engagement tuyệt đối giữa platforms, không bịa metrics. Tối thiểu 2–4 tuần dữ liệu trước đổi lịch; owner approve thay đổi config. P1, không ảnh hưởng MVP.
