/**
 * The part of an indicator's description that says what a change of the indicator can point to: from the heading "Can point to" /
 * "Mire utalhat" to the next heading of a higher level (so "Evaluate together with" and "Limitations", which follow it in the description
 * templates, come along) or to the end. A description without such a heading is returned whole: the Issue page then shows all of it.
 */
const POINTS_TO = /^(can point to|mire utalhat)\b/i;
const HEADING = /^(#{1,6})\s+(.*)$/;

export function suspicionSection(description: string): string {
  const lines = description.replace(/\r\n?/g, '\n').split('\n');
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = HEADING.exec(lines[i]!.trim());
    if (m && POINTS_TO.test(m[2]!.trim())) {
      start = i;
      level = m[1]!.length;
      break;
    }
  }
  if (start < 0) return description.trim();
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const m = HEADING.exec(lines[i]!.trim());
    if (m && m[1]!.length < level) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join('\n').trim();
}
