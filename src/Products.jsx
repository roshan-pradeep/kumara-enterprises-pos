import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "./firebase";
import { collection, getDocs, addDoc, query, where, deleteDoc, doc } from "firebase/firestore";

function Products() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedText, setPastedText] = useState("");
  const [loading, setLoading] = useState(false);

  // =========================================================================
  // 🔘 බොත්තම් පෙන්වීම සහ සඟවීම පාලනය කිරීම (Admin Buttons Hide/Show Control)
  // =========================================================================
  // මේක 'false' කරලා තියෙන නිසා Bulk Import සහ Delete All බොත්තම් දැන් පෙනෙන්නේ නැත.
  // අනාගතයේදී මේ බොත්තම් දෙක නැවත පෙන්වීමට අවශ්‍ය නම්, පහත 'false' යන්න 'true' ලෙස වෙනස් කරන්න.
  const showAdminButtons = false; // <-- වෙනස් කිරීමට: true (පෙන්වීමට) / false (සඟවීමට)
  // =========================================================================

  const fetchProducts = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, "products"));
      const productData = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setProducts(productData);
    } catch (error) {
      console.error("Error fetching products: ", error);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  // දශම අගයන් රුපියල් ගණනට හරවන Helper (0.23 -> 230)
  const parseNumber = (val) => {
    if (!val) return 0;
    let cleanStr = String(val).replace(/,/g, '').replace(/[^0-9.]/g, '').trim();
    let num = parseFloat(cleanStr);
    if (isNaN(num)) return 0;
    
    // Excel එකෙන් 0.23 වගේ ඇවිත් තිබුණොත් ඒක 1000න් වැඩි කරලා 230 බවට පත් කිරීම
    if (num > 0 && num < 1) {
      num = Math.round(num * 1000);
    }
    return num;
  };

  // සියලුම Products එකපාර Delete කිරීම
  const handleDeleteAllProducts = async () => {
    const confirmDelete = window.confirm("ඔබට විශ්වාසද? සියලුම Products ඩේටාබේස් එකෙන් ඉවත් කරනු ලැබේ!");
    if (!confirmDelete) return;

    setLoading(true);
    try {
      const querySnapshot = await getDocs(collection(db, "products"));
      const deletePromises = querySnapshot.docs.map(document => 
        deleteDoc(doc(db, "products", document.id))
      );
      await Promise.all(deletePromises);
      alert("සියලුම Products සාර්ථකව ඉවත් කළා!");
      fetchProducts();
    } catch (error) {
      console.error("Error deleting products:", error);
      alert("Error deleting products!");
    } finally {
      setLoading(false);
    }
  };

  // Bulk Import Logic
  const handleBulkImportProducts = async () => {
    if (!pastedText.trim()) {
      alert("කරුණාකර Excel ඩේටා Paste කරන්න!");
      return;
    }

    setLoading(true);

    try {
      const rows = pastedText.trim().split("\n");
      let addedCount = 0;
      let skippedCount = 0;

      for (let row of rows) {
        if (!row.trim()) continue;

        const cols = row.split("\t");
        const upc_code = cols[0] ? String(cols[0]).trim() : "";
        
        if (!upc_code) continue;

        const item_name_si = cols[1] ? String(cols[1]).trim() : "";
        const item_name_en = cols[2] ? String(cols[2]).trim() : "";
        
        // Excel Columns Order:
        // 0: UPC, 1: Name (Si), 2: Name (En), 3: Price, 4: Our Price, 5: Wholesale Price, 6: Rack No
        const price = parseNumber(cols[3]);
        const our_price = parseNumber(cols[4]);
        const wholesale_price = parseNumber(cols[5]);
        const rack_no = cols[6] ? String(cols[6]).trim() : "";

        // Duplicate UPC Check
        const q = query(collection(db, "products"), where("upc_code", "==", upc_code));
        const querySnapshot = await getDocs(q);

        if (!querySnapshot.empty) {
          skippedCount++;
          continue;
        }

        await addDoc(collection(db, "products"), {
          upc_code,
          item_name_si,
          item_name_en,
          price,
          our_price,
          wholesale_price,
          rack_no
        });
        addedCount++;
      }

      alert(`Import Completed!\nSuccessfully Added: ${addedCount}\nSkipped (Already Exists): ${skippedCount}`);
      setShowPasteBox(false);
      setPastedText("");
      fetchProducts();
    } catch (error) {
      console.error("Error importing bulk products:", error);
      alert("Error parsing or importing data.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ width: "100%", padding: "20px" }}>
      <h1 style={{ color: "#fff" }}>Products List</h1>
      
      <div style={{ display: "flex", gap: "10px", marginBottom: "15px", flexWrap: "wrap" }}>
        {/* Add/Update Products බොත්තම (මෙය හැමවිටම පෙනේ) */}
        <button 
          onClick={() => navigate("/add-product")} 
          style={{ padding: "10px 20px", backgroundColor: "#007bff", color: "white", cursor: "pointer", border: "none", borderRadius: "5px" }}
        >
          Add/Update Products
        </button>

        {/* ------------------------------------------------------------------ */}
        {/* 🙈 සඟවන ලද බොත්තම් කොටස (Hidden Admin Buttons Section) */}
        {/* 'showAdminButtons' යන්න true නම් පමණක් මෙම බොත්තම් දෙක පෙනෙනු ඇත. */}
        {/* ------------------------------------------------------------------ */}
        {showAdminButtons && (
          <>
            {/* Bulk Import බොත්තම */}
            <button 
              onClick={() => setShowPasteBox(!showPasteBox)} 
              style={{ padding: "10px 20px", backgroundColor: "#28a745", color: "white", cursor: "pointer", border: "none", borderRadius: "5px" }}
            >
              {showPasteBox ? "Close Import Box" : "Bulk Import (Paste from Excel)"}
            </button>

            {/* Delete All Products බොත්තම */}
            <button 
              onClick={handleDeleteAllProducts}
              disabled={loading}
              style={{ padding: "10px 20px", backgroundColor: "#dc3545", color: "white", cursor: "pointer", border: "none", borderRadius: "5px" }}
            >
              Delete All Products
            </button>
          </>
        )}
        {/* ------------------------------------------------------------------ */}
      </div>

      {/* Excel Paste Box එක (ಬොත්තම් සඟවා ඇති විට මෙයද ස්වයංක්‍රීයව වැසී ඇත) */}
      {showAdminButtons && showPasteBox && (
        <div style={{ backgroundColor: "#222", padding: "15px", borderRadius: "8px", marginBottom: "20px", border: "1px solid #444" }}>
          <h3 style={{ color: "#fff", marginTop: 0 }}>Paste Excel Data Here</h3>
          <p style={{ color: "#aaa", fontSize: "14px" }}>
            Order: <b>UPC | Name (Si) | Name (En) | Price | Our Price | Wholesale Price | Rack No</b>
          </p>
          <textarea
            rows="6"
            style={{ width: "100%", padding: "10px", backgroundColor: "#111", color: "#fff", border: "1px solid #555", borderRadius: "5px" }}
            placeholder="Paste your copied Excel rows here..."
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
          />
          <button 
            onClick={handleBulkImportProducts} 
            disabled={loading}
            style={{ marginTop: "10px", padding: "10px 20px", backgroundColor: "#28a745", color: "white", cursor: "pointer", border: "none", borderRadius: "5px" }}
          >
            {loading ? "Importing Data... Please Wait" : "Start Import"}
          </button>
        </div>
      )}

      <table border="1" style={{ width: "100%", borderCollapse: "collapse", marginTop: "20px", color: "#fff", borderColor: "#444" }}>
        <thead style={{ backgroundColor: "#333" }}>
          <tr>
            <th style={{ padding: "10px" }}>UPC CODE</th>
            <th>ITEM NAME</th>
            <th>ITEM NAME ENGLISH</th>
            <th>Price</th>
            <th>OUR PRICE</th>
            <th>Wholesale Price</th>
            <th>Rack No</th>
          </tr>
        </thead>
        <tbody>
          {products.map((item) => (
            <tr key={item.id} style={{ textAlign: "center", borderColor: "#444" }}>
              <td style={{ padding: "8px" }}>{item.upc_code}</td>
              <td>{item.item_name_si}</td>
              <td>{item.item_name_en}</td>
              <td>{typeof item.price === 'number' ? item.price.toFixed(2) : item.price}</td>
              <td>{typeof item.our_price === 'number' ? item.our_price.toFixed(2) : item.our_price}</td>
              <td>{typeof item.wholesale_price === 'number' ? item.wholesale_price.toFixed(2) : item.wholesale_price}</td>
              <td>{item.rack_no}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default Products;