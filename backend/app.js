const express = require("express");
const cors = require("cors");
const { corsOptions } = require("./config/corsConfig");
const sanitizeMiddleware = require("./middlewares/sanitizeMiddleware");
const productRoutes = require("./routes/productRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const authRoutes = require("./routes/authRoutes");
const orderRoutes = require("./routes/orderRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const healthRoutes = require("./routes/healthRoutes");
const errorMiddleware = require("./middlewares/errorMiddleware");

const app = express();

app.use(cors(corsOptions));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(sanitizeMiddleware);

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "API Bibit Tanaman berjalan",
  });
});

app.use("/api/products", productRoutes);
app.use("/api/categories", categoryRoutes);
// Routes metadata layanan API
app.get("/api/meta", (req, res) => {
  res.status(200).json({
    success: true,
    service: "bibitunggul-api",
    version: "1.0.0",
    sprint: "Sprint 2 - T6",
    deployment: {
      platform: "Vercel Serverless",
      healthCheck: "/api/health",
      databaseHealth: "/api/health/db",
    },
  });
});
// Routes autentikasi
app.use("/api/auth", authRoutes);
// Routes pesanan (orders)
app.use("/api/orders", orderRoutes);
// Routes agregasi statistik dasbor
app.use("/api/dashboard", dashboardRoutes);
// Routes health check & verifikasi database pool
app.use("/api/health", healthRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Endpoint tidak ditemukan",
  });
});

app.use(errorMiddleware);

module.exports = app;
