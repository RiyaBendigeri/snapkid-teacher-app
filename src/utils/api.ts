import AsyncStorage from '@react-native-async-storage/async-storage';
import { getEnvVariable } from './envLoader';

const DEFAULT_BASE_URL = 'http://10.0.2.2:8000/api/v1';
export const API_BASE_URL = getEnvVariable('API_BASE_URL') || DEFAULT_BASE_URL;

function buildUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const base = API_BASE_URL.replace(/\/$/, '');
  const rel = path.startsWith('/') ? path : `/${path}`;
  return `${base}${rel}`;
}

async function getAccessToken(): Promise<string | null> {
  return (await AsyncStorage.getItem('access_token')) || (await AsyncStorage.getItem('token'));
}

async function getRefreshToken(): Promise<string | null> {
  return AsyncStorage.getItem('refresh_token');
}

export async function saveTokens(accessToken: string | null, refreshToken?: string | null): Promise<void> {
  if (accessToken) {
    await AsyncStorage.setItem('access_token', accessToken);
    await AsyncStorage.setItem('token', accessToken);
  }
  if (refreshToken) {
    await AsyncStorage.setItem('refresh_token', refreshToken);
  }
}

export async function clearTokens(): Promise<void> {
  await AsyncStorage.multiRemove(['access_token', 'refresh_token', 'token']);
}

async function tryRefreshToken(): Promise<boolean> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return false;

  try {
    const res = await fetch(buildUrl('/auth/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (!res.ok) return false;
    const data = await res.json();
    await saveTokens(data.access_token, data.refresh_token ?? null);
    return true;
  } catch {
    return false;
  }
}

async function parseErrorResponse(res: Response): Promise<any> {
  const txt = await res.text();
  try {
    return JSON.parse(txt);
  } catch {
    return { detail: txt || res.statusText };
  }
}

export async function apiFetch(path: string, options: RequestInit = {}): Promise<any> {
  const url = buildUrl(path);
  const opts: RequestInit = { ...options };

  const isFormData = opts.body instanceof FormData;
  const defaultHeaders: Record<string, string> = {};
  if (!isFormData) defaultHeaders['Content-Type'] = 'application/json';

  const token = await getAccessToken();
  if (token) defaultHeaders['Authorization'] = `Bearer ${token}`;

  opts.headers = {
    ...(opts.headers as Record<string, string> | undefined),
    ...defaultHeaders,
  };

  let res = await fetch(url, opts);

  if (res.status === 401) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      const newToken = await getAccessToken();
      if (newToken) {
        (opts.headers as Record<string, string>)['Authorization'] = `Bearer ${newToken}`;
      } else {
        delete (opts.headers as Record<string, string>)['Authorization'];
      }
      res = await fetch(url, opts);
    } else {
      await clearTokens();
      throw { status: 401, data: { detail: 'Unauthorized - refresh failed' } };
    }
  }

  if (!res.ok) {
    const data = await parseErrorResponse(res);
    throw { status: res.status, data };
  }

  if (res.status === 204) return null;

  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
