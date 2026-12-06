# Documentation index / thứ tự đọc

| Nhóm | Files | Khi đọc |
|---|---|---|
| Product | product/requirements.md, saas-web-spec.md, business-rules.md, use-cases.md, keyword-system.md, content-strategy.md | Trước coding |
| Architecture | architecture/system-design.md, decisions.md, lifecycle-state.md, repository-layout.md | Foundation |
| Technical | technical/data-model.md, api-contract.md, configuration.md, media-processing.md, quota-guard.md, scheduler-reliability.md | Foundation + service |
| Integrations | integrations/telegram.md, cloudflare-r2.md, gemini.md, meta-auth.md, facebook-page.md, instagram.md, threads.md, facebook-personal.md, references.md | Adapter implementation |
| Workflows | workflows/00-orchestration.md và 01 đến 12 | n8n implementation |
| Operations | operations/deployment.md, security-privacy.md, monitoring-runbook.md, backup-recovery.md | Deploy + operate |
| Quality | quality/test-plan.md, traceability.md | Test + handover |
| Other | ../prompts/, ../brands/, ../examples/, ../work/ | Tùy phase |

Chuẩn phân loại: MUST = bắt buộc; SHOULD = mặc định có thể thay đổi có lý do; MAY = tùy chọn. Mọi ngưỡng trong tài liệu là cấu hình đề xuất, không phải hạn mức nhà cung cấp nếu không ghi nguồn. Các endpoint là minh họa contract, Work phải xác minh phiên bản API trước khi code.
