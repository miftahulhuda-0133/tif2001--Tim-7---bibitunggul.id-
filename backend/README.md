# Dokumentasi Backend — bibitunggul.id

Dokumentasi teknis REST API Express.js + Supabase (PostgreSQL & Cloud Storage) untuk proyek **bibitunggul.id** (TIF2001 Software Development — Tim 7).

---

## 1. Menjalankan Server & Pengujian

```bash
cd backend
npm install
npm test          # Jest + Supertest unit & integration tests
npm run dev       # Jalankan server development (port 5000)
```

Konfigurasi variabel lingkungan tersedia pada [`.env.example`](./.env.example). Jangan pernah meng-commit berkas `.env` asli ke repositori.

---

## 2. Standardisasi Database Supabase (9 Tabel Relasional)

Skema DDL lengkap tersedia pada [`../erd_database/supabase_schema.sql`](../erd_database/supabase_schema.sql):
1. `users` (`id SERIAL PK`, `email UNIQUE`, `role customer|admin`)
2. `categories` (`id SERIAL PK`, `name UNIQUE`, `slug UNIQUE`)
3. `addresses` (`id SERIAL PK`, `user_id FK -> users.id`)
4. `products` (`id SERIAL PK`, `category_id FK -> categories.id`, `slug UNIQUE`, `price`, `stock`, `image_url`, `is_active`)
5. `carts` (`id SERIAL PK`, `user_id FK -> users.id UNIQUE`)
6. `cart_items` (`id SERIAL PK`, `cart_id FK`, `product_id FK`)
7. `orders` (`id SERIAL PK`, `user_id FK`, `address_id FK`, `order_number UNIQUE`, `status`, `total_amount`)
8. `order_items` (`id SERIAL PK`, `order_id FK`, `product_id FK`, `product_name`, `price`, `quantity`, `subtotal`)
9. `reviews` (`id SERIAL PK`, `product_id FK`, `user_id FK`, `rating 1..5`)

Seluruh endpoint produk dan dasbor telah diselaraskan dengan relasi `products.category_id -> categories(id)` melalui PostgREST join (`categories(id, name, slug)`).

---

## 3. Spesifikasi Endpoint API

### A. Categories
| Method | Endpoint | Deskripsi | Akses |
|---|---|---|---|
| `GET` | `/api/categories` | Mengambil seluruh daftar kategori bibit dari Supabase | Publik |

### B. Products CRUD, Pencarian Dinamis, Paginasi & Cloud Upload
| Method | Endpoint | Deskripsi | Akses |
|---|---|---|---|
| `GET` | `/api/products` | Daftar produk dengan relasi kategori, filter, pencarian `ILIKE`, sorting, dan paginasi JSON | Publik |
| `GET` | `/api/products/:id` | Detail produk berdasarkan numeric `id` atau `slug` | Publik |
| `POST` | `/api/products/upload-image` | Upload gambar multipart (`field: image`) via `multer.memoryStorage()` ke Supabase Storage | Admin |
| `POST` | `/api/products` | Tambah produk baru (mendukung `application/json` dan `multipart/form-data`) | Admin |
| `PUT` / `PATCH` | `/api/products/:id` | Perbarui data produk (mendukung `application/json` dan `multipart/form-data`) | Admin |
| `DELETE` | `/api/products/:id` | Hapus produk berdasarkan `id` | Admin |

**Query Parameters `GET /api/products`:**
- `search` / `q` — Pencarian teks dinamis `ILIKE` pada `name` dan `description` (disanitasi).
- `category` / `category_id` — Filter kategori (diresolusi ke `products.category_id` melalui tabel `categories`).
- `minPrice`, `maxPrice`, `inStock=true`, `activeOnly=true`.
- `sortBy` (`id`, `name`, `price`, `stock`, `created_at`), `sortOrder` (`asc` | `desc`).
- `page` & `limit` atau `offset` & `limit` — Paginasi `LIMIT/OFFSET` dengan metadata JSON (`total`, `limit`, `offset`, `page`, `totalPages`, `hasNextPage`, `hasPrevPage`).

**Validasi Keamanan Cloud Media Storage (`middlewares/uploadMiddleware.js` & `services/storageService.js`):**
- Penyimpanan sementara murni di memori (`multer.memoryStorage()`) — tidak menulis file sementara ke disk server.
- Whitelist MIME type: `image/jpeg`, `image/png`, `image/webp`.
- Validasi ekstensi file dan **magic bytes** header buffer untuk mencegah spoofing file non-gambar.
- Batas ukuran file maksimal **5 MB** (`MAX_UPLOAD_SIZE_MB`, mengembalikan HTTP `413` jika terlampaui).
- Target bucket publik: `product-images` di **Supabase Storage**.

### C. Orders CRUD
| Method | Endpoint | Deskripsi | Akses |
|---|---|---|---|
| `GET` | `/api/orders` | Daftar pesanan (filter `status`, `search`, `email`, & paginasi) | Publik / Auth |
| `GET` | `/api/orders/:id` | Detail pesanan berdasarkan `id` atau `order_number` | Publik / Auth |
| `POST` | `/api/orders` | Membuat pesanan baru dan mengurangi stok produk | Publik / Auth |
| `PUT` / `PATCH` | `/api/orders/:id` | Memperbarui status/metode pembayaran pesanan | Admin |
| `DELETE` | `/api/orders/:id` | Menghapus pesanan | Admin |

### D. Dashboard Statistik (`COUNT` & `SUM`)
| Method | Endpoint | Deskripsi | Akses |
|---|---|---|---|
| `GET` | `/api/dashboard` | Agregasi statistik dasbor (produk, stok, nilai inventori, pesanan, pendapatan, user) | Admin |
| `GET` | `/api/dashboard/stats` | Alias endpoint statistik dasbor (mendukung filter `?startDate=&endDate=`) | Admin |

### E. Keamanan & Health Check
- **Sanitasi Input (`middlewares/sanitizeMiddleware.js`, `utils/sanitize.js`):** Mitigasi XSS, null byte, operator injection PostgREST, dan prototype pollution.
- **CORS (`config/corsConfig.js`):** Whitelist berbasis `CORS_ORIGINS` (default dev `localhost:5173`/`3000`/`4173`), menolak origin asing dengan HTTP `403`.
- **Database Pool & Health Check (`config/dbPool.js`, `routes/healthRoutes.js`):**
  - `GET /api/health` — Liveness probe (`?check=db` untuk cek database langsung).
  - `GET /api/health/db` — Readiness probe `pg.Pool` & Supabase REST.
  - `GET /api/health/db/stability` *(Admin)* — Uji beban konkuren pool database.
  - CLI: `npm run verify:db-pool`
