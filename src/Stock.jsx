import { useState, useEffect } from "react";
import { db } from "./firebase";
import { collection, getDocs } from "firebase/firestore";
import "./Stock.css"; // සයිඩ්බාර් එක ඉවත් කර ඇත (Duplicate වීම වැළැක්වීමට)

export default function Stock() {
  const [stockList, setStockList] = useState([]);
  const [filteredStock, setFilteredStock] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearchBox, setShowSearchBox] = useState(false);
  
  // Search Item Modal States
  const [showItemSearchModal, setShowItemSearchModal] = useState(false);
  const [itemBarcodeQuery, setItemBarcodeQuery] = useState("");
  const [searchResultModal, setSearchResultModal] = useState(null);

  useEffect(() => {
    calculateStock();
  }, []);

  const calculateStock = async () => {
    try {
      // 1. Products (භාණ්ඩ ලැයිස්තුව) ලබා ගැනීම
      const productsSnapshot = await getDocs(collection(db, "products"));
      const productsMap = {};
      
      productsSnapshot.docs.forEach(doc => {
        const data = doc.data();
        const barcode = (data.upc_code || data.barcode)?.trim();
        if (barcode) {
          productsMap[barcode] = {
            en: data.item_name_en || data.item_name || "Unknown Item",
            si: data.item_name_si || data.item_name || "",
            rackNo: data.rack_no || data.rackNo || "-"
          };
        }
      });

      // 2. Purchases (මිදීගත් තොග) ලබා ගැනීම
      const purchasesSnapshot = await getDocs(collection(db, "purchases"));
      const purchaseTotals = {};
      purchasesSnapshot.docs.forEach(doc => {
        const data = doc.data();
        const barcode = data.barcode?.trim();
        const qty = parseFloat(data.qty) || 0;
        if (barcode) {
          purchaseTotals[barcode] = (purchaseTotals[barcode] || 0) + qty;
          if (!productsMap[barcode] && data.item_name) {
            productsMap[barcode] = { en: data.item_name, si: data.item_name, rackNo: "-" };
          }
        }
      });

      // 3. Bills / Sales (විකුණුම් බිල්පත්) හරහා විකුණුම් ප්‍රමාණයන් ලබා ගැනීම
      const billsSnapshot = await getDocs(collection(db, "bills"));
      const salesTotals = {};
      
      billsSnapshot.docs.forEach(doc => {
        const data = doc.data();
        // Billing.jsx මඟින් බිල්පතක items array එකක් තුළ භාණ්ඩ සුරැකේ
        if (data.items && Array.isArray(data.items)) {
          data.items.forEach(item => {
            const barcode = (item.upc || item.barcode)?.trim();
            const qty = parseFloat(item.qty) || 0;
            if (barcode) {
              salesTotals[barcode] = (salesTotals[barcode] || 0) + qty;
            }
          });
        }
      });

      const allBarcodes = new Set([
        ...Object.keys(productsMap), 
        ...Object.keys(purchaseTotals), 
        ...Object.keys(salesTotals)
      ]);
      
      const calculatedList = Array.from(allBarcodes).map(barcode => {
        const purQty = purchaseTotals[barcode] || 0;
        const saleQty = salesTotals[barcode] || 0;
        const currentStock = purQty - saleQty;
        const info = productsMap[barcode] || { en: "Unknown Item", si: "", rackNo: "-" };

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

  const handleRefresh = () => {
    setSearchQuery("");
    setShowSearchBox(false);
    setShowItemSearchModal(false);
    setSearchResultModal(null);
    calculateStock();
  };

  // Search Stock live filter
  const handleSearchChange = (e) => {
    const value = e.target.value;
    setSearchQuery(value);

    if (!value.trim()) {
      setFilteredStock(stockList);
      return;
    }

    const queryText = value.toLowerCase();
    const filtered = stockList.filter(item => 
      item.barcode.toLowerCase().includes(queryText) ||
      item.itemNameEn.toLowerCase().includes(queryText) ||
      item.itemNameSi.toLowerCase().includes(queryText)
    );

    setFilteredStock(filtered);
  };

  // Search Item by barcode modal submission
  const handleExecuteItemSearch = (e) => {
    e.preventDefault();
    if (!itemBarcodeQuery.trim()) {
      alert("කරුණාකර Barcode එකක් ඇතුළත් කරන්න!");
      return;
    }

    const foundItem = stockList.find(item => item.barcode.toLowerCase() === itemBarcodeQuery.trim().toLowerCase());

    if (foundItem) {
      setSearchResultModal({
        stock: foundItem.stock,
        rack: foundItem.rackNo
      });
    } else {
      setSearchResultModal({
        stock: 0,
        rack: "Not Found"
      });
    }
    setShowItemSearchModal(false);
  };

  return (
    <div className="st-main-container" style={{ width: '100%' }}>
      <div className="st-content-wrapper" style={{ width: '100%' }}>
        
        <div className="st-header-bar">
          <h2 className="st-title">Stock</h2>
          <div className="st-btn-group">
            <button className="st-btn-refresh" onClick={handleRefresh}>Refresh</button>
            <button className="st-btn-search-stock" onClick={() => { setShowSearchBox(!showSearchBox); setShowItemSearchModal(false); }}>Search Stock</button>
            <button className="st-btn-search-item-btn" onClick={() => { setShowItemSearchModal(true); setShowSearchBox(false); }}>Search Item</button>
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
              style={{ padding: "8px 12px", width: "320px", borderRadius: "4px", border: "1px solid #ccc", background: "#222", color: "#fff", outline: "none" }}
            />
            <button type="button" onClick={() => { setSearchQuery(""); setFilteredStock(stockList); setShowSearchBox(false); }} style={{ marginLeft: "10px", padding: "8px 12px", background: "#ccc", color: "#000", border: "none", fontWeight: "bold", cursor: "pointer", borderRadius: "4px" }}>Close</button>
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
                  <button type="submit" className="st-modal-btn-blue">Search Item</button>
                  <button type="button" className="st-modal-btn-red" onClick={() => { setShowItemSearchModal(false); setItemBarcodeQuery(""); }}>EXIT</button>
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
              <div className="st-modal-btn-row" style={{ justifyContent: "center", marginTop: "20px" }}>
                <button type="button" className="st-modal-btn-red" onClick={() => { setSearchResultModal(null); setItemBarcodeQuery(""); }}>OK</button>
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
                    <td>{item.itemNameSi ? `${item.itemNameSi} (${item.itemNameEn})` : item.itemNameEn}</td>
                    <td>{item.purchasesQty}</td>
                    <td>{item.saleQty}</td>
                    <td style={{ fontWeight: "bold", color: item.stock < 0 ? "#ff5252" : "#69f0ae" }}>{item.stock}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" style={{ textAlign: "center", padding: "20px" }}>No matching stock found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

      </div>
    </div>
  );
}