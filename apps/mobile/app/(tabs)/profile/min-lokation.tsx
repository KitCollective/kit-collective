import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import Toast from "react-native-toast-message";
import { searchCatalogCountries } from "@/api/catalog";
import { fetchCurrentUser, updateProfile } from "@/api/identity";
import { useAuth } from "@/auth/AuthProvider";
import { ChoiceRow } from "@/profile/choice-row";
import { cityChoices } from "@/profile/location-view-model";
import { PROFILE_COPY } from "@/profile/profile-copy";
import { ProfileScroll } from "@/profile/profile-scroll";
import { useLoaded } from "@/profile/use-loaded";
import { DrillHeader, EmptyState, Inset, ListRow, Screen, Stack, Text, TextField } from "@/ui";

export default function LocationScreen() {
  const router = useRouter();
  const { accessToken, refreshUser } = useAuth();
  const [pickingCountry, setPickingCountry] = useState(false);
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    if (!accessToken) {
      throw new Error("Signed out");
    }
    const [profile, countries] = await Promise.all([
      fetchCurrentUser(accessToken),
      searchCatalogCountries(accessToken, ""),
    ]);
    return { profile, countries: countries.items };
  }, [accessToken]);
  const { state, reload } = useLoaded(load);

  /** True when saved. A failure keeps what was typed. */
  async function save(patch: { countryId?: string; city?: string | null }): Promise<boolean> {
    if (!accessToken) {
      return false;
    }
    try {
      await updateProfile(accessToken, patch);
      await refreshUser();
      reload();
      return true;
    } catch {
      Toast.show({ type: "kitError", position: "bottom", text1: PROFILE_COPY.changeFailed });
      return false;
    }
  }

  async function chooseCountry(countryId: string, currentCountryId: string | null) {
    if (countryId === currentCountryId || (await save({ countryId, city: null }))) {
      setQuery("");
      setPickingCountry(false);
    }
  }

  async function chooseCity(city: string) {
    if (await save({ city })) {
      router.back();
    }
  }

  const ready = state.status === "ready" ? state.value : null;
  const choices = ready ? cityChoices({ countryLabel: ready.profile.countryLabel, query }) : null;

  return (
    <Screen testID="profile-location">
      <DrillHeader
        title={pickingCountry ? PROFILE_COPY.country : PROFILE_COPY.city}
        backLabel={PROFILE_COPY.back}
        onBack={() => (pickingCountry ? setPickingCountry(false) : router.back())}
      />
      {state.status === "error" ? (
        <EmptyState
          title={PROFILE_COPY.loadFailed}
          action={{ label: PROFILE_COPY.retry, onPress: reload }}
        />
      ) : null}
      {ready && choices ? (
        <ProfileScroll>
          {pickingCountry ? (
            ready.countries.map((country) => (
              <ChoiceRow
                key={country.id}
                title={country.label}
                selected={country.id === ready.profile.countryId}
                onPress={() => void chooseCountry(country.id, ready.profile.countryId)}
              />
            ))
          ) : (
            <Stack gap="md">
              <ListRow
                variant="value"
                title={PROFILE_COPY.country}
                value={ready.profile.countryLabel ?? PROFILE_COPY.add}
                onPress={() => setPickingCountry(true)}
                testID="profile-country-row"
              />
              {ready.profile.countryId ? (
                <>
                  <Inset x="lg">
                    <TextField
                      label={PROFILE_COPY.citySearch}
                      placeholder={PROFILE_COPY.citySearch}
                      value={query}
                      onChangeText={setQuery}
                      autoCapitalize="words"
                      autoCorrect={false}
                      testID="profile-city-search"
                    />
                  </Inset>
                  {choices.cities.length > 0 ? (
                    <Inset x="lg">
                      <Text variant="heading" accessibilityRole="header">
                        {PROFILE_COPY.popularCities(ready.profile.countryLabel ?? "")}
                      </Text>
                    </Inset>
                  ) : null}
                  <Stack>
                    {choices.cities.map((city) => (
                      <ChoiceRow
                        key={city}
                        title={city}
                        selected={ready.profile.city === city}
                        onPress={() => void chooseCity(city)}
                      />
                    ))}
                    {choices.freeTag ? (
                      <ListRow
                        variant="link"
                        title={PROFILE_COPY.freeCity(choices.freeTag)}
                        helper={PROFILE_COPY.freeCityHelper}
                        onPress={() => void chooseCity(choices.freeTag ?? "")}
                      />
                    ) : null}
                  </Stack>
                </>
              ) : null}
            </Stack>
          )}
        </ProfileScroll>
      ) : null}
    </Screen>
  );
}
