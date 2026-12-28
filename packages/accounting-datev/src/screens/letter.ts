/** The questions for the tax adviser, ready to send. In German in every language of the screens: that is who reads them. */
export const LETTER = `Guten Tag,

ich möchte Ihnen meine Einnahmen jeden Monat als Datei für DATEV geben (DATEV-Format, Buchungsstapel, EXTF). Bitte sagen Sie mir dafür:

1. Ihre Beraternummer
2. Meine Mandantennummer
3. Ist es der Kontenrahmen SKR 03 oder SKR 04?
4. Wie viele Stellen haben die Sachkonten (4 bis 8)?
5. In welchem Monat beginnt mein Wirtschaftsjahr?
6. Ein Verrechnungskonto für die Tageseinnahmen. Dort treffen sich Verkauf und Zahlung, nach jedem Tag ist es wieder leer (SKR 03 zum Beispiel 1792, SKR 04 zum Beispiel 3630).
7. Ein Debitorenkonto für alle Kunden zusammen (zum Beispiel 10000).

So sieht die Datei aus:
- Die Tageseinnahmen stehen als Summe je Tag und Konto darin, nicht Beleg für Beleg.
- Verkäufe gehen auf Automatikkonten oder auf ein Konto mit Steuerschlüssel, ganz wie Sie es möchten.
- Die Buchungen kommen ohne Festschreibung.

Ist das so in Ordnung für Sie? Dann bekommen Sie zuerst einen Monat zum Ausprobieren.

Vielen Dank und freundliche Grüße
`;
