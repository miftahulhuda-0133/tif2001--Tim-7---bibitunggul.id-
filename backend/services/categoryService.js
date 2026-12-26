const { sanitizeSearchPattern } = require("../utils/sanitize");

let supabase;
try {
  supabase = require("../config/supabaseAdmin");
} catch {
  supabase = require("../config/supabaseClient");
}

const getAllCategories = async () => {
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, slug, description")
    .order("name", { ascending: true });

  if (error) throw error;
  return data || [];
};

const getCategoryById = async (id) => {
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, slug, description")
    .eq("id", Number(id))
    .maybeSingle();

  if (error) throw error;
  return data;
};

/**
 * Resolve either a numeric category_id or a category name/slug into the
 * matching row from public.categories.
 */
const resolveCategory = async ({ categoryId, category } = {}) => {
  if (categoryId !== undefined && categoryId !== null && categoryId !== "") {
    const parsedId = Number(categoryId);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      return null;
    }
    return getCategoryById(parsedId);
  }

  if (category !== undefined && category !== null && String(category).trim()) {
    const clean = sanitizeSearchPattern(String(category));
    if (!clean) return null;
    const slugCandidate = clean
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

    const { data, error } = await supabase
      .from("categories")
      .select("id, name, slug, description")
      .or(`name.ilike.${clean},slug.ilike.${slugCandidate}`)
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data || null;
  }

  return undefined;
};

module.exports = {
  getAllCategories,
  getCategoryById,
  resolveCategory,
};
