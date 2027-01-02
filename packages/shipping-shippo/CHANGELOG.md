# @adminium/add-on-shipping-shippo

## 1.0.71

## 1.0.70

## 1.0.69

## 1.0.68

## 1.0.67

## 1.0.66

## 1.0.65

## 1.0.64

## 1.0.63

## 1.0.62

## 1.0.61

## 1.0.60

## 1.0.59

## 1.0.58

## 1.0.57

## 1.0.56

## 1.0.55

## 1.0.54

### Patch Changes

- 06dcecf: Licensed under MIT from this version.

## 1.0.53

## 1.0.52

## 1.0.51

## 1.0.50

## 1.0.49

## 1.0.48

## 1.0.47

## 1.0.46

## 1.0.45

## 1.0.44

### Patch Changes

- fc302b5: Shipping labels' panels, drawn by the shared shipping kit, ask Adminium for their words when it hands its translator over, under the kit's own key, and fill in the numbers and the carrier's name themselves, numbers in the reader's numerals. Where Adminium has no word for a key, or on an Adminium before 0.3.99, they say the add-on's own words, as before. The kit's words are not yet in this add-on's `translations/` folder, so they cannot be changed in Studio › Translations yet.

## 1.0.43

### Patch Changes

- 6366da6: Shippo Shipping carries its words in a `translations/` folder, where an Adminium that reads it lets the people who run it change them. It says the same words in the same eight languages as before, and its `src/i18n/strings.ts` is written from the folder.

## 1.0.42

## 1.0.41

## 1.0.40

## 1.0.39

## 1.0.38

## 1.0.37

## 1.0.36

### Patch Changes

- 498fd39: The customs form, the countries a shop delivers to, its customs defaults and export numbers, and the customs invoice on a label, in all eight languages. A shop that has not listed a country abroad sees no change.
- 1188375: Shipping labels can send parcels abroad: it makes the customs declaration the engine hands it, with each line's total value and weight, and sends the recipient's phone only for such a parcel.

## 1.0.35

### Patch Changes

- 01c5096: Add Shipping labels, which connects to Shippo: rates, one purchase per parcel, label files, tracking and refund requests on the shop's own account. The carrier contract gains `rateRefs` on a look-up and `duplicates` on its answer.
