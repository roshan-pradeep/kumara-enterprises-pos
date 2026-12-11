import { useState, useEffect } from "react";
import { db } from "./firebase";
import { collection, getDocs, doc, getDoc, setDoc } from "firebase/firestore";
import { showRoundAlert, showRoundConfirm } from "./alerts";
import "./Stock.css";

export default function Stock() {
  const [stockList, setStockList] = useState([]);
  const [filteredStock, setFilteredStock] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearchBox, setShowSearchBox] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  // =========================================================================
  // 🔘 Clear Stock බොත්තම පෙන්වීම සහ සඟවීම පාලනය කිරීම (Show / Hide Control)
  // =========================================================================
  const showClearStockButton = true;
  // =========================================================================

  // Search Item Modal States
  const [showItemSearchModal, setShowItemSearchModal] = useState(false);
  const [itemBarcodeQuery, setItemBarcodeQuery] = useState("");
  const [searchResultModal, setSearchResultModal] = useState(null);

  useEffect(() => {
    calculateStock();
  }, []);

  const getDocTimestampMs = (data) => {
    if (!data) return 0;
    if (data.createdAt?.toMillis) return data.createdAt.toMillis();
    if (data.timestamp?.toMillis) return data.timestamp.toMillis();
    if (data.createdAt?.seconds) return data.createdAt.seconds * 1000;
    if (data.timestamp?.seconds) return data.timestamp.seconds * 1000;
    const dateStr = data.date || data.invoiceDate || data.invoice_date;
    if (dateStr) {
      const normalized = String(dateStr).trim().replace(/\//g, "-");
      const timeStr = String(data.time || "").trim();
      if (timeStr) {
        const parsedWithTime = Date.parse(`${normalized} ${timeStr}`);
        if (!Number.isNaN(parsedWithTime)) return parsedWithTime;
      }
      // දිනය පමණක් ඇති විට එම දිනයේ අවසානය (23:59:59.999) ලෙස ගනී
      const parsedEndOfDay = Date.parse(`${normalized}T23:59:59.999`);
      if (!Number.isNaN(parsedEndOfDay)) return parsedEndOfDay;
    }
    return 0;
  };

  const calculateStock = async () => {
    try {
      // 0. Stock Reset Cutoff Timestamp එක ලබා ගැනීම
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

      // 1. Products (දැනට ඩේටාබේස් එකේ පවතින භාණ්ඩ ලැයිස්තුව පමණක්) ලබා ගැනීම
      const productsSnapshot = await getDocs(collection(db, "products"));
      const productsMap = {};

      productsSnapshot.docs.forEach((docSnap) => {
        const data = docSnap.data();
        const barcode = (data.upc_code || data.barcode)?.trim();
        if (barcode) {
          productsMap[barcode] = {
            en: data.item_name_en || data.item_name || "Unknown Item",
            si: data.item_name_si || data.item_name || "",
            rackNo: data.rack_no || data.rackNo || "-",
          };
        }
      });

      // 2. Purchases (Reset කළ වේලාවට පසු මිලදී ගත් තොග)
      const purchasesSnapshot = await getDocs(collection(db, "purchases"));
      const purchaseTotals = {};
      purchasesSnapshot.docs.forEach((docSnap) => {
        const data = docSnap.data();
        if (resetCutoffMs > 0) {
          const docMs = getDocTimestampMs(data);
          // timestamp නැති record එකක් නම් (docMs === 0) reset ට පසු add කළ එකක් විය හැකි බැවින් ගණන් ගනී
          if (docMs > 0 && docMs < resetCutoffMs) return;
        }
        const barcode = (data.barcode || data.upc)?.trim();
        const qty = parseFloat(data.qty || data.quantity) || 0;
        if (barcode && productsMap[barcode]) {
          purchaseTotals[barcode] = (purchaseTotals[barcode] || 0) + qty;
        }
      });

      // 3. Bills / Sales (Reset කළ වේලාවට පසු විකුණුම් - Return වූ Qty අඩු කර Net Sold Qty ගනී)
      const billsSnapshot = await getDocs(collection(db, "bills"));
      const salesTotals = {};

      billsSnapshot.docs.forEach((docSnap) => {
        const data = docSnap.data();
        if (resetCutoffMs > 0) {
          const docMs = getDocTimestampMs(data);
          if (docMs > 0 && docMs < resetCutoffMs) return;
        }
        if (data.items && Array.isArray(data.items)) {
          data.items.forEach((item) => {
            const barcode = (item.upc || item.barcode)?.trim();
            const soldQty = parseFloat(item.qty || item.quantity) || 0;
            const returnedQty = parseFloat(item.returnedQty) || 0;
            const netSoldQty = Math.max(0, soldQty - returnedQty);
            if (barcode && productsMap[barcode]) {
              salesTotals[barcode] = (salesTotals[barcode] || 0) + netSoldQty;
            }
          });
        }
      });

      const calculatedList = Object.keys(productsMap).map((barcode) => {
        const purQty = purchaseTotals[barcode] || 0;
        const saleQty = salesTotals[barcode] || 0;
        const currentStock = purQty - saleQty;
        const info = productsMap[barcode];

        return {
          barcode: barcode,
          itemNameEn: info.en,
          itemNameSi: info.si,
          rackNo: info.rackNo,
          purchasesQty: purQty,
          saleQty: saleQty,
          stock: currentStock,
        };
      });

      setStockList(calculatedList);
      setFilteredStock(calculatedList);
    } catch (error) {
      console.error("Error calculating stock:", error);
    }
  };

  // සියලුම පරණ Stock ගණන් Reset / Clear කිරීම
  const handleClearStock = async () => {
    const ok = await showRoundConfirm({
      title: "Stock Clear කිරීම තහවුරු කරන්න",
      text: "ඔබට විශ්වාසද? දැනට තියෙන සියලුම Stock ගණන් (Purchases / Sales Qty) 0 බවට Reset කර, Delete කරපු අයිතම ඉවත් කරනු ලැබේ!",
      confirmButtonText: "ඔව්, Clear කරන්න",
      cancelButtonText: "අවලංගු කරන්න",
    });
    if (!ok) return;

    setResetLoading(true);
    try {
      const nowMs = Date.now();
      localStorage.setItem("pos_stock_reset_ms", String(nowMs));
      await setDoc(doc(db, "settings", "stock_reset"), {
        resetAtMs: nowMs,
        updatedAt: new Date(),
      });
      await calculateStock();
      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: "Stock සාර්ථකව Clear / Reset කළා!",
      });
    } catch (error) {
      console.error("Error resetting stock:", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "Stock Reset කිරීමේදී දෝෂයක් ඇති විය.",
      });
    } finally {
      setResetLoading(false);
    }
  };

  const handleRefresh = () => {
    setSearchQuery("");
    setShowSearchBox(false);
    setShowItemSearchModal(false);
    setSearchResultModal(null);
    calculateStock();
  };

  const handleSearchChange = (e) => {
    const value = e.target.value;
    setSearchQuery(value);

    if (!value.trim()) {
      setFilteredStock(stockList);
      return;
    }

    const queryText = value.toLowerCase();
    const filtered = stockList.filter(
      (item) =>
        item.barcode.toLowerCase().includes(queryText) ||
        item.itemNameEn.toLowerCase().includes(queryText) ||
        item.itemNameSi.toLowerCase().includes(queryText)
    );

    setFilteredStock(filtered);
  };

  const handleExecuteItemSearch = async (e) => {
    e.preventDefault();
    if (!itemBarcodeQuery.trim()) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "කරුණාකර Barcode එකක් ඇතුළත් කරන්න!",
      });
      return;
    }

    const foundItem = stockList.find(
      (item) => item.barcode.toLowerCase() === itemBarcodeQuery.trim().toLowerCase()
    );

    if (foundItem) {
      setSearchResultModal({
        stock: foundItem.stock,
        rack: foundItem.rackNo,
      });
    } else {
      setSearchResultModal({
        stock: 0,
        rack: "Not Found",
      });
    }
    setShowItemSearchModal(false);
  };

  return (
    <div className="st-main-container" style={{ width: "100%" }}>
      <div className="st-content-wrapper" style={{ width: "100%" }}>
        <div className="st-header-bar">
          <h2 className="st-title">Stock</h2>
          <div className="st-btn-group">
            <button className="st-btn-refresh" onClick={handleRefresh}>
              Refresh
            </button>
            <button
              className="st-btn-search-stock"
              onClick={() => {
                setShowSearchBox(!showSearchBox);
                setShowItemSearchModal(false);
              }}
            >
              Search Stock
            </button>
            <button
              className="st-btn-search-item-btn"
              onClick={() => {
                setShowItemSearchModal(true);
                setShowSearchBox(false);
              }}
            >
              Search Item
            </button>
            {showClearStockButton && (
              <button
                onClick={handleClearStock}
                disabled={resetLoading}
                style={{
                  backgroundColor: "#e53935",
                  color: "#fff",
                  border: "none",
                  padding: "8px 16px",
                  borderRadius: "5px",
                  fontWeight: "bold",
                  cursor: "pointer",
                }}
              >
                {resetLoading ? "Clearing..." : "Clear Stock"}
              </button>
            )}
          </div>
        </div>

        {/* Search Stock Input Bar */}
        {showSearchBox && (
          <div className="st-search-box-popup">
            <input
              type="text"
              placeholder="Type Barcode or Item Name (Sinhala/English)..."
              value={searchQuery}
              onChange={handleSearchChange}
              autoFocus
              style={{
                padding: "8px 12px",
                width: "320px",
                borderRadius: "4px",
                border: "1px solid #ccc",
                background: "#222",
                color: "#fff",
                outline: "none",
              }}
            />
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setFilteredStock(stockList);
                setShowSearchBox(false);
              }}
              style={{
                marginLeft: "10px",
                padding: "8px 12px",
                background: "#ccc",
                color: "#000",
                border: "none",
                fontWeight: "bold",
                cursor: "pointer",
                borderRadius: "4px",
              }}
            >
              Close
            </button>
          </div>
        )}

        {/* POPUP 1: Search Item Modal */}
        {showItemSearchModal && (
          <div className="st-modal-overlay">
            <div className="st-modal-card">
              <h3 className="st-modal-title">Search Item</h3>
              <form onSubmit={handleExecuteItemSearch}>
                <div className="st-modal-input-group">
                  <label>Search Item</label>
                  <input
                    type="text"
                    value={itemBarcodeQuery}
                    onChange={(e) => setItemBarcodeQuery(e.target.value)}
                    placeholder="Enter Barcode..."
                    autoFocus
                  />
                </div>
                <div className="st-modal-btn-row">
                  <button type="submit" className="st-modal-btn-blue">
                    Search Item
                  </button>
                  <button
                    type="button"
                    className="st-modal-btn-red"
                    onClick={() => {
                      setShowItemSearchModal(false);
                      setItemBarcodeQuery("");
                    }}
                  >
                    EXIT
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* POPUP 2: Available Stock Result Modal */}
        {searchResultModal && (
          <div className="st-modal-overlay">
            <div className="st-modal-card">
              <h3 className="st-modal-title">Available Stock</h3>
              <div className="st-result-grid">
                <div className="st-result-box">
                  <input type="text" readOnly value={searchResultModal.stock} />
                </div>
                <div className="st-result-rack">
                  <label>Rack No</label>
                  <input type="text" readOnly value={searchResultModal.rack} />
                </div>
              </div>
              <div
                className="st-modal-btn-row"
                style={{ justifyContent: "center", marginTop: "20px" }}
              >
                <button
                  type="button"
                  className="st-modal-btn-red"
                  onClick={() => {
                    setSearchResultModal(null);
                    setItemBarcodeQuery("");
                  }}
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Stock Table */}
        <div className="st-table-container">
          <table className="st-table">
            <thead>
              <tr>
                <th>Barcode</th>
                <th>Item Name</th>
                <th>Purchases Qty</th>
                <th>Sale Qty</th>
                <th>Stock</th>
              </tr>
            </thead>
            <tbody>
              {filteredStock.length > 0 ? (
                filteredStock.map((item, index) => (
                  <tr key={index}>
                    <td>{item.barcode}</td>
                    <td>
                      {item.itemNameSi
                        ? `${item.itemNameSi} (${item.itemNameEn})`
                        : item.itemNameEn}
                    </td>
                    <td>{item.purchasesQty}</td>
                    <td>{item.saleQty}</td>
                    <td
                      style={{
                        fontWeight: "bold",
                        color: item.stock < 0 ? "#ff5252" : "#69f0ae",
                      }}
                    >
                      {item.stock}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" style={{ textAlign: "center", padding: "20px" }}>
                    No matching stock found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}