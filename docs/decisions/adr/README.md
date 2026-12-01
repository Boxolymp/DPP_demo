# Architecture Decision Records (ADR)

Dauerhafte, freigegebene Architekturentscheidungen für den DPP-Demonstrator. Eine ADR
hält **eine** Entscheidung fest: Kontext, Entscheidung, verworfene Alternativen, Folgen.
Sie ist unveränderlich in der Sache — wird eine Entscheidung revidiert, entsteht eine
**neue** ADR, die die alte per Status *Ersetzt durch* ablöst (alte Datei bleibt stehen).

## Wann eine ADR?

Nur für **dauerhafte, abgestimmte** Entscheidungen mit Architekturwirkung (vgl.
`CLAUDE.md` → „Dauerhafte Entscheidungen nach Freigabe als ADR"). Kein ADR für
reversible Kleinentscheidungen, Format-/CSS-Fixes oder noch offene Optionen — offene
Punkte bleiben Fragen, bis sie entschieden sind.

## Ablauf

1. Datei `NNNN-kurz-titel.md` aus [`0000-template.md`](0000-template.md) kopieren,
   fortlaufende vierstellige Nummer.
2. Status **Vorschlag**, Alternativen und Folgen ausfüllen.
3. Nach Freigabe Status auf **Angenommen**, Datum setzen, unten im Index eintragen.
4. Wird sie später abgelöst: Status **Ersetzt durch …**, neue ADR verlinkt zurück.

## Status-Werte

`Vorschlag` · `Angenommen` · `Abgelehnt` · `Ersetzt durch ADR-XXXX` · `Veraltet`

## Index

| ADR | Titel | Status | Phase | Datum |
| --- | --- | --- | --- | --- |
| [0001](0001-backend-stack-aspnet.md) | Backend-Stack: ASP.NET Core | Angenommen | 2 | 2026-11-19 |

## Offene Entscheidungen (noch kein ADR — zuerst klären)

Aus dem Backend-Briefing (19.11.2026) und `CLAUDE.md` abgeleitete P0-Punkte, die vor der
Umsetzung eine eigene ADR brauchen:

- **Modulschnitt:** Pipeline-Schichten des Briefings (ingestion/quality/mapping/…) auf
  die beschlossene Struktur `Api/Application/Domain/Infrastructure` abbilden.
- **Masse-Semantik `BatteryMass`:** CAD-, gemessene oder BOM-aggregierte Masse;
  Definition der „vollständigen Batterie".
- **Batteriescope:** Typ / Modell / Instanz / Produktionsstadium für den MVP.
- **IDTA-/AAS-Versionen:** 02035-4 (v1.0.1) und AAS-Metamodell/API-Version (3.0 vs. 3.2).
- **AAS-Laufzeit:** eigenes AAS-Repository (z. B. BaSyx) vs. nur Serialisierung/Validierung.
- **Identitäts-/OIDC- und Rollenmodell:** Keycloak vs. Entra ID; Attribut-Autorität und
  Publish-Berechtigung.
- **API-Oberflächen:** Verwaltungs-API vs. normative AAS-REST-API vs. seitenbezogene
  Projektions-Endpunkte je Fachseite.
