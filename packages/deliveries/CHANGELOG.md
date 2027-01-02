# @adminium/add-on-deliveries

## 1.0.71

### Patch Changes

- 705fd48: "About 13 min late" on a stop follows the round. If the office moves the start of a round, the time moves with it. If the stop comes earlier or later in the round than before, the note goes away. It used to stay as it was when the order came in.

## 1.0.70

## 1.0.69

## 1.0.68

### Patch Changes

- e974d2b: An app's order can ask to go on the next round by itself. It is put last on the first round of today that has not left, has room and would arrive in the promised time, or up to 15 minutes later: then the stop says how many minutes late it will be. Where there is none it waits in the list, as before. The shop sets how late is still fine, never included, and how long a stop takes (8 minutes to begin with). The shop can switch this off under Set-up, Days and areas. An app that empties its own order's address after some weeks can ask for the same here: name, address and phone number of the stop then go 30 days after it ended, or as the shop sets it. Orders that do not ask are handled as before.
- c865da9: On MySQL, an order whose address was corrected and that was saved again within the same second could be refused with "The add-on this depends on did not answer as it should". Both saves go through now.

## 1.0.67

## 1.0.66

## 1.0.65

## 1.0.64

## 1.0.63

## 1.0.62

## 1.0.61

## 1.0.60

### Patch Changes

- db1a5db: **A stop that names nobody any more says nothing of an address.** The line "The address belongs to the order. Change it there, and it changes here." is gone from it: there is none left to change.

## 1.0.59

### Patch Changes

- e605501: **Amounts read the same on every database.** On PostgreSQL the screens showed two noughts too many: €38.4000 where €38.40 was meant. Only what is shown changes; the amounts were always right.
- dd99137: **Removing a customer now reaches Deliveries.** When an app hands its orders to Deliveries and says that a customer's stops belong to them, removing the customer in the app or on Adminium's Privacy page empties those stops too: name, address, phone, mail, notes, who took it, photos, signatures and the mails that went out. The Privacy page finds them first and puts them into the person's download, which names the photos without holding them. It reaches stops written before this update, and it works while Deliveries is switched off for the app. What was delivered and when stays. The app has to name it; until its own update does, the button at the stop removes the details as before.

  A stop that is still to be driven stays on its round with its number and its things. The driver reads “No name and no address” and asks the office.

  A stop that was typed in or imported is emptied by the office's button, which now also takes the notes on its things and any late message from a phone. The guide says how each works.

## 1.0.58

### Patch Changes

- 6a09424: **A new add-on, Deliveries: rounds for your own vans.** Put the day's stops together into rounds, let a short order be suggested, and give each round a van and a driver. The driver sees their round on a phone: check the van, load it, drive to each stop, hand over with a name or a signature, or say why it did not work. It goes on without a signal while the page is open. Customers with a mail address hear the day, that the van has left, that you are on your way and that it was handed over, and each mail has a link to a page that says how far their order is. Stops come from your shop's orders, from a list or by hand. What could not be delivered, or not all of it, waits in one list until somebody settles it.

  Nobody's position is read or kept. Photos and signatures are deleted after 90 days, stops after 400. In eight languages, with a guide for drivers in each. It needs Adminium 0.4.17 or later.
