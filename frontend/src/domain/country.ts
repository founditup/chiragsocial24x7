export type CountryOption = {
  countryCode: string;
  currencyCode: string;
  name: string;
  flag: string;
};

export const COUNTRIES: CountryOption[] = [
  { countryCode: "AU", currencyCode: "AUD", name: "Australia", flag: "🇦🇺" },
  { countryCode: "BR", currencyCode: "BRL", name: "Brazil", flag: "🇧🇷" },
  { countryCode: "CA", currencyCode: "CAD", name: "Canada", flag: "🇨🇦" },
  { countryCode: "DE", currencyCode: "EUR", name: "Germany", flag: "🇩🇪" },
  { countryCode: "ES", currencyCode: "EUR", name: "Spain", flag: "🇪🇸" },
  { countryCode: "FR", currencyCode: "EUR", name: "France", flag: "🇫🇷" },
  { countryCode: "GB", currencyCode: "GBP", name: "United Kingdom", flag: "🇬🇧" },
  { countryCode: "IN", currencyCode: "INR", name: "India", flag: "🇮🇳" },
  { countryCode: "JP", currencyCode: "JPY", name: "Japan", flag: "🇯🇵" },
  { countryCode: "MX", currencyCode: "MXN", name: "Mexico", flag: "🇲🇽" },
  { countryCode: "NG", currencyCode: "NGN", name: "Nigeria", flag: "🇳🇬" },
  { countryCode: "NZ", currencyCode: "NZD", name: "New Zealand", flag: "🇳🇿" },
  { countryCode: "SG", currencyCode: "SGD", name: "Singapore", flag: "🇸🇬" },
  { countryCode: "US", currencyCode: "USD", name: "United States", flag: "🇺🇸" },
  { countryCode: "ZA", currencyCode: "ZAR", name: "South Africa", flag: "🇿🇦" },
];

export const DEFAULT_COUNTRY = COUNTRIES.find((item) => item.countryCode === "IN")!;

export function countryByCode(countryCode?: string | null) {
  return COUNTRIES.find((item) => item.countryCode === countryCode) ?? DEFAULT_COUNTRY;
}

export function countryByName(name?: string | null) {
  const normalized = name?.trim().toLowerCase();
  return COUNTRIES.find((item) => item.name.toLowerCase() === normalized) ?? DEFAULT_COUNTRY;
}
