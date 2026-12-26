const request = require("supertest");

const mockListBuckets = jest.fn();
const mockCreateBucket = jest.fn();
const mockUpload = jest.fn();
const mockGetPublicUrl = jest.fn();
const mockRemove = jest.fn();

const mockSupabaseStorage = {
  listBuckets: mockListBuckets,
  createBucket: mockCreateBucket,
  from: jest.fn(() => ({
    upload: mockUpload,
    getPublicUrl: mockGetPublicUrl,
    remove: mockRemove,
  })),
};

const mockSupabase = {
  from: jest.fn(() => {
    const builder = {
      select: jest.fn(() => builder),
      insert: jest.fn(() => builder),
      update: jest.fn(() => builder),
      eq: jest.fn(() => builder),
      or: jest.fn(() => builder),
      limit: jest.fn(() => builder),
      single: jest.fn(() =>
        Promise.resolve({
          data: {
            id: 25,
            name: "Bibit Cabai Upload",
            price: 12000,
            stock: 30,
            category_id: 2,
            image_url:
              "https://example.supabase.co/storage/v1/object/public/product-images/products/cabai.png",
            categories: { id: 2, name: "Sayuran", slug: "sayuran" },
          },
          error: null,
        })
      ),
      maybeSingle: jest.fn(() =>
        Promise.resolve({
          data: { id: 2, name: "Sayuran", slug: "sayuran" },
          error: null,
        })
      ),
    };
    return builder;
  }),
  storage: mockSupabaseStorage,
};

const mockGetUser = jest.fn();

jest.mock("../config/supabaseAdmin", () => mockSupabase);
jest.mock("../config/supabaseClient", () => mockSupabase);
jest.mock("../config/supabase", () => ({
  auth: { getUser: mockGetUser },
}));

const app = require("../app");
const {
  hasValidImageMagicBytes,
  MAX_UPLOAD_SIZE_BYTES,
} = require("../middlewares/uploadMiddleware");
const { sanitizeBaseFilename } = require("../services/storageService");

// Valid minimal magic-byte buffers for PNG, JPEG, and WebP
const VALID_PNG_BUFFER = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(32, 0x01),
]);
const VALID_JPEG_BUFFER = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.alloc(32, 0x02),
]);
const VALID_WEBP_BUFFER = Buffer.concat([
  Buffer.from("RIFF", "ascii"),
  Buffer.alloc(4, 0x00),
  Buffer.from("WEBP", "ascii"),
  Buffer.alloc(20, 0x03),
]);

describe("Cloud Media Storage Multipart Upload (Memory Buffer -> Supabase Storage)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockListBuckets.mockResolvedValue({
      data: [{ id: "product-images", name: "product-images", public: true }],
      error: null,
    });
    mockCreateBucket.mockResolvedValue({ data: { name: "product-images" }, error: null });
    mockUpload.mockResolvedValue({ data: { path: "products/test.png" }, error: null });
    mockGetPublicUrl.mockImplementation((objPath) => ({
      data: {
        publicUrl: `https://example.supabase.co/storage/v1/object/public/product-images/${objPath}`,
      },
    }));
  });

  test("validasi magic bytes mengenali JPEG, PNG, WebP dan menolak buffer palsu", () => {
    expect(hasValidImageMagicBytes(VALID_JPEG_BUFFER, "image/jpeg")).toBe(true);
    expect(hasValidImageMagicBytes(VALID_PNG_BUFFER, "image/png")).toBe(true);
    expect(hasValidImageMagicBytes(VALID_WEBP_BUFFER, "image/webp")).toBe(true);
    expect(hasValidImageMagicBytes(Buffer.from("<script>alert(1)</script>"), "image/png")).toBe(
      false
    );
    expect(sanitizeBaseFilename("../../Bibit Cabai!! (Baru).png")).toBe("bibit-cabai-baru");
  });

  test("POST /api/products/upload-image menolak akses tanpa token (401) dan non-admin (403)", async () => {
    const noTokenRes = await request(app)
      .post("/api/products/upload-image")
      .attach("image", VALID_PNG_BUFFER, { filename: "cabai.png", contentType: "image/png" });
    expect(noTokenRes.status).toBe(401);

    mockGetUser.mockResolvedValueOnce({
      data: {
        user: {
          id: "cust-1",
          email: "pembeli@example.com",
          role: "customer",
          app_metadata: { role: "customer" },
        },
      },
      error: null,
    });

    const nonAdminRes = await request(app)
      .post("/api/products/upload-image")
      .set("Authorization", "Bearer real-cust-token")
      .attach("image", VALID_PNG_BUFFER, { filename: "cabai.png", contentType: "image/png" });
    expect(nonAdminRes.status).toBe(403);
  });

  test("POST /api/products/upload-image menolak request tanpa file (400)", async () => {
    const res = await request(app)
      .post("/api/products/upload-image")
      .set("Authorization", "Bearer admin-token-test");

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test("POST /api/products/upload-image menolak MIME type tidak diizinkan (400)", async () => {
    const res = await request(app)
      .post("/api/products/upload-image")
      .set("Authorization", "Bearer admin-token-test")
      .attach("image", Buffer.from("malicious content"), {
        filename: "payload.txt",
        contentType: "text/plain",
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Tipe file tidak diizinkan/i);
    expect(mockUpload).not.toHaveBeenCalled();
  });

  test("POST /api/products/upload-image menolak file palsu dengan magic bytes tidak sesuai (400)", async () => {
    const fakePng = Buffer.from("<!DOCTYPE html><html>fake</html>");
    const res = await request(app)
      .post("/api/products/upload-image")
      .set("Authorization", "Bearer admin-token-test")
      .attach("image", fakePng, { filename: "fake.png", contentType: "image/png" });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/signature/i);
    expect(mockUpload).not.toHaveBeenCalled();
  });

  test("POST /api/products/upload-image menolak file melebihi batas ukuran 5MB (413)", async () => {
    const oversized = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      Buffer.alloc(MAX_UPLOAD_SIZE_BYTES + 1024, 0x00),
    ]);

    const res = await request(app)
      .post("/api/products/upload-image")
      .set("Authorization", "Bearer admin-token-test")
      .attach("image", oversized, { filename: "terlalu-besar.jpg", contentType: "image/jpeg" });

    expect(res.status).toBe(413);
    expect(res.body.message).toMatch(/melebihi batas/i);
    expect(mockUpload).not.toHaveBeenCalled();
  });

  test("POST /api/products/upload-image berhasil mengunggah buffer gambar valid ke bucket Supabase Storage (201)", async () => {
    const res = await request(app)
      .post("/api/products/upload-image")
      .set("Authorization", "Bearer admin-token-test")
      .attach("image", VALID_JPEG_BUFFER, {
        filename: "Bibit Cabai Segar.jpg",
        contentType: "image/jpeg",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.bucket).toBe("product-images");
    expect(res.body.data.contentType).toBe("image/jpeg");
    expect(res.body.data.publicUrl).toMatch(
      /^https:\/\/example\.supabase\.co\/storage\/v1\/object\/public\/product-images\/products\/bibit-cabai-segar-\d+-[a-f0-9]+\.jpg$/
    );
    expect(mockUpload).toHaveBeenCalledTimes(1);
    expect(Buffer.isBuffer(mockUpload.mock.calls[0][1])).toBe(true);
  });

  test("POST /api/products mendukung multipart/form-data (upload gambar + simpan produk)", async () => {
    const res = await request(app)
      .post("/api/products")
      .set("Authorization", "Bearer admin-token-test")
      .field("name", "Bibit Cabai Upload")
      .field("price", "12000")
      .field("stock", "30")
      .field("category", "Sayuran")
      .attach("image", VALID_PNG_BUFFER, {
        filename: "cabai.png",
        contentType: "image/png",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(mockUpload).toHaveBeenCalledTimes(1);
    expect(res.body.data.image_url).toContain("product-images");
  });
});
