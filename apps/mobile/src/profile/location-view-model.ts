import { popularCitiesForCountryLabel } from "@kit/domain";
import { localeTag } from "@/locales";

export type CityChoices = {
  cities: string[];
  /** The typed name, offered as it stands when it is not one of the popular cities. */
  freeTag: string | null;
};

export function cityChoices({
  countryLabel,
  query,
}: {
  countryLabel: string | null;
  query: string;
}): CityChoices {
  const popular = popularCitiesForCountryLabel(countryLabel);
  const typed = query.trim();
  const needle = typed.toLocaleLowerCase(localeTag());
  const matches = (city: string) => city.toLocaleLowerCase(localeTag());
  return {
    cities: popular.filter((city) => matches(city).includes(needle)),
    freeTag: typed && !popular.some((city) => matches(city) === needle) ? typed : null,
  };
}
