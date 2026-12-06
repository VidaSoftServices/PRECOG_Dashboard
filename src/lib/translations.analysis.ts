/** Hungarian texts of the analysis card of an Issue (key = the English text). */
export const HU_ANALYSIS: Record<string, string> = {
  // The calculation's own sentences of an Issue (IssueDto.sysMessage, see issueMessage.ts): translated piece by piece.
  'Critical alert:': 'Kritikus riasztás:',
  'Warning alert:': 'Figyelmeztetés:',
  'Target reached. Check equipment and adjust target if no faults.':
    'Az érték túllépte a célértéket. Ellenőrizze a berendezést, és ha nincs hiba, vizsgálja felül a célértéket.',
  'Telemetry significantly deviates from the normal. Check equipment, sensors, and monitor short-term.':
    'A mért érték jelentősen eltér a szokásostól. Ellenőrizze a berendezést és a szenzorokat, és rövid távon kísérje figyelemmel.',
  'Telemetries deteriorating. Monitor trend and investigate possible corrections.':
    'A mért értékek folyamatosan romlanak. Kövesse a trendet, és derítse fel a lehetséges beavatkozásokat.',
  'High risk of not meeting target due to engine instability. Assess risks and prepare actions.':
    'Nagy a kockázata, hogy a célérték nem teljesül, mert a működés instabil. Mérje fel a kockázatot, és készítsen elő intézkedéseket.',
  'What the analysis found': 'Amit az elemzés talált',
  'Base feedback (automatic, written by the system)': 'Alap visszajelzés (automatikus, a rendszer írta)',
  'Nobody has given feedback on this Issue yet, so the system wrote this from stored data: whether a similar stored fault was found, what the description of the indicator lists and what the statistics returned. Feedback written by an Admin replaces it.':
    'Ehhez az Issue-hoz még senki nem adott visszajelzést, ezért a rendszer ezt írta a tárolt adatokból: talált-e hasonló tárolt hibát, mit sorol fel a mutató leírása, és mit jelzett a statisztika. Az Admin által írt visszajelzés ennek a helyére lép.',
  'What a change of this indicator can point to': 'Mire utalhat ennek a mutatónak a változása',
  "From the indicator's description: possibilities to check, not findings.": 'A mutató leírásából: ellenőrizendő lehetőségek, nem megállapítások.',
  'Nobody has written a text for this Issue yet and it matched no known fault. This is what the calculation itself reported.':
    'Ehhez az Issue-hoz még senki nem írt szöveget, és ismert hibával sem egyezett. Ezt jelezte maga a számítás.',
  'Automatic summary (written by Ollama, sent with the notification e-mail)': 'Automatikus összefoglaló (az Ollama írta, az értesítő e-mailben is ez ment ki)',
  'Analysis behind this Issue': 'Az Issue mögötti elemzés',
  'The last bucket of the Issue ({0}), judged against the recent buckets of the same level, exactly as the analysis did.':
    'Az Issue utolsó vödre ({0}), ugyanannak a szintnek a közelmúltbeli vödreihez mérve, pontosan úgy, ahogy az elemzés tette.',
  'Last bucket': 'Utolsó vödör',
  '{0} buckets in this Issue': '{0} vödör ebben az Issue-ban',
  'Recent average ± deviation': 'Közelmúlt átlaga ± szórás',
  '{0} buckets': '{0} vödör',
  'Distance from the average': 'Eltérés az átlagtól',
  'Control limits (2σ / 3σ)': 'Szabályozási határok (2σ / 3σ)',
  'Target / Tolerance': 'Célérték / Tolerancia',
  '{0} % on the good side of the Target': '{0} %-kal a célérték jó oldalán',
  '{0} % beyond the Target': '{0} %-kal a célérték túloldalán',
  'Rules that found a problem': 'A problémát jelző szabályok',
  'The value is beyond the Target (critical alert)': 'Az érték túllépte a célértéket (kritikus riasztás)',
  'The value is outside the statistical control limits of its recent values (warning)': 'Az érték kívül esik a közelmúltbeli értékeinek statisztikai szabályozási határain (figyelmeztetés)',
  'The values are getting steadily worse and are heading for the Target (trend)': 'Az értékek folyamatosan romlanak, és a célérték felé tartanak (trend)',
  'The values are unstable and the Target is at risk (stability)': 'Az értékek ingadoznak, és a célérték teljesülése veszélyben van (stabilitás)',
  'Only the statistics raised this alert: the value is far from its recent average, but not near the Target. If a deviation like this is normal for this indicator, raise its Tolerance.':
    'Ezt a riasztást csak a statisztika adta: az érték messze van a közelmúltbeli átlagától, de nincs a célérték közelében. Ha ekkora eltérés ennél a mutatónál normális, emeld meg a Toleranciáját.',
};
