import { env } from '@/env';
import { apiClient } from '@/services/api/client';
import { delay } from '@/services/mock/mock-utils';

// Bound the entire request, including the server response, so pending image
// mutations cannot leave the controls locked indefinitely.
const IMAGE_UPLOAD_CONFIG = {
  timeout: 120_000,
  timeoutErrorMessage: 'انتهت مهلة رفع الصور. تحقق من الصور الحالية قبل إعادة المحاولة.',
};
const IMAGE_ACTION_CONFIG = {
  timeout: 30_000,
  timeoutErrorMessage: 'انتهت مهلة تعديل الصورة. تحقق من الصور الحالية قبل إعادة المحاولة.',
};

export const productImagesApi = {
  async addImages(productId: string, files: File[]): Promise<void> {
    if (files.length === 0) {
      return;
    }

    if (env.enableMockApi) {
      await delay(250);
      return;
    }

    if (files.length === 1) {
      const formData = new FormData();
      formData.append('Image', files[0]);
      await apiClient.post(`/api/Products/${productId}/images`, formData, IMAGE_UPLOAD_CONFIG);
      return;
    }

    const formData = new FormData();
    files.forEach((file) => formData.append('Images', file));
    await apiClient.post(`/api/Products/${productId}/images/batch`, formData, IMAGE_UPLOAD_CONFIG);
  },

  async replaceMainImage(productId: string, file: File): Promise<void> {
    if (env.enableMockApi) {
      await delay(250);
      return;
    }

    const formData = new FormData();
    formData.append('Image', file);
    await apiClient.put(`/api/Products/${productId}/image`, formData, IMAGE_UPLOAD_CONFIG);
  },

  async deleteImage(productId: string, imageId: string): Promise<void> {
    if (env.enableMockApi) {
      await delay(200);
      return;
    }

    await apiClient.delete(`/api/Products/${productId}/images/${imageId}`, IMAGE_ACTION_CONFIG);
  },

  async setMainImage(productId: string, imageId: string): Promise<void> {
    if (env.enableMockApi) {
      await delay(200);
      return;
    }

    await apiClient.put(`/api/Products/${productId}/images/${imageId}/set-main`, undefined, IMAGE_ACTION_CONFIG);
  },
};
