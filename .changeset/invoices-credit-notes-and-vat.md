---
"@adminium/add-on-invoices": patch
---

A new invoice shape, `invoices/invoice@3`: a refund on a paid invoice issues a numbered credit note and the invoice stays paid, with no balance and no pay link; each line carries its own tax rate or an exemption; an invoice takes the buyer's VAT number and a reverse-charge or exempt note, and prints the tax by rate and the mention the law asks for. A credit note can be self-billed (made out to the person you owe), and in German a correcting credit note is now titled "Rechnungskorrektur", while "Gutschrift" is kept for a self-billed one. Apps on `invoice@2` are unchanged.
