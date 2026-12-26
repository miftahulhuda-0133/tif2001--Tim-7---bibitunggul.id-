const path = require("path");
const multer = require("multer");

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

const MAX_FILE_SIZE_MB = Number(process.env.MAX_UPLOAD_SIZE_MB) || 5;
const MAX_UPLOAD_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

function hasValidImageMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;

  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimeType === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }

  if (mimeType === "image/webp") {
    const riff = buffer.subarray(0, 4).toString("ascii");
    const webp = buffer.subarray(8, 12).toString("ascii");
    return riff === "RIFF" && webp === "WEBP";
  }

  return false;
}

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_UPLOAD_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      const err = new Error(
        `Tipe file tidak diizinkan (${file.mimetype}). Hanya JPEG, PNG, dan WebP yang diterima.`
      );
      err.statusCode = 400;
      return cb(err, false);
    }

    if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
      const err = new Error(
        `Ekstensi file tidak diizinkan (${ext}). Gunakan .jpg, .jpeg, .png, atau .webp.`
      );
      err.statusCode = 400;
      return cb(err, false);
    }

    cb(null, true);
  },
});

function handleMulterError(err, res, next) {
  if (!err) return next();

  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        success: false,
        message: `Ukuran file melebihi batas maksimal ${MAX_FILE_SIZE_MB}MB`,
      });
    }
    return res.status(400).json({
      success: false,
      message: `Gagal memproses unggahan berkas: ${err.message}`,
    });
  }

  const statusCode = err.statusCode || 400;
  return res.status(statusCode).json({
    success: false,
    message: err.message || "Berkas tidak valid",
  });
}

function validateFileBuffer(req, res, next) {
  if (!req.file) return next();

  if (!hasValidImageMagicBytes(req.file.buffer, req.file.mimetype)) {
    return res.status(400).json({
      success: false,
      message: "Isi berkas tidak sesuai dengan signature format gambar (JPEG/PNG/WebP)",
    });
  }

  return next();
}

const uploadProductImageMiddleware = (req, res, next) => {
  upload.single("image")(req, res, (err) => {
    if (err) return handleMulterError(err, res, next);
    return validateFileBuffer(req, res, next);
  });
};

const optionalProductImageUpload = (req, res, next) => {
  const contentType = req.headers["content-type"] || "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return next();
  }
  return uploadProductImageMiddleware(req, res, next);
};

module.exports = {
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE_MB,
  MAX_UPLOAD_SIZE_BYTES,
  hasValidImageMagicBytes,
  uploadProductImageMiddleware,
  optionalProductImageUpload,
};
