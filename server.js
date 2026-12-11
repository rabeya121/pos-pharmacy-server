const express = require("express");
const cors = require("cors");

const app = express();

app.use(cors());
app.use(express.json());

const mongoose = require("mongoose");
const Medicine = require("./models/Medicine");
const Supplier = require("./models/Supplier");
require("dotenv").config();

const PORT = 8000;

app.get("/", (req, res) => {
  res.send("Pharmacy POS Server is Running!");
});

app.post("/api/medicines", async (req, res) => {
  try {
    const existingMedicine = await Medicine.findOne({
      barcode: req.body.barcode,
    });

    if (existingMedicine) {
      return res.status(400).json({
        message: "Barcode already exists",
      });
    }

    const medicine = await Medicine.create(req.body);

    res.status(201).json(medicine);
  } catch (error) {
    res.status(500).json({
      message: "Failed to create medicine",
      error: error.message,
    });
  }
});

app.get("/api/medicines", async (req, res) => {
  try {
    const { search, sortBy = "createdAt", order = "desc" } = req.query;

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    let filter = {};

    if (search) {
      filter = {
        $or: [
          { name: { $regex: search, $options: "i" } },
          { genericName: { $regex: search, $options: "i" } },
          { barcode: { $regex: search, $options: "i" } },
        ],
      };
    }

    const sortOrder = order === "asc" ? 1 : -1;

    const medicines = await Medicine.find(filter)
      .sort({ [sortBy]: sortOrder })
      .skip(skip)
      .limit(limit);

    const total = await Medicine.countDocuments(filter);

    res.json({
      medicines,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch medicines",
      error: error.message,
    });
  }
});
app.get("/api/medicines/low-stock", async (req, res) => {
  try {
    const medicines = await Medicine.find({
      $expr: { $lte: ["$stockQuantity", "$reorderLevel"] },
    })
      .sort({ stockQuantity: 1 })
      .limit(10);

    res.json({ medicines });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch low stock medicines",
      error: error.message,
    });
  }
});
app.get("/api/medicines/stats", async (req, res) => {
  try {
    const now = new Date();
    const next30Days = new Date();
    next30Days.setDate(now.getDate() + 30);

    const totalMedicines = await Medicine.countDocuments();

    const lowStockCount = await Medicine.countDocuments({
      $expr: { $lte: ["$stockQuantity", "$reorderLevel"] },
    });

    const expiringSoonCount = await Medicine.countDocuments({
      expiryDate: { $gte: now, $lte: next30Days },
    });

    const expiredCount = await Medicine.countDocuments({
      expiryDate: { $lt: now },
    });

    res.json({
      totalMedicines,
      lowStockCount,
      expiringSoonCount,
      expiredCount,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch stats",
      error: error.message,
    });
  }
});

app.put("/api/medicines/:id", async (req, res) => {
  try {
    const medicine = await Medicine.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    if (!medicine) {
      return res.status(404).json({
        message: "Medicine not found",
      });
    }

    res.json(medicine);
  } catch (error) {
    res.status(500).json({
      message: "Failed to update medicine",
      error: error.message,
    });
  }
});

app.delete("/api/medicines/:id", async (req, res) => {
  try {
    const medicine = await Medicine.findByIdAndDelete(req.params.id);

    if (!medicine) {
      return res.status(404).json({
        message: "Medicine not found",
      });
    }

    res.json({
      message: "Medicine deleted successfully",
      medicine,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to delete medicine",
      error: error.message,
    });
  }
});

app.post("/api/suppliers", async (req, res) => {
  try {
    if (!req.body.name || !req.body.phone) {
      return res.status(400).json({
        message: "Supplier name and phone are required",
      });
    }

    const supplier = await Supplier.create(req.body);

    res.status(201).json(supplier);
  } catch (error) {
    res.status(500).json({
      message: "Failed to create supplier",
      error: error.message,
    });
  }
});

app.get("/api/suppliers", async (req, res) => {
  try {
    const suppliers = await Supplier.find().sort({ createdAt: -1 });

    res.json({ suppliers });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch suppliers",
      error: error.message,
    });
  }
});
app.put("/api/suppliers/:id", async (req, res) => {
  try {
    if (!req.body.name || !req.body.phone) {
      return res.status(400).json({
        message: "Supplier name and phone are required",
      });
    }

    const supplier = await Supplier.findByIdAndUpdate(
      req.params.id,
      req.body,
      {
        new: true,
        runValidators: true,
      },
    );

    if (!supplier) {
      return res.status(404).json({
        message: "Supplier not found",
      });
    }

    res.json(supplier);
  } catch (error) {
    res.status(500).json({
      message: "Failed to update supplier",
      error: error.message,
    });
  }
});

app.delete("/api/suppliers/:id", async (req, res) => {
  try {
    const supplier = await Supplier.findByIdAndDelete(req.params.id);

    if (!supplier) {
      return res.status(404).json({
        message: "Supplier not found",
      });
    }

    res.json({
      message: "Supplier deleted successfully",
      supplier,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to delete supplier",
      error: error.message,
    });
  }
});

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    console.log("MongoDB connected successfully");
  })
  .catch((error) => {
    console.log("MongoDB connection failed:", error.message);
  });

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
