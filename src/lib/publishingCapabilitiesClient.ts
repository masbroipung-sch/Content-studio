import { auth } from './firebase';
import type { PlatformCapability } from '../types/publishing';

export interface PublishingCapabilitiesResponse {
  checkedAt: string;
  storagePolicy: 'local_first_no_cloud_storage';
  platforms: Array<
    PlatformCapability & {
      transportNote?: string;
    }
  >;
}

export async function fetchPublishingCapabilities(): Promise<PublishingCapabilitiesResponse> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
  }

  const idToken = await currentUser.getIdToken();
  const response = await fetch('/api/publishing/capabilities', {
    method: 'GET',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(
      text || `Gagal memeriksa kapabilitas publish (HTTP ${response.status}).`,
    );
  }

  return (await response.json()) as PublishingCapabilitiesResponse;
}
