/**
 * Hungarian texts of what the extended translation test found on the screen without one (2026-12-06): texts written straight into JSX,
 * texts handed to a component that did not translate them, column headers, and fallback names.
 */
export const HU_SHOWN: Record<string, string> = {
  // Shared components
  This: 'Ez',
  'This section': 'Ez a rész',
  'No other canonical Issues found': 'Nincs más kanonikus probléma',
  'Type the device name to confirm': 'A megerősítéshez írd be az eszköz nevét',
  'Continue…': 'Tovább…',
  OK: 'Rendben',
  on: 'be',
  off: 'ki',

  // Device list and Device page
  'Last heartbeat': 'Utolsó életjel',
  'Delete this device permanently?': 'Véglegesen törlöd ezt az eszközt?',
  'To delete this device for good, type its name exactly as shown:': 'Az eszköz végleges törléséhez írd be a nevét pontosan úgy, ahogy itt látod:',
  'Delete all data of this device?': 'Törlöd az eszköz minden adatát?',
  'To delete all data of this device, type its name exactly as shown:': 'Az eszköz minden adatának törléséhez írd be a nevét pontosan úgy, ahogy itt látod:',
  'Delete all data': 'Minden adat törlése',
  'Download every Sensor of this Device as a sheet that Import Sensors can take back (to change many Sensors at once)':
    'Az eszköz minden szenzorának letöltése olyan lapként, amelyet a Szenzorok importálása vissza tud olvasni (sok szenzor egyszerre történő módosításához)',
  "Download the numeric SensorIds of this Device's existing Sensors as the text of the firmware's sensor_map.h":
    'Az eszköz meglévő szenzorai numerikus SensorId-inak letöltése a firmware sensor_map.h fájljának szövegeként',
  'The Sensor is in maintenance mode.': 'A szenzor karbantartási módban van.',
  'Raw calculation is switched off: deletes the raw calculated values and unreviewed raw Issues of this Sensor; the aggregation levels with calculation on are calculated again.':
    'A nyers számítás ki van kapcsolva: törli a szenzor nyers kiszámolt értékeit és felül nem vizsgált nyers problémáit; a bekapcsolt számítású aggregációs szintek újraszámolódnak.',
  'Delete the calculated values and unreviewed Issues of this Sensor and calculate them again from its first value.':
    'Törli a szenzor kiszámolt értékeit és felül nem vizsgált problémáit, majd az első értékétől újraszámolja őket.',
  'Catching up': 'Felzárkózás',
  Recalculating: 'Újraszámolás',

  // Sensor import, Policies page, setpoints, bulk aggregation
  Validation: 'Ellenőrzés',
  'Save and retrain': 'Mentés és újratanítás',
  'Above / Below': 'Felett / Alatt',
  'open-ended': 'nyitott végű',
  " ({0} of them are created again with the sheet's values)": ' (közülük {0} újra létrejön a lap értékeivel)',
  'The file could not be read.': 'A fájl nem olvasható.',
  'The import stopped because of an error.': 'Az importálás hiba miatt megállt.',

  // The formatting legend of the description import
  'How to format the description text': 'A leírás szövegének formázása',
  'You write': 'Ezt írod',
  'You get': 'Ezt kapod',
  'A section heading (the large one).': 'Szakaszcím (a nagy).',
  'A sub-heading, for example "Can point to".': 'Alcím, például "Mire utalhat".',
  'Bold.': 'Félkövér.',
  'Italic (also *italic*). Underscores inside a name such as my_sensor_x stay as they are.': 'Dőlt (így is: *dőlt*). A nevekben lévő aláhúzásjelek (például my_sensor_x) változatlanok maradnak.',
  'A name or value in a monospace font.': 'Név vagy érték rögzített szélességű betűkkel.',
  'A bulleted list (also * or +).': 'Felsorolás (* vagy + jellel is).',
  'A numbered list.': 'Számozott lista.',
  'A quote or remark.': 'Idézet vagy megjegyzés.',
  'A horizontal line.': 'Vízszintes vonal.',
  'A link; only https addresses become links.': 'Hivatkozás; csak a https-címekből lesz hivatkozás.',
  'A blank line starts a new paragraph; a plain line break inside a paragraph joins the lines.': 'Az üres sor új bekezdést kezd; a bekezdésen belüli sima sortörés összefűzi a sorokat.',
  'A backslash before a character shows it as written.': 'A karakter elé írt fordított perjel hatására a karakter úgy jelenik meg, ahogy leírtad.',
  'In a .csv file put the whole description in double quotes when it has line breaks or commas, and write a quote inside it twice (""). The text is shown as formatted text only - HTML tags are not interpreted. At most 8000 characters per description.':
    '.csv fájlban tedd az egész leírást idézőjelek közé, ha sortörés vagy vessző van benne, a benne lévő idézőjelet pedig írd kétszer (""). A szöveg csak formázott szövegként jelenik meg – a HTML-címkéket nem értelmezzük. Leírásonként legfeljebb 8000 karakter.',

  // Smart Analytics, Issues, Knowledge Sharing, Training
  'Start must be before end.': 'A kezdetnek a vég előtt kell lennie.',
  '; retraining requested for {0} Device(s)': '; újratanítás kérve {0} eszközre',
  '; retraining was requested for the reviewed ones': '; a felülvizsgáltakra újratanítás lett kérve',
  compatible: 'kompatibilis',
  incompatible: 'nem kompatibilis',
  Draft: 'Vázlat',
  Approved: 'Jóváhagyva',
  manual: 'kézi',

  // Texts that were built as a template (found by the template rule of the test)
  '{0} (user {1})': '{0} ({1}. felhasználó)',
  'user {0}': '{0}. felhasználó',
  'machine identity {0}': '{0}. gépi identitás',
  ' ({0} only deleted)': ' ({0} esetében csak törlés)',
  '; {0} left out': '; {0} kimaradt',
};
