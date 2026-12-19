import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "./firebase";
import {
  collection,
  addDoc,
  query,
  where,
  getDocs,
  updateDoc,
  deleteDoc,
  doc,
} from "firebase/firestore";
import { showRoundAlert, showRoundConfirm } from "./alerts";

import "./AddProduct.css";

function AddService() {
  const navigate = useNavigate();
  const [lang, setLang] = useState("si");

  const [service, setService] = useState({
    upc_code: "",
    service_name_si: "",
    service_name_en: "",
    keywords: "",
    our_price: "",
  });

  const [docId, setDocId] = useState(null);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setService((prev) => ({ ...prev, [name]: value }));
  };

  const toggleLanguage = () => {
    setLang((prev) => (prev === "si" ? "en" : "si"));
  };

  // 1. සේවාවක් සෙවීම (Search by Barcode / Code)
  const handleSearchService = async () => {
    if (!service.upc_code.trim()) {
      await showRoundAlert({
        icon: "warning",
        title: lang === "si" ? "දැනුම්දීමයි" : "Notice",
        text:
          lang === "si"
            ? "කරුණාකර Barcode / Code අංකයක් ඇතුළත් කරන්න!"
            : "Please enter a barcode or service code!",
      });
      return;
    }

    try {
      const q = query(
        collection(db, "services"),
        where("upc_code", "==", service.upc_code.trim())
      );
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        const docSnap = querySnapshot.docs[0];
        const data = docSnap.data() || {};
        setDocId(docSnap.id);
        setService({
          upc_code: data.upc_code || "",
          service_name_si: data.service_name_si || data.item_name_si || "",
          service_name_en: data.service_name_en || data.item_name_en || "",
          keywords: data.keywords || "",
          our_price:
            data.our_price !== undefined && data.our_price !== null
              ? String(data.our_price)
              : data.price !== undefined && data.price !== null
              ? String(data.price)
              : "",
        });

        await showRoundAlert({
          icon: "success",
          title: lang === "si" ? "සාර්ථකයි" : "Success",
          text:
            lang === "si"
              ? "සේවාව සාර්ථකව සොයා ගන්නා ලදී!"
              : "Service found successfully!",
        });
      } else {
        await showRoundAlert({
          icon: "warning",
          title: lang === "si" ? "හමු නොවීය" : "Not Found",
          text:
            lang === "si"
              ? "එම අංකයට අදාළ සේවාවක් හමු නොවීය!"
              : "Service not found!",
        });
      }
    } catch (error) {
      console.error("Error searching service:", error);
      await showRoundAlert({
        icon: "error",
        title: lang === "si" ? "දෝෂයකි" : "Error",
        text:
          lang === "si"
            ? "සෙවීමේදී දෝෂයක් ඇති විය."
            : "Error searching service.",
      });
    }
  };

  // 2. අලුත් සේවාවක් එකතු කිරීම (Add Service)
  const handleAddService = async () => {
    if (
      !service.upc_code.trim() ||
      (!service.service_name_en.trim() && !service.service_name_si.trim()) ||
      service.our_price === ""
    ) {
      await showRoundAlert({
        icon: "warning",
        title: lang === "si" ? "අනිවාර්ය දත්ත" : "Required Fields",
        text:
          lang === "si"
            ? "අනිවාර්ය දත්ත (Code/Barcode, Name, Price) පුරවන්න!"
            : "Please fill required fields!",
      });
      return;
    }

    try {
      const q = query(
        collection(db, "services"),
        where("upc_code", "==", service.upc_code.trim())
      );
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        await showRoundAlert({
          icon: "warning",
          title: lang === "si" ? "අවවාදයයි" : "Warning",
          text:
            lang === "si"
              ? "මෙම Code / Barcode එක දැනටමත් Services ඩේටාබේස් එකේ පවතී!"
              : "This code already exists in services!",
        });
        return;
      }

      const priceNum = parseFloat(service.our_price) || 0;
      const cleanCode = service.upc_code.trim();
      const cleanSi = service.service_name_si.trim();
      const cleanEn = service.service_name_en.trim();
      const cleanKw = service.keywords.trim();

      await addDoc(collection(db, "services"), {
        upc_code: cleanCode,
        service_name_si: cleanSi,
        service_name_en: cleanEn,
        item_name_si: cleanSi,
        item_name_en: cleanEn,
        keywords: cleanKw,
        our_price: priceNum,
        price: priceNum,
        isService: true,
      });

      await showRoundAlert({
        icon: "success",
        title: lang === "si" ? "සාර්ථකයි" : "Success",
        text:
          lang === "si"
            ? "සේවාව සාර්ථකව එකතු විය!"
            : "Service added successfully!",
      });
      handleClear();
      navigate("/service");
    } catch (error) {
      console.error("Error adding service:", error);
      await showRoundAlert({
        icon: "error",
        title: lang === "si" ? "දෝෂයකි" : "Error",
        text:
          lang === "si"
            ? "එකතු කිරීමේදී දෝෂයක් ඇති විය."
            : "Error adding service.",
      });
    }
  };

  // 3. සේවාව යාවත්කාලීන කිරීම (Update Service)
  const handleUpdateService = async () => {
    if (!docId) {
      await showRoundAlert({
        icon: "warning",
        title: lang === "si" ? "දැනුම්දීමයි" : "Notice",
        text:
          lang === "si"
            ? "පළමුව සේවාවක් සෙවීම (Search) කළ යුතුය!"
            : "Please search for a service first!",
      });
      return;
    }

    try {
      const priceNum = parseFloat(service.our_price) || 0;
      const cleanCode = service.upc_code.trim();
      const cleanSi = service.service_name_si.trim();
      const cleanEn = service.service_name_en.trim();
      const cleanKw = service.keywords.trim();

      const serviceRef = doc(db, "services", docId);
      await updateDoc(serviceRef, {
        upc_code: cleanCode,
        service_name_si: cleanSi,
        service_name_en: cleanEn,
        item_name_si: cleanSi,
        item_name_en: cleanEn,
        keywords: cleanKw,
        our_price: priceNum,
        price: priceNum,
        isService: true,
      });

      await showRoundAlert({
        icon: "success",
        title: lang === "si" ? "සාර්ථකයි" : "Success",
        text:
          lang === "si"
            ? "සේවාව සාර්ථකව යාවත්කාලීන විය!"
            : "Service updated successfully!",
      });
      navigate("/service");
    } catch (error) {
      console.error("Error updating service:", error);
      await showRoundAlert({
        icon: "error",
        title: lang === "si" ? "දෝෂයකි" : "Error",
        text:
          lang === "si"
            ? "යාවත්කාලීන කිරීමේදී දෝෂයක් ඇති විය."
            : "Error updating service.",
      });
    }
  };

  // 4. සේවාව මකා දැමීම (Delete Service)
  const handleDeleteClick = async () => {
    if (!docId) {
      await showRoundAlert({
        icon: "warning",
        title: lang === "si" ? "දැනුම්දීමයි" : "Notice",
        text:
          lang === "si"
            ? "පළමුව මකා දැමිය යුතු සේවාව සෙවීම (Search) කළ යුතුය!"
            : "Please search for a service to delete!",
      });
      return;
    }

    const ok = await showRoundConfirm({
      title: t.deleteConfirmTitle,
      text: t.deleteConfirmMsg,
      confirmButtonText: t.btnYes,
      cancelButtonText: t.btnCancel,
    });

    if (!ok) return;

    try {
      await deleteDoc(doc(db, "services", docId));
      await showRoundAlert({
        icon: "success",
        title: lang === "si" ? "සාර්ථකයි" : "Success",
        text:
          lang === "si"
            ? "සේවාව සාර්ථකව මකා දමන ලදී!"
            : "Service deleted successfully!",
      });
      handleClear();
      navigate("/service");
    } catch (error) {
      console.error("Error deleting service:", error);
      await showRoundAlert({
        icon: "error",
        title: lang === "si" ? "දෝෂයකි" : "Error",
        text:
          lang === "si"
            ? "මකා දැමීමේදී දෝෂයක් ඇති විය."
            : "Error deleting service.",
      });
    }
  };

  // 5. Form එක හිස් කිරීම (Clear)
  const handleClear = () => {
    setService({
      upc_code: "",
      service_name_si: "",
      service_name_en: "",
      keywords: "",
      our_price: "",
    });
    setDocId(null);
  };

  const labels = {
    si: {
      title: "සේවා එකතු කිරීම / කළමනාකරණය",
      barcode: "Barcode අංකය",
      nameSi: "සේවාවේ නම (සිංහල)",
      nameEn: "සේවාවේ නම (English)",
      keywords: "සෙවුම් වචන / Singlish Keywords (උදා: oil, brekoil)",
      ourPrice: "අපේ මිල",
      btnSearch: "Search",
      btnClear: "Clear",
      btnDelete: "Delete",
      btnAdd: "Add Service",
      btnUpdate: "Save Update",
      btnExit: "Exit",
      btnLang: "English",
      phBarcode: "Scan UPC...",
      phNameSi: "සිංහලෙන් නම (උදා: බ්‍රෙක් ඔයිල්)...",
      phNameEn: "English name (e.g., Break Oil)...",
      phKeywords: "oil, thel, brekoil...",
      deleteConfirmTitle: "සේවාව මකා දැමීම තහවුරු කරන්න",
      deleteConfirmMsg:
        "ඔබට මෙම සේවාව ඩේටාබේස් එකෙන් ඉවත් කිරීමට අවශ්‍යම ද?",
      btnYes: "ඔව්, මකන්න",
      btnCancel: "අවලංගු කරන්න",
    },
    en: {
      title: "Add & Manage Services",
      barcode: "Barcode / Code",
      nameSi: "Service Name (Sinhala)",
      nameEn: "Service Name (English)",
      keywords: "Search Keywords / Singlish (e.g., body wash, oil change)",
      ourPrice: "Our Price",
      btnSearch: "Search",
      btnClear: "Clear",
      btnDelete: "Delete",
      btnAdd: "Add Service",
      btnUpdate: "Save Update",
      btnExit: "Exit",
      btnLang: "සිංහල",
      phBarcode: "Scan or type code...",
      phNameSi: "Sinhala name (e.g., බොඩි වොෂ්)...",
      phNameEn: "English name (e.g., Body Wash)...",
      phKeywords: "body wash, oil change, cable...",
      deleteConfirmTitle: "Confirm Deletion",
      deleteConfirmMsg:
        "Are you sure you want to delete this service from the database?",
      btnYes: "Yes, Delete",
      btnCancel: "Cancel",
    },
  };

  const t = labels[lang];

  return (
    <div className="main-container">
      <div className="content-wrapper">
        <div className="header-row">
          <h1 className="store-title">Kumara Enterprises</h1>
          <button
            type="button"
            onClick={toggleLanguage}
            className="nav-link btn-lang"
          >
            {t.btnLang}
          </button>
        </div>

        <div className="form-card">
          <h2 className="form-title">{t.title}</h2>

          <div className="form-grid" style={{ position: "relative" }}>
            <div
              className="form-group full-width search-row"
              style={{
                display: "flex",
                flexDirection: "row",
                gap: "10px",
                alignItems: "flex-end",
                position: "relative",
              }}
            >
              <div style={{ flex: 1, position: "relative" }}>
                <label>{t.barcode}</label>
                <input
                  type="text"
                  name="upc_code"
                  value={service.upc_code}
                  onChange={handleInputChange}
                  placeholder={t.phBarcode}
                  autoComplete="off"
                />
              </div>

              <button
                type="button"
                onClick={handleSearchService}
                className="nav-link btn-search"
                style={{
                  backgroundColor: "#e67e22",
                  color: "white",
                  height: "45px",
                }}
              >
                {t.btnSearch}
              </button>
            </div>

            <div className="form-group col-6">
              <label>{t.nameSi}</label>
              <input
                type="text"
                name="service_name_si"
                value={service.service_name_si}
                onChange={handleInputChange}
                placeholder={t.phNameSi}
              />
            </div>

            <div className="form-group col-6">
              <label>
                {t.nameEn} <span className="required">*</span>
              </label>
              <input
                type="text"
                name="service_name_en"
                value={service.service_name_en}
                onChange={handleInputChange}
                placeholder={t.phNameEn}
              />
            </div>

            <div className="form-group full-width">
              <label>{t.keywords}</label>
              <input
                type="text"
                name="keywords"
                value={service.keywords}
                onChange={handleInputChange}
                placeholder={t.phKeywords}
              />
            </div>

            <div className="form-group col-6">
              <label>
                {t.ourPrice} <span className="required">*</span>
              </label>
              <input
                type="number"
                name="our_price"
                value={service.our_price}
                onChange={handleInputChange}
                placeholder="0.00"
              />
            </div>
          </div>
        </div>

        <div
          className="form-action-panel"
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "10px",
            marginTop: "10px",
            padding: "10px 0",
          }}
        >
          <button
            type="button"
            onClick={handleClear}
            className="nav-link btn-clear"
            style={{
              backgroundColor: "#00bcd4",
              color: "white",
              padding: "10px 25px",
            }}
          >
            {t.btnClear}
          </button>
          <button
            type="button"
            onClick={handleDeleteClick}
            className="nav-link btn-delete"
            style={{
              backgroundColor: "#e74c3c",
              color: "white",
              padding: "10px 25px",
            }}
          >
            {t.btnDelete}
          </button>
        </div>

        <div
          className="main-action-panel"
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "10px",
            marginTop: "20px",
            padding: "20px",
            background: "white",
            borderRadius: "8px",
            boxShadow: "0 2px 5px rgba(0,0,0,0.05)",
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            onClick={handleAddService}
            className="nav-link btn-add"
            style={{ backgroundColor: "#27ae60", color: "white" }}
          >
            {t.btnAdd}
          </button>
          <button
            type="button"
            onClick={handleUpdateService}
            className="nav-link btn-save-update"
            style={{ backgroundColor: "#3498db", color: "white" }}
          >
            {t.btnUpdate}
          </button>
          <button
            type="button"
            onClick={() => navigate("/service")}
            className="nav-link btn-exit"
            style={{ backgroundColor: "#e74c3c", color: "white" }}
          >
            {t.btnExit}
          </button>
        </div>
      </div>
    </div>
  );
}

export default AddService;