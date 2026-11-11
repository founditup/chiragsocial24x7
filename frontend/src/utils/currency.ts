import { countryByCode } from "@/src/domain/country";

export function currencyForCountry(countryCode?: string | null) {
  return countryByCode(countryCode).currencyCode;
}

const COUNTRY_LOCALES: Record<string, string> = {
  AU: "en-AU", BR: "pt-BR", CA: "en-CA", DE: "de-DE", ES: "es-ES",
  FR: "fr-FR", GB: "en-GB", IN: "en-IN", JP: "ja-JP", MX: "es-MX",
  NG: "en-NG", NZ: "en-NZ", SG: "en-SG", US: "en-US", ZA: "en-ZA",
};

export function formatCurrency(
  value: number | string | null | undefined,
  currencyCode = "INR",
  countryCode?: string | null,
  options: Intl.NumberFormatOptions = {},
) {
  const amount = Number(value ?? 0);
  const locale = countryCode ? COUNTRY_LOCALES[countryCode.toUpperCase()] : undefined;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currencyCode,
      maximumFractionDigits: 0,
      ...options,
    }).format(Number.isFinite(amount) ? amount : 0);
  } catch {
    return `${currencyCode} ${(Number.isFinite(amount) ? amount : 0).toLocaleString()}`;
  }
}

export function currencySymbol(currencyCode = "INR", countryCode?: string | null) {
  return formatCurrency(0, currencyCode, countryCode)
    .replace(/[\d\s.,\u00a0]/g, "")
    .trim() || currencyCode;
}
