const express = require("express");
const cors = require("cors");

const app = express();

app.use(cors());
app.use(express.json());

const mongoose = require("mongoose");
const Medicine = require("./models/Medicine");
const Supplier = require("./models/Supplier");
const Purchase = require("./models/Purchase");
const Sale = require("./models/Sale");
const Invoice = require("./models/Invoice");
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

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    const todayPurchaseResult = await Purchase.aggregate([
      {
        $match: {
          purchaseDate: { $gte: startOfToday, $lte: endOfToday },
        },
      },
      {
        $group: { _id: null, total: { $sum: "$totalAmount" } },
      },
    ]);

    const todayPurchase = todayPurchaseResult[0]?.total || 0;

    const todaySalesResult = await Sale.aggregate([
      {
        $match: {
          saleDate: { $gte: startOfToday, $lte: endOfToday },
        },
      },
      {
        $group: { _id: null, total: { $sum: "$totalAmount" } },
      },
    ]);

    const todaySales = todaySalesResult[0]?.total || 0;

    res.json({
      totalMedicines,
      lowStockCount,
      expiringSoonCount,
      expiredCount,
      todayPurchase,
      todaySales,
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

    const supplier = await Supplier.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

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
app.post("/api/purchases", async (req, res) => {
  try {
    const { supplier, medicine, quantity, unitPrice, purchaseDate } = req.body;

    if (!supplier || !medicine || !quantity || unitPrice === undefined) {
      return res.status(400).json({
        message: "Supplier, medicine, quantity and unit price are required",
      });
    }

    if (Number(quantity) < 1) {
      return res.status(400).json({
        message: "Quantity must be at least 1",
      });
    }

    if (Number(unitPrice) < 0) {
      return res.status(400).json({
        message: "Unit price cannot be negative",
      });
    }

    const existingMedicine = await Medicine.findById(medicine);

    if (!existingMedicine) {
      return res.status(404).json({
        message: "Medicine not found",
      });
    }

    const existingSupplier = await Supplier.findById(supplier);

    if (!existingSupplier) {
      return res.status(404).json({
        message: "Supplier not found",
      });
    }

    const purchase = await Purchase.create({
      supplier,
      medicine,
      quantity: Number(quantity),
      unitPrice: Number(unitPrice),
      totalAmount: Number(quantity) * Number(unitPrice),
      purchaseDate: purchaseDate || Date.now(),
    });

    await Medicine.findByIdAndUpdate(medicine, {
      $inc: { stockQuantity: Number(quantity) },
    });

    res.status(201).json(purchase);
  } catch (error) {
    res.status(500).json({
      message: "Failed to create purchase",
      error: error.message,
    });
  }
});

app.get("/api/purchases", async (req, res) => {
  try {
    const purchases = await Purchase.find()
      .populate("supplier", "name")
      .populate("medicine", "name")
      .sort({ purchaseDate: -1 });

    res.json({ purchases });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch purchases",
      error: error.message,
    });
  }
});

app.post("/api/sales", async (req, res) => {
  try {
    const { medicine, quantity, saleDate } = req.body;

    if (!medicine || !quantity) {
      return res.status(400).json({
        message: "Medicine and quantity are required",
      });
    }

    if (Number(quantity) < 1) {
      return res.status(400).json({
        message: "Quantity must be at least 1",
      });
    }

    const existingMedicine = await Medicine.findById(medicine);

    if (!existingMedicine) {
      return res.status(404).json({
        message: "Medicine not found",
      });
    }

    if (
      existingMedicine.expiryDate &&
      new Date(existingMedicine.expiryDate) < new Date()
    ) {
      return res.status(400).json({
        message: "This medicine is expired and cannot be sold",
      });
    }

    const updatedMedicine = await Medicine.findOneAndUpdate(
      { _id: medicine, stockQuantity: { $gte: Number(quantity) } },
      { $inc: { stockQuantity: -Number(quantity) } },
      { new: true },
    );

    if (!updatedMedicine) {
      return res.status(400).json({
        message: `Not enough stock. Available: ${existingMedicine.stockQuantity}`,
      });
    }

    const unitPrice = existingMedicine.sellingPrice;

    const sale = await Sale.create({
      medicine,
      quantity: Number(quantity),
      unitPrice,
      totalAmount: Number(quantity) * unitPrice,
      saleDate: saleDate || Date.now(),
    });

    res.status(201).json(sale);
  } catch (error) {
    res.status(500).json({
      message: "Failed to create sale",
      error: error.message,
    });
  }
});

app.get("/api/sales/recent", async (req, res) => {
  try {
    const sales = await Sale.find()
      .populate("medicine", "name")
      .sort({ saleDate: -1 })
      .limit(5);

    res.json({ sales });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch recent sales",
      error: error.message,
    });
  }
});

app.get("/api/sales", async (req, res) => {
  try {
    const sales = await Sale.find()
      .populate("medicine", "name")
      .sort({ saleDate: -1 });

    res.json({ sales });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch sales",
      error: error.message,
    });
  }
});

app.post("/api/invoices", async (req, res) => {
  const deducted = [];

  try {
    const { items, discount } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        message: "Add at least one medicine to the invoice",
      });
    }

    // একই medicine দুবার থাকলে quantity যোগ করে নিই
    const quantityByMedicine = new Map();

    for (const item of items) {
      const qty = Number(item.quantity);

      if (!item.medicine || !Number.isInteger(qty) || qty < 1) {
        return res.status(400).json({
          message: "Each item needs a medicine and a quantity of at least 1",
        });
      }

      const key = String(item.medicine);
      quantityByMedicine.set(key, (quantityByMedicine.get(key) || 0) + qty);
    }

    // সব item আগে যাচাই করি
    const invoiceItems = [];

    for (const [medicineId, qty] of quantityByMedicine) {
      const medicine = await Medicine.findById(medicineId);

      if (!medicine) {
        return res.status(404).json({
          message: "A medicine in the invoice was not found",
        });
      }

      if (medicine.expiryDate && new Date(medicine.expiryDate) < new Date()) {
        return res.status(400).json({
          message: `${medicine.name} is expired and cannot be sold`,
        });
      }

      if ((medicine.stockQuantity ?? 0) < qty) {
        return res.status(400).json({
          message: `Not enough stock for ${medicine.name}. Available: ${medicine.stockQuantity}`,
        });
      }

      invoiceItems.push({
        medicine: medicine._id,
        name: medicine.name,
        quantity: qty,
        unitPrice: medicine.sellingPrice,
        lineTotal: qty * medicine.sellingPrice,
      });
    }

    const subtotal = invoiceItems.reduce(
      (sum, item) => sum + item.lineTotal,
      0,
    );
    const discountAmount = Number(discount) || 0;

    if (discountAmount < 0 || discountAmount > subtotal) {
      return res.status(400).json({
        message: "Discount must be between 0 and the subtotal",
      });
    }

    // stock কমাই (প্রতিটা শর্তসহ), কোনোটা ব্যর্থ হলে আগেরগুলো ফেরত
    for (const item of invoiceItems) {
      const updated = await Medicine.findOneAndUpdate(
        { _id: item.medicine, stockQuantity: { $gte: item.quantity } },
        { $inc: { stockQuantity: -item.quantity } },
        { new: true },
      );

      if (!updated) {
        for (const d of deducted) {
          await Medicine.findByIdAndUpdate(d.medicine, {
            $inc: { stockQuantity: d.quantity },
          });
        }

        return res.status(400).json({
          message: `Not enough stock for ${item.name}. Please try again.`,
        });
      }

      deducted.push({ medicine: item.medicine, quantity: item.quantity });
    }

    const count = await Invoice.countDocuments();
    const invoiceNumber = `INV-${String(count + 1).padStart(4, "0")}`;

    const invoice = await Invoice.create({
      invoiceNumber,
      items: invoiceItems,
      subtotal,
      discount: discountAmount,
      totalAmount: subtotal - discountAmount,
    });

    res.status(201).json(invoice);
  } catch (error) {
    for (const d of deducted) {
      await Medicine.findByIdAndUpdate(d.medicine, {
        $inc: { stockQuantity: d.quantity },
      });
    }

    res.status(500).json({
      message: "Failed to create invoice",
      error: error.message,
    });
  }
});

app.get("/api/invoices", async (req, res) => {
  try {
    const invoices = await Invoice.find().sort({ invoiceDate: -1 });

    res.json({ invoices });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch invoices",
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
