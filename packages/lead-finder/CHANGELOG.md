# @adminium/add-on-lead-finder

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

## 1.0.43

### Patch Changes

- f7335d3: Lead finder carries its words in a `translations/` folder, where an Adminium that reads it lets the people who run it change them. Its screens and manifest say the same words in the same eight languages as before.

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

### Patch Changes

- dc614f1: A new add-on, Lead finder: find companies by what they do and where, fill in a company's details from its website and the public registers, and keep the people who work there when you switch that on. Six sources: the website reader (Adminium reads the site), Companies House with your key, the registers of France and Norway with no key, OpenCorporates with your paid key (fill-in only), and Hunter with your key (people only). Each source reaches only its own hosts and gets only its own key. The marks France and OpenCorporates put against sales use are honoured, and a sole trader counts as a person. It keeps the people found, each field's source, and the mail that tells a found person where their details came from, all written by Adminium alone. Two roles: Company finder and Lead finder settings manager. Needs Adminium 0.3.66; installed online only, and not listed yet.
- 3d4909f: Lead finder's screens. A Lead finder page in the Library with two tabs: Find companies (pick what they do from the register's own list, where, and which source to search; see what is already here, what a colleague keeps, what asked for no sales contact and who is a sole trader; add the ticked ones to your companies table) and People found (who was kept, whether they may be e-mailed, and whether they were told, with Send again for a mail that failed). Its settings hold a card per source (key, check, daily limit, switch; read only without the settings grant) and the People card (the switch, why you keep found people in each language needed, how long, and a preview of the mail). On a company's record, Fill in details reads its website and a register, shows what would change, asks which company when there are several, fills in only what you tick, and finds the people who work there with Hunter. Hunter is asked at most 15 times a second. In eight languages.
