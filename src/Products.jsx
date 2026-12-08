import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "./firebase";
<<<<<<< HEAD
import {
  collection,
  getDocs,
  addDoc,
  query,
  where,
  deleteDoc,
  doc,
} from "firebase/firestore";
import { showRoundAlert, showRoundConfirm } from "./alerts";
=======
import { collection, getDocs, addDoc, query, where, deleteDoc, doc } from "firebase/firestore";
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c

function Products() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
<<<<<<< HEAD

=======
  
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedText, setPastedText] = useState("");
  const [loading, setLoading] = useState(false);

  // =========================================================================
  // 🔘 බොත්තම් පෙන්වීම සහ සඟවීම පාලනය කිරීම (Admin Buttons Hide/Show Control)
  // =========================================================================
<<<<<<< HEAD
  const showAdminButtons = true; // <-- වෙනස් කිරීමට: true (පෙන්වීමට) / false (සඟවීමට)
=======
  // මේක 'false' කරලා තියෙන නිසා Bulk Import සහ Delete All බොත්තම් දැන් පෙනෙන්නේ නැත.
  // අනාගතයේදී මේ බොත්තම් දෙක නැවත පෙන්වීමට අවශ්‍ය නම්, පහත 'false' යන්න 'true' ලෙස වෙනස් කරන්න.
  const showAdminButtons = false; // <-- වෙනස් කිරීමට: true (පෙන්වීමට) / false (සඟවීමට)
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
  // =========================================================================

  const fetchProducts = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, "products"));
      const productData = querySnapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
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
<<<<<<< HEAD
    if (val === null || val === undefined || val === "") return 0;
    const cleanStr = String(val)
      .replace(/,/g, "")
      .replace(/[^0-9.-]/g, "")
      .trim();
    let num = parseFloat(cleanStr);
    if (!Number.isFinite(num)) return 0;

=======
    if (!val) return 0;
    let cleanStr = String(val).replace(/,/g, '').replace(/[^0-9.]/g, '').trim();
    let num = parseFloat(cleanStr);
    if (isNaN(num)) return 0;
    
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
    // Excel එකෙන් 0.23 වගේ ඇවිත් තිබුණොත් ඒක 1000න් වැඩි කරලා 230 බවට පත් කිරීම
    if (num > 0 && num < 1) {
      num = Math.round(num * 1000);
    }
    return num;
  };

<<<<<<< HEAD
  // ඕනෑම field name එකකින් Wholesale / Bulk Price එක නිවැරදිව ගැනීම
  const getWholesalePriceValue = (item) => {
    if (!item || typeof item !== "object") return 0;
    const raw =
      item.wholesale_price !== undefined &&
      item.wholesale_price !== null &&
      item.wholesale_price !== ""
        ? item.wholesale_price
        : item.bulk_price !== undefined &&
          item.bulk_price !== null &&
          item.bulk_price !== ""
        ? item.bulk_price
        : item.wholesalePrice !== undefined &&
          item.wholesalePrice !== null &&
          item.wholesalePrice !== ""
        ? item.wholesalePrice
        : item.bulkPrice !== undefined &&
          item.bulkPrice !== null &&
          item.bulkPrice !== ""
        ? item.bulkPrice
        : 0;

    const num = parseFloat(String(raw).replace(/,/g, ""));
    return Number.isFinite(num) ? num : 0;
  };

  // සියලුම Products එකපාර Delete කිරීම
  const handleDeleteAllProducts = async () => {
    const confirmDelete = await showRoundConfirm({
      title: "සියලු Products ඉවත් කරන්නද?",
      text: "ඔබට විශ්වාසද? සියලුම Products ඩේටාබේස් එකෙන් ඉවත් කරනු ලැබේ!",
      confirmButtonText: "ඔව්, ඉවත් කරන්න",
      cancelButtonText: "අවලංගු කරන්න",
    });
=======
  // සියලුම Products එකපාර Delete කිරීම
  const handleDeleteAllProducts = async () => {
    const confirmDelete = window.confirm("ඔබට විශ්වාසද? සියලුම Products ඩේටාබේස් එකෙන් ඉවත් කරනු ලැබේ!");
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
    if (!confirmDelete) return;

    setLoading(true);
    try {
      const querySnapshot = await getDocs(collection(db, "products"));
<<<<<<< HEAD
      const deletePromises = querySnapshot.docs.map((document) =>
        deleteDoc(doc(db, "products", document.id))
      );
      await Promise.all(deletePromises);
      await showRoundAlert({
        icon: "success",
        title: "සාර්ථකයි",
        text: "සියලුම Products සාර්ථකව ඉවත් කළා!",
      });
      fetchProducts();
    } catch (error) {
      console.error("Error deleting products:", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "Products ඉවත් කිරීමේදී දෝෂයක් ඇති විය!",
      });
=======
      const deletePromises = querySnapshot.docs.map(document => 
        deleteDoc(doc(db, "products", document.id))
      );
      await Promise.all(deletePromises);
      alert("සියලුම Products සාර්ථකව ඉවත් කළා!");
      fetchProducts();
    } catch (error) {
      console.error("Error deleting products:", error);
      alert("Error deleting products!");
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
    } finally {
      setLoading(false);
    }
  };

<<<<<<< HEAD
  // 🚀 එකවර ඉක්මනින් ඩේටා Bulk Import කිරීම (Promise.all මඟින් Fast කර ඇත)
  const handleBulkImportProducts = async () => {
    if (!pastedText.trim()) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "ඩේටා Paste කරන්න!",
      });
=======
  // Bulk Import Logic
  const handleBulkImportProducts = async () => {
    if (!pastedText.trim()) {
      alert("කරුණාකර Excel ඩේටා Paste කරන්න!");
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
      return;
    }

    setLoading(true);
<<<<<<< HEAD
=======

>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
    try {
      const rows = pastedText.trim().split("\n");
      const importPromises = [];
      let addedCount = 0;
      let skippedCount = 0;

      for (let row of rows) {
        if (!row.trim()) continue;
<<<<<<< HEAD
        const cols = row.split("\t");

        if (cols.length >= 1 && cols[0].trim() !== "") {
          const upc_code = cols[0]?.trim() || "";
          const item_name_si = cols[1]?.trim() || "";
          const item_name_en = cols[2]?.trim() || "";
          const price = parseNumber(cols[3]);
          const our_price = parseNumber(cols[4]);
          const wholesale_price = parseNumber(cols[5]);
          const rack_no = cols[6]?.trim() || "";

          // Header row එකක් paste වෙලා තිබුණොත් skip කිරීම
          if (
            upc_code.toLowerCase() === "upc" ||
            upc_code.toLowerCase() === "upc code"
          ) {
            continue;
          }

          // මෙම UPC Code එක දැනටමත් ඩේටාබේස් එකේ ඇත්දැයි පරීක්ෂා කිරීම
          const q = query(
            collection(db, "products"),
            where("upc_code", "==", upc_code)
          );
          const querySnapshot = await getDocs(q);

          if (!querySnapshot.empty) {
            skippedCount++;
            continue;
          }

          // Wholesale Price field names සියල්ලටම එකම value එක save කිරීම (Add/Update & Table දෙකටම)
          const savePromise = addDoc(collection(db, "products"), {
            upc_code,
            item_name_si,
            item_name_en,
            price,
            our_price,
            wholesale_price,
            bulk_price: wholesale_price,
            wholesalePrice: wholesale_price,
            rack_no,
          });

          importPromises.push(savePromise);
          addedCount++;
=======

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
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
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

      await Promise.all(importPromises);

      await showRoundAlert({
        icon: "success",
        title: "Import Completed!",
        text: `Successfully Added: ${addedCount} | Skipped (Already Exists): ${skippedCount}`,
      });
      setShowPasteBox(false);
      setPastedText("");

      setTimeout(() => {
        fetchProducts();
      }, 1000);
    } catch (error) {
      console.error("Error importing bulk products:", error);
<<<<<<< HEAD
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "Error parsing or importing data.",
      });
=======
      alert("Error parsing or importing data.");
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ width: "100%", padding: "20px" }}>
      <h1 style={{ color: "#fff" }}>Products List</h1>
<<<<<<< HEAD

      <div
        style={{
          display: "flex",
          gap: "10px",
          marginBottom: "15px",
          flexWrap: "wrap",
        }}
      >
        <button
          onClick={() => navigate("/add-product")}
          style={{
            padding: "10px 20px",
            backgroundColor: "#007bff",
            color: "white",
            cursor: "pointer",
            border: "none",
            borderRadius: "5px",
          }}
=======
      
      <div style={{ display: "flex", gap: "10px", marginBottom: "15px", flexWrap: "wrap" }}>
        {/* Add/Update Products බොත්තම (මෙය හැමවිටම පෙනේ) */}
        <button 
          onClick={() => navigate("/add-product")} 
          style={{ padding: "10px 20px", backgroundColor: "#007bff", color: "white", cursor: "pointer", border: "none", borderRadius: "5px" }}
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
        >
          Add/Update Products
        </button>

<<<<<<< HEAD
        {showAdminButtons && (
          <>
            <button
              onClick={() => setShowPasteBox(!showPasteBox)}
              style={{
                padding: "10px 20px",
                backgroundColor: "#28a745",
                color: "white",
                cursor: "pointer",
                border: "none",
                borderRadius: "5px",
              }}
            >
              {showPasteBox
                ? "Close Import Box"
                : "Bulk Import (Paste from Excel)"}
            </button>

            <button
              onClick={handleDeleteAllProducts}
              disabled={loading}
              style={{
                padding: "10px 20px",
                backgroundColor: "#dc3545",
                color: "white",
                cursor: "pointer",
                border: "none",
                borderRadius: "5px",
              }}
=======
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
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
            >
              Delete All Products
            </button>
          </>
        )}
<<<<<<< HEAD
      </div>

      {showAdminButtons && showPasteBox && (
        <div
          style={{
            backgroundColor: "#222",
            padding: "15px",
            borderRadius: "8px",
            marginBottom: "20px",
            border: "1px solid #444",
          }}
        >
          <h3 style={{ color: "#fff", marginTop: 0 }}>Paste Excel Data Here</h3>
          <p style={{ color: "#aaa", fontSize: "14px" }}>
            Order:{" "}
            <b>
              UPC | Name (Si) | Name (En) | Price | Our Price | Wholesale Price |
              Rack No
            </b>
          </p>
          <textarea
            rows="6"
            style={{
              width: "100%",
              padding: "10px",
              backgroundColor: "#111",
              color: "#fff",
              border: "1px solid #555",
              borderRadius: "5px",
            }}
=======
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
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
            placeholder="Paste your copied Excel rows here..."
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
          />
<<<<<<< HEAD
          <button
            onClick={handleBulkImportProducts}
            disabled={loading}
            style={{
              marginTop: "10px",
              padding: "10px 20px",
              backgroundColor: "#28a745",
              color: "white",
              cursor: "pointer",
              border: "none",
              borderRadius: "5px",
            }}
=======
          <button 
            onClick={handleBulkImportProducts} 
            disabled={loading}
            style={{ marginTop: "10px", padding: "10px 20px", backgroundColor: "#28a745", color: "white", cursor: "pointer", border: "none", borderRadius: "5px" }}
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
          >
            {loading ? "Importing Data... Please Wait" : "Start Import"}
          </button>
        </div>
      )}

<<<<<<< HEAD
      <table
        border="1"
        style={{
          width: "100%",
          borderCollapse: "collapse",
          marginTop: "20px",
          color: "#fff",
          borderColor: "#444",
        }}
      >
=======
      <table border="1" style={{ width: "100%", borderCollapse: "collapse", marginTop: "20px", color: "#fff", borderColor: "#444" }}>
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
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
<<<<<<< HEAD
          {products.map((item) => {
            const wholesaleVal = getWholesalePriceValue(item);
            return (
              <tr
                key={item.id}
                style={{ textAlign: "center", borderColor: "#444" }}
              >
                <td style={{ padding: "8px" }}>{item.upc_code}</td>
                <td>{item.item_name_si}</td>
                <td>{item.item_name_en}</td>
                <td>
                  {typeof item.price === "number"
                    ? item.price.toFixed(2)
                    : item.price}
                </td>
                <td>
                  {typeof item.our_price === "number"
                    ? item.our_price.toFixed(2)
                    : item.our_price}
                </td>
                <td>{wholesaleVal.toFixed(2)}</td>
                <td>{item.rack_no}</td>
              </tr>
            );
          })}
=======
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
>>>>>>> 81665b61f2dff30dccbf9d9f4a4c3911c505ab3c
        </tbody>
      </table>
    </div>
  );
}

export default Products;