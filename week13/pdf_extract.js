// Created: 2026-12-03 10:36:44
// PDF validation and text extraction for the PDF summary app. Plain
// top-level functions loaded via <script> tag, no DOM access, no module
// system. Requires pdf.js (pdfjs-dist 3.11.174 UMD) to expose window.pdfjsLib.

const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024;
const MAX_PAGES = 100;
const MIN_TEXT_CHARS = 50;
const PDFJS_WORKER_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';

function createPdfError(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}

function validatePdfFile(file) {
  if (!file) {
    throw createPdfError('NO_FILE', '파일을 선택하세요.');
  }
  const name = typeof file.name === 'string' ? file.name : '';
  if (!/\.pdf$/i.test(name) && file.type !== 'application/pdf') {
    throw createPdfError('NOT_PDF', 'PDF 파일만 업로드할 수 있습니다.');
  }
  if (file.size === 0) {
    throw createPdfError('EMPTY_FILE', '빈 파일입니다. 다른 PDF를 선택하세요.');
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw createPdfError('FILE_TOO_LARGE', `PDF 파일 크기는 최대 20MB까지 가능합니다. (현재: ${mb}MB)`);
  }
}

function normalizePageText(raw) {
  return raw
    .replace(/\r/g, '')
    .replace(/[ \t\f\v ]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Maps a pdf.js failure to a coded error; errors already coded by this
// module pass through untouched.
function toPdfError(err) {
  if (err && err.code && typeof err.code === 'string') return err;
  const name = err && err.name;
  // The CDN worker script failed to load (partial block/outage): same remedy as a missing library.
  if (err && typeof err.message === 'string' && /fake worker failed/i.test(err.message)) {
    return createPdfError('PDFJS_NOT_LOADED', 'PDF 처리 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 새로고침하세요.');
  }
  if (name === 'PasswordException') {
    return createPdfError('PDF_PASSWORD', '암호로 보호된 PDF는 지원하지 않습니다. 암호를 해제한 뒤 다시 올려 주세요.');
  }
  if (name === 'InvalidPDFException' || name === 'MissingPDFException' || name === 'UnexpectedResponseException') {
    return createPdfError('PDF_CORRUPT', 'PDF 파일이 손상되었거나 올바른 PDF 형식이 아닙니다.');
  }
  return createPdfError('PDF_READ_FAILED', 'PDF를 읽는 중 오류가 발생했습니다.');
}

async function extractPdfText(file, onProgress) {
  validatePdfFile(file);

  const lib = window.pdfjsLib;
  if (!lib) {
    throw createPdfError('PDFJS_NOT_LOADED', 'PDF 처리 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 새로고침하세요.');
  }
  if (!lib.GlobalWorkerOptions.workerSrc) {
    lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
  }

  let loadingTask = null;
  let pdfDocument = null;
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    loadingTask = lib.getDocument({ data });
    pdfDocument = await loadingTask.promise;

    const pageCount = pdfDocument.numPages;
    if (pageCount > MAX_PAGES) {
      throw createPdfError('TOO_MANY_PAGES', `PDF는 최대 100쪽까지 요약할 수 있습니다. (현재: ${pageCount}쪽)`);
    }

    const pages = [];
    for (let i = 1; i <= pageCount; i++) {
      const page = await pdfDocument.getPage(i);
      const content = await page.getTextContent();
      let raw = '';
      for (const item of content.items) {
        if (typeof item.str !== 'string') continue;
        raw += item.str + (item.hasEOL ? '\n' : ' ');
      }
      pages.push(normalizePageText(raw));
      page.cleanup();
      if (typeof onProgress === 'function') {
        try {
          onProgress({ current: i, total: pageCount });
        } catch (cbErr) {
          console.error('onProgress callback failed', cbErr);
        }
      }
    }

    const text = pages.join('\n\n');
    if (text.replace(/\s/g, '').length < MIN_TEXT_CHARS) {
      throw createPdfError('NO_TEXT', '이 PDF에서 텍스트를 찾을 수 없습니다. 스캔한 이미지로만 된 PDF는 지원하지 않습니다.');
    }

    return {
      fileName: file.name,
      pageCount,
      pages,
      text,
      charCount: text.length
    };
  } catch (err) {
    const coded = toPdfError(err);
    if (coded.code === 'PDF_READ_FAILED') console.error('PDF extraction failed', err);
    throw coded;
  } finally {
    try {
      if (pdfDocument) await pdfDocument.destroy();
      else if (loadingTask) await loadingTask.destroy();
    } catch (destroyErr) {
      console.error('PDF cleanup failed', destroyErr);
    }
  }
}
