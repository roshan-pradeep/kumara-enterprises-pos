import { useState, useEffect } from "react";
import { db } from "./firebase";
import { collection, addDoc, query, where, getDocs, updateDoc, deleteDoc, doc } from "firebase/firestore";

import "./AddProduct.css";

function AddProduct() {
  // භාෂාව සඳහා State එක (සිංහල / English)
  const [lang, setLang] = useState("si"); 

  // භාණ්ඩයේ දත්ත සඳහා State එක (keywords ක්ෂේත්‍රයද සමඟ)
  const [product, setProduct] = useState({
    upc_code: "",
    item_name_si: "",
    item_name_en: "",
    price: "",
    our_price: "",
    bulk_price: "",
    rack_no: "",
    keywords: "", // Singlish හෝ වෙනත් මැලේසියානු/අතිරේක සෙවුම් වචන සඳහා
  });

  // ඩොකියුමන්ට් අංකය (Update/Delete සඳහා)
  const [docId, setDocId] = useState(null);

  // ලස්සන Toast Notification පෙන්වීම සඳහා State එක
  const [notification, setNotification] = useState({ message: "", type: "" });

  // මකා දැමීම තහවුරු කිරීමේ Custom Modal එක පෙන්වීම සඳහා State එක
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Real-time Autocomplete Suggestions සඳහා State එක
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Notification එකක් පහසුවෙන් පෙන්වීමට සහ තත්පර කිහිපයකින් එය අាក់රීය කිරීමට
  const showNotification = (msg, type = "success") => {
    setNotification({ message: msg, type: type });
    setTimeout(() => {
      setNotification({ message: "", type: "" });
    }, 3500); 
  };

  // Input Fields වල අගයන් වෙනස් වන විට State එක යාවත්කාලීන කිරීම සහ Live Search ක්‍රියාත්මක කිරීම
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setProduct({ ...product, [name]: value });

    // Barcode එක හෝ නම ටයිප් කරන විට Live suggestions සෙවීම
    if (name === "upc_code" || name === "item_name_si" || name === "item_name_en") {
      fetchLiveSuggestions(value);
    }
  };

  // Real-time Database එකෙන් අදාළ අකුරුවලට සමාන බඩු සෙවීම (Autocomplete)
  const fetchLiveSuggestions = async (searchTerm) => {
    if (!searchTerm || searchTerm.trim().length === 0) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    try {
      const queryText = searchTerm.toLowerCase().trim();
      const productsRef = collection(db, "products");
      const querySnapshot = await getDocs(productsRef);
      
      let matchedItems = [];
      querySnapshot.forEach((docSnap) => {
        const data = { id: docSnap.id, ...docSnap.data() };
        const barcode = (data.upc_code || "").toLowerCase();
        const nameSi = (data.item_name_si || "").toLowerCase();
        const nameEn = (data.item_name_en || "").toLowerCase();
        const keywordsStr = (data.keywords || "").toLowerCase();

        // Barcode, Sinhala name, English name හෝ Keywords වලින් එකක මැච් වෙනවද බලමු
        if (
          barcode.includes(queryText) || 
          nameSi.includes(queryText) || 
          nameEn.includes(queryText) ||
          keywordsStr.includes(queryText)
        ) {
          matchedItems.push(data);
        }
      });

      setSuggestions(matchedItems.slice(0, 5)); // උපරිම ප්‍රතිඵල 5ක් පෙන්වයි
      setShowSuggestions(true);
    } catch (error) {
      console.error("Error fetching suggestions:", error);
    }
  };

  // ඩ්‍රොප්ඩවුන් එකෙන් අයිතමයක් ක්ලික් කළ විට එම දත්ත ෆෝම් එකට ලබා ගැනීම
  const handleSelectSuggestion = (selectedItem) => {
    setDocId(selectedItem.id);
    setProduct({
      upc_code: selectedItem.upc_code || "",
      item_name_si: selectedItem.item_name_si || "",
      item_name_en: selectedItem.item_name_en || "",
      price: selectedItem.price || "",
      our_price: selectedItem.our_price || "",
      bulk_price: selectedItem.bulk_price || "",
      rack_no: selectedItem.rack_no || "",
      keywords: selectedItem.keywords || "",
    });
    setSuggestions([]);
    setShowSuggestions(false);
    showNotification(lang === "si" ? "භාණ්ඩය සාර්ථකව තෝරා ගන්නා ලදී!" : "Product selected successfully!", "success");
  };

  // භාෂාව මාරු කිරීමේ බොත්තම ක්‍රියාත්මක කිරීම (Toggle)
  const toggleLanguage = () => {
    setLang(lang === "si" ? "en" : "si");
  };

  // 1. භාණ්ඩයක් සෙවීම (Search by Barcode button)
  const handleSearchProduct = async () => {
    if (!product.upc_code.trim()) {
      showNotification(lang === "si" ? "කරුණාකර Barcode අංකයක් ඇතුළත් කරන්න!" : "Please enter a barcode number!", "error");
      return;
    }
    try {
      const q = query(collection(db, "products"), where("upc_code", "==", product.upc_code.trim()));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        const docSnap = querySnapshot.docs[0];
        setDocId(docSnap.id); 
        setProduct(docSnap.data());
        showNotification(lang === "si" ? "භාණ්ඩය සාර්ථකව සොයා ගන්නා ලදී!" : "Product found successfully!", "success");
      } else {
        showNotification(lang === "si" ? "එම Barcode අංකයට අදාළ භාණ්ඩයක් හමු නොවීය!" : "Product not found!", "error");
      }
    } catch (error) {
      console.error("Error searching product:", error);
      showNotification(lang === "si" ? "සෙවීමේදී දෝෂයක් ඇති විය." : "Error searching product.", "error");
    }
  };

  // 2. අලුත් භාණ්ඩයක් එකතු කිරීම (Add Product)
  const handleAddProduct = async () => {
    if (!product.upc_code || !product.item_name_en || !product.our_price) {
      showNotification(lang === "si" ? "අනිවාර්ය දත්ත (Barcode, Name, Price) පුරවන්න!" : "Please fill required fields!", "error");
      return;
    }

    try {
      const q = query(collection(db, "products"), where("upc_code", "==", product.upc_code.trim()));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        showNotification(lang === "si" 
          ? "⚠️ අවවාදයයි: මෙම Barcode එක දැනටමත් ඩේටාබේස් එකේ පවතී!" 
          : "⚠️ Warning: This barcode already exists in the database!", "error");
        return;
      }

      await addDoc(collection(db, "products"), {
        ...product,
        upc_code: product.upc_code.trim(),
        price: parseFloat(product.price) || 0,
        our_price: parseFloat(product.our_price) || 0,
        bulk_price: parseFloat(product.bulk_price) || 0,
      });

      showNotification(lang === "si" ? "භාණ්ඩය සාර්ථකව එකතු විය!" : "Product added successfully!", "success");
      handleClear();
    } catch (error) {
      console.error("Error adding product:", error);
      showNotification(lang === "si" ? "එකතු කිරීමේදී දෝෂයක් ඇති විය." : "Error adding product.", "error");
    }
  };

  // 3. වෙනස්කම් යාවත්කාලීන කිරීම (Update Product)
  const handleUpdateProduct = async () => {
    if (!docId) {
      showNotification(lang === "si" ? "පළමුව භාණ්ඩයක් සෙවීම (Search) කළ යුතුය!" : "Please search for a product first!", "error");
      return;
    }
    try {
      const productRef = doc(db, "products", docId);
      await updateDoc(productRef, {
        ...product,
        price: parseFloat(product.price) || 0,
        our_price: parseFloat(product.our_price) || 0,
        bulk_price: parseFloat(product.bulk_price) || 0,
      });
      showNotification(lang === "si" ? "භාණ්ඩය සාර්ථකව යාවත්කාලීන විය!" : "Product updated successfully!", "success");
    } catch (error) {
      console.error("Error updating product:", error);
      showNotification(lang === "si" ? "යාවත්කාලීන කිරීමේදී දෝෂයක් ඇති විය." : "Error updating product.", "error");
    }
  };

  // 4. Delete බොත්තම එබූ විට Custom Modal එක පෙන්වීම
  const handleDeleteClick = () => {
    if (!docId) {
      showNotification(lang === "si" ? "පළමුව මකා දැමිය යුතු භාණ්ඩය සෙවීම (Search) කළ යුතුය!" : "Please search for a product to delete!", "error");
      return;
    }
    setShowDeleteModal(true); // Custom Delete Popup එක පෙන්වයි
  };

  // සැබැවින්ම ඩේටාබේස් එකෙන් භාණ්ඩය මකා දැමීම (Confirm කළ පසු)
  const confirmDeleteProduct = async () => {
    try {
      await deleteDoc(doc(db, "products", docId));
      setShowDeleteModal(false);
      showNotification(lang === "si" ? "භාණ්ඩය සාර්ථකව මකා දමන ලදී!" : "Product deleted successfully!", "success");
      handleClear();
    } catch (error) {
      console.error("Error deleting product:", error);
      setShowDeleteModal(false);
      showNotification(lang === "si" ? "මකා දැමීමේදී දෝෂයක් ඇති විය." : "Error deleting product.", "error");
    }
  };

  // 5. Form එක හිස් කිරීම (Clear)
  const handleClear = () => {
    setProduct({
      upc_code: "",
      item_name_si: "",
      item_name_en: "",
      price: "",
      our_price: "",
      bulk_price: "",
      rack_no: "",
      keywords: "",
    });
    setDocId(null);
    setSuggestions([]);
  };

  const labels = {
    si: {
      title: "භාණ්ඩ එකතු කිරීම / කළමනාකරණය",
      barcode: "Barcode අංකය",
      nameSi: "භාණ්ඩයේ නම (සිංහල)",
      nameEn: "භාණ්ඩයේ නම (English)",
      keywords: "සෙවුම් වචන / Singlish Keywords (උදා: parippu, dhal)",
      mktPrice: "සඳහන් මිල",
      ourPrice: "අපේ මිල",
      bulkPrice: "තොග මිල",
      rackNo: "Rack No",
      btnSearch: "Search",
      btnClear: "Clear",
      btnDelete: "Delete",
      btnAdd: "Add Product",
      btnUpdate: "Save Update",
      btnExit: "Exit",
      btnLang: "English",
      phBarcode: "Scan UPC...",
      deleteConfirmTitle: "භාණ්ඩය මකා දැමීම තහවුරු කරන්න",
      deleteConfirmMsg: "ඔබට මෙම භාණ්ඩය ඩේටාබේස් එකෙන් ඉවත් කිරීමට අවශ්‍යම ද?",
      btnYes: "ඔව්, මකන්න",
      btnCancel: "අවලංගු කරන්න",
    },
    en: {
      title: "Add & Manage Products",
      barcode: "Barcode Number",
      nameSi: "Item Name (Sinhala)",
      nameEn: "Item Name (English)",
      keywords: "Search Keywords / Singlish (e.g., parippu, dhal)",
      mktPrice: "Market Price",
      ourPrice: "Our Price",
      bulkPrice: "Bulk Price",
      rackNo: "Rack No",
      btnSearch: "Search",
      btnClear: "Clear",
      btnDelete: "Delete",
      btnAdd: "Add Product",
      btnUpdate: "Save Update",
      btnExit: "Exit",
      btnLang: "සිංහල",
      phBarcode: "Scan or type UPC...",
      deleteConfirmTitle: "Confirm Deletion",
      deleteConfirmMsg: "Are you sure you want to delete this product from the database?",
      btnYes: "Yes, Delete",
      btnCancel: "Cancel",
    },
  };

  const t = labels[lang];

  return (
    <div className="main-container">
      
      {/* 1. ඉහළින් පෙන්වන නවීන Toast Notification එක */}
      {notification.message && (
        <div style={{
          position: "fixed",
          top: "20px",
          right: "20px",
          zIndex: 9999,
          backgroundColor: notification.type === "error" ? "#e74c3c" : "#2ecc71",
          color: "white",
          padding: "15px 30px",
          borderRadius: "6px",
          boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
          fontWeight: "600",
          fontFamily: "'Poppins', sans-serif",
          transition: "all 0.3s ease"
        }}>
          {notification.message}
        </div>
      )}

      {/* 2. මකා දැමීම තහවුරු කරන ලස්සන Custom Delete Popup Modal එක */}
      {showDeleteModal && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          backgroundColor: "rgba(0, 0, 0, 0.5)",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          zIndex: 10000,
          backdropFilter: "blur(3px)"
        }}>
          <div style={{
            backgroundColor: "white",
            padding: "25px",
            borderRadius: "10px",
            width: "380px",
            textAlign: "center",
            boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
            fontFamily: "'Poppins', sans-serif"
          }}>
            <h3 style={{ margin: "0 0 10px 0", color: "#e74c3c", fontSize: "20px" }}>⚠️ {t.deleteConfirmTitle}</h3>
            <p style={{ margin: "0 0 20px 0", color: "#555", fontSize: "14px", lineHeight: "1.5" }}>{t.deleteConfirmMsg}</p>
            <div style={{ display: "flex", justifyContent: "center", gap: "12px" }}>
              <button onClick={() => setShowDeleteModal(false)} style={{
                backgroundColor: "#95a5a6",
                color: "white",
                border: "none",
                padding: "8px 18px",
                borderRadius: "5px",
                cursor: "pointer",
                fontWeight: "600"
              }}>
                {t.btnCancel}
              </button>
              <button onClick={confirmDeleteProduct} style={{
                backgroundColor: "#e74c3c",
                color: "white",
                border: "none",
                padding: "8px 18px",
                borderRadius: "5px",
                cursor: "pointer",
                fontWeight: "600"
              }}>
                {t.btnYes}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="content-wrapper">
        <div className="header-row">
          <h1 className="store-title">Tharindu Stores</h1>
          <button onClick={toggleLanguage} className="nav-link btn-lang">
            {t.btnLang}
          </button>
        </div>

        {/* ප්‍රධාන Form Card එක */}
        <div className="form-card">
          <h2 className="form-title">{t.title}</h2>
          
          <div className="form-grid" style={{ position: "relative" }}>
            
            {/* Barcode සහ Search row එක (Live Autocomplete සමඟ) */}
            <div className="form-group full-width search-row" style={{ display: "flex", flexDirection: "row", gap: "10px", alignItems: "flex-end", position: "relative" }}>
              <div style={{ flex: 1, position: "relative" }}>
                <label>{t.barcode}</label>
                <input 
                  type="text" 
                  name="upc_code" 
                  value={product.upc_code} 
                  onChange={handleInputChange} 
                  placeholder={t.phBarcode} 
                  autoComplete="off"
                />

                {/* Live Autocomplete Suggestions Dropdown එක */}
                {showSuggestions && suggestions.length > 0 && (
                  <ul style={{
                    position: "absolute",
                    top: "100%",
                    left: 0,
                    width: "100%",
                    backgroundColor: "white",
                    border: "1px solid #ccc",
                    borderRadius: "5px",
                    listStyle: "none",
                    padding: 0,
                    margin: "4px 0 0 0",
                    boxShadow: "0 4px 10px rgba(0,0,0,0.15)",
                    zIndex: 999
                  }}>
                    {suggestions.map((item) => (
                      <li
                        key={item.id}
                        onClick={() => handleSelectSuggestion(item)}
                        style={{
                          padding: "10px 12px",
                          borderBottom: "1px solid #eee",
                          cursor: "pointer",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          fontSize: "14px"
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = "#f0f0f0"}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = "white"}
                      >
                        <span><strong>{item.item_name_si || item.item_name_en}</strong> <small style={{color: "#666"}}>({item.upc_code})</small></span>
                        <span style={{ color: "#27ae60", fontWeight: "600" }}>Rs. {item.our_price}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* SEARCH BUTTON (Orange) */}
              <button onClick={handleSearchProduct} className="nav-link btn-search" style={{ backgroundColor: "#e67e22", color: "white", height: "45px" }}>
                {t.btnSearch}
              </button>
            </div>

            {/* සිංහල නම */}
            <div className="form-group col-6">
              <label>{t.nameSi}</label>
              <input type="text" name="item_name_si" value={product.item_name_si} onChange={handleInputChange} placeholder="සිංහලෙන් නම (උදා: පරිප්පු)..." />
            </div>
            
            {/* ඉංග්‍රීසි නම */}
            <div className="form-group col-6">
              <label>{t.nameEn} <span className="required">*</span></label>
              <input type="text" name="item_name_en" value={product.item_name_en} onChange={handleInputChange} placeholder="English name (e.g., Dhal)..." />
            </div>

            {/* Singlish Keywords / Tags (පහසුවෙන් සෙවීම සඳහා) */}
            <div className="form-group full-width">
              <label>{t.keywords}</label>
              <input type="text" name="keywords" value={product.keywords} onChange={handleInputChange} placeholder="parippu, dhal, pari pu..." />
            </div>

            {/* මිල ගණන් (Prices) */}
            <div className="form-group col-4">
              <label>{t.mktPrice}</label>
              <input type="number" name="price" value={product.price} onChange={handleInputChange} placeholder="0.00" />
            </div>

            <div className="form-group col-4">
              <label>{t.ourPrice} <span className="required">*</span></label>
              <input type="number" name="our_price" value={product.our_price} onChange={handleInputChange} placeholder="0.00" />
            </div>

            <div className="form-group col-4">
              <label>{t.bulkPrice}</label>
              <input type="number" name="bulk_price" value={product.bulk_price} onChange={handleInputChange} placeholder="0.00" />
            </div>

            {/* Rack No */}
            <div className="form-group full-width" style={{ width: "200px" }}>
              <label>{t.rackNo}</label>
              <input type="text" name="rack_no" value={product.rack_no} onChange={handleInputChange} placeholder="Rack No" />
            </div>
          </div>
        </div>

        {/* Clear සහ Delete පාලක බොත්තම් */}
        <div className="form-action-panel" style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", padding: "10px 0" }}>
           <button onClick={handleClear} className="nav-link btn-clear" style={{ backgroundColor: "#00bcd4", color: "white", padding: "10px 25px" }}>
            {t.btnClear}
          </button>
          <button onClick={handleDeleteClick} className="nav-link btn-delete" style={{ backgroundColor: "#e74c3c", color: "white", padding: "10px 25px" }}>
            {t.btnDelete}
          </button>
        </div>

        {/* ප්‍රධාන ක්‍රියාකාරී බොත්තම් (Add - Green, Update - Blue, Exit - Red) */}
        <div className="main-action-panel" style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px", padding: "20px", background: "white", borderRadius: "8px", boxShadow: "0 2px 5px rgba(0,0,0,0.05)", flexWrap: "wrap" }}>
          <button onClick={handleAddProduct} className="nav-link btn-add" style={{ backgroundColor: "#27ae60", color: "white" }}>
            {t.btnAdd}
          </button>
          <button onClick={handleUpdateProduct} className="nav-link btn-save-update" style={{ backgroundColor: "#3498db", color: "white" }}>
            {t.btnUpdate}
          </button>
          <button onClick={() => window.history.back()} className="nav-link btn-exit" style={{ backgroundColor: "#e74c3c", color: "white" }}>
            {t.btnExit}
          </button>
        </div>

      </div>
    </div>
  );
}

export default AddProduct;