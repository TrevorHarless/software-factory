import strings from './strings.json' with { type: 'json' };

export const copy = strings;

/** Fills `{placeholders}` in a copy string. Unknown placeholders are left as-is. */
export function format(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}
