/** Past a field's limit: what's wrong. What was typed is kept (never cut short); Save stays off until it fits. */
export const tooLongText = (text: string, max: number): string | null =>
  text.length > max ? `Use ${max.toLocaleString('en-MY')} characters or fewer.` : null;

/** Past a limit, with how long it is now: "Use 500 characters or fewer. This has 501." */
export const tooLongByText = (length: number, max: number): string =>
  `Use ${max.toLocaleString('en-MY')} characters or fewer. This has ${length.toLocaleString('en-MY')}.`;
