/**
 * Hungarian texts of the sheet imports: what the parsers of src/lib say about a pasted sheet or CSV (sensorImport.ts,
 * aggregationSheet.ts, setpointSheet.ts, descriptionSheet.ts) and what the import itself reports (hooks/sensors.ts,
 * hooks/setpointSync.ts). The names of columns and their values (sensorName, rawScale, lowerisbetter, true/false ...) are what the
 * person types into the sheet, so they stay as they are in both languages.
 */
export const HU_SHEETS: Record<string, string> = {
  // Sensor import (sensorImport.ts)
  'unitCode is required. Expected one of: {0}.': 'A unitCode megadása kötelező. Elfogadott értékek: {0}.',
  'Unknown unitCode. Expected one of: {0}.': 'Ismeretlen unitCode. Elfogadott értékek: {0}.',
  "'{0}' is the known metric '{1}', whose unitCode is '{2}'.": "A(z) '{0}' a(z) '{1}' ismert mutató, amelynek a unitCode-ja '{2}'.",
  '{0} "{1}" must be a number.': 'A(z) {0} értéke ("{1}") csak szám lehet.',
  '{0} "{1}" must not be negative.': 'A(z) {0} értéke ("{1}") nem lehet negatív.',
  '{0} applies to lowerisbetter/higherisbetter Sensors; a bidirectional Sensor uses targetAbove/targetBelow and toleranceAbove/toleranceBelow.':
    'A(z) {0} a lowerisbetter/higherisbetter szenzorokra vonatkozik; a bidirectional szenzor a targetAbove/targetBelow és a toleranceAbove/toleranceBelow oszlopot használja.',
  '{0} applies to bidirectional Sensors only; this Sensor is {1} and uses target and tolerance.':
    'A(z) {0} csak a bidirectional szenzorokra vonatkozik; ez a szenzor {1}, és a target és a tolerance oszlopot használja.',
  'A bidirectional Sensor needs targetAbove and/or targetBelow when a setpoint is given.': 'Ha célérték-beállítást adsz meg, a bidirectional szenzornak targetAbove és/vagy targetBelow kell.',
  'toleranceAbove needs targetAbove.': 'A toleranceAbove mellé targetAbove is kell.',
  'toleranceBelow needs targetBelow.': 'A toleranceBelow mellé targetBelow is kell.',
  'A {0} Sensor needs a target when a setpoint is given.': 'Ha célérték-beállítást adsz meg, a(z) {0} szenzornak target kell.',
  'The unit and aggregation catalog has not been loaded from the API, so the sheet cannot be validated yet.':
    'A mértékegység- és aggregációs katalógus még nem töltődött be az API-ból, ezért a lap még nem ellenőrizhető.',
  'The first row must be a header that contains a "sensorName" column (the Sensor externalSensorId).':
    'Az első sornak fejlécnek kell lennie, benne egy "sensorName" oszloppal (a szenzor externalSensorId-ja).',
  'There are no Sensor rows below the header.': 'A fejléc alatt nincs szenzorsor.',
  'At most {0} Sensors can be imported at once (found {1}). Split the sheet.': 'Egyszerre legfeljebb {0} szenzor importálható (a lapon {1} van). Bontsd több lapra.',
  'sensorName is empty.': 'A sensorName üres.',
  'sensorName "{0}" is repeated (first on line {1}).': 'A(z) "{0}" sensorName ismétlődik (először a(z) {1}. sorban szerepel).',
  'direction "{0}" must be lowerisbetter, higherisbetter or bidirectional.': 'A direction ("{0}") csak lowerisbetter, higherisbetter vagy bidirectional lehet.',
  'rawScale is missing (set a default or fill the column).': 'A rawScale hiányzik (állíts be alapértelmezést, vagy töltsd ki az oszlopot).',
  'rawScale "{0}" must be one of {1}.': 'A rawScale ("{0}") csak ezek egyike lehet: {1}.',
  'rawLookback is missing (set a default or fill the column).': 'A rawLookback hiányzik (állíts be alapértelmezést, vagy töltsd ki az oszlopot).',
  'rawLookback "{0}" must be a whole number greater than zero.': 'A rawLookback ("{0}") csak nullánál nagyobb egész szám lehet.',
  'rawMinIssueScore "{0}" must be a whole number from 0 to 32767.': 'A rawMinIssueScore ("{0}") csak 0 és 32767 közötti egész szám lehet.',
  'Calculate "{0}" must be true or false (also 1/0, yes/no, on/off, igen/nem).': 'A Calculate ("{0}") csak true vagy false lehet (vagy 1/0, yes/no, on/off, igen/nem).',
  'Visible "{0}" must be true or false (also 1/0, yes/no, on/off, igen/nem).': 'A Visible ("{0}") csak true vagy false lehet (vagy 1/0, yes/no, on/off, igen/nem).',
  '{0} is longer than {1} characters.': 'A(z) {0} hosszabb {1} karakternél.',
  'The Sensor has no targetAbove/targetBelow yet - give at least one of them.': 'A szenzornak még nincs targetAbove/targetBelow értéke – adj meg legalább egyet.',
  'toleranceAbove needs targetAbove, which the Sensor does not have yet.': 'A toleranceAbove mellé targetAbove is kell, de a szenzornak még nincs.',
  'toleranceBelow needs targetBelow, which the Sensor does not have yet.': 'A toleranceBelow mellé targetBelow is kell, de a szenzornak még nincs.',
  'The Sensor has no target yet - a {0} Sensor needs a target before a tolerance can be set.':
    'A szenzornak még nincs target értéke – a(z) {0} szenzornak előbb target kell, csak utána állítható be tolerance.',

  // What the Sensor import reports about a row (hooks/sensors.ts): "<step>: <what the API answered>"
  Policy: 'Szabály',
  Setpoint: 'Célérték-beállítás',
  'Policy: the Sensor has no raw/base aggregation policy to update.': 'Szabály: a szenzornak nincs frissíthető nyers/alap aggregációs szabálya.',

  // Aggregation sheet and the deletion sheet (aggregationSheet.ts)
  'The sheet is empty.': 'A lap üres.',
  'Required column(s) missing: {0}.': 'Hiányzó kötelező oszlop(ok): {0}.',
  'The sheet has a header but no rows.': 'A lapnak van fejléce, de nincsenek sorai.',
  'The sheet has {0} rows; the limit is {1} per import.': 'A lapon {0} sor van; egy importálás legfeljebb {1} sort fogad.',
  'The sheet has {0} rows; the limit is {1} per run.': 'A lapon {0} sor van; egy futás legfeljebb {1} sort fogad.',
  'The Sensor name is missing.': 'Hiányzik a szenzor neve.',
  'No Sensor "{0}" on this Device.': 'Ezen az eszközön nincs "{0}" nevű szenzor.',
  '"{0}" is not a time scale; use one of {1}.': 'A(z) "{0}" nem időskála; ezek egyikét használd: {1}.',
  '"{0}" is not an aggregation function; use one of {1}.': 'A(z) "{0}" nem aggregációs függvény; ezek egyikét használd: {1}.',
  '"{0}" is not a scale; use one of {1}.': 'A(z) "{0}" nem skála; ezek egyikét használd: {1}.',
  '"{0}" is not a whole number greater than zero.': 'A(z) "{0}" nem nullánál nagyobb egész szám.',
  '"{0}" is not a whole number of zero or more.': 'A(z) "{0}" nem nulla vagy annál nagyobb egész szám.',
  '"{0}" is not a whole number from 0 to 100 (percent).': 'A(z) "{0}" nem 0 és 100 közötti egész szám (százalék).',
  '"{0}" must be true or false (also 1/0, yes/no, on/off, igen/nem).': 'A(z) "{0}" helyett true vagy false kell (vagy 1/0, yes/no, on/off, igen/nem).',
  '{0} already has {1} / {2} on line {3}: one level can be given to a Sensor once.':
    'A(z) {0} szenzornak már van {1} / {2} szintje a(z) {3}. sorban: egy szint egy szenzornak csak egyszer adható meg.',
  '"{0}" is not an aggregation time scale (the raw level cannot be deleted).': 'A(z) "{0}" nem aggregációs időskála (a nyers szint nem törölhető).',
  '"{0}" is not an aggregation function (the raw level cannot be deleted).': 'A(z) "{0}" nem aggregációs függvény (a nyers szint nem törölhető).',
  'The same level is listed on line {0} too.': 'Ugyanez a szint a(z) {0}. sorban is szerepel.',
  // One line about a group of the aggregation sheet (describeGroup): "<time scale> · <function> · lookback 60 Periods · ..."
  'lookback {0} {1}': 'visszatekintés: {0} {1}',
  'min issue score {0}': 'min. probléma-pontszám: {0}',
  'min evaluation {0} %': 'min. kiértékelés: {0} %',
  'calculation off': 'számítás kikapcsolva',

  // Setpoint sheet (setpointSheet.ts) and its import (hooks/setpointSync.ts)
  'The sheet needs the "validFrom" column and at least one target/tolerance column - without them every listed Sensor would lose all its setpoints.':
    'A lapon kell lennie "validFrom" oszlopnak és legalább egy target/tolerance oszlopnak – ezek nélkül minden felsorolt szenzor elveszítené az összes célérték-beállítását.',
  'The sheet has {0} rows; at most {1} are imported at once.': 'A lapon {0} sor van; egyszerre legfeljebb {1} importálható.',
  '"{0}" is not a Sensor of this Device.': 'A(z) "{0}" nem ennek az eszköznek a szenzora.',
  'A setpoint row needs a target (clear the whole row to remove this setpoint).': 'A célérték-beállítás sorába target kell (a beállítás eltávolításához töröld az egész sort).',
  'validFrom "{0}" must be a UTC date and time, e.g. 2026-10-21T08:00:00Z or 2026-10-21 08:00.':
    'A validFrom ("{0}") csak UTC dátum és idő lehet, pl. 2026-10-21T08:00:00Z vagy 2026-10-21 08:00.',
  'validTo "{0}" must be a UTC date and time, e.g. 2026-10-21T08:00:00Z, or empty for an open-ended setpoint.':
    'A validTo ("{0}") csak UTC dátum és idő lehet, pl. 2026-10-21T08:00:00Z, nyitott végű célérték-beállításnál pedig üres.',
  'validFrom is empty; it may only be left empty when {0} has just this one row.': 'A validFrom üres; csak akkor maradhat üresen, ha a(z) {0} szenzornak ez az egyetlen sora.',
  'validTo must be later than validFrom.': 'A validTo csak a validFrom utáni időpont lehet.',
  '{0} has two rows with the same validFrom (line {1}).': 'A(z) {0} szenzornak két sora van ugyanazzal a validFrom értékkel ({1}. sor).',
  'Overlaps the interval of line {0} (it is open-ended - give it a validTo).': 'Átfedi a(z) {0}. sor intervallumát (az nyitott végű – adj neki validTo értéket).',
  'Overlaps the interval of line {0} (it ends {1}).': 'Átfedi a(z) {0}. sor intervallumát (annak a vége: {1}).',
  'Deleting the interval from {0}: {1}': 'A(z) {0} kezdetű intervallum törlése: {1}',
  'Creating the interval from {0}: {1}': 'A(z) {0} kezdetű intervallum létrehozása: {1}',
  'The new intervals of this Sensor were not created because a deletion failed - import the same sheet again.':
    'A szenzor új intervallumai nem jöttek létre, mert egy törlés nem sikerült – importáld újra ugyanazt a lapot.',

  // Description sheet (descriptionSheet.ts)
  'The first row must be a header with a "sensorName" column (the Sensor\'s external id).': 'Az első sornak fejlécnek kell lennie, benne egy "sensorName" oszloppal (a szenzor külső azonosítója).',
  'The header needs a "description" column (the text shown at the indicator).': 'A fejlécbe kell egy "description" oszlop (a mutatónál megjelenő szöveg).',
  'Too many rows - at most {0} per sheet.': 'Túl sok sor – laponként legfeljebb {0} lehet.',
  'language "{0}" is not understood - use EN or HU.': 'A language ("{0}") nem értelmezhető – EN vagy HU legyen.',
  'sensorName "{0}" ({1}) is already on line {2}.': 'A(z) "{0}" sensorName ({1}) már szerepel a(z) {2}. sorban.',
  '"{0}" has no description.': 'A(z) "{0}" szenzornak nincs leírása.',
  'description of "{0}" is longer than {1} characters.': 'A(z) "{0}" leírása hosszabb {1} karakternél.',

  // Refusals found while testing the error branches of the Sensor import (2026-12-06)
  'A quoted cell that starts on line {0} is never closed, so the rows after it cannot be told apart. Close the quote (or remove it) and try again.':
    'A(z) {0}. sorban kezdődő idézőjeles cella nincs lezárva, ezért az utána következő sorok nem választhatók szét. Zárd le (vagy töröld) az idézőjelet, és próbáld újra.',
  'Column(s) the sheet has more than once - only the first one is read:': 'Oszlop(ok), amelyek többször szerepelnek a lapon – csak az első kerül beolvasásra:',
  'not written, because the direction of the Sensor was not changed.': 'nem lett rögzítve, mert a szenzor iránya nem változott meg.',
  ' The import stopped because the API refused the sign-in or the permission.': ' Az importálás megállt, mert az API elutasította a bejelentkezést vagy a jogosultságot.',
  ' {0} row(s) were not processed.': ' {0} sor nem lett feldolgozva.',
  'These changes were written:': 'Ezek a módosítások rögzültek:',
  ' {0} setpoint change(s) could not be saved - those Sensors keep the setpoint they had.': ' {0} célérték-módosítást nem sikerült menteni – ezeknél a szenzoroknál az eddigi célérték-beállítás marad érvényben.',
  '{0} Sensor(s) created, {1} updated': '{0} szenzor létrehozva, {1} frissítve',
};
