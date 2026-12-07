# Issue e-mail: the subscription switch (2026-12-07)

Who receives the e-mail about an Issue, and when, is the API's matter: see `docs/features/issue-email.md` in the API repository (`c:\VS\PRECOG_API`). The Dashboard's part is one switch.

## Everybody switches it for themself

- The account menu (the avatar, top right of every page) has a tick item **E-mail me about new Issues**, above Sign out, with the User's own e-mail address beside it. A click saves at once (`PUT /api/User/EmailNotification`) and a toast says what happens from now on; a refusal is a toast too and the tick stays as it was.
- It is the signed-in person's OWN setting: no Admin page sets it for others. The platform administrator (no profile, no e-mail address) does not see the item.
- State: `CurrentUserDto.emailNotification` in `AuthContext` (`userDetails`), changed through `useAuth().setEmailNotification(enabled)`, which updates `userDetails` after the API accepted it.
- Code: `src/auth/AuthContext.tsx` (`setEmailNotification`), `src/app/AppShell.tsx` (the `MenuItemCheckbox` of the account menu), texts in `src/lib/translations.accounts.ts`.
- Test: `AuthContext.test.tsx` ("setEmailNotification": the request, the state follows, a refusal changes nothing).
- **Not verified**: the menu item itself was not opened in a real browser (the context is tested, the menu markup is not).
