# Filer til DATEV hos din revisor

Din tyske revisor fører dit regnskab i DATEV. En gang om måneden bliver det, dine apps har
solgt, til filer, som DATEV kan læse. Du henter dem og giver dem videre.

**DATEV's eget kontrolprogram fandt ingen fejl; ingen revisor har læst en fil ind endnu.**
Programmet ser på filens form, ikke på, om dine konti og din moms er rigtige. Giv først din
revisor én måned, og bed dem se på den, før du går videre.

**Hvad der kan komme med, afhænger af appen.** Point of Sale (fra 0.3.12) og Online Ordering
(fra 0.3.15) giver deres daglige omsætning. De andre apps følger med deres opdateringer; giv
indtil da deres omsætning videre, som du gør nu. Filerne rummer også fakturaerne fra en app,
der fører dem med tilføjelsen Invoices & Receipts, med kreditnotaer og betalinger. Det gør
ikke alle apps med denne tilføjelse endnu.

Du finder det i menuen under **DATEV**. Vejledningen findes også
[på engelsk](../README.md) og [på tysk](../de-DE/README.md).

## Spørg først din revisor

Tryk på **Kopiér spørgsmålene**. Det er en kort mail på tysk. Du spørger efter:

- **Rådgivernummer** og **Klientnummer**.
- **Cifre i en konto**, som regel 4.
- Kontoplanen, SKR03 eller SKR04.
- Den måned, dit regnskabsår begynder.
- Om de to konti, som alt går over, passer dem. Den ene er til dagens omsætning, den anden
  til alle kunder under ét.

Skriv svarene ind, og tryk på **Gem**. Skriv så de to numre én gang til for at sige, at det er
det rigtige regnskab, og vælg startdagen.

## Kontiene

Under **Parring** er der en linje for hver slags salg, hver momssats og hver betalingsmåde.

1. Tryk på **Udfyld de sædvanlige konti**. Det er kun en begyndelse, taget fra den kontoplan,
   du valgte. Nogle linjer har ingen sædvanlig konto og bliver stående åbne.
2. Kopiér listen dér, og send den til din revisor. Ret det, de siger.
3. Sæt hak ved **Min revisor har set på disse konti**. Før det bliver der ikke lavet nogen
   fil. Ændrer en konto sig senere, skal der sættes hak igen.

Mange konti regner selv momsen ud. Andre har brug for en momsnøgle. Siden siger, hvad der
gælder, og afviser en konto, der ikke passer til linjen.

## Én momssats til det hele

Nogle apps har ét momsbeløb for en hel ordre. Før sådan en apps daglige omsætning kan komme
med, spørger siden **Tilladelser**: Har alt, du sælger dér, samme momssats? **Sælger du til to
satser, så svar nej.** Dens dage kan så ikke komme i filerne, for momsen ville være forkert, og
ingen ville se det. Giv din revisor omsætningen, som du gør nu. Dine fakturaer kan stadig komme
med: Hver af deres linjer kender sin sats.

Ved Point of Sale (fra 0.3.12) og Online Ordering (fra 0.3.15) kommer spørgsmålet ikke. Point of
Sale giver hver sats for sig: En café med 7 % på mad og 19 % på drikkevarer kan sende sine dage.
Online Ordering har én sats for hele ordren og giver den med.

Filerne gør ikke en kasse til en certificeret kasse. **Point of Sale har ingen teknisk
sikkerhedsenhed (TSE)**, som tysk lov kræver af elektroniske kasser. Tal med din revisor om
det, før du bruger den som kasse i Tyskland.

## Hver måned

1. Åbn måneden under **Filer**, og tryk på *Lav filerne*. Der er op til tre: omsætning,
   fakturaer, betalinger.
2. Hent dem, og giv dem videre. Din revisor læser dem ind som en stak.
3. Når de har dem, trykker du på *Min revisor har dem*. Fra da af bliver filerne, som de er.
   Det, der ændrer sig senere, kommer i en ny fil.

**Det, der ikke er i filerne**, står under dem med nummer og grund. Skriv det ind i hånden,
eller giv det til din revisor:

- fakturaer, hvor kunden betaler momsen,
- alt, der ikke er i euro,
- et beløb, hvis moms ikke passer til dets konto.

## Forudbetaling, gavekort, drikkepenge og penge tilbage

- **Betalt forud**: går til en konto for forudbetalinger og forlader den på salgsdagen. Under
  *Tilladelser* siger du, om momsen tæller, når pengene kommer.
- **Gavekort**: et solgt gavekort er penge, du skylder. Det bliver til et salg, når det bruges.
  Det, der sælges, fyldes op, rettes eller afsluttes på selve siden Tilbud, har sin egen
  kontakt. Den kræver Adminium 0.4.23 og en version af Tilbud, der kender den. Kan du ikke se
  kontakten, er de gavekort **ikke i filerne**: Giv dem til din revisor i hånden. Gavekort
  solgt i en app kommer med den apps omsætning.
- **Betalinger, der aldrig blev indtastet**: nogle apps spørger, om du indtaster hver
  betaling. Siger du nej, er et salg kun med i filerne, så langt dets betalinger er indtastet.
  Resten står under *Sammenlign*.
- **Drikkepenge**: har deres egen konto uden moms. Spørg hvilken: Det kommer an på, om de er
  til dig eller til dit personale.
- **Penge givet tilbage**: går den anden vej, på den dag de blev givet tilbage.
- **Et salg, der tages tilbage**, efter at dets dag er sendt: kommer med som en forskel på den
  dag, det opdages.

## Nogle få cent til forskel

**DATEV beregner momsen igen** ud fra summen for hver dag. Dine apps lægger den sammen ordre for
ordre. Det kan give nogle få cent til forskel, og det er afrunding. Det, der er betalt, er det
samme begge steder.

## Hvad filerne siger om dine kunder

Ingenting. Der står intet navn, ingen adresse, ingen mail og intet momsnummer. En faktura står
der med sit nummer, sin dag, sin forfaldsdag og sine beløb.

**Nummeret kommer med, som det er.** Står en kundes navn i dine fakturanumre, som
`RE-Miller-12`, så står navnet også i filen.

## Det, du aftaler med din revisor

- Må omsætningen komme som én sum om dagen og alle fakturaer over én konto?
- Hvilke konti til forudbetalinger, gavekort og drikkepenge? Og til et gavekort, der afsluttes
  eller rettes?
- Filerne er aldrig låst. Det gør din revisor, når de er læst ind.
- Hvor længe filerne skal gemmes, og hvad der skal gemmes sammen med dem.
