---
"@adminium/add-on-offers": patch
---

A pack can be bound to a membership's period: `sell-pack` takes `valid_until` (its last day, a hard end: a use given back after it does not bring the pack back), `valid_days`, and `quiet` (no mail of its own), and may then have no price; `recall-pack` takes `even_if_used` for a refunded period. Needs Adminium 0.4.0.
