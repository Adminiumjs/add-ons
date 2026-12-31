# Soubory do DATEV u vašeho daňového poradce

Váš daňový poradce v Německu vede vaše účetnictví v programu DATEV. Jednou za měsíc se z toho,
co vaše aplikace prodaly, stanou soubory, které DATEV umí načíst. Stáhnete je a předáte dál.

**Vlastní kontrolní program DATEV nic nenašel; žádný poradce zatím soubor nenačetl.** Program
se dívá na tvar souboru, ne na to, jestli máte správné účty a daň. Dejte svému poradci
nejdřív jeden měsíc a požádejte ho, ať si ho projde, než budete pokračovat.

**Co může jít, záleží na aplikaci.** Point of Sale (od 0.3.12) a Online Ordering (od 0.3.15)
předávají denní tržby. Ostatní aplikace se přidají se svými aktualizacemi; do té doby
předávejte jejich tržby tak jako dosud. V souborech jsou také faktury z aplikace, která je
vede s doplňkem Invoices & Receipts, s dobropisy a platbami. Zatím to neumí každá aplikace,
která tento doplněk používá.

Najdete to v nabídce pod **DATEV**. Tento návod je také
[v angličtině](../README.md) a [v němčině](../de-DE/README.md).

## Nejdřív se zeptejte poradce

Stiskněte **Zkopírovat otázky**. Je to krátký e-mail v němčině. Ptáte se na:

- **Číslo poradce** a **Číslo klienta**.
- **Počet číslic účtu**, většinou 4.
- Účtovou osnovu, SKR03 nebo SKR04.
- Měsíc, kterým začíná váš účetní rok.
- Zda jim vyhovují dva účty, přes které jde všechno. Jeden je na tržbu dne, druhý na
  všechny zákazníky dohromady.

Odpovědi vyplňte a stiskněte **Uložit**. Potom obě čísla napište ještě jednou, jako
potvrzení, že jde o správné účetnictví, a zvolte první den.

## Účty

Pod **Přiřazení** je jeden řádek na každý druh prodeje, každou sazbu daně a každý způsob
platby.

1. Stiskněte **Vyplnit obvyklé účty**. Je to jen začátek podle osnovy, kterou jste zvolili.
   Některé řádky obvyklý účet nemají a zůstanou otevřené.
2. Zkopírujte odtud seznam a pošlete ho poradci. Změňte, co vám řekne.
3. Zaškrtněte **Můj poradce tyto účty zkontroloval**. Dřív žádný soubor nevznikne. Když se
   účet později změní, je potřeba zaškrtnout znovu.

Mnoho účtů počítá daň samo. Jiné potřebují daňový klíč. Stránka řekne, co platí, a účet,
který se k řádku nehodí, odmítne.

## Jedna sazba daně na všechno

Některé aplikace vedou u celé objednávky jednu částku daně. Než mohou denní tržby takové
aplikace jít do souborů, stránka **Povolení** se zeptá: má všechno, co tam prodáváte, stejnou
sazbu daně? **Prodáváte-li ve dvou sazbách, odpovězte ne.** Její dny pak do souborů jít
nemohou, protože daň by byla špatně a nikdo by si toho nevšiml. Tržby předávejte poradci tak
jako dosud. Faktury jít mohou: každý jejich řádek svou sazbu zná.

U Point of Sale (od 0.3.12) a Online Ordering (od 0.3.15) se stránka neptá. Point of Sale
předává každou sazbu zvlášť: kavárna se 7 % na jídlo a 19 % na nápoje své dny poslat může.
Online Ordering má u celé objednávky jednu sazbu a předává ji s ní.

Tyto soubory nedělají z pokladny certifikovanou. **Point of Sale nemá technické bezpečnostní
zařízení (TSE)**, které německé právo u elektronických pokladen vyžaduje. Než ji v Německu
začnete používat jako pokladnu, promluvte si o tom s poradcem.

## Každý měsíc

1. Pod **Soubory** otevřete měsíc a stiskněte *Vytvořit soubory*. Jsou nejvýš tři: tržby,
   faktury, platby.
2. Stáhněte je a předejte dál. Poradce je načte jako dávku.
3. Až je bude mít, stiskněte *Můj účetní poradce je má*. Od té chvíle zůstanou soubory,
   jak jsou. Co se změní později, půjde do nového souboru.

**Co v souborech není**, je vypsáno pod nimi, s číslem a důvodem. Zapište to ručně, nebo to
dejte poradci:

- faktury, u kterých daň platí zákazník,
- všechno, co není v eurech,
- částka, jejíž daň se nehodí k jejímu účtu.

## Zálohy, dárkové poukazy, spropitné a vrácené peníze

- **Zaplaceno předem**: jde na účet záloh a v den prodeje ho opustí. Pod *Povolení* řeknete,
  jestli se daň počítá už s příchodem peněz.
- **Dárkové poukazy**: prodaný poukaz jsou peníze, které dlužíte. Prodejem se stane, až když
  se použije. Co se prodá, dobije, opraví nebo ukončí na samotné stránce Nabídky, má vlastní
  přepínač. Potřebuje Adminium 0.4.23 a verzi Nabídek, která ho zná. Pokud přepínač nevidíte,
  tyto poukazy **v souborech nejsou**: dejte je poradci ručně. Poukazy prodané v aplikaci
  přijdou s tržbami této aplikace.
- **Nikdy nezadané platby**: některé aplikace se ptají, jestli zadáváte každou platbu. Když
  řeknete ne, je prodej v souborech jen do výše zadaných plateb. Zbytek najdete pod
  *Porovnat*.
- **Spropitné**: má vlastní účet bez daně. Zeptejte se který: záleží na tom, jestli patří
  vám, nebo vašim zaměstnancům.
- **Vrácené peníze**: jdou opačným směrem, v den, kdy byly vráceny.
- **Prodej vzatý zpět** poté, co jeho den odešel: jde jako rozdíl v den, kdy se na to přijde.

## Rozdíl pár centů

**DATEV počítá daň znovu**, ze součtu každého dne. Vaše aplikace ji sčítají objednávku po
objednávce. Může se to lišit o pár centů a je to zaokrouhlení. Co bylo zaplaceno, je
v obojím stejné.

## Co soubory říkají o vašich zákaznících

Nic. Nepíše se žádné jméno, adresa, e-mail ani daňové číslo. Faktura je tam se svým číslem,
dnem, splatností a částkami.

**Číslo jde dovnitř tak, jak je.** Pokud vaše čísla faktur obsahují jméno zákazníka, třeba
`RE-Miller-12`, je to jméno i v souboru.

## Co si vyjasnit s poradcem

- Mohou tržby přijít jako jeden součet za den a všechny faktury přes jeden účet?
- Které účty na zálohy, dárkové poukazy a spropitné? A na poukaz, který končí nebo se
  opravuje?
- Tyto soubory nejsou nikdy uzamčené. To udělá poradce po načtení.
- Jak dlouho soubory uchovat a co k nim.
