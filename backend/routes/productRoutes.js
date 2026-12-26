const express = require("express");
const router = express.Router();

const verifyAuth = require("../middlewares/verifyAuth");
const verifyAdmin = require("../middlewares/verifyAdmin");
const {
  uploadProductImageMiddleware,
  optionalProductImageUpload,
} = require("../middlewares/uploadMiddleware");
const {
  getProducts,
  getProductById,
  uploadProductImage,
  createProduct,
  updateProduct,
  deleteProduct,
} = require("../controllers/productController");

// Public routes
router.get("/", getProducts);
router.get("/:id", getProductById);

// Admin only routes (register static /upload-image before /:id)
router.post(
  "/upload-image",
  verifyAuth,
  verifyAdmin,
  uploadProductImageMiddleware,
  uploadProductImage
);
router.post("/", verifyAuth, verifyAdmin, optionalProductImageUpload, createProduct);
router.put("/:id", verifyAuth, verifyAdmin, optionalProductImageUpload, updateProduct);
router.patch("/:id", verifyAuth, verifyAdmin, optionalProductImageUpload, updateProduct);
router.delete("/:id", verifyAuth, verifyAdmin, deleteProduct);

module.exports = router;
