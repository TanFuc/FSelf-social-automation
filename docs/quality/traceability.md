# Requirements traceability

| Requirement | Implementation spec | Tests |
|---|---|---|
| FR01 | integrations/telegram, WF01 | T01–03,T06 |
| FR02 | technical/media-processing, WF02 | T07–10 |
| FR03 | product/keyword-system, WF04 | T04–05 |
| FR04 | prompts/output-contract, integrations/gemini, WF05–06 | T11–13,T32 |
| FR05 | product/use-cases, technical/data-model, WF07 | T02,T14 |
| FR06 | technical/scheduler-reliability, WF08 | T15–16,T31 |
| FR07/08 | technical/quota-guard, integrations/cloudflare-r2, WF03/09/10 | T17–22,T30 |
| FR09 | integrations/facebook-page, WF09 | T23,T26–28 |
| FR10 | integrations/instagram, WF09 | T24,T26–28 |
| FR11 | integrations/threads, WF09 | T25–28 |
| FR12 | integrations/facebook-personal | T29 |
| FR13 | architecture/lifecycle-state, WF10/12, monitoring | T26–31,T34 |
| FR14 | WF11 | P1 capability/metrics tests |
| FR15 | data-model, brand config | cross-brand isolation tests |
| FR16 | telegram local, media-processing | T06,T09 |
| FR17 | integrations/gemini | T13,T32 |
| NFR01 | quota guard, AGENTS | T13,T17–22,T30 |
| NFR02/03 | media processing/config | T06–10, performance |
| NFR04/05 | scheduler/reliability | T16,T26,T31,T35 |
| NFR06 | security/backup | T02,T32,T34 |
| NFR07 | Telegram journeys | T03,T14,T29 |

Work must extend this matrix with actual paths, test command, commit SHA and result. No requirement considered implemented solely because a spec exists. P0 fail blocks live activation.
