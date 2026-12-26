const request = require("supertest");

const mockQueryCalls = [];
let mockQueryResponse = { data: [], count: 0, error: null };
let mockCategoryResponse = { data: null, error: null };

function createQueryBuilder(table) {
  const resolveTable = () => {
    if (table === "categories") {
      return Promise.resolve(mockCategoryResponse);
    }
    return Promise.resolve(mockQueryResponse);
  };

  const builder = {
    select: jest.fn((...args) => {
      mockQueryCalls.push([table, "select", ...args]);
      return builder;
    }),
    insert: jest.fn((...args) => {
      mockQueryCalls.push([table, "insert", ...args]);
      return builder;
    }),
    update: jest.fn((...args) => {
      mockQueryCalls.push([table, "update", ...args]);
      return builder;
    }),
    delete: jest.fn((...args) => {
      mockQueryCalls.push([table, "delete", ...args]);
      return builder;
    }),
    eq: jest.fn((...args) => {
      mockQueryCalls.push([table, "eq", ...args]);
      return builder;
    }),
    ilike: jest.fn((...args) => {
      mockQueryCalls.push([table, "ilike", ...args]);
      return builder;
    }),
    or: jest.fn((...args) => {
      mockQueryCalls.push([table, "or", ...args]);
      return builder;
    }),
    gte: jest.fn((...args) => {
      mockQueryCalls.push([table, "gte", ...args]);
      return builder;
    }),
    lte: jest.fn((...args) => {
      mockQueryCalls.push([table, "lte", ...args]);
      return builder;
    }),
    gt: jest.fn((...args) => {
      mockQueryCalls.push([table, "gt", ...args]);
      return builder;
    }),
    limit: jest.fn((...args) => {
      mockQueryCalls.push([table, "limit", ...args]);
      return builder;
    }),
    order: jest.fn((...args) => {
      mockQueryCalls.push([table, "order", ...args]);
      return builder;
    }),
    range: jest.fn((...args) => {
      mockQueryCalls.push([table, "range", ...args]);
      return builder;
    }),
    single: jest.fn(() => resolveTable()),
    maybeSingle: jest.fn(() => resolveTable()),
    then: (resolve, reject) => resolveTable().then(resolve, reject),
  };
  return builder;
}

const mockSupabase = {
  from: jest.fn((table) => {
    mockQueryCalls.push([table, "from"]);
    return createQueryBuilder(table);
  }),
};

jest.mock("../config/supabaseAdmin", () => mockSupabase);
jest.mock("../config/supabaseClient", () => mockSupabase);
jest.mock("../config/supabase", () => ({
  auth: { getUser: jest.fn() },
}));

const app = require("../app");

describe("Products CRUD, Category FK Join, Dynamic Query (ILIKE, LIMIT/OFFSET), & Pagination JSON", () => {
  beforeEach(() => {
    mockQueryCalls.length = 0;
    mockQueryResponse = { data: [], count: 0, error: null };
    mockCategoryResponse = { data: null, error: null };
    jest.clearAllMocks();
  });

  test("GET /api/products mengembalikan data relasi kategori beserta metadata paginasi JSON", async () => {
    mockQueryResponse = {
      data: [
        {
          id: 3,
          category_id: 2,
          name: "Bibit Tomat Unggul",
          price: 7000,
          stock: 50,
          categories: { id: 2, name: "Sayuran", slug: "sayuran" },
        },
        {
          id: 2,
          category_id: 2,
          name: "Bibit Cabai Rawit",
          price: 5000,
          stock: 45,
          categories: { id: 2, name: "Sayuran", slug: "sayuran" },
        },
      ],
      count: 12,
      error: null,
    };

    const res = await request(app).get("/api/products?page=2&limit=2");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0].category).toBe("Sayuran");
    expect(res.body.data[0].category_slug).toBe("sayuran");
    expect(res.body.pagination).toEqual({
      total: 12,
      limit: 2,
      offset: 2,
      page: 2,
      totalPages: 6,
      hasNextPage: true,
      hasPrevPage: true,
    });
    expect(mockQueryCalls).toContainEqual([
      "products",
      "select",
      "*, categories(id, name, slug)",
      { count: "exact" },
    ]);
    expect(mockQueryCalls).toContainEqual(["products", "range", 2, 3]);
  });

  test("GET /api/products mendukung kueri dinamis ILIKE, filter kategori via FK, dan LIMIT/OFFSET langsung", async () => {
    mockCategoryResponse = {
      data: { id: 1, name: "Buah", slug: "buah" },
      error: null,
    };
    mockQueryResponse = {
      data: [
        {
          id: 1,
          category_id: 1,
          name: "Bibit Jeruk Santang",
          price: 25000,
          stock: 10,
          categories: { id: 1, name: "Buah", slug: "buah" },
        },
      ],
      count: 1,
      error: null,
    };

    const res = await request(app).get(
      "/api/products?search=jeruk&category=buah&minPrice=10000&maxPrice=30000&inStock=true&sortBy=price&sortOrder=asc&limit=5&offset=10"
    );

    expect(res.status).toBe(200);
    expect(res.body.pagination).toEqual({
      total: 1,
      limit: 5,
      offset: 10,
      page: 3,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: true,
    });
    expect(mockQueryCalls).toContainEqual(["products", "eq", "category_id", 1]);
    expect(mockQueryCalls).toContainEqual([
      "products",
      "or",
      "name.ilike.%jeruk%,description.ilike.%jeruk%",
    ]);
    expect(mockQueryCalls).toContainEqual(["products", "gte", "price", 10000]);
    expect(mockQueryCalls).toContainEqual(["products", "lte", "price", 30000]);
    expect(mockQueryCalls).toContainEqual(["products", "gt", "stock", 0]);
    expect(mockQueryCalls).toContainEqual(["products", "order", "price", { ascending: true }]);
    expect(mockQueryCalls).toContainEqual(["products", "range", 10, 14]);
  });

  test("GET /api/products mengembalikan array kosong jika filter kategori tidak ada di DB", async () => {
    mockCategoryResponse = { data: null, error: null };

    const res = await request(app).get("/api/products?category=tidak-ada");

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.pagination.total).toBe(0);
    expect(res.body.pagination.totalPages).toBe(0);
  });

  test("GET /api/categories mengembalikan daftar kategori dari Supabase", async () => {
    mockCategoryResponse = {
      data: [
        { id: 1, name: "Buah", slug: "buah" },
        { id: 2, name: "Sayuran", slug: "sayuran" },
      ],
      error: null,
    };

    const res = await request(app).get("/api/categories");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(2);
  });

  test("GET /api/products/:id mengembalikan 404 jika produk tidak ditemukan", async () => {
    mockQueryResponse = { data: null, error: null };

    const res = await request(app).get("/api/products/999");

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  test("POST /api/products memvalidasi input, meresolusi category -> category_id, dan membuat produk baru", async () => {
    const invalidRes = await request(app)
      .post("/api/products")
      .set("Authorization", "Bearer admin-token-test")
      .send({ name: "", price: -10 });
    expect(invalidRes.status).toBe(400);

    mockCategoryResponse = { data: { id: 1, name: "Buah", slug: "buah" }, error: null };
    mockQueryResponse = {
      data: {
        id: 10,
        category_id: 1,
        name: "Bibit Durian Musang King",
        price: 75000,
        stock: 15,
        categories: { id: 1, name: "Buah", slug: "buah" },
      },
      error: null,
    };

    const res = await request(app)
      .post("/api/products")
      .set("Authorization", "Bearer admin-token-test")
      .send({
        name: "Bibit Durian Musang King",
        price: 75000,
        stock: 15,
        category: "Buah",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.category_id).toBe(1);
    expect(res.body.data.category).toBe("Buah");

    const insertCall = mockQueryCalls.find((call) => call[0] === "products" && call[1] === "insert");
    expect(insertCall[2][0].category_id).toBe(1);
    expect(insertCall[2][0]).not.toHaveProperty("category");
  });

  test("POST /api/products menolak kategori tidak dikenal dengan status 400", async () => {
    mockCategoryResponse = { data: null, error: null };

    const res = await request(app)
      .post("/api/products")
      .set("Authorization", "Bearer admin-token-test")
      .send({ name: "Bibit Misterius", price: 15000, category: "KategoriFiktif" });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test("PUT /api/products/:id dan PATCH /api/products/:id memperbarui produk", async () => {
    mockQueryResponse = {
      data: { id: 10, name: "Bibit Durian Updated", price: 80000, stock: 20 },
      error: null,
    };

    const putRes = await request(app)
      .put("/api/products/10")
      .set("Authorization", "Bearer admin-token-test")
      .send({ name: "Bibit Durian Updated", price: 80000 });

    expect(putRes.status).toBe(200);
    expect(putRes.body.data.price).toBe(80000);

    const patchRes = await request(app)
      .patch("/api/products/10")
      .set("Authorization", "Bearer admin-token-test")
      .send({ stock: 20 });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.stock).toBe(20);
  });

  test("DELETE /api/products/:id mengembalikan 404 jika tidak ditemukan dan 200 jika berhasil", async () => {
    mockQueryResponse = { data: null, error: null };
    const notFoundRes = await request(app)
      .delete("/api/products/999")
      .set("Authorization", "Bearer admin-token-test");
    expect(notFoundRes.status).toBe(404);

    mockQueryResponse = { data: { id: 10, name: "Bibit Durian Updated" }, error: null };
    const okRes = await request(app)
      .delete("/api/products/10")
      .set("Authorization", "Bearer admin-token-test");
    expect(okRes.status).toBe(200);
    expect(okRes.body.success).toBe(true);
  });
});
