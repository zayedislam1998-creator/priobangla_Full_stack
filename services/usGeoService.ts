import { City, State } from 'country-state-city';

export interface UsStateOption {
  code: string;
  name: string;
}

export interface UsZipLookupResult {
  zipCode: string;
  city: string;
  stateCode: string;
  stateName: string;
  country: 'US';
}

let cachedStates: UsStateOption[] | null = null;

export function getUsStates(): UsStateOption[] {
  if (cachedStates) return cachedStates;
  cachedStates = State.getStatesOfCountry('US')
    .map(s => ({ code: s.isoCode, name: s.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return cachedStates;
}

export function getUsCitiesByState(stateCode: string): string[] {
  if (!stateCode) return [];
  return City.getCitiesOfState('US', stateCode.toUpperCase())
    .map(c => c.name)
    .sort((a, b) => a.localeCompare(b));
}

export function findUsStateByCode(stateCode: string): UsStateOption | undefined {
  const code = stateCode.trim().toUpperCase();
  return getUsStates().find(s => s.code === code);
}

export async function lookupUsZip(zip: string, signal?: AbortSignal): Promise<UsZipLookupResult | null> {
  const clean = zip.trim().slice(0, 5);
  if (!/^\d{5}$/.test(clean)) return null;
  const response = await fetch(`/api/geo/us-zip/${clean}`, { signal });
  if (!response.ok) return null;
  const data = (await response.json()) as { result?: UsZipLookupResult };
  return data.result ?? null;
}
