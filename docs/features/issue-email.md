# Issue e-mail: the subscription switch (2026-12-07)

Who receives the e-mail about an Issue, and when, is the API's matter: see `docs/features/issue-email.md` in the API repository (`c:\VS\PRECOG_API`). The Dashboard's part is one switch.

## Everybody switches it for themself

- The **Issues** page has a switch **E-mail me about new Issues** in its toolbar, after "Include grouped members" (moved there from the account menu on 2026-12-07, the user's wish: the setting belongs where the Issues are). Its tooltip is the User's own e-mail address. A click saves at once (`PUT /api/User/EmailNotification`) and a toast says what happens from now on; a refusal is a toast too and the switch stays as it was. Readers see it too: it is not an Admin control.
- It is the signed-in person's OWN setting: no Admin page sets it for others. The platform administrator (no profile, no e-mail address) does not see it.
- State: `CurrentUserDto.emailNotification` in `AuthContext` (`userDetails`), changed through `useAuth().setEmailNotification(enabled)`, which updates `userDetails` after the API accepted it.
- Code: `src/auth/AuthContext.tsx` (`setEmailNotification`), `src/pages/issues/IssueListPage.tsx` (the `Switch` of the toolbar), texts in `src/lib/translations.accounts.ts`.
- Tests: `AuthContext.test.tsx` ("setEmailNotification": the request, the state follows, a refusal changes nothing), `IssueListPage.test.tsx` (the switch shows the User's setting and a click sends the request).
- **Not verified**: the switch was not opened in a real browser.
