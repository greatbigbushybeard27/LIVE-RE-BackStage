Free, on-device text reader used by the "Scan quote" button (quote-scan.js).

- tesseract.min.js, worker.min.js: tesseract.js 7.0.0 (Apache-2.0)
- core/: tesseract.js-core WASM builds (Apache-2.0); the browser picks the fastest one it supports
- lang/eng.traineddata.gz: English model (tessdata_best_int, Apache-2.0)

Nothing is sent anywhere: the photo is read on the phone. Files are only downloaded the first
time someone taps Scan quote, then kept on the phone by the service worker (sw.js).
