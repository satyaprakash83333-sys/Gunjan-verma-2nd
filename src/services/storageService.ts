import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from '../firebase';

export interface UploadProgressCallback {
  (progressPercent: number): void;
}

async function compressImageIfNeeded(file: File, maxDimension: number, quality = 0.84): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
      const width = Math.round(img.width * scale);
      const height = Math.round(img.height * scale);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          resolve(blob || file);
        },
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

function mapStorageError(err: unknown): Error {
  const message = err instanceof Error ? err.message : String(err);
  if (
    message.includes('storage/unauthorized') ||
    message.includes('storage/retry-limit-exceeded') ||
    message.includes('storage/unknown')
  ) {
    return new Error(
      'Firebase Storage upload failed. Ensure Firebase Storage is enabled in your Firebase Console and deploy storage.rules.'
    );
  }
  return err instanceof Error ? err : new Error(message);
}

export async function uploadUserAsset(
  uid: string,
  kind: 'avatar' | 'banner',
  file: File,
  onProgress?: UploadProgressCallback
): Promise<string> {
  const maxDim = kind === 'avatar' ? 512 : 1440;
  const blob = await compressImageIfNeeded(file, maxDim, 0.85);
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `users/${uid}/${kind}_${Date.now()}_${safeName}`;
  const storageRef = ref(storage, path);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, blob, {
      contentType: blob.type || file.type || 'image/jpeg',
    });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (error) => reject(mapStorageError(error)),
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(mapStorageError(err));
        }
      }
    );
  });
}

export async function uploadConversationMedia(
  convId: string,
  file: Blob,
  fileName: string,
  mimeType: string,
  onProgress?: UploadProgressCallback
): Promise<string> {
  let payload: Blob = file;
  if (file instanceof File && mimeType.startsWith('image/')) {
    payload = await compressImageIfNeeded(file, 1600, 0.86);
  }

  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const path = `conversations/${convId}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, path);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, payload, {
      contentType: mimeType || 'application/octet-stream',
    });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (error) => reject(mapStorageError(error)),
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(mapStorageError(err));
        }
      }
    );
  });
}
