import multer from 'multer';

const MAX_PDF_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const storage = multer.memoryStorage();

function pdfFileFilter(_req, file, cb) {
  const isPdfMime = file.mimetype === 'application/pdf';
  const isPdfExt = file.originalname?.toLowerCase().endsWith('.pdf');

  if (!isPdfMime && !isPdfExt) {
    const error = new Error('Only PDF files (.pdf) are allowed for resume uploads.');
    error.statusCode = 400;
    return cb(error, false);
  }

  return cb(null, true);
}

export const resumeUpload = multer({
  storage,
  fileFilter: pdfFileFilter,
  limits: {
    fileSize: MAX_PDF_SIZE_BYTES,
    files: 1,
  },
});
