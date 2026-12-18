import { useQuery } from "@tanstack/react-query";
import axios from "axios";

const WEATHER_STORAGE_KEY = "daily-tracker-weather-city";

export const DEFAULT_CITY = {
  name: "Bandung",
  admin1: "Jawa Barat",
  country: "Indonesia",
  latitude: -6.9175,
  longitude: 107.6191,
};

export function getSavedCity() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_COMPAT());
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return DEFAULT_CITY;
}

function STORAGE_KEY_COMPAT() {
  return WEATHER_STORAGE_KEY;
}

export function saveCity(city) {
  try {
    localStorage.setItem(WEATHER_STORAGE_KEY, JSON.stringify(city));
  } catch {
    // ignore
  }
}

export function describeWeatherCode(code) {
  if (code === 0) return { label: "Cerah", icon: "sun" };
  if (code === 1 || code === 2) return { label: "Cerah Berawan", icon: "partly" };
  if (code === 3) return { label: "Berawan", icon: "cloud" };
  if (code === 45 || code === 48) return { label: "Berkabut", icon: "fog" };
  if ([51, 53, 55, 56, 57].includes(code))
    return { label: "Gerimis", icon: "drizzle" };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code))
    return { label: "Hujan", icon: "rain" };
  if ([71, 73, 75, 77, 85, 86].includes(code))
    return { label: "Salju", icon: "snow" };
  if ([95, 96, 99].includes(code))
    return { label: "Hujan Petir", icon: "storm" };
  return { label: "Berawan", icon: "cloud" };
}

export async function searchCities(query) {
  if (!query || query.trim().length < 2) return [];
  const { data } = await axios.get(
    "https://geocoding-api.open-meteo.com/v1/search",
    {
      params: {
        name: query.trim(),
        count: 6,
        language: "id",
        format: "json",
      },
    },
  );
  return (data.results || []).map((item) => ({
    name: item.name,
    admin1: item.admin1 || "",
    country: item.country || "",
    latitude: item.latitude,
    longitude: item.longitude,
  }));
}

export function useWeather(city) {
  return useQuery({
    queryKey: ["weather", city?.latitude, city?.longitude],
    enabled: Boolean(city?.latitude && city?.longitude),
    staleTime: 1000 * 60 * 15,
    queryFn: async () => {
      const { data } = await axios.get(
        "https://api.open-meteo.com/v1/forecast",
        {
          params: {
            latitude: city.latitude,
            longitude: city.longitude,
            current:
              "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m",
            daily: "weather_code,temperature_2m_max,temperature_2m_min",
            timezone: "auto",
            forecast_days: 5,
          },
        },
      );
      return data;
    },
  });
}
