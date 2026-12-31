# Dateien für DATEV in Ihrem Steuerbüro

Ihr Steuerbüro führt Ihre Bücher in DATEV. Hier entstehen einmal im Monat Dateien
mit dem, was Ihre Apps verkauft haben, so wie DATEV sie lesen kann. Sie laden sie
herunter und geben sie weiter.

**Das Prüfprogramm von DATEV hat nichts beanstandet; eingelesen hat noch kein
Steuerbüro eine.** Das Programm prüft die Form einer Datei, nicht ob Ihre Konten
und Ihre Steuer stimmen. Geben Sie Ihrem Steuerbüro zuerst
einen Monat und bitten Sie es, ihn anzusehen, bevor Sie weitermachen.

**Was in die Dateien kann, hängt von der App ab.** Point of Sale (ab 0.3.12) und Online
Ordering (ab 0.3.15) liefern ihre Tageseinnahmen. Die anderen Apps folgen mit ihren Updates;
geben Sie deren Einnahmen bis dahin weiter wie bisher. In den Dateien stehen auch die
Rechnungen einer App, die sie mit dem Add-on Invoices & Receipts führt, mit ihren
Gutschriften und Zahlungen. Das kann noch nicht jede App, die dieses Add-on nutzt.

Sie finden alles im Menü unter **DATEV**. Diese Anleitung gibt es auch
[auf Englisch](../README.md).

## Zuerst das Steuerbüro fragen

Drücken Sie **Fragen kopieren**. Das ist eine kurze Mail auf Deutsch. Sie fragen nach:

- **Beraternummer** und **Mandantennummer**.
- **Stellen eines Kontos**, meistens 4.
- Dem Kontenrahmen, SKR03 oder SKR04.
- Dem Monat, in dem Ihr Wirtschaftsjahr beginnt.
- Ob die zwei Konten passen, über die alles läuft. Eines ist für die Einnahmen
  eines Tages, eines für alle Kunden zusammen.

Tragen Sie die Antworten ein und drücken Sie **Speichern**. Dann tippen Sie die
beiden Nummern noch einmal, als Ja zu diesen Büchern, und wählen den Starttag.

## Die Konten

Unter **Zuordnung** gibt es eine Zeile für jede Art von Verkauf, jeden Steuersatz
und jede Zahlungsart.

1. Drücken Sie **Übliche Konten eintragen**. Das ist nur ein Anfang aus dem
   Kontenrahmen, den Sie gewählt haben. Manche Zeilen haben kein übliches Konto und
   bleiben offen.
2. Kopieren Sie dort die Liste und senden Sie sie Ihrem Steuerbüro. Ändern Sie, was
   man Ihnen sagt.
3. Setzen Sie das Häkchen bei **Mein Steuerbüro hat diese Konten angesehen**. Vorher
   entsteht keine Datei. Ändert sich später ein Konto, ist es neu zu setzen.

Viele Konten rechnen die Steuer selbst aus. Andere brauchen einen Steuerschlüssel.
Die Seite sagt, was gilt, und lehnt ein Konto ab, das nicht zur Zeile passt.

## Ein Steuersatz für alles

Manche Apps führen für eine ganze Bestellung eine einzige Steuersumme. Bevor die
Tageseinnahmen einer solchen App in die Dateien gehen, fragt die Seite **Freigaben**: Hat
alles, was Sie dort verkaufen, denselben Steuersatz? **Verkaufen Sie zu zwei Sätzen,
antworten Sie mit Nein.** Ihre Tage können dann nicht in die Dateien, denn die Steuer wäre
falsch, und niemand würde es sehen. Geben Sie die Einnahmen weiter wie bisher. Ihre
Rechnungen können trotzdem hinein: Dort hat jede Zeile ihren Satz.

Bei Point of Sale (ab 0.3.12) und Online Ordering (ab 0.3.15) kommt die Frage nicht.
Point of Sale liefert jeden Satz einzeln: Ein Café mit 7 % auf Speisen und 19 % auf
Getränke kann seine Tage senden. Online Ordering hat einen Satz für die ganze Bestellung
und gibt ihn mit.

Diese Dateien machen aus einer Kasse keine zertifizierte. **Point of Sale hat keine
technische Sicherheitseinrichtung (TSE)**, die das deutsche Recht für elektronische
Kassen verlangt. Sprechen Sie mit Ihrem Steuerbüro darüber, bevor Sie es in Deutschland
als Kasse nutzen.

## Jeden Monat

1. Öffnen Sie unter **Dateien** den Monat und drücken Sie *Dateien erstellen*. Es
   sind bis zu drei: Einnahmen, Rechnungen, Zahlungen.
2. Laden Sie sie herunter und geben Sie sie weiter. Ihr Steuerbüro liest sie als
   Stapel ein.
3. Sind sie dort, drücken Sie *Mein Steuerbüro hat sie*. Ab dann bleiben die Dateien,
   wie sie sind. Was sich später ändert, kommt in eine neue Datei.

**Was nicht in den Dateien steht**, ist darunter aufgezählt, mit Nummer und Grund.
Tragen Sie es von Hand ein, oder geben Sie es Ihrem Steuerbüro:

- Rechnungen, bei denen der Kunde die Steuer zahlt,
- alles, was nicht in Euro ist,
- ein Betrag, dessen Steuer nicht zu seinem Konto passt.

## Anzahlungen, Gutscheine, Trinkgeld und Erstattungen

- **Vorab bezahlt**: kommt auf ein Konto für Anzahlungen und verlässt es am Tag des
  Verkaufs. Unter *Freigaben* sagen Sie, ob die Steuer schon mit dem Geld zählt.
- **Gutscheine**: Ein verkaufter Gutschein ist Geld, das Sie schulden. Zum Verkauf
  wird er, wenn er eingelöst wird.
  Was auf der Seite „Angebote“ selbst verkauft, aufgeladen, berichtigt oder beendet wird,
  hat einen eigenen Schalter. Er braucht Adminium 0.4.23 und eine Version von „Angebote“,
  die ihn kennt. Sehen Sie den Schalter nicht, sind diese Gutscheine **nicht in den
  Dateien**: Geben Sie sie Ihrem Steuerbüro von Hand. Gutscheine, die in einer App
  verkauft werden, kommen mit den Einnahmen dieser App.
- **Nicht eingetragene Zahlungen**: Manche Apps fragen, ob Sie jede Zahlung eintragen.
  Sagen Sie nein, steht ein Verkauf nur so weit in den Dateien, wie seine Zahlungen
  eingetragen sind. Der Rest steht unter *Vergleichen*.
- **Trinkgeld**: hat ein eigenes Konto ohne Steuer. Fragen Sie, welches: Es kommt
  darauf an, ob es für Sie oder für Ihr Personal ist.
- **Zurückgegebenes Geld**: läuft andersherum, an dem Tag, an dem es zurückging.
- **Ein Verkauf, der zurückgenommen wird**, nachdem sein Tag gesendet war: kommt als
  Unterschied an dem Tag, an dem er bemerkt wird.

## Einige Cent Unterschied

**DATEV rechnet die Steuer neu aus**, aus der Summe jedes Tages. Ihre Apps addieren
sie Bestellung für Bestellung. Das kann um einige Cent abweichen und ist Rundung.
Was bezahlt wurde, ist in beiden gleich.

## Was die Dateien über Ihre Kunden sagen

Nichts. Kein Name, keine Adresse, keine Mail und keine Steuernummer steht darin. Eine
Rechnung steht mit Nummer, Datum, Fälligkeit und Beträgen da.

**Die Nummer kommt so hinein, wie sie ist.** Steht in Ihren Rechnungsnummern der Name
eines Kunden, etwa `RE-Müller-12`, dann steht er auch in der Datei.

## Was Sie mit Ihrem Steuerbüro klären

- Dürfen die Einnahmen als eine Summe je Tag kommen und alle Rechnungen über ein
  Konto?
- Welche Konten für Anzahlungen, Gutscheine und Trinkgeld? Und für einen Gutschein, der
  endet oder berichtigt wird?
- Diese Dateien sind nie festgeschrieben. Das macht Ihr Steuerbüro nach dem Einlesen.
- Wie lange Sie die Dateien aufheben, und was dazu.
