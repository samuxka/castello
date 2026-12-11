export const PASSWORD_MIN_LENGTH = 7;
export const PASSWORD_REQUIREMENTS_MESSAGE =
  'Use pelo menos 7 caracteres, com letra maiúscula, letra minúscula, número e símbolo.';

export const passwordRequirements = [
  { label: 'Pelo menos 7 caracteres', test: (password: string) => Array.from(password).length >= PASSWORD_MIN_LENGTH },
  { label: 'Letra maiúscula', test: (password: string) => /[A-Z]/.test(password) },
  { label: 'Letra minúscula', test: (password: string) => /[a-z]/.test(password) },
  { label: 'Número', test: (password: string) => /[0-9]/.test(password) },
  { label: 'Símbolo', test: (password: string) => /[\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/.test(password) },
];

export function meetsPasswordRequirements(password: string): boolean {
  return passwordRequirements.every(({ test }) => test(password));
}
