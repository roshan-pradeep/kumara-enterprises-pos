import React, { useState, useEffect } from "react";
import { db } from "./firebase";
import {
  collection,
  getDocs,
  addDoc,
  query,
  where,
  updateDoc,
  doc,
} from "firebase/firestore";
import { showRoundAlert } from "./alerts";
import "./Stock.css";

export default function Purchases() {
  const [purchasesList, setPurchasesList] = useState([]);
  const [productsMap, setProductsMap] = useState({});
  const [showModal, setShowModal] = useState(false);

  // Form එකේ ඉන්පුට් සඳහා අවශ්‍ය State ටික
  const [invoiceNo, setInvoiceNo] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [barcode, setBarcode] = useState("");
  const [itemName, setItemName] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("");
  const [remark, setRemark] = useState("");

  // පේජ් එක ලෝඩ් වන විට ඩේටා ෆෙච් කරගැනීම
  useEffect(() => {
    fetchData();
  }, []);

  // ඩේටාබේස් එකෙන් ඩේටා ලබා ගැනීම (Products සහ Purchases)
  const fetchData = async () => {
    try {
      // 1. Products ටික අරන් මැප් කරගැනීම (Barcode එකෙන් Item Name එක සෙවීමට)
      const prodSnapshot = await getDocs(collection(db, "products"));
      const map = {};
      prodSnapshot.docs.forEach((docSnap) => {
        const data = docSnap.data();
        const code = data.upc_code?.trim();
        if (code) {
          map[code] = data.item_name_si
            ? `${data.item_name_si} (${data.item_name_en || data.item_name})`
            : data.item_name_en || data.item_name;
        }
      });
      setProductsMap(map);

      // 2. Purchases ටික ටේබල් එකට ලබා ගැනීම
      const purSnapshot = await getDocs(collection(db, "purchases"));
      const list = purSnapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));
      setPurchasesList(list);
    } catch (error) {
      console.error("Error fetching data:", error);
    }
  };

  // Barcode එක ටයිප් කරන විට අදාළ Item Name එක ඔටෝ සෙවීම
  const handleBarcodeChange = (e) => {
    const code = e.target.value;
    setBarcode(code);
    const trimmedCode = code.trim();
    if (productsMap[trimmedCode]) {
      setItemName(productsMap[trimmedCode]);
    } else {
      setItemName("");
    }
  };

  // ෆෝම් එක හිස් කිරීම (Clear)
  const handleClear = () => {
    setInvoiceNo("");
    setInvoiceDate("");
    setBarcode("");
    setItemName("");
    setPrice("");
    setQty("");
    setRemark("");
  };

  // ඩේටා ෆයර්බේස් එකට සේව් කිරීම සහ Products වල Cost එක Update කිරීම
  const handleSave = async (e) => {
    e.preventDefault();
    if (!invoiceNo || !barcode || !price || !qty) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "කරුණාකර අවශ්‍ය සියලුම තොරතුරු ඇතුළත් කරන්න!",
      });
      return;
    }

    try {
      const parsedPrice = parseFloat(price);
      const total = parsedPrice * parseInt(qty, 10);
      const trimmedBarcode = barcode.trim();

      // 1. Purchases collection එකට අලුත් තොග මිලදී ගැනීම සේව් කිරීම
      await addDoc(collection(db, "purchases"), {
        invoiceNo,
        invoiceDate: invoiceDate || new Date().toISOString().split("T")[0],
        barcode: trimmedBarcode,
        itemName: itemName || "Unknown Item",
        price: parsedPrice,
        cost: parsedPrice, // මිලදීගත් මිල cost ලෙසද සුරකිනු ලැබේ
        qty: parseInt(qty, 10),
        total,
        remark,
      });

      // 🌟 2. Products collection එකේ ඇති අදාළ භාණ්ඩයේ cost එකත් මෙම නව මිලට Update කිරීම
      const q = query(
        collection(db, "products"),
        where("upc_code", "==", trimmedBarcode)
      );
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        const productDoc = querySnapshot.docs[0];
        await updateDoc(doc(db, "products", productDoc.id), {
          cost: parsedPrice,
        });
      }

      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: "සාර්ථකව Save විය!",
      });
      handleClear();
      setShowModal(false);
      fetchData();
    } catch (error) {
      console.error("Error saving purchase:", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "ඩේටා සේව් කිරීමේදී දෝෂයක් ඇති විය.",
      });
    }
  };

  return (
    // මෙහි Sidebar කම්පොනන්ට් එක අයින් කර ඇත (App.jsx මඟින් පාලනය වන බැවින් Duplicate වීම වැළකේ)
    <div style={{ width: "100%", color: "#fff" }}>
      {/* ඉහළ ශීර්ෂය සහ බොත්තම් */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          background: "#262626",
          padding: "15px 20px",
          borderRadius: "6px",
          marginBottom: "20px",
        }}
      >
        <h2 style={{ margin: 0 }}>Purches Products</h2>
        <div>
          <button
            onClick={() => setShowModal(true)}
            style={{
              background: "#e53935",
              color: "#fff",
              border: "none",
              padding: "10px 20px",
              fontWeight: "bold",
              borderRadius: "4px",
              cursor: "pointer",
              marginRight: "10px",
            }}
          >
            Purches Item
          </button>
          <button
            onClick={fetchData}
            style={{
              background: "#ffb300",
              color: "#000",
              border: "none",
              padding: "10px 20px",
              fontWeight: "bold",
              borderRadius: "4px",
              cursor: "pointer",
            }}
          >
            Search
          </button>
        </div>
      </div>

      {/* Purchases පෙන්වන වගුව (Table) */}
      <div
        style={{
          background: "#262626",
          padding: "15px",
          borderRadius: "6px",
          overflowX: "auto",
        }}
      >
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            textAlign: "left",
          }}
        >
          <thead>
            <tr style={{ background: "#111" }}>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Invoice No
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Invoice Date
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Barcode
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Item Name
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Price
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Qty
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Total
              </th>
              <th style={{ padding: "12px", borderBottom: "1px solid #444" }}>
                Remark
              </th>
            </tr>
          </thead>
          <tbody>
            {purchasesList.length > 0 ? (
              purchasesList.map((item, index) => (
                <tr key={item.id || index}>
                  <td
                    style={{ padding: "12px", borderBottom: "1px solid #444" }}
                  >
                    {item.invoiceNo}
                  </td>
                  <td
                    style={{ padding: "12px", borderBottom: "1px solid #444" }}
                  >
                    {item.invoiceDate}
                  </td>
                  <td
                    style={{ padding: "12px", borderBottom: "1px solid #444" }}
                  >
                    {item.barcode}
                  </td>
                  <td
                    style={{ padding: "12px", borderBottom: "1px solid #444" }}
                  >
                    {item.itemName}
                  </td>
                  <td
                    style={{ padding: "12px", borderBottom: "1px solid #444" }}
                  >
                    {item.price}
                  </td>
                  <td
                    style={{ padding: "12px", borderBottom: "1px solid #444" }}
                  >
                    {item.qty}
                  </td>
                  <td
                    style={{ padding: "12px", borderBottom: "1px solid #444" }}
                  >
                    {item.total}
                  </td>
                  <td
                    style={{ padding: "12px", borderBottom: "1px solid #444" }}
                  >
                    {item.remark}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan="8"
                  style={{ textAlign: "center", padding: "20px" }}
                >
                  No purchases found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* අයිතම එකතු කිරීමට පෙන්වන Pop-up Modal එක */}
      {showModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            background: "rgba(0,0,0,0.7)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              background: "linear-gradient(135deg, #f06292, #ab47bc, #7e57c2)",
              padding: "30px",
              borderRadius: "10px",
              width: "480px",
              boxShadow: "0 15px 30px rgba(0,0,0,0.5)",
              color: "#fff",
            }}
          >
            <h2
              style={{
                textAlign: "center",
                marginTop: 0,
                marginBottom: "20px",
                color: "#000",
              }}
            >
              Tharindu Stores
            </h2>

            <form onSubmit={handleSave}>
              <div
                style={{
                  display: "flex",
                  marginBottom: "12px",
                  alignItems: "center",
                }}
              >
                <label
                  style={{ width: "130px", fontWeight: "bold", color: "#000" }}
                >
                  Invoice No
                </label>
                <input
                  type="text"
                  value={invoiceNo}
                  onChange={(e) => setInvoiceNo(e.target.value)}
                  style={{
                    flex: 1,
                    padding: "8px",
                    background: "#333",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                  }}
                  required
                />
              </div>

              <div
                style={{
                  display: "flex",
                  marginBottom: "12px",
                  alignItems: "center",
                }}
              >
                <label
                  style={{ width: "130px", fontWeight: "bold", color: "#000" }}
                >
                  Invoice Date
                </label>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  style={{
                    flex: 1,
                    padding: "8px",
                    background: "#333",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                  }}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  marginBottom: "12px",
                  alignItems: "center",
                }}
              >
                <label
                  style={{ width: "130px", fontWeight: "bold", color: "#000" }}
                >
                  Barcode
                </label>
                <input
                  type="text"
                  value={barcode}
                  onChange={handleBarcodeChange}
                  placeholder="Enter Barcode..."
                  style={{
                    flex: 1,
                    padding: "8px",
                    background: "#333",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                  }}
                  required
                />
              </div>

              <div
                style={{
                  display: "flex",
                  marginBottom: "12px",
                  alignItems: "center",
                }}
              >
                <label
                  style={{ width: "130px", fontWeight: "bold", color: "#000" }}
                >
                  Item Name
                </label>
                <input
                  type="text"
                  value={itemName}
                  readOnly
                  placeholder="Auto-filled..."
                  style={{
                    flex: 1,
                    padding: "8px",
                    background: "#444",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                  }}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  marginBottom: "12px",
                  alignItems: "center",
                }}
              >
                <label
                  style={{ width: "130px", fontWeight: "bold", color: "#000" }}
                >
                  Price
                </label>
                <input
                  type="number"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  style={{
                    flex: 1,
                    padding: "8px",
                    background: "#333",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                  }}
                  required
                />
              </div>

              <div
                style={{
                  display: "flex",
                  marginBottom: "12px",
                  alignItems: "center",
                }}
              >
                <label
                  style={{ width: "130px", fontWeight: "bold", color: "#000" }}
                >
                  Qty
                </label>
                <input
                  type="number"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  style={{
                    flex: 1,
                    padding: "8px",
                    background: "#333",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                  }}
                  required
                />
              </div>

              <div
                style={{
                  display: "flex",
                  marginBottom: "20px",
                  alignItems: "flex-start",
                }}
              >
                <label
                  style={{
                    width: "130px",
                    fontWeight: "bold",
                    color: "#000",
                    paddingTop: "8px",
                  }}
                >
                  Remark
                </label>
                <textarea
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  rows="3"
                  style={{
                    flex: 1,
                    padding: "8px",
                    background: "#333",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                    resize: "none",
                  }}
                ></textarea>
              </div>

              {/* පාලන බොත්තම් */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: "10px",
                }}
              >
                <button
                  type="submit"
                  style={{
                    flex: 1,
                    background: "#f44336",
                    color: "#fff",
                    border: "none",
                    padding: "10px",
                    fontWeight: "bold",
                    borderRadius: "4px",
                    cursor: "pointer",
                  }}
                >
                  SAVE
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  style={{
                    flex: 1,
                    background: "#ffeb3b",
                    color: "#000",
                    border: "none",
                    padding: "10px",
                    fontWeight: "bold",
                    borderRadius: "4px",
                    cursor: "pointer",
                  }}
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  style={{
                    flex: 1,
                    background: "#a5d6a7",
                    color: "#000",
                    border: "none",
                    padding: "10px",
                    fontWeight: "bold",
                    borderRadius: "4px",
                    cursor: "pointer",
                  }}
                >
                  EXIT
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}