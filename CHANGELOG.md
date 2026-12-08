# Changelog

## 0.3.2

Customer Archives an die aktualisierte OpenAPI-Spezifikation angepasst:

- Archive Entry: neue Operation „Map IDs (Batch)“ (`POST /archive-entries/id-mapping/batch`) übersetzt bis zu 100 Legacy-IDs und 100 neue IDs (UUIDs) in einem Aufruf. Die Ausgabe enthält `mappings` (Paare aus `archiveApiId` und `legacyId`) und `notFound` (IDs ohne Zuordnung). Benötigt einen Auto-Employee-Token, sonst antwortet die API mit `403`. Bei mehr als 100 IDs, einer ungültigen UUID oder einer Legacy-ID mit Zeichen außerhalb von Latin-1 meldet die API `422`.

## 0.3.1

- Panda, Customer Link: neue Operation „Take Answers“ (`POST /customer-links/{hash}/take-answers`) übernimmt die Antworten, die der Kunde über den Link gegeben hat, wie der Button „Antworten übernehmen“ in Panda. Lässt sich das nicht übernehmen (Anfrage bereits versendet oder keine Antworten vorhanden), meldet die API `409` mit dem Grund, den der Node anzeigt.

## 0.3.0

Stocks an die aktualisierte OpenAPI-Spezifikation (Dezember 2026) angepasst:

- Neu: Broker „Create Main Broker“ (`POST /api/v1/brokers`, nur für Mitarbeiter des Mandanten-Vermittlers) und „Get Tags“ (`GET /api/v1/brokers/{brokerId}/tags`)
- Neu: Customer „Get Formality“ (`GET /api/v1/customers/{customerId}/formality`) und „Replace Basic Data“ (`PUT /api/v1/customers/{customerId}`, Stammdaten inklusive Anrede)
- Neu: Filter „Only Active“ bei Broker Employee „Get Many for Broker“ und „Append Common Agencies“ bei Company „Get Valid Agencies“
- **Geändert:** Customer „Update“ nutzt jetzt `PATCH /api/v1/customers/{customerId}` und ändert nur die gewählten Felder. Die Anrede lässt sich dort nicht mehr ändern; dafür gibt es „Replace Basic Data“. Workflows, die bei „Update“ eine Anrede setzen, brechen mit einem Hinweis ab.
- Auf v1-Endpunkte umgestellt, da die alten deprecated sind:
  - Broker „Get Names“ → `GET /api/v1/brokers/names` (Ausgabe unverändert; laut API nur noch für Mitarbeiter des Mandanten-Vermittlers, andere IDs werden übersprungen)
  - Customer „Get Tags“ → `GET /api/v1/customers/{customerId}/tags` (Ausgabe unverändert, ein Item je Tag)
  - Broker Employee „Set Customer Supporter Role“ → `PUT /api/v1/employees/{employeeId}/supporter`. Die API antwortet jetzt ohne Inhalt, der Node gibt `{ "success": true }` statt der Mitarbeiterdaten zurück.

## 0.2.1

- Stocks, Customer „Create“: „Last Name“ und „Company Name“ werden nicht mehr leer gesendet. Bisher ging bei Privatkunden immer `"companyName": ""` mit, was die API mit `422` ablehnte. „Company Name“ wird nur bei Anrede 7 (Firmenkunde) angezeigt und ist dort Pflicht, „Last Name“ nur bei allen anderen Anreden.
- Fehlermeldungen der APIs bleiben erhalten: Meldung und Feld aus dem Response-Body (z. B. `stateId: This state isn't allowed for new contract.`) stehen jetzt in der Fehlermeldung des Nodes, der vollständige Body in der Beschreibung.

## 0.2.0

Stocks an die aktualisierte OpenAPI-Spezifikation angepasst:

- Neu: Broker „Get Departments“ (`GET /api/v1/brokers/{brokerId}/departments`) und „Set Sub-Broker Creation“ (`PUT /api/v1/brokers/{brokerId}/sub-broker-creation`)
- Neu: Broker Employee „Update“ kann die öffentlichen Kontaktdaten freigeben (`publicContactDetails`: Adresse, E-Mail, Mobil, Telefon; nur durch den Mitarbeiter selbst)
- Contract „Get Sum of Premiums“ heißt jetzt „Get Premiums Total“ und nutzt `GET /api/v1/customers/{customerId}/contracts/premiums-total` (Jahresbeitrag netto, brutto und Versicherungssteuer); der alte Endpunkt ist deprecated
- Contract „Update Bank Account“ nutzt `PUT /api/v1/contracts/{contractId}/bank-accounts`: neues Pflichtfeld Zahlungsweise (Standard: Lastschrift); die Bankverbindung wird nur bei Lastschrift gesendet, sonst `null`. **In bestehenden Workflows müssen die optionalen Kontoinhaber-Felder (Name, Adresse, Geburtsdatum, Nation) neu gesetzt werden**, IBAN bleibt erhalten.
- Customer Communication „Get Many“ nutzt `GET /api/v1/customers/{customerId}/communications`
- Customer Address „Create Additional Address“ nutzt `POST /api/v1/customers/{customerId}/additional-addresses` und gibt nur noch die ID der neuen Adresse zurück

## 0.1.1

- Archive: Vertrags-IDs von Archiveinträgen werden als Zahlen gesendet

## 0.1.0

- Erste Version des Nodes „Ameise“ mit den APIs Stocks (`/api/v1`), Archive und Panda
- Credentials: Ameise Service Account OAuth2 (JWT Bearer) und Access Token
- Token-Erneuerung bei `401` sowie bei `403` mit abgelaufenem Token
- Stocks: alle nicht-deprecated Endpunkte außerhalb von `/api/v1` ohne v1-Entsprechung (u. a. Verträge lesen, Kunden-Tags, Agenturen); Stocks-Base-URL jetzt `…/api`
- Anrede als Auswahlliste aus der API; Stocks steht in der API-Auswahl oben
