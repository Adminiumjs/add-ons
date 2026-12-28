# Ihre Verkäufe in Xero

> **Noch nicht veröffentlicht.** Diese Anleitung ist vorab geschrieben: Installieren lässt
> sich das Add-on noch nicht.

Sie führen Ihre Bücher in Xero. Hier geht von selbst dorthin, was Ihre Apps verkauft
haben, jeder Beleg einmal. Sie finden alles im Menü unter **Buchhaltung**. Diese
Anleitung gibt es auch [auf Englisch](../README.md).

Ihre Bücher bleiben Ihre: Es kommt nur etwas hinzu. In Xero wird nie etwas geändert,
storniert oder gelöscht.

## Verbinden

Das kann nur, wem die Organisation in Xero gehört.

1. Öffnen Sie **Buchhaltung**, wählen Sie Xero und folgen Sie den Schritten dort. Sie
   legen bei Xero eine eigene App an und kopieren zwei Adressen hinein.
   - *Who will use the app?* **Just my organisation.** Sie kostet nichts und bleibt an
     diese eine Organisation gebunden.
   - *What are you building?* **Web apps, portals or online dashboards.**
2. Fügen Sie hier **Client-ID** und **Secret** der App ein. Xero zeigt das Secret nur
   einmal.
3. Drücken Sie **Bei Xero anmelden**, wählen Sie dort Ihre Organisation und erlauben
   Sie den Zugriff.
4. Tippen Sie hier den Namen der Organisation ein und wählen Sie den ersten Tag. Was
   davor liegt, wird nie gesendet.

Ihre Adresse muss mit `https` beginnen.

## Die Konten

Legen Sie in Xero für jeden Ort, an dem Geld zwischendurch liegt, ein Konto an: *Kasse*,
*Karten unterwegs* und so weiter.

1. Fügen Sie dort im Kontenplan ein Konto der Art **Current Asset** hinzu.
2. Setzen Sie den Haken bei **Enable payments to this account**.
3. Wählen Sie es hier unter **Zuordnung** für diese Zahlungsart.

Ein Bankkonto steht nicht in der Liste, denn die Einnahmen eines Tages dürfen in Xero
keines nennen. Kommt das Geld auf der Bank an, buchen Sie die Zeile in Xero als
Umbuchung vom Konto dazwischen. Was dort übrig ist, ist noch unterwegs.

Jede Art von Verkauf bekommt auch ihren Steuersatz aus Ihrer Liste in Xero. Lassen Sie
die Zuordnung einmal von Ihrer Buchhaltung ansehen.

## Was Sie in Xero sehen

- **Die Einnahmen eines Tages** sind eine Rechnung an den Kunden *Daily sales*. Sie
  ergibt **null** und gilt als bezahlt: Oben steht, was verkauft wurde, darunter mit
  Minus, wohin das Geld ging.
- **Rechnungen, Zahlungen und Gutschriften** tragen die Nummern aus Ihrer App. Ein Kunde,
  den es dort unter demselben Namen gibt, wird so genommen, wie er ist.
- **Zurückgegebenes Geld** wird aus der Gutschrift gezahlt, wenn es eine gibt. Ohne
  Gutschrift schuldet der Kunde es wieder, und eine Rechnung *Money back* sagt das.
- Im Feld **Reference** steht ein Wort von uns. Bitte lassen Sie es stehen: Daran finden
  wir jeden Beleg wieder.

## Gut zu wissen

- **Wie viele Rechnungen Sie freigeben dürfen.** Das kleinste Paket von Xero gibt nur
  **20 Rechnungen im Monat** frei. Jeder Tag einer App zählt als eine, ebenso eine Rechnung
  *Money back* für zurückgegebenes Geld. Sehen Sie nach, bevor Sie einen Schalter umlegen.
  Was Xero nicht nimmt, wartet hier auf Sie.
- **Gutscheine, die auf der Seite „Angebote“ selbst verkauft werden**, haben einen eigenen
  Schalter. Er braucht Adminium 0.4.23 und eine Version von „Angebote“, die ihn kennt.
  Sehen Sie den Schalter nicht, tragen Sie sie von Hand ein. Gutscheine, die in einer App
  verkauft werden, gehen mit dieser App.
- **Kunden.** Wer in Xero unter demselben Namen steht, wird genommen, außer dort steht eine
  andere E-Mail-Adresse. Ändert sich die Adresse eines Kunden, entsteht also ein zweiter
  Kontakt mit der neuen Adresse hinter dem Namen. In Xero können Sie beide zusammenführen;
  neue Rechnungen gehen dann an den, den Sie behalten.
- **Entfernen Sie einen Kunden in Adminium**, bleiben Name, E-Mail und Adresse in Xero.
  Entfernen Sie sie dort selbst, soweit das Gesetz es erlaubt.
- **Eine Gutschrift, die Xero nicht mit ihrer Rechnung verrechnen will**, steht dort als
  Guthaben des Kunden. Sie können sie selbst verrechnen.
- **Ein abgeschlossener Monat** bleibt abgeschlossen. Was hineingehört, wartet hier und
  fragt Sie nach dem Tag.
- **Ein gesendeter Tag** wird von hier nie geändert. Ändert sich ein Verkauf dieses Tages,
  geht der Unterschied als zweiter Eintrag. Bitte stornieren Sie in Xero keinen Tag: Seine
  Nummer bleibt dort vergeben, der Tag lässt sich also nicht noch einmal senden.
- **Erinnerungen.** Erinnert Xero Ihre Kunden von selbst, gilt das auch für Rechnungen
  von hier. Sehen Sie dort unter *Invoice reminders* nach.
- **Nummern.** Xero nimmt nur einfache Buchstaben, Ziffern und Zeichen. Eine Rechnung mit
  `Ä` oder Anführungszeichen in der Nummer bleibt hier und sagt es.
- **Text, der wie Programmcode aussieht**, etwa ein Kunde namens `<script>`, wird vor Xero
  aufgehalten. Auch diese Rechnung bleibt hier.
- **Mindestens alle 60 Tage** muss es mit Xero sprechen, sonst melden Sie sich neu an. Mit
  eingeschalteten Schaltern geschieht das von selbst.
- **Zum Beenden** trennen Sie die Verbindung hier. Damit endet auch der Zugriff bei Xero.
  Bestätigt Xero das nicht, bekommen Sie einen Hinweis: Öffnen Sie in Xero *Settings*,
  *Connected apps* und wählen Sie *Disconnect* neben der App.

## Wenn etwas nicht klappt

- *Xero kennt dieses Paar nicht*: Kopieren Sie Client-ID und Secret noch einmal. Ein neues
  Secret macht das alte ungültig.
- *Invalid redirect_uri* bei Xero: Die zweite Adresse dort ist nicht Buchstabe für
  Buchstabe die von hier.
- *Ihre Organisation steht nicht in der Liste*: Ihr Benutzer dort braucht die Rolle
  Standard, Adviser oder Administrator und das Recht, Apps zu verbinden.
- *Sie haben die falsche gewählt*: Melden Sie sich neu an und wählen Sie die richtige.
  Bevor Sie hier den Namen bestätigen, wird nichts gesendet.
