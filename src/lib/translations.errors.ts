/**
 * Hungarian texts of the messages the Dashboard itself writes when a request fails and the API sent no text of its own
 * (src/api/errors.ts, client.ts, rateLimited.ts) or the sign-in fails without one. A text the API sends is shown as it is.
 */
export const HU_ERRORS: Record<string, string> = {
  'Network error - check your connection.': 'Hálózati hiba – ellenőrizd a kapcsolatot.',
  'Empty response from API': 'Üres válasz érkezett az API-tól',
  'Request failed ({0})': 'A kérés sikertelen ({0})',
  'Request failed.': 'A kérés sikertelen.',
  'Your session has expired. Please sign in again.': 'A munkameneted lejárt. Jelentkezz be újra.',
  "You don't have permission to do that.": 'Ehhez nincs jogosultságod.',
  'Not found.': 'Nem található.',
  'That conflicts with the current state - refresh and try again.': 'Ez ütközik a jelenlegi állapottal – frissítsd az oldalt, és próbáld újra.',
  'Too many requests - please wait a moment and try again.': 'Túl sok kérés – várj egy kicsit, és próbáld újra.',
  'The operation was stopped.': 'A művelet le lett állítva.',
  'Login failed.': 'A bejelentkezés nem sikerült.',
};
