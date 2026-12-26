const { parsePagination, buildPaginationMeta } = require("../utils/pagination");
const { sanitizeSearchPattern } = require("../utils/sanitize");
const categoryService = require("./categoryService");

let supabase;
try {
  supabase = require("../config/supabaseAdmin");
} catch {
  supabase = require("../config/supabaseClient");
}

const ALLOWED_SORT_COLUMNS = new Set(["id", "name", "price", "stock", "created_at"]);
const PRODUCT_SELECT_FIELDS = "*, categories(id, name, slug)";

/**
 * Normalize a product row from Supabase so consumers receive both normalized
 * relational fields (category_id, categories) and flat convenience fields
 * (category, category_slug).
 */
function formatProduct(row) {
  if (!row) return null;
  const relCategory = row.categories || null;
  return {
    ...row,
    category_id: row.category_id ?? relCategory?.id ?? null,
    category: relCategory?.name ?? row.category ?? null,
    category_slug: relCategory?.slug ?? row.category_slug ?? null,
  };
}

function buildSlug(name, customSlug) {
  const base = (customSlug || name || "bibit")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return `${base || "bibit"}-${Date.now()}`;
}

async function resolveCategoryIdForWrite({ category_id, category }) {
  if (category_id !== undefined || (category !== undefined && String(category).trim() !== "")) {
    const resolved = await categoryService.resolveCategory({
      categoryId: category_id,
      category,
    });

    if (resolved === null) {
      const err = new Error(`Kategori '${category ?? category_id}' tidak ditemukan`);
      err.statusCode = 400;
      throw err;
    }

    return resolved ? resolved.id : undefined;
  }

  return undefined;
}

const getAllProducts = async (filters = {}) => {
  const {
    category,
    category_id,
    search,
    q,
    minPrice,
    maxPrice,
    inStock,
    activeOnly,
    sortBy = "id",
    sortOrder = "desc",
    page,
    limit,
    offset,
  } = filters;

  const pagination = parsePagination({ page, limit, offset });
  const orderColumn = ALLOWED_SORT_COLUMNS.has(sortBy) ? sortBy : "id";
  const ascending = String(sortOrder).toLowerCase() === "asc";

  let resolvedCategoryId = null;
  const hasCategoryFilter =
    (category_id !== undefined && category_id !== "") ||
    (category !== undefined && String(category).trim() !== "");

  if (hasCategoryFilter) {
    const matchedCategory = await categoryService.resolveCategory({
      categoryId: category_id,
      category,
    });
    if (!matchedCategory) {
      return {
        data: [],
        pagination: buildPaginationMeta({
          total: 0,
          page: pagination.page,
          limit: pagination.limit,
          offset: pagination.offset,
        }),
      };
    }
    resolvedCategoryId = matchedCategory.id;
  }

  let query = supabase
    .from("products")
    .select(PRODUCT_SELECT_FIELDS, { count: "exact" })
    .order(orderColumn, { ascending });

  if (resolvedCategoryId !== null) {
    query = query.eq("category_id", resolvedCategoryId);
  }

  const safeSearch = sanitizeSearchPattern(search ?? q ?? "");
  if (safeSearch) {
    query = query.or(`name.ilike.%${safeSearch}%,description.ilike.%${safeSearch}%`);
  }

  if (minPrice !== undefined && minPrice !== "" && !Number.isNaN(Number(minPrice))) {
    query = query.gte("price", Number(minPrice));
  }

  if (maxPrice !== undefined && maxPrice !== "" && !Number.isNaN(Number(maxPrice))) {
    query = query.lte("price", Number(maxPrice));
  }

  if (inStock === "true" || inStock === true) {
    query = query.gt("stock", 0);
  }

  if (activeOnly === "true" || activeOnly === true) {
    query = query.eq("is_active", true);
  }

  query = query.range(pagination.from, pagination.to);

  const { data, count, error } = await query;
  if (error) throw error;

  const rows = (data || []).map(formatProduct);
  const total = count !== null && count !== undefined ? count : rows.length;

  return {
    data: rows,
    pagination: buildPaginationMeta({
      total,
      page: pagination.page,
      limit: pagination.limit,
      offset: pagination.offset,
    }),
  };
};

const getProductById = async (id) => {
  const isNumeric = /^\d+$/.test(String(id));
  const column = isNumeric ? "id" : "slug";
  const value = isNumeric ? Number(id) : String(id);

  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT_FIELDS)
    .eq(column, value)
    .maybeSingle();

  if (error) throw error;
  return formatProduct(data);
};

const createProduct = async (productData) => {
  const resolvedCategoryId = await resolveCategoryIdForWrite({
    category_id: productData.category_id,
    category: productData.category,
  });

  const payload = {
    name: productData.name,
    slug: buildSlug(productData.name, productData.slug),
    description: productData.description ?? null,
    price: productData.price,
    stock: productData.stock ?? 0,
    image_url: productData.image_url || null,
    is_active: productData.is_active !== undefined ? Boolean(productData.is_active) : true,
  };

  if (resolvedCategoryId !== undefined) {
    payload.category_id = resolvedCategoryId;
  }

  const { data, error } = await supabase
    .from("products")
    .insert([payload])
    .select(PRODUCT_SELECT_FIELDS)
    .single();

  if (error) throw error;
  return formatProduct(data);
};

const updateProduct = async (id, productData) => {
  const resolvedCategoryId = await resolveCategoryIdForWrite({
    category_id: productData.category_id,
    category: productData.category,
  });

  const allowedPayload = {
    name: productData.name,
    description: productData.description,
    price: productData.price,
    stock: productData.stock,
    image_url: productData.image_url,
    is_active: productData.is_active,
    category_id: resolvedCategoryId,
  };

  const cleanData = Object.fromEntries(
    Object.entries(allowedPayload).filter(([_, v]) => v !== undefined)
  );

  const { data, error } = await supabase
    .from("products")
    .update(cleanData)
    .eq("id", id)
    .select(PRODUCT_SELECT_FIELDS)
    .maybeSingle();

  if (error) throw error;
  return formatProduct(data);
};

const deleteProduct = async (id) => {
  const { data, error } = await supabase
    .from("products")
    .delete()
    .eq("id", id)
    .select("id, name, slug, image_url")
    .maybeSingle();

  if (error) throw error;
  return data;
};

module.exports = {
  PRODUCT_SELECT_FIELDS,
  formatProduct,
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};
