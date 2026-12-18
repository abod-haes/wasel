// Bound the entire request, including the server response, so pending image
// mutations cannot leave the controls locked indefinitely.
export const IMAGE_UPLOAD_CONFIG = {
  timeout: 300_000,
  timeoutErrorMessage: 'انتهت مهلة رفع الصور. تحقق من الصور الحالية قبل إعادة المحاولة.',
};
