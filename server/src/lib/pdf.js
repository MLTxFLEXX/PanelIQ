import { createRequire } from 'node:module';

// Load pdf-parse's core parser directly to avoid its index.js self-test
// fixture lookup bug when imported in ESM environments.
const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse/lib/pdf-parse.js');

const PDF_MAGIC_BYTES = Buffer.from('%PDF-');
const MAX_RESUME_CHARS = 30000;

/**
 * Normalize raw PDF text while preserving meaningful line breaks for
 * downstream AI prompt injection (resume defense & tailoring).
 */
function cleanExtractedText(rawText) {
  return rawText
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
    .slice(0, MAX_RESUME_CHARS);
}

/**
 * Validate PDF signature and extract plain text from an uploaded Buffer.
 */
export async function extractPdfText(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5) {
    const error = new Error('Uploaded file is empty or corrupted.');
    error.statusCode = 400;
    throw error;
  }

  if (!buffer.subarray(0, 5).equals(PDF_MAGIC_BYTES)) {
    const error = new Error('Invalid PDF file. Please upload a standard PDF document.');
    error.statusCode = 400;
    throw error;
  }

  let parsed;
  try {
    // Convert Node Buffer to a plain Uint8Array copy so pdf-parse's bundled pdf.js
    // handles byte offsets reliably under Node 22/24+.
    parsed = await pdfParse(new Uint8Array(buffer));
  } catch (cause) {
    const error = new Error('Could not parse PDF content. Ensure the file is not password-protected or corrupted.');
    error.statusCode = 422;
    error.cause = cause;
    throw error;
  }

  const text = cleanExtractedText(parsed?.text || '');
  if (text.length < 20) {
    const error = new Error(
      'No readable text was found in this PDF. Please upload a text-based PDF (not a scanned image).'
    );
    error.statusCode = 422;
    throw error;
  }

  return {
    text,
    pageCount: parsed.numpages || 1,
  };
}
