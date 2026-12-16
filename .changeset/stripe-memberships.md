---
"@adminium/add-on-payments-stripe": patch
---

Card payments takes memberships: a member joins on the Stripe page and Stripe charges each period on their card. The same key and webhook serve both; the key needs six more permissions, marked "memberships only" in the guide. A pause keeps the days the member paid for, and nothing is credited or charged until it ends.
