---
"@adminium/add-on-earnings": patch
---

A posting that hands over several lines of one row (a member's month, closed with a slice of its payment for each course the member learned in) writes a sale for every line, each by its own amounts and with that row as the source: each line's key is in its references, so they stay unique. A refund of that row gives back across all of its sales in proportion. A posting of one line writes exactly what it wrote before.
