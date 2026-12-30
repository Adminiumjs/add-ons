# Set it up

Open **Set-up**. It has five steps. Every change is saved as you make it, and
everything has a usual answer already, so you can leave and come back.

Read [Agree this first](agree-first.md) before you invite a driver.

## The five steps

1. **Business and depot.** The name and phone your customers read, and the
   address where the vans are loaded. Set the pin if it says that only the middle
   of the town is known. Only you see the depot.
   **Check the time zone here once.** Mails say times by the zone set in Adminium,
   under *Data connections*, *Regional settings*; the owner sets it. If nobody has,
   or if it is another than the one on your computer, customers would read wrong
   hours. So no round can be released until the two agree.
2. **Vans and drivers.** A van needs a name. A driver needs a mail address: press
   **Invite a driver**, and they set their own password. If you drive too, press
   **I drive myself**. Somebody who is only a name on the list cannot be given a
   round yet: invite them first. Is a driver away? Say from when until when. There
   is no field for the reason, and the dates are cleared once they are back.
3. **Proof.** What a driver writes down at the door: the name of whoever took it,
   or a signature. And for a parcel that is left somewhere: a photo, or a note.
4. **Messages.** Five switches for the mails to a customer. Switch off what you
   don't want.
5. **Maps and addresses.** With map pictures on, another company's server sees
   which part of the map somebody looks at. Off, everything still works, only
   without the picture under the pins.

**Days and areas** is beside the steps. It can stay empty. Fill it in when you
only drive on some days, in some places or in fixed time windows.

**The next round** stands there too, for a shop whose app asks for it, as a
kitchen does: food that is ready now should not wait for somebody at a desk. Such
an order goes last on the first round of today that has not left, has room and
would be there in the time the customer was promised. If there is none, it waits in
the list like every other. Off, everything waits in the list and you put the rounds
together yourself. What you have moved stays where you put it.

**How late may it be there?** starts at 15 minutes. An order that will be there after the
promised time says so on its round, with the minutes. "Never late" leaves such an order
in the list. **How long does one stop take** starts at 8 minutes, the way to it included.

Under it, **Names and addresses**: some apps empty an order's address after a while. The
stop of such an order then loses its name, address and phone number as well, 30 days
after it ended. You can pick another number of days there.

At the end the page says **Ready for the first round**, or what is still missing.

## Four things outside the set-up

They count for the whole of Adminium, so only the owner can do them. The first
three are under *Server settings*: press your picture at the top right.

- **Your name, a second time.** Above and below a customer's page stands the name
  from Adminium itself: under *Privacy & public pages*, *This server's business name*. The mails
  use the one from the set-up. Write the same in both. If the first one is empty,
  customers read the address of your server there.
- **The address customers can reach.** Without it there is no link for them.
  It is called *Address in email links* and begins with `https://`.
- **A mail server.** Without it nobody hears
  anything. Everything else works.
- **Who may do what.** Under *People*, each person has a role. The one that begins
  with “Delivery” and is given to you on the first day runs the office. **Driver**
  sees their own round and nothing else. **Delivery reader** can look up where an
  order is, without names and addresses: good for the counter.

## Where stops come from

- **From your shop.** If an app of yours is connected, an order with your own van
  as its delivery becomes a stop by itself once it is packed.
- **From a list.** *Bring a list* reads a file from your shop, your till or a
  spreadsheet. You see every line before anything is written, and the same list
  twice does no harm.
- **By hand.** *New stop* on the day board. Without an order number, a stop gets
  one of its own, such as S-128.

**Pins.** Adminium knows towns, not streets. Until an address has a pin, the
middle of its town is used, and the stop is marked *Town only*. Set the pin once
and it is kept for the next delivery to the same address. No address is sent to
anybody to find it.

## Two shops on one Adminium

If two shops share it, each of them can read the number and the time window of the
other's deliveries. It reads no names and no addresses.
