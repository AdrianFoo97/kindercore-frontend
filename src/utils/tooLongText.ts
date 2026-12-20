/** Past a field's limit: what's wrong. What was typed is kept (never cut short); Save stays off until it fits. */
export const tooLongText = (text: string, max: number): string | null =>
  text.length > max ? `Use ${max.toLocaleString('en-MY')} characters or fewer.` : null;
