const DEFAULT_CURRENCY = 'LKR';

export const CURRENCY_OPTIONS = [
  { value: 'USD', label: 'USD ($)' },
  { value: 'EUR', label: 'EUR (€)' },
  { value: 'GBP', label: 'GBP (£)' },
  { value: 'CAD', label: 'CAD ($)' },
  { value: 'AUD', label: 'AUD ($)' },
  { value: 'LKR', label: 'LKR (Rs.)' },
] as const;

export const REGISTRATION_CURRENCY_OPTIONS = CURRENCY_OPTIONS.filter(
  (option) => option.value !== 'AUD',
);

export const formatCurrency = (amount: number, currency = DEFAULT_CURRENCY): string => {
  const normalizedCurrency = currency.trim().toUpperCase();
  const safeCurrency = /^[A-Z]{3}$/.test(normalizedCurrency)
    ? normalizedCurrency
    : DEFAULT_CURRENCY;

  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: safeCurrency,
  }).format(amount);
};
