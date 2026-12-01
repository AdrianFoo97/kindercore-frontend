/** Names compared the way people read them: case and extra spaces don't make a different item (the server's rule too). */
export const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();
