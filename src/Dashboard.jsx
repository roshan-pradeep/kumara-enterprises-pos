import { useState, useEffect } from "react";
import { db } from "./firebase";
import { collection, getDocs, doc, getDoc } from "firebase/firestore";
import { useAuth } from "./AuthContext";
import { useNavigate } from "react-router-dom";

function Dashboard() {
  const { isDarkMode, cashier } = useAuth();
  const navigate = useNavigate();

  // Stats States
  const [todaySales, setTodaySales] = useState(0);
  const [todayProfit, setTodayProfit] = useState(0);
  const [todayBillsCount, setTodayBillsCount] = useState(0);
  const [totalProductsCount, setTotalProductsCount] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [showLowStockModal, setShowLowStockModal] = useState(false);
  const [recentBills, setRecentBills] = useState([]);
  const [loading, setLoading] = useState(true);

  // Month & Top Selling Items States
  const [allBills, setAllBills] = useState([]);
  const [billFifoProfits, setBillFifoProfits] = useState({});
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    return `${year}-${month}`;
  });
  const [monthlyTopItems, setMonthlyTopItems] = useState([]);
  const [monthlyRevenue, setMonthlyRevenue] = useState(0);
  const [monthlyProfit, setMonthlyProfit] = useState(0);

  const [productsCostMap, setProductsCostMap] = useState({});

  const parseDateStringMs = (rawDate, rawTime = "") => {
    if (!rawDate) return 0;
    const dateStr = String(rawDate).trim();
    const timeStr = String(rawTime || "").trim();

    if (timeStr) {
      const combined = Date.parse(`${dateStr.replace(/\//g, "-")} ${timeStr}`);
      if (!Number.isNaN(combined)) return combined;
    }

    const ymdMatch = dateStr.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (ymdMatch) {
      const y = Number(ymdMatch[1]);
      const m = Number(ymdMatch[2]) - 1;
      const d = Number(ymdMatch[3]);
      return new Date(y, m, d, 23, 59, 59, 999).getTime();
    }

    const fallback = Date.parse(dateStr);
    return Number.isNaN(fallback) ? 0 : fallback;
  };

  const getDocTimestampMs = (data) => {
    if (!data) return 0;
    if (data.completedAt?.toMillis) return data.completedAt.toMillis();
    if (data.createdAt?.toMillis) return data.createdAt.toMillis();
    if (data.timestamp?.toMillis) return data.timestamp.toMillis();
    if (data.completedAt?.seconds) return data.completedAt.seconds * 1000;
    if (data.createdAt?.seconds) return data.createdAt.seconds * 1000;
    if (data.timestamp?.seconds) return data.timestamp.seconds * 1000;
    const dateVal = data.date || data.invoiceDate || data.invoice_date;
    return parseDateStringMs(dateVal, data.time);
  };

  const formatMsToDateStr = (ms) => {
    if (!ms) return "";
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return "";
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}/${m}/${day}`;
  };

  const formatMsToTimeStr = (ms) => {
    if (!ms) return "";
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);

        // 0. Stock Reset Cutoff Timestamp එක ලබා ගැනීම (Stock.jsx සමඟ Sync කිරීමට)
        let resetCutoffMs = Number(localStorage.getItem("pos_stock_reset_ms") || 0);
        try {
          const resetSnap = await getDoc(doc(db, "settings", "stock_reset"));
          if (resetSnap.exists()) {
            const serverCutoff = Number(resetSnap.data()?.resetAtMs || 0);
            if (serverCutoff > resetCutoffMs) {
              resetCutoffMs = serverCutoff;
              localStorage.setItem("pos_stock_reset_ms", String(serverCutoff));
            }
          }
        } catch (_) {}

        // 1. Products Collection එකෙන් දැනට පවතින භාණ්ඩ ලබා ගැනීම
        let activeProductsDocs = [];
        try {
          const productsSnapshot = await getDocs(collection(db, "products"));
          activeProductsDocs = [...productsSnapshot.docs];
        } catch (e) {
          console.log("Products collection error:", e);
        }

        setTotalProductsCount(activeProductsDocs.length);
        const productsMap = {};
        const validBarcodes = new Set();

        activeProductsDocs.forEach((docSnap) => {
          const data = docSnap.data();
          const barcode = (data.upc_code || data.barcode || data.code)?.trim();
          const itemCost = parseFloat(
            data.cost || data.purchasePrice || data.buyingPrice || data.cost_price || 0
          );

          if (barcode) {
            validBarcodes.add(barcode);
            productsMap[barcode] = {
              name: data.item_name_si
                ? `${data.item_name_si} (${data.item_name_en || data.item_name})`
                : data.item_name_en || data.item_name || "Unknown Item",
              cost: itemCost,
            };
          } else {
            productsMap[docSnap.id] = {
              name: data.item_name_en || data.item_name || "Unknown Item",
              cost: itemCost,
            };
          }
        });

        // 2. Purchases ලබා ගැනීම (FIFO batches සහ Stock totals සඳහා)
        const purchasesSnapshot = await getDocs(collection(db, "purchases"));
        const purchaseTotals = {};
        const rawPurchases = [];

        purchasesSnapshot.docs.forEach((docSnap) => {
          const data = docSnap.data();
          rawPurchases.push({ id: docSnap.id, ...data });

          const barcode = (data.barcode || data.upc)?.trim();
          const qty = parseFloat(data.qty || data.quantity) || 0;
          const purCost = parseFloat(
            data.cost || data.price || data.purchasePrice || 0
          );

          if (barcode && purCost > 0 && productsMap[barcode]) {
            productsMap[barcode].cost = purCost;
          }

          if (resetCutoffMs > 0) {
            const docMs = getDocTimestampMs(data);
            if (docMs > 0 && docMs < resetCutoffMs) return;
          }

          if (barcode && validBarcodes.has(barcode)) {
            purchaseTotals[barcode] = (purchaseTotals[barcode] || 0) + qty;
          }
        });

        setProductsCostMap(productsMap);

        // FIFO Batch Queue සකස් කිරීම
        const fifoBatchesByBarcode = {};
        const sortedPurchases = [...rawPurchases].sort((a, b) => {
          const timeA = getDocTimestampMs(a);
          const timeB = getDocTimestampMs(b);
          if (timeA !== timeB) return timeA - timeB;
          return String(a.invoiceNo || "").localeCompare(
            String(b.invoiceNo || ""),
            undefined,
            { numeric: true }
          );
        });

        sortedPurchases.forEach((p) => {
          const barcode = (p.barcode || p.upc)?.trim();
          const qty = parseFloat(p.qty || p.quantity) || 0;
          const unitCost =
            parseFloat(p.price ?? p.cost ?? p.purchasePrice ?? 0) || 0;
          if (!barcode || qty <= 0) return;

          if (!fifoBatchesByBarcode[barcode]) {
            fifoBatchesByBarcode[barcode] = [];
          }
          fifoBatchesByBarcode[barcode].push({
            remainingQty: qty,
            unitCost,
          });
        });

        // 3. Bills ලබා ගැනීම
        const billsSnapshot = await getDocs(collection(db, "bills"));
        const salesTotals = {};

        let tSales = 0;
        let tProfit = 0;
        let tBillsCount = 0;
        let billsList = [];
        const convertedJobIds = new Set();
        const convertedJobNos = new Set();

        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");
        const todayDateStr = `${year}/${month}/${day}`;

        billsSnapshot.docs.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.jobCardId) convertedJobIds.add(String(data.jobCardId));
          if (data.jobNo) convertedJobNos.add(String(data.jobNo));
          billsList.push({ id: docSnap.id, ...data });
        });

        // FIFO සඳහා bills කාලානුක්‍රමිකව sort කිරීම
        const chronologicalBills = [...billsList].sort(
          (a, b) => getDocTimestampMs(a) - getDocTimestampMs(b)
        );

        const profitByBillId = {};

        chronologicalBills.forEach((bill) => {
          let billFifoProfit = 0;

          if (bill.items && Array.isArray(bill.items)) {
            bill.items.forEach((item) => {
              const qty = parseFloat(item.qty || item.quantity || 0);
              const sellingPrice = parseFloat(item.ourPrice || item.price || 0);
              const barcode = (item.upc || item.barcode || item.code)?.trim();

              if (!qty || qty <= 0) return;

              let neededQty = qty;
              let itemFifoProfit = 0;

              const queue = barcode ? fifoBatchesByBarcode[barcode] || [] : [];
              for (const batch of queue) {
                if (neededQty <= 0) break;
                if (batch.remainingQty <= 0) continue;

                const takeQty = Math.min(batch.remainingQty, neededQty);
                batch.remainingQty -= takeQty;
                neededQty -= takeQty;

                if (batch.unitCost > 0 && sellingPrice > batch.unitCost) {
                  itemFifoProfit += (sellingPrice - batch.unitCost) * takeQty;
                }
              }

              if (neededQty > 0) {
                let fallbackCost = parseFloat(
                  item.cost ||
                    item.purchasePrice ||
                    item.buyingPrice ||
                    item.cost_price ||
                    0
                );
                if (fallbackCost === 0 && barcode && productsMap[barcode]) {
                  fallbackCost = productsMap[barcode].cost;
                }
                if (fallbackCost > 0 && sellingPrice > fallbackCost) {
                  itemFifoProfit += (sellingPrice - fallbackCost) * neededQty;
                }
              }

              billFifoProfit += itemFifoProfit;
            });
          }

          profitByBillId[bill.id] = billFifoProfit;

          const billMs = getDocTimestampMs(bill);
          const billDateOnly = bill.date
            ? bill.date.split(" ")[0].replace(/-/g, "/")
            : formatMsToDateStr(billMs);

          if (billDateOnly === todayDateStr) {
            tSales += parseFloat(bill.total || 0);
            tBillsCount++;
            tProfit += billFifoProfit;
          }

          if (resetCutoffMs > 0) {
            if (billMs > 0 && billMs < resetCutoffMs) return;
          }

          if (bill.items && Array.isArray(bill.items)) {
            bill.items.forEach((item) => {
              const barcode = (item.upc || item.barcode || item.code)?.trim();
              const qty = parseFloat(item.qty || item.quantity || 0);
              if (barcode && validBarcodes.has(barcode)) {
                salesTotals[barcode] = (salesTotals[barcode] || 0) + qty;
              }
            });
          }
        });

        // 3b. `sales` collection එකෙන් synced Job Cards (`source === "job_card"`) double-count නොවෙන්න merge කිරීම
        try {
          const salesSnapshot = await getDocs(collection(db, "sales"));
          const seenSaleKeys = new Set();

          salesSnapshot.docs.forEach((docSnap) => {
            const sale = docSnap.data();
            if (sale.source !== "job_card") return;

            const jobCardId = String(
              sale.jobCardId || docSnap.id.replace(/^jobcard_/, "")
            );
            const jobNo = String(sale.jobNo || "");

            if (convertedJobIds.has(jobCardId) || (jobNo && convertedJobNos.has(jobNo))) {
              return;
            }

            const dedupKey = `jobcard_${jobCardId}`;
            if (seenSaleKeys.has(dedupKey)) return;
            seenSaleKeys.add(dedupKey);

            const saleMs = getDocTimestampMs(sale);
            const saleDateOnly = sale.date
              ? String(sale.date).split(" ")[0].replace(/-/g, "/")
              : formatMsToDateStr(saleMs);
            const saleTimeStr = sale.time || formatMsToTimeStr(saleMs);
            const saleTotal = parseFloat(sale.total ?? sale.subtotal ?? 0) || 0;
            const saleProfit = parseFloat(sale.profit ?? 0) || 0;

            const normalizedEntry = {
              id: docSnap.id,
              bill_no: jobNo || jobCardId,
              date: saleDateOnly,
              time: saleTimeStr,
              cashier: cashier || "JobCard",
              total: saleTotal,
              source: "job_card",
              createdAt: sale.completedAt || sale.createdAt,
              items: [],
            };

            chronologicalBills.push(normalizedEntry);
            profitByBillId[docSnap.id] = saleProfit;

            if (saleDateOnly === todayDateStr) {
              tSales += saleTotal;
              tBillsCount++;
              tProfit += saleProfit;
            }
          });
        } catch (e) {
          console.log("Sales sync read skipped:", e);
        }

        chronologicalBills.sort((a, b) => getDocTimestampMs(a) - getDocTimestampMs(b));

        setBillFifoProfits(profitByBillId);
        setTodaySales(tSales);
        setTodayProfit(tProfit);
        setTodayBillsCount(tBillsCount);
        setRecentBills(chronologicalBills.slice(-5).reverse());
        setAllBills(chronologicalBills);

        // 4. Stock.jsx සමඟ සමානව Low Stock (Stock <= 5) ගණනය කිරීම
        const lowItems = [];
        validBarcodes.forEach((barcode) => {
          const purQty = purchaseTotals[barcode] || 0;
          const saleQty = salesTotals[barcode] || 0;
          const currentStock = purQty - saleQty;

          if (currentStock <= 5) {
            lowItems.push({
              barcode,
              name: productsMap[barcode]?.name || "Unknown Item",
              purchasesQty: purQty,
              saleQty: saleQty,
              stock: currentStock,
            });
          }
        });

        lowItems.sort((a, b) => a.stock - b.stock);
        setLowStockItems(lowItems);
        setLowStockCount(lowItems.length);
      } catch (error) {
        console.error("Error fetching dashboard data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [cashier]);

  // තෝරාගත් මාසයට අදාළව Top 10 Selling Items සහ Monthly Revenue/FIFO Profit ගණනය කිරීම
  useEffect(() => {
    if (!selectedMonth || allBills.length === 0) {
      setMonthlyTopItems([]);
      setMonthlyRevenue(0);
      setMonthlyProfit(0);
      return;
    }

    const [selYear, selMonth] = selectedMonth.split("-");
    const itemSalesMap = {};
    let totalRev = 0;
    let totalProf = 0;

    allBills.forEach((bill) => {
      const ms = getDocTimestampMs(bill);
      const effectiveDate = bill.date || formatMsToDateStr(ms);
      if (effectiveDate) {
        const billDateObj = new Date(effectiveDate.replace(/\//g, "-"));
        if (!isNaN(billDateObj.getTime())) {
          const bYear = String(billDateObj.getFullYear());
          const bMonth = String(billDateObj.getMonth() + 1).padStart(2, "0");

          if (bYear === selYear && bMonth === selMonth) {
            const billTotal = parseFloat(bill.total || 0);
            totalRev += billTotal;
            totalProf += billFifoProfits[bill.id] || 0;

            if (bill.items && Array.isArray(bill.items)) {
              bill.items.forEach((item) => {
                const name =
                  item.nameSi ||
                  item.nameEn ||
                  item.item_name_si ||
                  item.item_name_en ||
                  item.item_name ||
                  item.name ||
                  item.itemNameSi ||
                  item.itemNameEn ||
                  "Unknown Item";
                const barcode =
                  (item.upc || item.barcode || item.code)?.trim() || name;
                const qty = parseFloat(item.qty || item.quantity || 0);
                const sellingPrice = parseFloat(
                  item.ourPrice || item.price || 0
                );

                if (!itemSalesMap[barcode]) {
                  itemSalesMap[barcode] = {
                    name: name,
                    qty: 0,
                    totalRevenue: 0,
                  };
                }
                itemSalesMap[barcode].qty += qty;
                itemSalesMap[barcode].totalRevenue += sellingPrice * qty;
              });
            }
          }
        }
      }
    });

    setMonthlyRevenue(totalRev);
    setMonthlyProfit(totalProf);

    const sortedItems = Object.values(itemSalesMap).sort(
      (a, b) => b.qty - a.qty
    );
    setMonthlyTopItems(sortedItems.slice(0, 10));
  }, [selectedMonth, allBills, billFifoProfits, productsCostMap]);

  return (
    <div
      style={{
        padding: "30px",
        width: "100%",
        minHeight: "100vh",
        background: isDarkMode ? "#121212" : "#f0f2f5",
        color: isDarkMode ? "#fff" : "#000",
        boxSizing: "border-box",
      }}
    >
      {/* Header Section */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "30px",
          flexWrap: "wrap",
          gap: "15px",
        }}
      >
        <div>
          <h1 style={{ margin: "0 0 5px 0", fontSize: "28px" }}>Dashboard</h1>
          <p style={{ margin: 0, color: isDarkMode ? "#aaa" : "#666" }}>
            <b style={{ color: "#27ae60" }}>{cashier}</b>! පද්ධතියේ වත්මන්
            තත්ත්වය මෙන්න.
          </p>
        </div>
        <div
          style={{
            fontSize: "14px",
            background: isDarkMode ? "#1e1e1e" : "#fff",
            padding: "10px 15px",
            borderRadius: "8px",
            border: `1px solid ${isDarkMode ? "#444" : "#ddd"}`,
          }}
        >
          📅 {new Date().toLocaleDateString()} | ⏰{" "}
          {new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </div>
      </div>

      {/* Quick Summary Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: "20px",
          marginBottom: "30px",
        }}
      >
        <div
          style={{
            background: isDarkMode ? "#1e1e1e" : "#fff",
            padding: "20px",
            borderRadius: "10px",
            boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
            borderLeft: "5px solid #27ae60",
          }}
        >
          <p
            style={{
              margin: "0 0 10px 0",
              color: isDarkMode ? "#aaa" : "#666",
              fontSize: "14px",
              fontWeight: "bold",
            }}
          >
            අද දින මුළු ආදායම (Today's Sales)
          </p>
          <h2 style={{ margin: 0, fontSize: "24px", color: "#27ae60" }}>
            {loading ? "Loading..." : `Rs. ${todaySales.toFixed(2)}`}
          </h2>
        </div>

        <div
          style={{
            background: isDarkMode ? "#1e1e1e" : "#fff",
            padding: "20px",
            borderRadius: "10px",
            boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
            borderLeft: "5px solid #f39c12",
          }}
        >
          <p
            style={{
              margin: "0 0 10px 0",
              color: isDarkMode ? "#aaa" : "#666",
              fontSize: "14px",
              fontWeight: "bold",
            }}
          >
            අද දින ලාභය (Today's Profit)
          </p>
          <h2 style={{ margin: 0, fontSize: "24px", color: "#f39c12" }}>
            {loading ? "Loading..." : `Rs. ${todayProfit.toFixed(2)}`}
          </h2>
        </div>

        <div
          style={{
            background: isDarkMode ? "#1e1e1e" : "#fff",
            padding: "20px",
            borderRadius: "10px",
            boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
            borderLeft: "5px solid #2980b9",
          }}
        >
          <p
            style={{
              margin: "0 0 10px 0",
              color: isDarkMode ? "#aaa" : "#666",
              fontSize: "14px",
              fontWeight: "bold",
            }}
          >
            අද කළ මුළු බිල්පත් (Total Bills)
          </p>
          <h2 style={{ margin: 0, fontSize: "24px", color: "#2980b9" }}>
            {loading ? "Loading..." : todayBillsCount}
          </h2>
        </div>

        {/* Low Stock Card with "click" button */}
        <div
          style={{
            background: isDarkMode ? "#1e1e1e" : "#fff",
            padding: "20px",
            borderRadius: "10px",
            boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
            borderLeft: "5px solid #e74c3c",
          }}
        >
          <p
            style={{
              margin: "0 0 10px 0",
              color: isDarkMode ? "#aaa" : "#666",
              fontSize: "14px",
              fontWeight: "bold",
            }}
          >
            අඩු භාණ්ඩ තොග (Low Stock)
          </p>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <h2 style={{ margin: 0, fontSize: "24px", color: "#e74c3c" }}>
              {loading ? "Loading..." : lowStockCount}{" "}
              <span style={{ fontSize: "12px", fontWeight: "normal" }}>
                Items
              </span>
            </h2>
            <button
              type="button"
              onClick={() => setShowLowStockModal(true)}
              style={{
                padding: "6px 14px",
                background: "#e74c3c",
                color: "#fff",
                border: "none",
                borderRadius: "6px",
                fontWeight: "bold",
                fontSize: "13px",
                cursor: "pointer",
                boxShadow: "0 2px 4px rgba(231, 76, 60, 0.35)",
              }}
            >
              click
            </button>
          </div>
        </div>

        <div
          style={{
            background: isDarkMode ? "#1e1e1e" : "#fff",
            padding: "20px",
            borderRadius: "10px",
            boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
            borderLeft: "5px solid #9b59b6",
          }}
        >
          <p
            style={{
              margin: "0 0 10px 0",
              color: isDarkMode ? "#aaa" : "#666",
              fontSize: "14px",
              fontWeight: "bold",
            }}
          >
            ලියාපදිංචි මුළු භාණ්ඩ (Total Products)
          </p>
          <h2 style={{ margin: 0, fontSize: "24px", color: "#9b59b6" }}>
            {loading ? "Loading..." : totalProductsCount}
          </h2>
        </div>
      </div>

      {/* Low Stock Items Popup Modal */}
      {showLowStockModal && (
        <div
          onClick={() => setShowLowStockModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.7)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "20px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "760px",
              maxHeight: "85vh",
              overflowY: "auto",
              background: isDarkMode ? "#1e1e1e" : "#fff",
              color: isDarkMode ? "#fff" : "#000",
              borderRadius: "12px",
              padding: "24px",
              boxShadow: "0 12px 30px rgba(0,0,0,0.45)",
              border: `1px solid ${isDarkMode ? "#383838" : "#ddd"}`,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "18px",
                borderBottom: `1px solid ${isDarkMode ? "#333" : "#eee"}`,
                paddingBottom: "12px",
              }}
            >
              <h3 style={{ margin: 0, fontSize: "20px", color: "#e74c3c" }}>
                ⚠️ අඩු තොග ඇති භාණ්ඩ (Low Stock Items - {lowStockItems.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowLowStockModal(false)}
                style={{
                  padding: "6px 14px",
                  background: "#e74c3c",
                  color: "#fff",
                  border: "none",
                  borderRadius: "6px",
                  fontWeight: "bold",
                  cursor: "pointer",
                }}
              >
                Close
              </button>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  textAlign: "left",
                  fontSize: "14px",
                }}
              >
                <thead>
                  <tr
                    style={{
                      borderBottom: `2px solid ${isDarkMode ? "#444" : "#ddd"}`,
                      color: isDarkMode ? "#aaa" : "#555",
                    }}
                  >
                    <th style={{ padding: "10px" }}>Barcode</th>
                    <th style={{ padding: "10px" }}>Item Name</th>
                    <th style={{ padding: "10px", textAlign: "center" }}>
                      Purchases Qty
                    </th>
                    <th style={{ padding: "10px", textAlign: "center" }}>
                      Sale Qty
                    </th>
                    <th style={{ padding: "10px", textAlign: "right" }}>
                      Stock
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lowStockItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan="5"
                        style={{
                          textAlign: "center",
                          padding: "24px",
                          color: isDarkMode ? "#888" : "#666",
                        }}
                      >
                        දැනට Low Stock භාණ්ඩ කිසිවක් නොමැත.
                      </td>
                    </tr>
                  ) : (
                    lowStockItems.map((item, idx) => (
                      <tr
                        key={idx}
                        style={{
                          borderBottom: `1px solid ${isDarkMode ? "#333" : "#eee"}`,
                        }}
                      >
                        <td style={{ padding: "10px", fontWeight: "bold" }}>
                          {item.barcode}
                        </td>
                        <td style={{ padding: "10px" }}>{item.name}</td>
                        <td style={{ padding: "10px", textAlign: "center" }}>
                          {item.purchasesQty}
                        </td>
                        <td style={{ padding: "10px", textAlign: "center" }}>
                          {item.saleQty}
                        </td>
                        <td
                          style={{
                            padding: "10px",
                            textAlign: "right",
                            fontWeight: "bold",
                            color: item.stock < 0 ? "#ff5252" : "#ffb74d",
                          }}
                        >
                          {item.stock}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Quick Navigation Buttons */}
      <div style={{ marginBottom: "30px" }}>
        <h3 style={{ marginBottom: "15px", fontSize: "18px" }}>
          ⚡ ඉක්මන් ක්‍රියාකාරකම් (Quick Actions)
        </h3>
        <div style={{ display: "flex", gap: "15px", flexWrap: "wrap" }}>
          <button
            onClick={() => navigate("/pos")}
            style={{
              padding: "12px 25px",
              background: "#27ae60",
              color: "white",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              fontWeight: "bold",
              fontSize: "15px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            🛒 බිල්පත් නිකුත් කරන්න (Billing)
          </button>

          <button
            onClick={() => navigate("/products")}
            style={{
              padding: "12px 25px",
              background: "#2980b9",
              color: "white",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              fontWeight: "bold",
              fontSize: "15px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            📦 අලුත් භාණ්ඩ එකතු කරන්න (Add Products)
          </button>

          <button
            onClick={() => navigate("/reports")}
            style={{
              padding: "12px 25px",
              background: "#8e44ad",
              color: "white",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              fontWeight: "bold",
              fontSize: "15px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            📊 වාර්තා බලන්න (Reports)
          </button>
        </div>
      </div>

      {/* Monthly Summary & Top 10 Selling Items */}
      <div
        style={{
          background: isDarkMode ? "#1e1e1e" : "#fff",
          padding: "20px",
          borderRadius: "10px",
          boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
          marginBottom: "30px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "20px",
            flexWrap: "wrap",
            gap: "15px",
          }}
        >
          <h3 style={{ margin: 0, fontSize: "18px" }}>
            📅 මාසික විකුණුම් විශ්ලේෂණය (Monthly Sales Analysis)
          </h3>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <label
              style={{
                fontSize: "14px",
                fontWeight: "bold",
                color: isDarkMode ? "#ccc" : "#555",
              }}
            >
              මාසය තෝරන්න (Select Month):
            </label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              style={{
                padding: "8px 12px",
                borderRadius: "6px",
                border: `1px solid ${isDarkMode ? "#444" : "#ccc"}`,
                background: isDarkMode ? "#2c2c2c" : "#fff",
                color: isDarkMode ? "#fff" : "#000",
                outline: "none",
                cursor: "pointer",
              }}
            />
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "15px",
            marginBottom: "25px",
          }}
        >
          <div
            style={{
              background: isDarkMode ? "#252525" : "#f9f9f9",
              padding: "15px",
              borderRadius: "8px",
              border: `1px solid ${isDarkMode ? "#444" : "#e0e0e0"}`,
            }}
          >
            <p
              style={{
                margin: "0 0 5px 0",
                fontSize: "13px",
                color: isDarkMode ? "#aaa" : "#666",
                fontWeight: "bold",
              }}
            >
              තෝරාගත් මාසයේ ආදායම (Monthly Revenue)
            </p>
            <h3 style={{ margin: 0, color: "#27ae60", fontSize: "20px" }}>
              Rs. {monthlyRevenue.toFixed(2)}
            </h3>
          </div>
          <div
            style={{
              background: isDarkMode ? "#252525" : "#f9f9f9",
              padding: "15px",
              borderRadius: "8px",
              border: `1px solid ${isDarkMode ? "#444" : "#e0e0e0"}`,
            }}
          >
            <p
              style={{
                margin: "0 0 5px 0",
                fontSize: "13px",
                color: isDarkMode ? "#aaa" : "#666",
                fontWeight: "bold",
              }}
            >
              තෝරාගත් මාසයේ ලාභය (Monthly Profit)
            </p>
            <h3 style={{ margin: 0, color: "#f39c12", fontSize: "20px" }}>
              Rs. {monthlyProfit.toFixed(2)}
            </h3>
          </div>
        </div>

        <h4
          style={{
            margin: "0 0 15px 0",
            fontSize: "16px",
            color: isDarkMode ? "#ddd" : "#444",
          }}
        >
          🔥 මෙම මාසයේ වැඩියෙන්ම අලෙවි වූ භාණ්ඩ 10 (Top 10 Selling Items)
        </h4>

        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              textAlign: "left",
              fontSize: "14px",
            }}
          >
            <thead>
              <tr
                style={{
                  borderBottom: `2px solid ${isDarkMode ? "#444" : "#ddd"}`,
                  color: isDarkMode ? "#aaa" : "#555",
                }}
              >
                <th style={{ padding: "10px", width: "60px" }}>අංකය</th>
                <th style={{ padding: "10px" }}>භාණ්ඩයේ නම (Item Name)</th>
                <th style={{ padding: "10px", textAlign: "center" }}>
                  අලෙවි වූ ප්‍රමාණය (Qty Sold)
                </th>
                <th style={{ padding: "10px", textAlign: "right" }}>
                  මුළු ආදායම (Total Revenue)
                </th>
              </tr>
            </thead>
            <tbody>
              {monthlyTopItems.length === 0 ? (
                <tr>
                  <td
                    colSpan="4"
                    style={{
                      textAlign: "center",
                      padding: "20px",
                      color: isDarkMode ? "#888" : "#666",
                    }}
                  >
                    මෙම මාසය සඳහා විකුණුම් දත්ත හමු නොවීය.
                  </td>
                </tr>
              ) : (
                monthlyTopItems.map((item, index) => (
                  <tr
                    key={index}
                    style={{
                      borderBottom: `1px solid ${isDarkMode ? "#333" : "#eee"}`,
                    }}
                  >
                    <td
                      style={{
                        padding: "10px",
                        fontWeight: "bold",
                        color: "#e67e22",
                      }}
                    >
                      #{index + 1}
                    </td>
                    <td style={{ padding: "10px", fontWeight: "500" }}>
                      {item.name}
                    </td>
                    <td
                      style={{
                        padding: "10px",
                        textAlign: "center",
                        fontWeight: "bold",
                        color: "#27ae60",
                      }}
                    >
                      {item.qty}
                    </td>
                    <td
                      style={{
                        padding: "10px",
                        textAlign: "right",
                        fontWeight: "bold",
                        color: isDarkMode ? "#fff" : "#333",
                      }}
                    >
                      Rs. {item.totalRevenue.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Bills Table */}
      <div
        style={{
          background: isDarkMode ? "#1e1e1e" : "#fff",
          padding: "20px",
          borderRadius: "10px",
          boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
        }}
      >
        <h3 style={{ marginTop: 0, marginBottom: "15px", fontSize: "18px" }}>
          📋 මෑතකදී නිකුත් කළ බිල්පත් (Recent Bills)
        </h3>

        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              textAlign: "left",
              fontSize: "14px",
            }}
          >
            <thead>
              <tr
                style={{
                  borderBottom: `2px solid ${isDarkMode ? "#444" : "#ddd"}`,
                  color: isDarkMode ? "#aaa" : "#555",
                }}
              >
                <th style={{ padding: "10px" }}>බිල් අංකය (Bill No)</th>
                <th style={{ padding: "10px" }}>දිනය සහ වේලාව (Date & Time)</th>
                <th style={{ padding: "10px" }}>අයකැමි (Cashier)</th>
                <th style={{ padding: "10px", textAlign: "right" }}>
                  මුළු මුදල (Total)
                </th>
              </tr>
            </thead>
            <tbody>
              {recentBills.length === 0 ? (
                <tr>
                  <td
                    colSpan="4"
                    style={{
                      textAlign: "center",
                      padding: "20px",
                      color: isDarkMode ? "#888" : "#666",
                    }}
                  >
                    බිල්පත් දත්ත හමු නොවීය.
                  </td>
                </tr>
              ) : (
                recentBills.map((bill, index) => (
                  <tr
                    key={index}
                    style={{
                      borderBottom: `1px solid ${isDarkMode ? "#333" : "#eee"}`,
                    }}
                  >
                    <td
                      style={{
                        padding: "10px",
                        fontWeight: "bold",
                        color: "#ffb300",
                      }}
                    >
                      #{bill.bill_no}
                    </td>
                    <td style={{ padding: "10px" }}>
                      {bill.date} - {bill.time}
                    </td>
                    <td style={{ padding: "10px" }}>{bill.cashier}</td>
                    <td
                      style={{
                        padding: "10px",
                        textAlign: "right",
                        fontWeight: "bold",
                        color: "#27ae60",
                      }}
                    >
                      Rs. {parseFloat(bill.total || 0).toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;