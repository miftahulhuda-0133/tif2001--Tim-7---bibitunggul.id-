const crypto = require("crypto");
const path = require("path");
const { ALLOWED_MIME_TYPES, MAX_UPLOAD_SIZE_BYTES } = require("../middlewares/uploadMiddleware");

let supabaseAdmin;
try {
  supabaseAdmin = require("../config/supabaseAdmin");
} catch {
  supabaseAdmin = require("../config/supabaseClient");
}

const DEFAULT_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || "product-images";

const MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

function sanitizeBaseFilename(originalName) {
  const parsed = path.basename(originalName || "produk", path.extname(originalName || ""));
  const slug = parsed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);
  return slug || "produk";
}

function buildStorageObjectPath({ originalName, mimeType, folder = "products" }) {
  const safeFolder = String(folder || "products").replace(/[^a-z0-9/_-]/gi, "");
  const safeBase = sanitizeBaseFilename(originalName);
  const ext = MIME_TO_EXT[mimeType] || ".bin";
  const unique = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  return `${safeFolder}/${safeBase}-${unique}${ext}`;
}

async function ensureBucketExists(bucketName = DEFAULT_BUCKET) {
  const { data: buckets, error: listError } = await supabaseAdmin.storage.listBuckets();
  if (listError) {
    throw new Error(`Gagal memeriksa bucket Supabase Storage: ${listError.message}`);
  }

  const exists = (buckets || []).some((b) => b.name === bucketName || b.id === bucketName);
  if (exists) {
    return { bucket: bucketName, created: false };
  }

  const { error: createError } = await supabaseAdmin.storage.createBucket(bucketName, {
    public: true,
    fileSizeLimit: MAX_UPLOAD_SIZE_BYTES,
    allowedMimeTypes: ALLOWED_MIME_TYPES,
  });

  if (createError && !/already exists/i.test(createError.message)) {
    throw new Error(`Gagal membuat bucket '${bucketName}': ${createError.message}`);
  }

  return { bucket: bucketName, created: true };
}

async function uploadProductImage({
  buffer,
  originalName,
  mimeType,
  folder = "products",
  bucketName = DEFAULT_BUCKET,
}) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    const err = new Error("Buffer berkas gambar kosong atau tidak valid");
    err.statusCode = 400;
    throw err;
  }

  if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
    const err = new Error(`MIME type tidak didukung: ${mimeType}`);
    err.statusCode = 400;
    throw err;
  }

  if (buffer.length > MAX_UPLOAD_SIZE_BYTES) {
    const err = new Error("Ukuran buffer melebihi batas maksimal unggahan");
    err.statusCode = 413;
    throw err;
  }

  await ensureBucketExists(bucketName);

  const objectPath = buildStorageObjectPath({ originalName, mimeType, folder });

  const { error: uploadError } = await supabaseAdmin.storage
    .from(bucketName)
    .upload(objectPath, buffer, {
      contentType: mimeType,
      upsert: false,
      cacheControl: "3600",
    });

  if (uploadError) {
    throw new Error(`Gagal mengunggah gambar ke Supabase Storage: ${uploadError.message}`);
  }

  const { data: urlData } = supabaseAdmin.storage.from(bucketName).getPublicUrl(objectPath);

  return {
    bucket: bucketName,
    path: objectPath,
    publicUrl: urlData.publicUrl,
    image_url: urlData.publicUrl,
    contentType: mimeType,
    size: buffer.length,
  };
}

async function deleteProductImage(objectPath, bucketName = DEFAULT_BUCKET) {
  if (!objectPath) return null;
  const { data, error } = await supabaseAdmin.storage.from(bucketName).remove([objectPath]);
  if (error) {
    throw new Error(`Gagal menghapus berkas dari Supabase Storage: ${error.message}`);
  }
  return data;
}

module.exports = {
  DEFAULT_BUCKET,
  sanitizeBaseFilename,
  buildStorageObjectPath,
  ensureBucketExists,
  uploadProductImage,
  deleteProductImage,
};
