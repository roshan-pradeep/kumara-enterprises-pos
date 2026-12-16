import { useState, useEffect, useRef } from "react";
import { db } from "./firebase";
import { collection, getDocs } from "firebase/firestore";

function ServicePriceModal({ isOpen, onClose, onAddServices, isDarkMode = false }) {
  const [allServices, setAllServices] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [selectedServices, setSelectedServices] = useState([]);
  const [activeDropdownIndex, setActiveDropdownIndex] = useState(0);
  const [loading, setLoading] = useState(false);

  const searchInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    setSearchText("");
    setSelectedServices([]);
    setActiveDropdownIndex(0);

    setTimeout(() => {
      if (searchInputRef.current) {
        searchInputRef.current.focus();
      }
    }, 60);

    const fetchServices = async () => {
      setLoading(true);
      try {
        const snap = await getDocs(collection(db, "services"));
        const list = snap.docs.map((d) => {
          const data = d.data() || {};
          const name =
            data.service_name ||
            data.name ||
            data.title ||
            data.serviceName ||
            data.item_name_en ||
            data.item_name_si ||
            "Service";
          const price = Number(
            data.price ?? data.rate ?? data.service_price ?? data.amount ?? 0
          );
          const code = String(
            data.upc_code || data.code || data.service_code || ""
          );
          return {
            id: d.id,
            name,
            price: Number.isFinite(price) ? price : 0,
            code,
          };
        });
        setAllServices(list);
      } catch (err) {
        console.error("Error fetching services:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchServices();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleEsc, true);
    return () => window.removeEventListener("keydown", handleEsc, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const q = searchText.trim().toLowerCase();
  const matchingServices = q
    ? allServices.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q)
      )
    : allServices.slice(0, 6);

  const handlePickService = (srv) => {
    setSelectedServices((prev) => {
      const idx = prev.findIndex((item) => item.id === srv.id);
      if (idx > -1) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], qty: copy[idx].qty + 1 };
        return copy;
      }
      return [...prev, { ...srv, qty: 1 }];
    });
    setSearchText("");
    setActiveDropdownIndex(0);
    setTimeout(() => {
      if (searchInputRef.current) searchInputRef.current.focus();
    }, 20);
  };

  const handleQtyChange = (idx, val) => {
    const num = parseInt(val, 10);
    setSelectedServices((prev) => {
      const copy = [...prev];
      if (!val || isNaN(num) || num <= 0) {
        copy[idx] = { ...copy[idx], qty: 1 };
      } else {
        copy[idx] = { ...copy[idx], qty: num };
      }
      return copy;
    });
  };

  const handleRemoveSelected = (idx) => {
    setSelectedServices((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleConfirmAdd = () => {
    if (selectedServices.length === 0) {
      onClose();
      return;
    }
    // Bill එකේ qty වෙනම multiply නොකර, modal එකේ තියෙන unitPrice * qty = total ලෙස pass කරයි
    const formatted = selectedServices.map((s) => ({
      id: s.id,
      name: s.name,
      unitPrice: Number(s.price || 0),
      qty: Number(s.qty || 1),
      total: Number(s.price || 0) * Number(s.qty || 1),
    }));
    onAddServices(formatted);
    onClose();
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0, 0, 0, 0.55)",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        zIndex: 10000,
        padding: "16px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "560px",
          backgroundColor: isDarkMode ? "#1e1e1e" : "#fbf4f4",
          color: isDarkMode ? "#fff" : "#111",
          border: "1px solid #888",
          borderRadius: "4px",
          padding: "28px 32px",
          boxShadow: "0 12px 32px rgba(0, 0, 0, 0.35)",
          boxSizing: "border-box",
        }}
      >
        <h2
          style={{
            textAlign: "center",
            margin: "0 0 22px 0",
            fontSize: "28px",
            fontWeight: "bold",
          }}
        >
          Service Price
        </h2>

        {/* Search Box */}
        <div
          style={{
            position: "relative",
            border: "1px solid #99c2ff",
            borderRadius: "4px",
            padding: "12px",
            backgroundColor: isDarkMode ? "#2a2a2a" : "#f7f9fc",
            marginBottom: "24px",
          }}
        >
          <input
            ref={searchInputRef}
            type="text"
            value={searchText}
            onChange={(e) => {
              setSearchText(e.target.value);
              setActiveDropdownIndex(0);
            }}
            onKeyDown={(e) => {
              if (matchingServices.length > 0) {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActiveDropdownIndex((prev) =>
                    prev < matchingServices.length - 1 ? prev + 1 : 0
                  );
                  return;
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActiveDropdownIndex((prev) =>
                    prev > 0 ? prev - 1 : matchingServices.length - 1
                  );
                  return;
                }
                if (e.key === "Enter" && searchText.trim() !== "") {
                  e.preventDefault();
                  handlePickService(matchingServices[activeDropdownIndex] || matchingServices[0]);
                  return;
                }
              }
              if (e.key === "Enter" && searchText.trim() === "" && selectedServices.length > 0) {
                e.preventDefault();
                handleConfirmAdd();
              }
            }}
            placeholder="Type UPC or type item name..."
            style={{
              width: "100%",
              padding: "12px 14px",
              fontSize: "16px",
              borderRadius: "4px",
              border: "1px solid #888",
              backgroundColor: isDarkMode ? "#383838" : "#fff",
              color: isDarkMode ? "#fff" : "#000",
              boxSizing: "border-box",
              outline: "none",
            }}
          />

          {/* Dropdown Suggestions */}
          {searchText.trim().length > 0 && matchingServices.length > 0 && (
            <div
              style={{
                position: "absolute",
                top: "100%",
                left: "12px",
                right: "12px",
                backgroundColor: isDarkMode ? "#222" : "#fff",
                border: "1px solid #3498db",
                borderRadius: "0 0 4px 4px",
                maxHeight: "180px",
                overflowY: "auto",
                zIndex: 20,
                boxShadow: "0 6px 14px rgba(0,0,0,0.2)",
              }}
            >
              {matchingServices.map((srv, idx) => {
                const active = idx === activeDropdownIndex;
                return (
                  <div
                    key={srv.id}
                    onClick={() => handlePickService(srv)}
                    style={{
                      padding: "9px 12px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      cursor: "pointer",
                      backgroundColor: active
                        ? "#2980b9"
                        : isDarkMode
                        ? "#222"
                        : "#fff",
                      color: active ? "#fff" : isDarkMode ? "#eee" : "#111",
                      borderBottom: "1px solid rgba(0,0,0,0.08)",
                      fontSize: "14px",
                    }}
                  >
                    <span>
                      <b>{srv.name}</b>
                      {srv.code ? ` (${srv.code})` : ""}
                    </span>
                    <span style={{ fontWeight: "bold" }}>
                      Rs {Number(srv.price || 0).toFixed(2)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Services List (Image 2 Layout: Service Name + Qty below + Price on right) */}
        <div
          style={{
            minHeight: "150px",
            maxHeight: "230px",
            overflowY: "auto",
            marginBottom: "24px",
            padding: "4px 6px",
          }}
        >
          {loading ? (
            <div style={{ textAlign: "center", opacity: 0.7, padding: "20px" }}>
              Loading services...
            </div>
          ) : selectedServices.length === 0 ? (
            <div style={{ textAlign: "center", opacity: 0.65, padding: "20px", fontSize: "14px" }}>
              Search and select a service above (or click quick service below):
              {allServices.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "8px",
                    justifyContent: "center",
                    marginTop: "12px",
                  }}
                >
                  {allServices.slice(0, 6).map((srv) => (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => handlePickService(srv)}
                      style={{
                        padding: "6px 10px",
                        fontSize: "12px",
                        borderRadius: "4px",
                        border: "1px solid #bbb",
                        background: isDarkMode ? "#333" : "#fff",
                        color: isDarkMode ? "#fff" : "#111",
                        cursor: "pointer",
                      }}
                    >
                      + {srv.name} (Rs {Number(srv.price || 0).toFixed(0)})
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            selectedServices.map((srv, idx) => {
              const lineTotal = Number(srv.price || 0) * Number(srv.qty || 1);
              return (
                <div
                  key={`${srv.id}-${idx}`}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "14px",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "16px", fontWeight: "500" }}>
                      {srv.name}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "3px" }}>
                      <input
                        type="number"
                        min="1"
                        value={srv.qty}
                        onChange={(e) => handleQtyChange(idx, e.target.value)}
                        style={{
                          width: "44px",
                          textAlign: "center",
                          fontSize: "14px",
                          padding: "2px 4px",
                          border: "1px solid #bbb",
                          borderRadius: "4px",
                          background: isDarkMode ? "#333" : "#fff",
                          color: isDarkMode ? "#fff" : "#111",
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveSelected(idx)}
                        title="Remove"
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "#e74c3c",
                          cursor: "pointer",
                          fontWeight: "bold",
                          fontSize: "14px",
                        }}
                      >
                        ×
                      </button>
                    </div>
                  </div>

                  <div style={{ fontSize: "16px", fontWeight: "500" }}>
                    Rs {lineTotal.toFixed(2)}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Action Buttons */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            gap: "28px",
            marginTop: "10px",
          }}
        >
          <button
            type="button"
            onClick={handleConfirmAdd}
            style={{
              backgroundColor: "#14e063",
              color: "#000",
              border: "none",
              borderRadius: "4px",
              padding: "11px 28px",
              fontSize: "15px",
              fontWeight: "bold",
              cursor: "pointer",
            }}
          >
            Add to Bill
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{
              backgroundColor: "#e61919",
              color: "#fff",
              border: "none",
              borderRadius: "4px",
              padding: "11px 36px",
              fontSize: "15px",
              fontWeight: "bold",
              cursor: "pointer",
            }}
          >
            Exit
          </button>
        </div>
      </div>
    </div>
  );
}

export default ServicePriceModal;