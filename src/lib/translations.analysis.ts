/** Hungarian texts of the analysis card of an Issue (key = the English text). */
export const HU_ANALYSIS: Record<string, string> = {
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
