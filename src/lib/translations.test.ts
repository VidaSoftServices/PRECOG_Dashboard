import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { translate } from './language';
import { HU } from './translations';

/**
 * Guards the rule "every user-visible text exists in English and Hungarian" (CLAUDE.md, docs/features/languages.md).
 * The application's source is read as a syntax tree (not with a regular expression), so the test sees every way a text reaches the screen
 * that can be recognised mechanically:
 *   1. the key of t(...) / tr(...) / translate(...), whatever quotes it is written with and also inside `a ? 'x' : 'y'`, `a ?? 'x'`, `a || 'x'`;
 *   2. a key built from a template with a value inside (t(`... ${x}`)), which can never match a Hungarian text;
 *   3. the texts of a toast (the toast layer translates them itself, so they are keys);
 *   4. text written straight into JSX, and a string literal as a JSX child ({'text'}, {a ? 'x' : 'y'}, {name || 'Sensor'});
 *   5. a string literal given to a text attribute (aria-label, title, placeholder, label, ...Label, ...Title, ...Prompt ...) without t(),
 *      and the default text of such a prop - unless the component translates the prop itself (it calls t(prop)): then the literal is a key;
 *   6. the texts of label tables ({ label: '...' }, { hint: '...' }), which are translated where they are shown, and a column header
 *      returned as a plain string (renderHeaderCell: () => '...');
 *   7. a key that is not a literal (t(entry.label), t(PHASE_TEXT[phase]), t(problem)): followed to the table it comes from in the same file,
 *      otherwise it has to be on the reviewed list below, with where its texts come from;
 *   8. a table text shown as a JSX child without t() ({option.label});
 *   9. any other sentence-like string or template in the code (a validation message of src/lib, an error text of src/api) that is neither
 *      the key of a translating call nor a key of the Hungarian texts.
 * What it cannot see is listed in docs/features/languages.md ("What the translation test cannot catch").
 */
const root = resolve(__dirname, '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === 'test' ? [] : sourceFiles(full);
    return /\.(tsx?)$/.test(name) && !/\.test\.|schema\.generated|translations/.test(name) ? [full] : [];
  });
}

/** Shown as they are in every language: the product name, language names in their own language, codes, units and sample input. */
const AS_IS = new Set([
  'PRECOG',
  'EN',
  'HU',
  'IP',
  'English',
  'Magyar',
  'SHA-256',
  // The header and the formatting samples of the description sheet (what the person types into the file).
  'SensorName',
  'Language',
  'Description',
  '## heading',
  '**bold**',
  '- list',
  'metric_name_1',
  'https://',
]);

/** Sample sheet rows shown as the placeholder of a paste box: column names and example values, the same in every language. */
const isSampleSheet = (text: string) => text.includes('\t');

/**
 * Keys that are not literals and cannot be followed to a table in the same file. Each was read: the texts it can carry have a Hungarian
 * text (or are data that is shown as it is). A new entry needs the same check - then add it here, `file: expression`.
 */
const REVIEWED_KEYS = new Set<string>([
  // The step of an import that failed: 'Sensor', 'Policy' or 'Setpoint' (the callers of fail() in updateExisting).
  'api/hooks/sensors.ts: what',
  // The name of a reference line: Target, Tolerance, Target Above ... (translated), UCL3 / UCL2 / LCL2 / LCL3 (the same in both languages).
  'components/charts/TelemetryChart.tsx: suffix',
  // Target, Target Above or Target Below (the list of the loop it stands in).
  'components/charts/seriesNames.ts: name',
  // The translating functions themselves and the toast layer, which translates what a page hands it (rule 3 checks those texts).
  'components/ToastProvider.tsx: title',
  'components/ToastProvider.tsx: message',
  'lib/language.ts: text',
  // A time scale or aggregation function: the label of aggregationOptions.ts (rule 6), or the code of the sheet when it is unknown.
  'lib/aggregationSheet.ts: scale',
  'lib/aggregationSheet.ts: fn',
  'pages/devices/BulkAggregationDialog.tsx: labelOf(…)',
  // A Company role, filtered to ROLE_NAMES: Admin (the same in both languages) or Reader.
  'pages/admin/MobileDevicesPanel.tsx: r',
  // KnowledgeShareStatus of the API: Draft, Approved, Revoked.
  'pages/knowledgeSharing/KnowledgeSharingPage.tsx: share.status',
  // A check of the form (serverForm.ts, passwordRules.ts: literals that rule 9 holds to a Hungarian text) or a refusal of the API. The
  // API's refusals are English texts; the ones these pages can meet are in translations.accounts.ts / translations.servers.ts, any
  // other is shown as the API wrote it.
  'components/people/InvitePanel.tsx: error',
  'components/people/MemberActions.tsx: error',
  'lib/serverForm.ts: message',
  'pages/account/AcceptInvitationPage.tsx: shownProblem',
  'pages/account/ForgotPasswordPage.tsx: request.error.message',
  'pages/account/ResetPasswordPage.tsx: shownProblem',
  'pages/admin/CompanyBranding.tsx: error',
  'pages/admin/ServersTab.tsx: SERVER_ROLE_LABEL[role]',
  'pages/platform/DeleteCompanyDialog.tsx: remove.error.message',
  'pages/platform/PlatformCompaniesPage.tsx: create.error.message',
  'pages/platform/PlatformCompaniesPage.tsx: (grant.error ?? revoke.error)!.message',
  'pages/platform/PlatformCompanyProfile.tsx: error',
  'pages/platform/PlatformServersPage.tsx: SERVER_ROLE_LABEL[role]',
  'pages/platform/TakeoverSection.tsx: SERVER_ROLE_LABEL[roleOf(peer.role)]',
  'pages/platform/PlatformServersPage.tsx: own.text',
  'pages/platform/PlatformServersPage.tsx: problems.deviceIdFrom',
  'pages/platform/PlatformServersPage.tsx: problems.deviceIdTo',
  'pages/platform/PlatformServersPage.tsx: shown(…)',
  'pages/platform/PlatformUsersPage.tsx: message',
  'pages/platform/SetPasswordDialog.tsx: problem',
  'pages/platform/SetPasswordDialog.tsx: save.error.message',
]);

/** Table-like properties shown as a JSX child without t() that are DATA (a name from the API or the person), not an English text of the code. */
const REVIEWED_DATA = new Set<string>([
  // A Company member's name with the roles (translated where the label is built) and the note an Admin wrote to a MAC address.
  'pages/admin/MobileDevicesPanel.tsx: u.label',
  'pages/admin/MobileDevicesPanel.tsx: entry.label',
  // A Sensor's name, with the level name already translated where the option is built.
  'pages/analytics/SmartAnalyticsPage.tsx: row.label',
  // An IANA time zone name ("Europe/Budapest"); "(default)" is translated in aggregationOptions.ts.
  'pages/devices/DeviceDetailPage.tsx: z.label',
  // Notes a person wrote: of a firmware release and of a maintenance.
  'pages/devices/FirmwareCard.tsx: r.note',
  'pages/devices/MaintenanceHistoryCard.tsx: m.note',
]);

/** Sentence-like strings that are deliberately not translated: written for a developer, never shown, or column names and file content. `file: text`. */
const NOT_FOR_THE_USER = new Set<string>([
  // For the developer: a missing build setting and a hook used outside its provider.
  'api/client.ts: VITE_API_BASE_URL is not set. Copy .env.example to .env and point it at the API you want to run against.',
  'auth/AuthContext.tsx: useAuth must be used within an AuthProvider',
  'components/ToastProvider.tsx: useAppToast must be used within an AppToastProvider',
  'theme/ThemeContext.tsx: useAppTheme must be used within an AppThemeProvider',
  // The text of an AbortError: a cancelled request is never shown (client.ts, "Cancelled requests are not Connection lost").
  'api/client.ts: The request was aborted.',
  'api/hooks/devices.ts: The request was aborted.',
  // A change line of the import result: the sheet's column name with the old and the new value, like "rawScale 3 -> 4".
  'api/hooks/sensors.ts: Calculate ${sensor.processingEnabled ?? true} -> ${row.processingEnabled}',
  'api/hooks/sensors.ts: Visible ${sensor.visible ?? true} -> ${row.visible}',
  // Content of a sheet the person downloads: column names of the Sensor template, a sample level name of the aggregation sample.
  'lib/sensorImport.ts: Target (optional)',
  'lib/sensorImport.ts: Tolerance (optional)',
  'lib/aggregationSheet.ts: hourly maximum (to look at only)',
]);

/**
 * Files whose strings are the content of a file the person downloads, not the user interface: the xlsx container, the firmware header
 * and the Data sets workbook (the reference sheets of the Sensor import template, written in English like the template's column names).
 */
const FILE_CONTENT = /[\\/](xlsxWriter|sensorMap|sensorDataSets)\.ts$/;

const TRANSLATORS = new Set(['t', 'tr', 'translate']);
const TOAST_METHODS = new Set(['success', 'error', 'info']);
/** Attributes that carry a text the person reads (or a screen reader speaks). */
const TEXT_ATTRIBUTE = /^(aria-label|aria-description|aria-roledescription|aria-placeholder|aria-valuetext|alt|content|subject)$|(label|title|text|prompt|hint|message|placeholder|description|heading|caption|tooltip)$/i;
/** Properties of a table (an object in an array or map) that carry a text shown on the screen. */
const TABLE_PROPERTY = /^(label|title|hint|empty|note|tooltip|subtitle|heading|caption|message)$/;
/** The subset of them whose direct display without t() is checked (rule 8): "message" is left out, an error's message comes from the API. */
const SHOWN_TABLE_PROPERTY = /^(label|title|hint|empty|note|tooltip|subtitle|heading|caption)$/;
const hasLetters = (text: string) => /\p{L}{2}/u.test(text);
const isKnown = (text: string) => text in HU || AS_IS.has(text);

/** A sentence or phrase for a person, as opposed to a code, a CSS value, a date format or a file path. A `${...}` value counts as "0". */
function isSentence(text: string): boolean {
  const trimmed = text.trim();
  if (/^[<{[#/.&]|^https?:|^\/\//.test(trimmed)) return false;
  return /^["'(]?[A-Z][a-z]+[,:]? ["'(]?[A-Za-z0-9]/.test(trimmed) || /[A-Za-z]{2,}[,:]? [a-z]{2,}[,:]? [a-z]{2,}/.test(trimmed);
}

interface Scan {
  missingKeys: string[];
  templateKeys: string[];
  toastTexts: string[];
  jsxTexts: string[];
  attributeTexts: string[];
  tableTexts: string[];
  unfollowedKeys: string[];
  shownTableTexts: string[];
  sentences: string[];
  /** `Component.prop` for every prop its component translates itself (`t(prop)`): the call site passes the English key as it is. */
  translatedProps: Set<string>;
  reviewedSeen: Set<string>;
}

type Leaves = { literals: ts.StringLiteralLike[]; others: ts.Expression[] };

function unwrap(node: ts.Expression): ts.Expression {
  let n = node;
  while (ts.isParenthesizedExpression(n) || ts.isNonNullExpression(n) || ts.isAsExpression(n) || ts.isSatisfiesExpression(n)) n = n.expression;
  return n;
}

/** The values an expression can end up as: both sides of `?:`, `??` and `||`, the right side of `&&`. */
function leavesOf(expression: ts.Expression, acc: Leaves = { literals: [], others: [] }): Leaves {
  const n = unwrap(expression);
  if (ts.isConditionalExpression(n)) {
    leavesOf(n.whenTrue, acc);
    leavesOf(n.whenFalse, acc);
  } else if (ts.isBinaryExpression(n) && (n.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken || n.operatorToken.kind === ts.SyntaxKind.BarBarToken)) {
    leavesOf(n.left, acc);
    leavesOf(n.right, acc);
  } else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
    leavesOf(n.right, acc);
  } else if (ts.isStringLiteralLike(n)) {
    acc.literals.push(n);
  } else {
    acc.others.push(n);
  }
  return acc;
}

const isTranslatorCall = (n: ts.Node): n is ts.CallExpression => ts.isCallExpression(n) && ts.isIdentifier(n.expression) && TRANSLATORS.has(n.expression.text);
const isToastCall = (n: ts.Node): n is ts.CallExpression =>
  ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && TOAST_METHODS.has(n.expression.name.text) && /toast/i.test(n.expression.expression.getText());

/** Every string a constant table holds: the elements of an array, the values of an object, both branches of a condition. */
function stringsOf(node: ts.Expression, property?: string): ts.StringLiteralLike[] | null {
  const n = unwrap(node);
  if (ts.isStringLiteralLike(n)) return property ? null : [n];
  if (ts.isConditionalExpression(n)) {
    const a = stringsOf(n.whenTrue, property);
    const b = stringsOf(n.whenFalse, property);
    return a && b ? [...a, ...b] : null;
  }
  if (ts.isArrayLiteralExpression(n)) {
    const out: ts.StringLiteralLike[] = [];
    for (const element of n.elements) {
      const inner = stringsOf(element, property);
      if (!inner) return null;
      out.push(...inner);
    }
    return out;
  }
  if (ts.isObjectLiteralExpression(n)) {
    const out: ts.StringLiteralLike[] = [];
    for (const p of n.properties) {
      if (!ts.isPropertyAssignment(p)) return null;
      const name = ts.isIdentifier(p.name) || ts.isStringLiteralLike(p.name) ? p.name.text : null;
      if (property) {
        // A row of a table: only the asked property counts. A map of rows (Record<key, row>) is followed one level down.
        if (name === property) {
          const inner = stringsOf(p.initializer);
          if (!inner) return null;
          out.push(...inner);
        } else if (ts.isObjectLiteralExpression(unwrap(p.initializer))) {
          const inner = stringsOf(p.initializer, property);
          if (inner) out.push(...inner);
        }
      } else {
        const inner = stringsOf(p.initializer);
        if (!inner) return null;
        out.push(...inner);
      }
    }
    return out;
  }
  return null;
}

/** The props of a component written as `function Name({ a, b = 'x' })` or `const Name = ({ a }) => ...`: [prop, local name, default]. */
function propsOf(fn: ts.SignatureDeclaration): { prop: string; local: string; initializer?: ts.Expression }[] {
  return fn.parameters.flatMap((parameter) =>
    ts.isObjectBindingPattern(parameter.name)
      ? parameter.name.elements.flatMap((e) =>
          ts.isIdentifier(e.name) ? [{ prop: e.propertyName && ts.isIdentifier(e.propertyName) ? e.propertyName.text : e.name.text, local: e.name.text, initializer: e.initializer }] : [],
        )
      : [],
  );
}

const functionName = (fn: ts.Node): string | null =>
  ts.isFunctionDeclaration(fn) && fn.name ? fn.name.text : (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) && ts.isVariableDeclaration(fn.parent) && ts.isIdentifier(fn.parent.name) ? fn.parent.name.text : null;

/** True when the name is a prop (a destructured parameter) of a function around it. */
function isProp(identifier: ts.Identifier): boolean {
  for (let scope: ts.Node | undefined = identifier.parent; scope; scope = scope.parent) {
    if (ts.isFunctionLike(scope) && propsOf(scope).some((p) => p.local === identifier.text)) return true;
  }
  return false;
}

/** The constant a name stands for in this file: `const NAME = <table>`, or the parameter of `TABLE.map((name) => ...)`. */
function tableOf(identifier: ts.Identifier, file: ts.SourceFile): ts.Expression | null {
  const name = identifier.text;
  for (let scope: ts.Node | undefined = identifier.parent; scope; scope = scope.parent) {
    if (!ts.isFunctionLike(scope)) continue;
    if (propsOf(scope).some((p) => p.local === name)) return null;
    const index = scope.parameters.findIndex((p) => ts.isIdentifier(p.name) && p.name.text === name);
    if (index < 0) continue;
    const call = scope.parent;
    if (index === 0 && ts.isCallExpression(call) && ts.isPropertyAccessExpression(call.expression) && /^(map|forEach|flatMap|filter|find|some|every)$/.test(call.expression.name.text)) {
      const receiver = unwrap(call.expression.expression);
      if (ts.isArrayLiteralExpression(receiver)) return receiver;
      if (ts.isIdentifier(receiver)) return tableOf(receiver, file);
    }
    return null;
  }
  let found: ts.Expression | null = null;
  const visit = (n: ts.Node) => {
    if (!found && ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === name && n.initializer) found = n.initializer;
    if (!found) ts.forEachChild(n, visit);
  };
  visit(file);
  return found;
}

/** The literal texts a non-literal key can be, when it comes from a table of this file; null when it cannot be followed. */
function followKey(expression: ts.Expression, file: ts.SourceFile): ts.StringLiteralLike[] | null {
  const n = unwrap(expression);
  const tableBehind = (e: ts.Expression): ts.Expression | null => {
    const base = unwrap(e);
    if (ts.isIdentifier(base)) return tableOf(base, file);
    if (ts.isElementAccessExpression(base)) return tableBehind(base.expression);
    return null;
  };
  if (ts.isIdentifier(n) || ts.isElementAccessExpression(n)) {
    const table = tableBehind(n);
    return table ? stringsOf(table) : null;
  }
  if (ts.isPropertyAccessExpression(n)) {
    const table = tableBehind(n.expression);
    return table ? stringsOf(table, n.name.text) : null;
  }
  return null;
}

/** The fixed words of a template (`${n} Sensor(s) created` -> "Sensor(s) created"); empty when it only joins values. */
function wordsOf(template: ts.TemplateExpression): string {
  const text = [template.head.text, ...template.templateSpans.map((s) => s.literal.text)].join(' ').replace(/\s+/g, ' ').trim();
  return hasLetters(text) && !AS_IS.has(text) ? text : '';
}

/** How a key that is not a literal is named on the reviewed list: a call by its function only, anything else as written. */
const describeKey = (e: ts.Expression) => (ts.isCallExpression(e) ? `${e.expression.getText()}(…)` : e.getText().replace(/\s+/g, ' '));

function scanApplication(): Scan {
  const scan: Scan = {
    missingKeys: [],
    templateKeys: [],
    toastTexts: [],
    jsxTexts: [],
    attributeTexts: [],
    tableTexts: [],
    unfollowedKeys: [],
    shownTableTexts: [],
    sentences: [],
    translatedProps: new Set(),
    reviewedSeen: new Set(),
  };

  const files = sourceFiles(root).map((path) => ({
    path,
    file: ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS),
  }));

  // First the props that a component translates itself, so that the call sites (in any file) can be judged.
  for (const { file } of files) {
    const visit = (n: ts.Node): void => {
      if (isTranslatorCall(n) && n.arguments[0]) {
        const key = unwrap(n.arguments[0]);
        for (let scope: ts.Node | undefined = ts.isIdentifier(key) ? n.parent : undefined; scope; scope = scope.parent) {
          if (!ts.isFunctionLike(scope)) continue;
          const prop = propsOf(scope).find((p) => p.local === (key as ts.Identifier).text);
          const component = functionName(scope);
          if (prop && component) scan.translatedProps.add(`${component}.${prop.prop}`);
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(file);
  }

  // A component that hands its prop on to a translating prop of another one (<ConfirmDialog confirmLabel={confirmLabel} />) translates it too.
  for (let grew = true; grew; ) {
    grew = false;
    for (const { file } of files) {
      const visit = (n: ts.Node): void => {
        if (ts.isJsxAttribute(n) && n.initializer && ts.isJsxExpression(n.initializer) && n.initializer.expression) {
          const value = unwrap(n.initializer.expression);
          const target = `${n.parent.parent.tagName.getText()}.${n.name.getText()}`;
          if (ts.isIdentifier(value) && scan.translatedProps.has(target)) {
            for (let scope: ts.Node | undefined = n.parent; scope; scope = scope.parent) {
              if (!ts.isFunctionLike(scope)) continue;
              const prop = propsOf(scope).find((p) => p.local === value.text);
              const component = functionName(scope);
              if (prop && component && !scan.translatedProps.has(`${component}.${prop.prop}`)) {
                scan.translatedProps.add(`${component}.${prop.prop}`);
                grew = true;
              }
            }
          }
        }
        ts.forEachChild(n, visit);
      };
      visit(file);
    }
  }

  for (const { path, file } of files) {
    const name = relative(root, path).replaceAll('\\', '/');
    const at = (n: ts.Node) => `${name}:${file.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
    const reviewed = (list: Set<string>, entry: string) => {
      scan.reviewedSeen.add(entry);
      return list.has(entry);
    };
    /** Literals another rule has already judged (a key, a toast text, a JSX text, a table text): the sentence rule leaves them alone. */
    const judged = new Set<ts.Node>();

    const checkKeys = (literals: ts.StringLiteralLike[], into: string[], n: ts.Node) => {
      for (const literal of literals) {
        judged.add(literal);
        if (literal.text !== '' && !isKnown(literal.text)) into.push(`${at(n)}  ${JSON.stringify(literal.text)}`);
      }
    };

    const visit = (n: ts.Node): void => {
      if (isTranslatorCall(n) && n.arguments[0]) {
        const { literals, others } = leavesOf(n.arguments[0]);
        checkKeys(literals, scan.missingKeys, n);
        for (const other of others) {
          if (ts.isTemplateExpression(other)) {
            judged.add(other);
            scan.templateKeys.push(`${at(n)}  ${other.getText()}`);
            continue;
          }
          // A prop the component translates: its literal values are judged where they are given (rule 5).
          if (ts.isIdentifier(other) && isProp(other)) continue;
          const followed = followKey(other, file);
          if (followed) checkKeys(followed, scan.missingKeys, n);
          // A table text of another file (t(entry.label)): rule 6 makes sure every such text has a Hungarian one.
          else if (ts.isPropertyAccessExpression(other) && SHOWN_TABLE_PROPERTY.test(other.name.text)) continue;
          else if (!reviewed(REVIEWED_KEYS, `${name}: ${describeKey(other)}`) && !scan.unfollowedKeys.includes(`${name}: ${describeKey(other)}`)) scan.unfollowedKeys.push(`${name}: ${describeKey(other)}`);
        }
      } else if (isToastCall(n)) {
        for (const argument of n.arguments) {
          const { literals, others } = leavesOf(argument);
          checkKeys(literals, scan.toastTexts, n);
          // A template with words of its own never matches a Hungarian text in the toast layer.
          for (const other of others) {
            if (!ts.isTemplateExpression(other) || wordsOf(other) === '') continue;
            judged.add(other);
            scan.toastTexts.push(`${at(n)}  ${other.getText()}`);
          }
        }
      } else if (ts.isJsxText(n)) {
        const text = n.text.replace(/\s+/g, ' ').trim();
        // <code>...</code> holds what the person types (a column name, a sample value): the same in every language.
        const sample = ts.isJsxElement(n.parent) && n.parent.openingElement.tagName.getText() === 'code';
        if (hasLetters(text) && !AS_IS.has(text) && !sample) scan.jsxTexts.push(`${at(n)}  ${JSON.stringify(text)}`);
      } else if (ts.isJsxExpression(n) && n.expression && (ts.isJsxElement(n.parent) || ts.isJsxFragment(n.parent))) {
        const { literals, others } = leavesOf(n.expression);
        for (const literal of literals) {
          judged.add(literal);
          if (hasLetters(literal.text) && !AS_IS.has(literal.text)) scan.jsxTexts.push(`${at(n)}  ${JSON.stringify(literal.text)}`);
        }
        for (const other of others) {
          if (ts.isTemplateExpression(other) && wordsOf(other) !== '' && !reviewed(NOT_FOR_THE_USER, `${name}: ${other.getText().slice(1, -1).replace(/\s+/g, ' ')}`)) {
            judged.add(other);
            scan.jsxTexts.push(`${at(n)}  ${other.getText()}`);
          }
          if (!ts.isPropertyAccessExpression(other) || !SHOWN_TABLE_PROPERTY.test(other.name.text)) continue;
          const entry = `${name}: ${describeKey(other)}`;
          if (!reviewed(REVIEWED_DATA, entry) && !scan.shownTableTexts.includes(entry)) scan.shownTableTexts.push(entry);
        }
      } else if (ts.isJsxAttribute(n) && n.initializer) {
        const attribute = n.name.getText();
        const tag = n.parent.parent.tagName.getText();
        const translates = scan.translatedProps.has(`${tag}.${attribute}`);
        const literals = ts.isStringLiteral(n.initializer) ? [n.initializer] : ts.isJsxExpression(n.initializer) && n.initializer.expression ? leavesOf(n.initializer.expression).literals : [];
        for (const literal of literals) {
          const text = literal.text;
          const sentence = /^[A-Z]/.test(text) && text.includes(' ');
          if (!translates && !TEXT_ATTRIBUTE.test(attribute) && !sentence) continue;
          judged.add(literal);
          if (!hasLetters(text) || AS_IS.has(text) || isSampleSheet(text)) continue;
          if (translates) {
            if (!(text in HU)) scan.missingKeys.push(`${at(n)}  ${JSON.stringify(text)}`);
          } else {
            scan.attributeTexts.push(`${at(n)}  ${attribute}=${JSON.stringify(text)}`);
          }
        }
        // A template with words of its own (title={`Open ${name}`}) is a text nobody can translate.
        if (TEXT_ATTRIBUTE.test(attribute) && ts.isJsxExpression(n.initializer) && n.initializer.expression) {
          for (const other of leavesOf(n.initializer.expression).others) {
            if (!ts.isTemplateExpression(other) || wordsOf(other) === '') continue;
            judged.add(other);
            scan.attributeTexts.push(`${at(n)}  ${attribute}=${other.getText()}`);
          }
        }
      } else if (ts.isPropertyAssignment(n) && (ts.isIdentifier(n.name) || ts.isStringLiteralLike(n.name))) {
        const property = n.name.text;
        const value = n.initializer;
        if (property === 'renderHeaderCell' && ts.isArrowFunction(value) && !ts.isBlock(value.body)) {
          // A header returned as a plain string is shown as it is, whatever the Hungarian texts hold.
          for (const literal of leavesOf(value.body).literals) {
            judged.add(literal);
            if (hasLetters(literal.text) && !AS_IS.has(literal.text)) scan.jsxTexts.push(`${at(n)}  ${JSON.stringify(literal.text)}`);
          }
        } else if (TABLE_PROPERTY.test(property)) {
          for (const literal of leavesOf(value).literals) {
            judged.add(literal);
            if (hasLetters(literal.text) && !isKnown(literal.text)) scan.tableTexts.push(`${at(n)}  ${property}: ${JSON.stringify(literal.text)}`);
          }
        }
      } else if (ts.isFunctionLike(n)) {
        // The default text of a text prop: a key when the component translates the prop, otherwise a text nobody translates.
        const component = functionName(n);
        for (const prop of propsOf(n)) {
          if (!prop.initializer || !TEXT_ATTRIBUTE.test(prop.prop)) continue;
          for (const literal of leavesOf(prop.initializer).literals) {
            judged.add(literal);
            if (!hasLetters(literal.text) || AS_IS.has(literal.text)) continue;
            if (component && scan.translatedProps.has(`${component}.${prop.prop}`)) {
              if (!(literal.text in HU)) scan.missingKeys.push(`${at(literal)}  ${JSON.stringify(literal.text)}`);
            } else {
              scan.attributeTexts.push(`${at(literal)}  default of ${prop.prop}: ${JSON.stringify(literal.text)}`);
            }
          }
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(file);

    // Rule 9, after the others so that what they judged is known.
    if (FILE_CONTENT.test(path)) continue;
    const sentences = (n: ts.Node): void => {
      if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isTypeNode(n)) return;
      if (ts.isCallExpression(n) && /^(console\.|makeStyles$|mergeClasses$)/.test(n.expression.getText())) return;
      if ((ts.isStringLiteralLike(n) || ts.isTemplateExpression(n)) && !judged.has(n)) {
        // The words of a template are its fixed parts: `${t('a')} · ${t('b')}` has no text of its own.
        const own = ts.isStringLiteralLike(n) ? n.text : [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join('0');
        const shown = (ts.isStringLiteralLike(n) ? n.text : n.getText().slice(1, -1)).replace(/\s+/g, ' ');
        // A template needs less to be a text: two words with a space between them (`${n} Sensor(s) created, ${m} updated`).
        const worded = ts.isTemplateExpression(n) && !/^[<{[#/.&]|^https?:/.test(own.trim()) && /[A-Za-z]{3,}.* .*[A-Za-z]{3,}/.test(own);
        if ((isSentence(own) || worded) && !(ts.isStringLiteralLike(n) && n.text in HU) && !reviewed(NOT_FOR_THE_USER, `${name}: ${shown}`)) scan.sentences.push(`${name}: ${shown}`);
      }
      ts.forEachChild(n, sentences);
    };
    sentences(file);
  }
  return scan;
}

describe('Hungarian texts', () => {
  const scan = scanApplication();

  it('has a Hungarian text for every key of t(), tr() and translate() - also in a condition, a table or a translating prop', () => {
    expect(scan.missingKeys).toEqual([]);
  });

  it('never builds a key from a template with a value inside (use a {0} placeholder)', () => {
    expect(scan.templateKeys).toEqual([]);
  });

  it('has a Hungarian text for every toast text', () => {
    expect(scan.toastTexts).toEqual([]);
  });

  it('has no text written straight into JSX', () => {
    expect(scan.jsxTexts).toEqual([]);
  });

  it('has no text attribute (aria-label, title, placeholder, label, ...) without t()', () => {
    expect(scan.attributeTexts).toEqual([]);
  });

  it('has a Hungarian text for every text of a label table', () => {
    expect(scan.tableTexts).toEqual([]);
  });

  it('knows where every key that is not a literal comes from', () => {
    expect(scan.unfollowedKeys).toEqual([]);
  });

  it('shows no table text without t()', () => {
    expect(scan.shownTableTexts).toEqual([]);
  });

  it('has no sentence in the code that is neither translated nor on the list of texts not meant for the user', () => {
    expect(scan.sentences).toEqual([]);
  });

  it('keeps the reviewed lists free of entries that no longer exist', () => {
    const stale = [...REVIEWED_KEYS, ...REVIEWED_DATA, ...NOT_FOR_THE_USER].filter((entry) => !scan.reviewedSeen.has(entry));
    expect(stale).toEqual([]);
  });

  it('recognises the props that a component translates itself', () => {
    expect(scan.translatedProps).toContain('ConfirmDialog.confirmLabel');
    expect(scan.translatedProps).toContain('ConfirmDialog.cancelLabel');
  });

  it('gives an English key the same Hungarian text in every translation file (a later file would silently win)', () => {
    const first = new Map<string, string>();
    const conflicts: string[] = [];
    for (const name of readdirSync(__dirname).filter((f) => /^translations(\.[A-Za-z]+)?\.ts$/.test(f))) {
      const file = ts.createSourceFile(name, readFileSync(join(__dirname, name), 'utf8'), ts.ScriptTarget.Latest, true);
      const visit = (n: ts.Node): void => {
        if (ts.isPropertyAssignment(n) && (ts.isIdentifier(n.name) || ts.isStringLiteralLike(n.name)) && ts.isStringLiteralLike(n.initializer)) {
          const before = first.get(n.name.text);
          if (before === undefined) first.set(n.name.text, n.initializer.text);
          else if (before !== n.initializer.text) conflicts.push(`${n.name.text}: "${before}" / "${n.initializer.text}" (${name})`);
        }
        ts.forEachChild(n, visit);
      };
      visit(file);
    }
    expect(conflicts).toEqual([]);
  });

  it('translates the name of an aggregation level part by part', () => {
    expect(translate('1 day · Average', 'hu')).toBe('1 nap · Átlag');
    expect(translate('1 day · Average', 'en')).toBe('1 day · Average');
    // A part nobody translated (a time scale or function the dashboard does not know) stays as the API named it.
    expect(translate('Decades · Average', 'hu')).toBe('Decades · Átlag');
  });

  it('uses in every Hungarian text exactly the placeholders of its English key', () => {
    const placeholders = (text: string) => [...new Set(text.match(/\{\d+\}/g) ?? [])].sort().join(' ');
    const different = Object.entries(HU).filter(([english, hungarian]) => placeholders(english) !== placeholders(hungarian)).map(([english]) => english);
    expect(different).toEqual([]);
  });

  it('translates only into Hungarian, fills the placeholders and falls back to the English text', () => {
    expect(translate('Overview', 'hu')).toBe('Áttekintés');
    expect(translate('Overview', 'en')).toBe('Overview');
    expect(translate('Delete {0} setpoint(s)', 'hu', [3])).toBe('3 célérték-beállítás törlése');
    expect(translate('Delete {0} setpoint(s)', 'en', [3])).toBe('Delete 3 setpoint(s)');
    expect(translate('A text nobody translated', 'hu')).toBe('A text nobody translated');
  });
});
