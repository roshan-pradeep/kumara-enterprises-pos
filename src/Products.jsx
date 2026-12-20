import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "./firebase";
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

const SHOW_MRP_AND_SAVINGS = false;

function Products() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);

  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedText, setPastedText] = useState("");
  const [loading, setLoading] = useState(false);
  

  // =========================================================================
  // 🔘 බොත්තම් පෙන්වීම සහ සඟවීම පාලනය කිරීම (Admin Buttons Hide/Show Control)
  // =========================================================================
  const showAdminButtons = false; // <-- වෙනස් කිරීමට: true (පෙන්වීමට) / false (සඟවීමට)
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
    if (val === null || val === undefined || val === "") return 0;
    const cleanStr = String(val)
      .replace(/,/g, "")
      .replace(/[^0-9.-]/g, "")
      .trim();
    let num = parseFloat(cleanStr);
    if (!Number.isFinite(num)) return 0;

    // Excel එකෙන් 0.23 වගේ ඇවිත් තිබුණොත් ඒක 1000න් වැඩි කරලා 230 බවට පත් කිරීම
    if (num > 0 && num < 1) {
      num = Math.round(num * 1000);
    }
    return num;
  };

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
    if (!confirmDelete) return;

    setLoading(true);
    try {
      const querySnapshot = await getDocs(collection(db, "products"));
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
    } finally {
      setLoading(false);
    }
  };

  // 🚀 එකවර ඉක්මනින් ඩේටා Bulk Import කිරීම (Promise.all මඟින් Fast කර ඇත)
  const handleBulkImportProducts = async () => {
    if (!pastedText.trim()) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "ඩේටා Paste කරන්න!",
      });
      return;
    }

    setLoading(true);
    try {
      const rows = pastedText.trim().split("\n");
      const importPromises = [];
      let addedCount = 0;
      let skippedCount = 0;

      for (let row of rows) {
        if (!row.trim()) continue;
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
        }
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
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "Error parsing or importing data.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ width: "100%", padding: "20px" }}>
      <h1 style={{ color: "#fff" }}>Products List</h1>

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
        >
          Add/Update Products
        </button>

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
            >
              Delete All Products
            </button>
          </>
        )}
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
            placeholder="Paste your copied Excel rows here..."
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
          />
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
          >
            {loading ? "Importing Data... Please Wait" : "Start Import"}
          </button>
        </div>
      )}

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
        <thead style={{ backgroundColor: "#333" }}>
          <tr>
            <th style={{ padding: "10px" }}>UPC CODE</th>
            <th>ITEM NAME</th>
            <th>ITEM NAME ENGLISH</th>
            {SHOW_MRP_AND_SAVINGS && <th>Price</th>}
            <th>OUR PRICE</th>
            <th>Wholesale Price</th>
            <th>Rack No</th>
          </tr>
        </thead>
        <tbody>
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
                {SHOW_MRP_AND_SAVINGS && (
                  <td>
                    {typeof item.price === "number"
                      ? item.price.toFixed(2)
                      : item.price}
                  </td>
                )}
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
        </tbody>
      </table>
    </div>
  );
}

export default Products;