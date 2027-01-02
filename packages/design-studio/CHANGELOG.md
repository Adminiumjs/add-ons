# @adminium/add-on-design-studio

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

- ee8115f: Design Studio's editor and settings panel take their words from Adminium when it hands its translator over, so a word changed in Studio › Translations shows in them, and so do this add-on's words for a language the server added. Numbers are still written by the add-on, in the reader's numerals. It also reads `<html lang>` the way the other add-ons do: a regional tag such as `de-AT` reads German, and Chinese is read by script. The changed words and the added languages reach them from Adminium 0.3.99; an older Adminium shows the add-on's own words, as before, so it installs on the same versions it did.

## 1.0.43

### Patch Changes

- 5732c89: Design Studio carries its words in a `translations/` folder, where an Adminium that reads it lets the people who run it change them. It says the same words in the same eight languages as before, and its `src/i18n/strings.ts` is written from the folder.

## 1.0.42

## 1.0.41

## 1.0.40

## 1.0.39

## 1.0.38

## 1.0.37

## 1.0.36

## 1.0.35

## 1.0.34

## 1.0.33

## 1.0.32

## 1.0.31

## 1.0.30

## 1.0.29

## 1.0.28

## 1.0.27

## 1.0.26

## 1.0.25

## 1.0.24

## 1.0.23

## 1.0.22

## 1.0.21

## 1.0.20

## 1.0.19

## 1.0.18

## 1.0.17

## 1.0.16

### Patch Changes

- 67e1dc6: Mark the Live Personalizer and Design Studio retired (replaced by the Customiser) and Canva Import retired (download the design from Canva as PDF Print and send the file), in every language. Their last release: each now takes Maker Shop or Print Shop `^0.1.0 || ^0.2.0`, so a shop with one attached can still update the app.

## 1.0.15

## 1.0.14

## 1.0.13

## 1.0.12

## 1.0.11

## 1.0.10

## 1.0.9

## 1.0.8

## 1.0.7

## 1.0.6

## 1.0.5

## 1.0.4

## 1.0.3

### Patch Changes

- 775c6a7: Every add-on now needs Adminium 0.3.1 or later. That release checks the app versions an add-on attaches to, reads the invoice and quote shapes, and draws the letterhead's tax number, payment instructions and footer.
- 775c6a7: `addOn.attaches` now names the app versions that ship. Every range said `^1.0.0`, a major no app has reached: apps are 0.x and patch-only, so each range is now the minor line its app ships on — `^0.2.0` for Clinic Desk, `^0.1.0` for every other app.

## 1.0.2

## 1.0.1

### Patch Changes

- `compatibility.minAdminiumVersion` now names the first Adminium release that can install this add-on. Every 1.0.0 file claimed 1.0.0, a version no Adminium release has reached.
