import type { PantryItem, Activity, TierInfo, BarcodeProduct, ShoppingSession, ShoppingSessionItem, NutritionData} from '../types';
import { useSession } from 'next-auth/react';
import { useEffect } from 'react';
import { getApiBaseUrl } from '@/lib/env';
import { clearCachedBearerToken, getBearerToken } from '@/lib/get-bearer-token';
import { ApiError, parseApiErrorBody } from '@/lib/api-error';

export { ApiError };

const API_URL = getApiBaseUrl();

// Global variable to store the getToken function
let getTokenRef: (() => Promise<string | null>) | null = null;

async function resolveAuthToken(): Promise<string | null> {
  if (getTokenRef != null) {
    const token = await getTokenRef();
    if (token) return token;
  }
  return getBearerToken();
}

// Helper for API calls
export async function fetchApi<T>(
  endpoint: string,
  options?: RequestInit,
  retryOnAuth = true,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const token = await resolveAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    credentials: "include",
    headers,
    ...options,
  });

  if (response.status === 401 && retryOnAuth) {
    clearCachedBearerToken();
    return fetchApi<T>(endpoint, options, false);
  }

  if (!response.ok) {
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    throw parseApiErrorBody(
      body,
      response.status,
      `Request failed (${response.status})`,
    );
  }

  return response.json();
}

/** Unwrap FastAPI success_response `{ success, data }` or return payload as-is. */
function unwrapData<T>(payload: unknown): T {
  if (payload != null && typeof payload === 'object' && 'data' in payload) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

function unwrapList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload;
  if (payload != null && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (Array.isArray(obj.items)) return obj.items as T[];
  }
  return [];
}

// Pantry Items API
export const getItems = async (): Promise<PantryItem[]> => {
  const data = await fetchApi<unknown>('/api/items');
  return unwrapList<PantryItem>(data);
};

export const getItem = async (id: string): Promise<PantryItem> => {
  const data = await fetchApi<unknown>(`/api/items/${id}`);
  return unwrapData<PantryItem>(data);
};

export const createItem = async (
  item: Omit<PantryItem, 'id' | 'lastUpdated'>,
): Promise<PantryItem> => {
  if (item == null || typeof item !== 'object') {
    throw new ApiError('Invalid item data', 400);
  }
  const { productInfo: _productInfo, ...payload } = item;
  const data = await fetchApi<unknown>('/api/items', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return unwrapData<PantryItem>(data);
};

export const updateItem = async (
  id: string,
  item: Partial<PantryItem>,
): Promise<PantryItem> => {
  const data = await fetchApi<unknown>(`/api/items/${id}`, {
    method: 'PUT',
    body: JSON.stringify(item),
  });
  return unwrapData<PantryItem>(data);
};

export interface SaveBarcodeProductPayload {
  name: string;
  quantity: number;
  unit?: string;
  category: string;
  brand?: string;
  imageUrl?: string;
  ingredients?: string;
  nutrition?: NutritionData;
}

/** Save product to Postgres cache and create pantry item (barcode scan flow). */
export const saveBarcodeProduct = async (
  barcode: string,
  payload: SaveBarcodeProductPayload,
): Promise<{ item: PantryItem; product: BarcodeProduct; activity?: Activity }> => {
  const clean = barcode.replace(/[^0-9]/g, '');
  const result = await fetchApi<{
    success: boolean;
    item: PantryItem;
    product: BarcodeProduct;
    activity?: Activity;
  }>(`/api/barcode/${clean}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {
    item: result.item,
    product: result.product,
    activity: result.activity,
  };
};

export const deleteItem = (id: string): Promise<void> =>
  fetchApi<void>(`/api/items/${id}`, {
    method: 'DELETE',
  });

// Activities API
export const getActivities = async (limit = 100): Promise<Activity[]> => {
  const data = await fetchApi<unknown>(`/api/activities?limit=${limit}`);
  return unwrapList<Activity>(data);
};

export interface LogActivityPayload extends Omit<Activity, 'id' | 'timestamp'> {
  adjustQuantity?: boolean;
}

export const logActivity = async (
  activity: LogActivityPayload,
): Promise<Activity> => {
  const data = await fetchApi<unknown>('/api/activities', {
    method: 'POST',
    body: JSON.stringify({
      itemId: activity.itemId,
      type: activity.type,
      amount: activity.amount,
      source: activity.source,
      adjustQuantity: activity.adjustQuantity ?? true,
    }),
  });
  return unwrapData<Activity>(data);
};

// Receipt OCR API (Tesseract.js backend)
export type ReceiptScanResult = {
  items: Array<{
    name: string;
    quantity: number;
    unit?: string;
    category?: string;
    price?: number | null;
    barcode?: string | null;
    upc?: string | null;
    brand?: string | null;
    imageUrl?: string | null;
    matchSource?: string | null;
  }>;
  store?: string | null;
  total?: number | null;
  confidence?: number;
};

/** Receipt scan payloads are `{ success, data: { items } }`. Always read `data`. */
export function parseReceiptScanResponse(payload: unknown): ReceiptScanResult {
  const data = unwrapData<ReceiptScanResult>(payload);
  const items = Array.isArray(data?.items) ? data.items : [];
  return { ...(data ?? { items: [] }), items };
}

export const scanReceiptBackend = async (base64Image: string): Promise<ReceiptScanResult> => {
  const payload = await fetchApi<unknown>('/api/receipts/scan', {
    method: 'POST',
    body: JSON.stringify({ image: base64Image }),
  });
  return parseReceiptScanResponse(payload);
};

// Scan/Usage API
export const processScan = (scanData: unknown) =>
  fetchApi('/api/scan-receipt', {
    method: 'POST',
    body: JSON.stringify(scanData),
  });

export const processUsage = (usageData: unknown) =>
  fetchApi('/api/visual-usage', {
    method: 'POST',
    body: JSON.stringify(usageData),
  });

export type ProductLookupResult = {
  product: BarcodeProduct | null;
  fromCache?: boolean;
  cachedAt?: string;
};

type BarcodeLookupApiResponse = {
  success?: boolean;
  cached?: boolean;
  stale?: boolean;
  fromCache?: boolean;
  cachedAt?: string;
  product?: Record<string, unknown>;
};

const productLookupSessionCache = new Map<string, ProductLookupResult>();

/** Normalize backend barcode lookup payload for product detail views. */
export function normalizeBarcodeLookupResponse(
  result: BarcodeLookupApiResponse,
): ProductLookupResult {
  const fromCache = result.cached ?? result.fromCache ?? false;
  const isStale = Boolean(result.stale);

  if (result.product == null) {
    return {
      product: null,
      fromCache,
      cachedAt: result.cachedAt,
    };
  }

  const raw = result.product;
  const p = { ...raw } as BarcodeProduct & Record<string, unknown>;

  if (p.image == null) {
    p.image = (raw.image_url ?? raw.imageUrl ?? raw.imageurl) as string | undefined;
  }

  const rawIngredients = raw.ingredients;
  if (typeof rawIngredients === 'string') {
    p.ingredients = rawIngredients
      .split(/,|\n/)
      .map((i: string) => i.trim())
      .filter((i: string) => i.length > 0);
  }

  const syncedAt =
    result.cachedAt ??
    (typeof raw.infoLastSynced === 'string' ? raw.infoLastSynced : undefined) ??
    (typeof raw.info_last_synced === 'string' ? raw.info_last_synced : undefined);

  if (syncedAt != null && p.updatedAt == null) {
    p.updatedAt = syncedAt;
  }
  if (syncedAt != null) {
    p.infoLastSynced = syncedAt;
  }

  if (isStale) {
    p.source = 'stale';
  } else if (fromCache) {
    p.source = 'cache';
  } else {
    p.source = 'live';
  }

  return {
    product: p,
    fromCache,
    cachedAt: syncedAt,
  };
}

// Product Lookup API (includes cache status)
export const getProductByBarcode = async (
  barcode: string,
  options?: { bypassSessionCache?: boolean },
): Promise<ProductLookupResult> => {
  const clean = barcode.replace(/[^0-9]/g, '');
  if (!options?.bypassSessionCache && productLookupSessionCache.has(clean)) {
    return productLookupSessionCache.get(clean)!;
  }

  const result = await fetchApi<BarcodeLookupApiResponse>(`/api/barcode/${clean}`);
  const normalized = normalizeBarcodeLookupResponse(result);
  productLookupSessionCache.set(clean, normalized);
  return normalized;
};

// Subscription API
export const getTierInfo = (): Promise<TierInfo> =>
  fetchApi<TierInfo>('/api/subscription/tier');

export const createCheckoutSession = (data: {
  tier: 'pro' | 'family';
  billingInterval: 'month' | 'year';
  successUrl: string;
  cancelUrl: string;
}): Promise<{ sessionId: string; url: string }> =>
  fetchApi<{ sessionId: string; url: string }>('/api/subscription/checkout', {
    method: 'POST',
    body: JSON.stringify(data),
  });

// Auth token setup hook — fetches NextAuth bearer token for backend API calls
export function useSetupAuthToken() {
  const { status } = useSession();

  useEffect(() => {
    getTokenRef = async () => {
      if (status !== 'authenticated') return null;
      try {
        return await getBearerToken();
      } catch (err) {
        console.error('Failed to get auth token:', err);
        return null;
      }
    };

    return () => {
      getTokenRef = null;
    };
  }, [status]);
}

// Shopping Session API
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  meta?: { timestamp: string; page?: number; limit?: number; total?: number; totalPages?: number; };
}

export const createShoppingSession = (): Promise<ApiResponse<ShoppingSession>> =>
  fetchApi<ApiResponse<ShoppingSession>>('/api/shopping-sessions', {
    method: 'POST',
  });

export const getShoppingSession = (id: string): Promise<ApiResponse<ShoppingSession>> =>
  fetchApi<ApiResponse<ShoppingSession>>(`/api/shopping-sessions/${id}`);

export const addItemToShoppingSession = (
  sessionId: string,
  item: { barcode?: string; name: string; quantity?: number; price?: number; category?: string }
): Promise<ApiResponse<ShoppingSessionItem>> =>
  fetchApi<ApiResponse<ShoppingSessionItem>>(`/api/shopping-sessions/${sessionId}/items`, {
    method: 'POST',
    body: JSON.stringify(item),
  });

export const removeItemFromShoppingSession = (
  sessionId: string,
  itemId: string
): Promise<ApiResponse<{ deleted: boolean; itemId: string }>> =>
  fetchApi<ApiResponse<{ deleted: boolean; itemId: string }>>(`/api/shopping-sessions/${sessionId}/items/${itemId}`, {
    method: 'DELETE',
  });

export const completeShoppingSession = (
  sessionId: string,
  data: { receiptUrl?: string; notes?: string } = {}
): Promise<ApiResponse<ShoppingSession>> =>
  fetchApi<ApiResponse<ShoppingSession>>(`/api/shopping-sessions/${sessionId}/complete`, {
    method: 'POST',
    body: JSON.stringify(data),
  });

export const getShoppingSessions = (params?: { page?: number; limit?: number; status?: string }): Promise<ApiResponse<ShoppingSession[]>> => {
  const queryParams = new URLSearchParams();
  if (params?.page) queryParams.append('page', params.page.toString());
  if (params?.limit) queryParams.append('limit', params.limit.toString());
  if (params?.status) queryParams.append('status', params.status);
  const queryString = queryParams.toString();
  const endpoint = `/api/shopping-sessions${queryString ? `?${queryString}` : ''}`;
  return fetchApi<ApiResponse<ShoppingSession[]>>(endpoint);
};

export const uploadSessionReceipt = (
  sessionId: string,
  receiptUrl: string
): Promise<ApiResponse<ShoppingSession>> =>
  fetchApi<ApiResponse<ShoppingSession>>(`/api/shopping-sessions/${sessionId}/receipt`, {
    method: 'POST',
    body: JSON.stringify({ receiptUrl }),
  });

// Add session items to inventory
export const addSessionToInventory = (
  sessionId: string
): Promise<ApiResponse<{ itemsAdded: number; items: PantryItem[] }>> =>
  fetchApi<ApiResponse<{ itemsAdded: number; items: PantryItem[] }>>(`/api/shopping-sessions/${sessionId}/add-to-inventory`, {
    method: 'POST',
  });
