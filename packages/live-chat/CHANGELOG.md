# @adminium/add-on-live-chat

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

- c5e3718: On an Adminium that offers it, each person who answers chats has an "Available" switch at the top of the inbox, and everyone who reads the chats sees who is here now. The settings gain "Show as open only while someone is available": while it is on and nobody is available in hours, the chat window on the website says nobody is available right now, automatic answers still reply, and the inbox says the website tells visitors so. It is off as installed, and an older Adminium shows none of it.
- 2e8c378: On an Adminium that offers it, a visitor who is signed in on one of your own websites is known in the chat. The inbox row and the visitor's details say "Signed in at" that website, with the e-mail address of their account; the details also name the account and when the sign-in was last checked. A sign-in not checked for over 15 minutes says "Not checked since" that time, and one Adminium stopped vouching for, because another person or nobody is signed in now, says "Sign-in no longer checked". The visitor's lines sent before they signed in say "Before sign-in". The chat settings show, read-only, each website holding a key for signed-in visitors with the key's fingerprint, the audience a website puts in its tokens, and the sign-ins refused in the last day, by reason. The chat's table gains four optional columns for this. An older Adminium shows none of it.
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

### Patch Changes

- 46f4c4c: On an Adminium that offers it, a chat can be made into a Support Desk ticket or added to an open one, handed to a colleague, and closed with "We've passed this to our support team". The rail shows the linked ticket. The inbox pages and searches every chat on the server. The settings choose which app chats become tickets in, and the Holiday Calendars set the hours close on. An older Adminium shows what it showed before.

## 1.0.44

## 1.0.43

### Patch Changes

- d4647bb: The chat may speak any language this server has (Settings → Languages), not only the eight Adminium ships: a language added to the welcome line or the words outside hours is picked from the server's languages, named in themselves. Needs Adminium 0.3.99, which keeps the chat's words in such a language and offers it in the window.
- 79a3a9e: Live chat carries its words in a `translations/` folder, where an Adminium that reads it lets the people who run it change them. Its screens and manifest say the same words in the same eight languages as before.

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

### Patch Changes

- b3721e6: A new add-on, Live chat: a chat window on your website, answered by your team in Adminium, with automatic answers you write if you want them. Adminium serves the window, keeps every conversation and writes every message; no code of the add-on runs for a visitor. Its one Library page holds the inbox (waiting for a person, mine, all), a conversation with take over, reply, Make an enquiry, close and reopen, and Chat settings with the answers, "Try a question", the daily token limit and the chat's own status. Two roles: Chat agent and Chat settings manager. Needs Adminium 0.3.64 on a public https address.
