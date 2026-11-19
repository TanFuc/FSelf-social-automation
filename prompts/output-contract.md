# AI output contract — JSON schema baseline

Implement strict schema (Zod and JSON schema). No extra fields; canonical enums pinned. Backend owns schedules/accounts; model only proposes slot IDs. A draft references `platform` not arbitrary external account IDs; mapping by brand config. `caption` nonempty for supported styles; actual provider length checked. For text-only media_ids empty, image/reel exactly one, carousel/multi_image validated provider count. `fact_ids` must exist, all sales assertions supported. `skip_reason` only when skipped. `needs_review` true prevents auto-schedule. No pricing or URL field. Schema JSON below is structural; cross-field/business validation mandatory.

```json
{
  "$schema":"https://json-schema.org/draft/2020-12/schema",
  "type":"object","additionalProperties":false,
  "required":["batch_id","posts","skipped"],
  "properties":{
    "batch_id":{"type":"string","minLength":1},
    "posts":{"type":"array","maxItems":8,"items":{
      "type":"object","additionalProperties":false,
      "required":["platform","format","caption","media_ids","fact_ids","pillar","slot_id","needs_review","review_reasons"],
      "properties":{
        "platform":{"enum":["threads","facebook_page","instagram","facebook_personal"]},
        "format":{"enum":["text","image","multi_image","video","reel","carousel","manual"]},
        "caption":{"type":"string","minLength":1,"maxLength":2200},
        "media_ids":{"type":"array","uniqueItems":true,"maxItems":10,"items":{"type":"string"}},
        "fact_ids":{"type":"array","uniqueItems":true,"items":{"type":"string"}},
        "pillar":{"enum":["daily_stock","recipe","education","story","engagement","service"]},
        "slot_id":{"type":"string"},
        "needs_review":{"type":"boolean"},
        "review_reasons":{"type":"array","items":{"type":"string"}}
      }
    }},
    "skipped":{"type":"array","items":{"type":"object","additionalProperties":false,"required":["platform","reason"],"properties":{"platform":{"enum":["threads","facebook_page","instagram","facebook_personal"]},"reason":{"type":"string"}}}}
  }
}
```

Max length/items above are internal bounds not provider limits. Enforce platform-specific constraints, no arbitrary IDs, no duplicate slots, no expired facts, no internal price, no conflict with media rights. Allow at most one repair call with validation codes, never send raw secret or untrusted error instruction. If repair fails save invalid output redacted for diagnosis and move to human review. Do not silently truncate content or remove factual qualifiers to meet limits.
