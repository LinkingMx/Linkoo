export const modelImageTypes: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);
export const modelImageBytes = (5 * 1024 * 1024 * 3) / 4;
export const modelImageBudget = 16 * 1024 * 1024;
