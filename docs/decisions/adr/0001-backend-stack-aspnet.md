# ADR-0001: Backend-Stack — ASP.NET Core (modularer Monolith)

- **Status:** Angenommen
- **Datum:** 2026-11-19
- **Entscheider:** charlene.zander@dataciders.com (Projektleitung Demonstrator)
- **Betrifft Phase:** 2
- **Bezug:** `CLAUDE.md` → „Tech-Stack / Phase 2"; Backend-Briefing 19.11.2026 (ADR-01, ADR-10, Abschnitt 7 „Technologie-Stack – nicht entschieden")

## Kontext

Das Backend-Briefing (19.11.2026) lässt den Stack bewusst offen und nennt beispielhaft
„Python/FastAPI **oder** .NET/Java". `CLAUDE.md` legt für Phase 2 dagegen bereits eine
Richtung fest: ASP.NET Core Web API, PostgreSQL, EF Core, modularer Monolith mit den
Projekten `Api`, `Application`, `Domain`, `Infrastructure` unter einer `.sln`,
OpenAPI-first. Dieser Widerspruch muss aufgelöst werden, bevor Backend-Code entsteht —
er bestimmt Projektstruktur, Typwelt (C#/TypeScript) und Toolchain.

Das Briefing ist stack-agnostisch formuliert und widerspricht der ASP.NET-Richtung
inhaltlich nicht; seine Architektur (Layered, modularer Monolith, kanonische Datenbasis
vor AAS-Mapping, Lineage/Versionierung) ist sprachunabhängig umsetzbar.

## Entscheidung

Das Phase-2-Backend wird in **ASP.NET Core (aktuelle LTS)** als **modularer Monolith**
umgesetzt, gemäß der in `CLAUDE.md` festgelegten Richtung.

- Projekte unter einer `.sln`: `Api`, `Application`, `Domain`, `Infrastructure`;
  Tests unter `backend/tests/`.
- **PostgreSQL** als relationaler Store, **EF Core** als ORM; rekursive Abfragen für das
  Produktmodell. Keine Graph-DB, keine Microservices, kein Message-Broker. REST statt
  GraphQL.
- **OpenAPI-first:** Quelle der Wahrheit ist die OpenAPI-/JSON-Schema-Beschreibung in
  `shared/schemas/`; der TypeScript-Client wird generiert, nicht handgepflegt.
- Jobs/Worker (Import, Reconciliation) als separat ausführbare Komponenten innerhalb des
  Monolithen, nicht als eigene Services.
- Diese ADR legt **nur die Stack-Grundsatzentscheidung** fest. Der konkrete Modulschnitt
  (Abbildung der Briefing-Pipeline auf `Api/Application/Domain/Infrastructure`), die
  AAS-Laufzeit, das OIDC-/Rollenmodell und die API-Oberflächen sind eigene, noch offene
  ADRs (siehe README → „Offene Entscheidungen").

## Betrachtete Alternativen

- **ASP.NET Core (gewählt):** deckt sich mit der in `CLAUDE.md` beschlossenen Richtung,
  statisch typisiertes Domänenmodell, EF-Core-Migrationen, starke Eignung für stark
  verknüpfte industrielle Produkt-/Lieferkettendaten mit Revisionen und strengem Modell.
  Compiler-Projektgrenzen erzwingen die Abhängigkeitsrichtung.
- **Python/FastAPI:** schneller initialer Durchstich, aber zweite Typwelt gegenüber dem
  TypeScript-Frontend (OpenAPI-first mildert das nur teilweise), schwächere Erzwingung
  von Modulgrenzen. Verworfen zugunsten der Konsistenz mit der bestehenden Festlegung.
- **Java/Spring:** fachlich vergleichbar tragfähig, aber kein bestehender Teamstandard im
  Projektkontext und kein Vorteil gegenüber ASP.NET; erhöht Heterogenität.

## Konsequenzen

- **Positiv:** Eine Typwelt-Brücke C#↔TypeScript über generierten Client; konsistente
  Entscheidung mit `CLAUDE.md`; klare erzwungene Schichtgrenzen; reifes EF-Core-/
  Migrations-Tooling für Revisions-/Audit-Anforderungen.
- **Negativ / Kosten:** Das Briefing hält den Stack offen; falls ein späterer Kunde einen
  anderen Standard vorgibt, ist das Mapping der Briefing-Pipeline erneut zu betrachten
  (die Architektur selbst bleibt portierbar, der Code nicht). Kein FastAPI-typischer
  Schnell-Prototyp.
- **Folgeentscheidungen:** Modulschnitt, AAS-Laufzeit (eigenes Repository vs.
  Serialisierung), OIDC-Provider (Keycloak vs. Entra), API-Oberflächen — je eigene ADR.

## Verifikation

Umsetzung erkennbar, sobald unter `backend/` eine `.sln` mit den vier Projekten existiert
und `dotnet build` / `dotnet test` laufen (Phase-2-Gates). Bis zur ausdrücklichen
Phase-2-Aktivierung bleibt diese ADR eine Richtungsfestlegung ohne Code.
