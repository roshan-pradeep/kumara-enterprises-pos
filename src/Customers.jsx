import React, { useState, useEffect } from "react";
import { db } from "./firebase";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { showRoundAlert } from "./alerts";

function Customers() {
  const [phoneNumber, setPhoneNumber] = useState("");
  const [customerData, setCustomerData] = useState(null);
  const [bills, setBills] = useState([]);
  const [filteredBills, setFilteredBills] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState(""); // YYYY-MM-DD
  const [selectedYear, setSelectedYear] = useState(
    new Date().getFullYear().toString()
  );

  // -------------------------------------------------------------------------
  // 🔍 1. PHONE NUMBER EKEN CUSTOMER DETAILS SEARCH KIREEMA
  // -------------------------------------------------------------------------
  const handleSearchCustomer = async () => {
    if (!phoneNumber.trim()) {
      await showRoundAlert({
        icon: "warning",
        title: "දැනුම්දීමයි",
        text: "කරුණාකර Phone Number එකක් ඇතුළත් කරන්න!",
      });
      return;
    }

    setLoading(true);
    try {
      // 1.1 Customer Profile data ganeema
      const customerDocRef = doc(db, "customers", phoneNumber.trim());
      const customerSnap = await getDoc(customerDocRef);

      if (customerSnap.exists()) {
        setCustomerData(customerSnap.data());
      } else {
        await showRoundAlert({
          icon: "warning",
          title: "හමු නොවීය",
          text: "මෙම දුරකථන අංකයට අදාළ Customer කෙනෙක් හමු නොවීය!",
        });
        setCustomerData(null);
        setBills([]);
        setFilteredBills([]);
        setLoading(false);
        return;
      }

      // 1.2 Customer purchase history (Bills) fetch kireema
      const billsRef = collection(db, "sales");
      const q = query(
        billsRef,
        where("customer_phone", "==", phoneNumber.trim())
      );
      const querySnapshot = await getDocs(q);

      const billList = [];
      querySnapshot.forEach((docSnap) => {
        billList.push({ id: docSnap.id, ...docSnap.data() });
      });

      // Simple sorting: Newest bills top
      billList.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

      setBills(billList);
      setFilteredBills(billList);
    } catch (error) {
      console.error("Error searching customer:", error);
      await showRoundAlert({
        icon: "error",
        title: "දෝෂයකි",
        text: "දත්ත සෙවීමේදී දෝෂයක් ඇති විය.",
      });
    } finally {
      setLoading(false);
    }
  };

  // -------------------------------------------------------------------------
  // 📅 2. CALENDAR / DATE / YEAR ANUSARE BILLS FILTER KIREEMA
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!bills.length) return;

    let temp = [...bills];

    // Selected Date filter
    if (selectedDate) {
      temp = temp.filter(
        (b) => b.created_at && b.created_at.startsWith(selectedDate)
      );
    } else if (selectedYear) {
      // Selected Year filter
      temp = temp.filter(
        (b) => b.created_at && b.created_at.startsWith(selectedYear)
      );
    }

    setFilteredBills(temp);
  }, [selectedDate, selectedYear, bills]);

  // Current year-er total purchase value calculate kireema
  const currentYearSpent = bills
    .filter(
      (b) =>
        b.created_at &&
        b.created_at.startsWith(new Date().getFullYear().toString())
    )
    .reduce(
      (sum, b) => sum + (parseFloat(b.total_amount || b.total) || 0),
      0
    );

  return (
    <div
      style={{
        padding: "20px",
        color: "#fff",
        fontFamily: "'Poppins', sans-serif",
      }}
    >
      <h2>Customer Loyalty Management</h2>

      {/* SEARCH BAR SECTION */}
      <div style={{ display: "flex", gap: "10px", marginBottom: "25px" }}>
        <input
          type="text"
          placeholder="Enter Customer Phone Number..."
          value={phoneNumber}
          onChange={(e) => setPhoneNumber(e.target.value)}
          style={{
            padding: "10px",
            width: "300px",
            borderRadius: "5px",
            border: "1px solid #555",
            backgroundColor: "#222",
            color: "#fff",
          }}
        />
        <button
          onClick={handleSearchCustomer}
          style={{
            padding: "10px 20px",
            backgroundColor: "#007bff",
            color: "#fff",
            border: "none",
            borderRadius: "5px",
            cursor: "pointer",
          }}
        >
          {loading ? "Searching..." : "Search Customer"}
        </button>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* 👤 CUSTOMER PROFILE SECTION */}
      {/* ------------------------------------------------------------------ */}
      {customerData && (
        <div
          style={{
            backgroundColor: "#1e1e1e",
            padding: "25px",
            borderRadius: "10px",
            marginBottom: "20px",
            border: "1px solid #333",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: "22px", color: "#fff" }}>
                {customerData.name || "Valued Customer"}
              </h3>
              <p style={{ color: "#aaa", marginTop: "5px", fontSize: "16px" }}>
                {customerData.phone}
              </p>
            </div>

            <div style={{ textAlign: "right" }}>
              <span
                style={{
                  fontSize: "36px",
                  fontWeight: "bold",
                  color: "#e74c3c",
                  display: "block",
                }}
              >
                {customerData.total_points || 0}
              </span>
              <span
                style={{
                  fontSize: "20px",
                  fontWeight: "600",
                  color: "#e74c3c",
                }}
              >
                Points
              </span>
            </div>
          </div>

          <div style={{ marginTop: "20px", fontSize: "16px" }}>
            <span>this year total value: </span>
            <strong style={{ fontSize: "18px", color: "#2ecc71" }}>
              Rs {currentYearSpent.toFixed(2)}/=
            </strong>
          </div>

          {/* 📅 CALENDAR FILTER ROW */}
          <div
            style={{
              display: "flex",
              gap: "15px",
              alignItems: "center",
              marginTop: "25px",
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ fontSize: "20px" }}>📅</span>
              <label>Filter Date:</label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                style={{
                  padding: "8px",
                  borderRadius: "5px",
                  border: "1px solid #555",
                  backgroundColor: "#333",
                  color: "#fff",
                }}
              />
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <label>Year:</label>
              <select
                value={selectedYear}
                onChange={(e) => {
                  setSelectedYear(e.target.value);
                  setSelectedDate("");
                }}
                style={{
                  padding: "8px",
                  borderRadius: "5px",
                  border: "1px solid #555",
                  backgroundColor: "#333",
                  color: "#fff",
                }}
              >
                <option value="2026">2026</option>
                <option value="2025">2025</option>
                <option value="2024">2024</option>
              </select>
            </div>

            {(selectedDate || selectedYear) && (
              <button
                onClick={() => {
                  setSelectedDate("");
                  setSelectedYear("");
                }}
                style={{
                  padding: "6px 12px",
                  backgroundColor: "#555",
                  color: "#fff",
                  border: "none",
                  borderRadius: "5px",
                  cursor: "pointer",
                }}
              >
                Clear Filter
              </button>
            )}
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* 🛒 PURCHASED ITEMS AND BILLS TABLE */}
      {/* ------------------------------------------------------------------ */}
      {customerData && (
        <div>
          <h3>Purchase History</h3>
          {filteredBills.length === 0 ? (
            <p style={{ color: "#aaa" }}>
              මෙම කාලසීමාවට අදාළ බිල්පත් හමු නොවීය.
            </p>
          ) : (
            filteredBills.map((bill) => (
              <div
                key={bill.id}
                style={{
                  backgroundColor: "#262626",
                  borderRadius: "8px",
                  padding: "15px",
                  marginBottom: "15px",
                  border: "1px solid #444",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    borderBottom: "1px solid #444",
                    paddingBottom: "10px",
                    marginBottom: "10px",
                  }}
                >
                  <span>
                    <strong>Date:</strong> {bill.created_at || "N/A"}
                  </span>
                  <span>
                    <strong>Bill ID:</strong> {bill.bill_no || bill.id}
                  </span>
                  <span style={{ color: "#2ecc71", fontWeight: "bold" }}>
                    Total: Rs {bill.total_amount || bill.total}/=
                  </span>
                </div>

                <table
                  style={{
                    width: "100%",
                    textAlign: "left",
                    borderCollapse: "collapse",
                    color: "#ccc",
                    fontSize: "14px",
                  }}
                >
                  <thead>
                    <tr style={{ color: "#888" }}>
                      <th style={{ padding: "6px 0" }}>Item Name</th>
                      <th>Qty</th>
                      <th>Price</th>
                      <th>Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bill.items &&
                      bill.items.map((item, idx) => (
                        <tr
                          key={idx}
                          style={{ borderBottom: "1px dashed #333" }}
                        >
                          <td style={{ padding: "8px" }}>
                            {item.nameSi ||
                              item.nameEn ||
                              item.item_name_si ||
                              item.item_name_en ||
                              item.name ||
                              item.itemName ||
                              item.title ||
                              item.product_name ||
                              item.description ||
                              "Unknown Item"}
                          </td>
                          <td>{item.qty}</td>
                          <td>Rs {item.ourPrice || item.price || 0}</td>
                          <td>
                            Rs{" "}
                            {(
                              (item.ourPrice || item.price || 0) * item.qty
                            ).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>

                <div
                  style={{
                    marginTop: "12px",
                    textAlign: "right",
                    color: "#f39c12",
                    fontWeight: "600",
                  }}
                >
                  🌟 Points Earned for this bill: +{bill.points_earned || 0}{" "}
                  Points
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default Customers;