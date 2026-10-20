import { useState, useEffect } from "react";
import { db } from "./firebase";
import { collection, getDocs } from "firebase/firestore";
import { useAuth } from "./AuthContext";
import { useNavigate } from "react-router-dom";

function Reports() {
  const { isDarkMode } = useAuth();
  const navigate = useNavigate();

  // States
  const [allBills, setAllBills] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filter Modes ('date' හෝ 'month')
  const [filterMode, setFilterMode] = useState("date"); 

  // Selected Date / Month
  const [selectedDate, setSelectedDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });

  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  });

  // Calculated Results States
  const [filteredRevenue, setFilteredRevenue] = useState(0);
  const [filteredProfit, setFilteredProfit] = useState(0);
  const [filteredBillsCount, setFilteredBillsCount] = useState(0);
  const [topItems, setTopItems] = useState([]);

  // 1. Firebase එකෙන් සියලුම Bills දත්ත ලබා ගැනීම
  useEffect(() => {
    const fetchBills = async () => {
      try {
        setLoading(true);
        const billsSnapshot = await getDocs(collection(db, "bills"));
        const billsList = [];
        billsSnapshot.docs.forEach((doc) => {
          billsList.push({ id: doc.id, ...doc.data() });
        });
        setAllBills(billsList);
      } catch (error) {
        console.error("Error fetching bills for reports:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchBills();
  }, []);

  // 2. දිනය හෝ මාසය මාරු වන විට දත්ත ගණනය කිරීම (Calculation Logic)
  useEffect(() => {
    if (allBills.length === 0) return;

    let rev = 0;
    let prof = 0;
    let billsCount = 0;
    const itemSalesMap = {};

    allBills.forEach(bill => {
      if (!bill.date) return;

      let isMatch = false;
      const billDateObj = new Date(bill.date);

      if (!isNaN(billDateObj.getTime())) {
        const bYear = billDateObj.getFullYear();
        const bMonth = String(billDateObj.getMonth() + 1).padStart(2, '0');
        const bDay = String(billDateObj.getDate()).padStart(2, '0');
        const billDateFormatted = `${bYear}-${bMonth}-${bDay}`;
        const billMonthFormatted = `${bYear}-${bMonth}`;

        if (filterMode === "date") {
          if (billDateFormatted === selectedDate || bill.date === selectedDate) {
            isMatch = true;
          }
        } else {
          if (billMonthFormatted === selectedMonth) {
            isMatch = true;
          }
        }
      }

      if (isMatch) {
        billsCount++;
        const billTotal = parseFloat(bill.total || 0);
        rev += billTotal;

        if (bill.items && Array.isArray(bill.items)) {
          bill.items.forEach(item => {
            // මෙහිදී ඔබගේ Firebase ඩේටාබෙස් එකේ ඇති nameSi සහ nameEn මුලින්ම පරීක්ෂා කරනු ලැබේ
            const name = item.nameSi || item.nameEn || item.item_name_si || item.item_name_en || item.item_name || item.name || item.itemNameSi || item.itemNameEn || "Unknown Item";
            const barcode = (item.upc || item.barcode || item.code)?.trim() || name;
            const qty = parseFloat(item.qty || item.quantity || 0);
            const sellingPrice = parseFloat(item.ourPrice || item.price || 0);
            const costPrice = parseFloat(item.mktPrice || item.cost || 0);

            prof += (sellingPrice - costPrice) * qty;

            if (!itemSalesMap[barcode]) {
              itemSalesMap[barcode] = {
                name: name,
                qty: 0,
                totalRevenue: 0
              };
            }
            itemSalesMap[barcode].qty += qty;
            itemSalesMap[barcode].totalRevenue += sellingPrice * qty;
          });
        }
      }
    });

    setFilteredRevenue(rev);
    setFilteredProfit(prof);
    setFilteredBillsCount(billsCount);

    const sortedItems = Object.values(itemSalesMap).sort((a, b) => b.qty - a.qty);
    setTopItems(sortedItems.slice(0, 10));

  }, [allBills, filterMode, selectedDate, selectedMonth]);

  // ප්‍රස්ථාරය (Chart) සඳහා මැක්ස් වැلیු එක සකසාගැනීම
  const maxQty = topItems.length > 0 ? topItems[0].qty : 1;

  return (
    <div style={{ padding: "30px", width: "100%", minHeight: "100vh", background: isDarkMode ? '#121212' : '#f0f2f5', color: isDarkMode ? '#fff' : '#000', boxSizing: "border-box" }}>
      
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "25px", flexWrap: "wrap", gap: "15px" }}>
        <div>
          <h1 style={{ margin: "0 0 5px 0", fontSize: "28px" }}>📊 ව්‍යාපාරික වාර්තා (Business Reports)</h1>
          <p style={{ margin: 0, color: isDarkMode ? '#aaa' : '#666' }}>
            දිනය හෝ මාසය අනුව විකුණුම්, ආදායම් සහ වැඩියෙන්ම අලෙවි වූ භාණ්ඩ විශ්ලේෂණය කරන්න.
          </p>
        </div>
        
        {/* ඩෑෂ්බෝඩ් වෙත යන බොත්තම */}
        <button 
          onClick={() => navigate("/dashboard")} 
          style={{ padding: "10px 20px", background: "#34495e", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: "bold" }}
        >
          ← ඩෑෂ්බෝඩ් වෙත යන්න
        </button>
      </div>

      {/* Filter Control Box */}
      <div style={{ background: isDarkMode ? '#1e1e1e' : '#fff', padding: "20px", borderRadius: "10px", boxShadow: "0 4px 6px rgba(0,0,0,0.1)", marginBottom: "25px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "20px" }}>
          
          {/* Mode Switch Buttons */}
          <div style={{ display: "flex", gap: "10px" }}>
            <button
              onClick={() => setFilterMode("date")}
              style={{ padding: "10px 20px", background: filterMode === "date" ? "#2980b9" : (isDarkMode ? "#2c2c2c" : "#e0e0e0"), color: filterMode === "date" ? "#fff" : (isDarkMode ? "#ccc" : "#333"), border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: "bold" }}
            >
              📅 දින අනුව (By Date)
            </button>
            <button
              onClick={() => setFilterMode("month")}
              style={{ padding: "10px 20px", background: filterMode === "month" ? "#2980b9" : (isDarkMode ? "#2c2c2c" : "#e0e0e0"), color: filterMode === "month" ? "#fff" : (isDarkMode ? "#ccc" : "#333"), border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: "bold" }}
            >
              📆 මාස අනුව (By Month)
            </button>
          </div>

          {/* Date or Month Input Picker */}
          <div>
            {filterMode === "date" ? (
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <label style={{ fontSize: "14px", fontWeight: "bold" }}>දිනය තෝරන්න:</label>
                <input 
                  type="date" 
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  style={{ padding: "8px 12px", borderRadius: "6px", border: `1px solid ${isDarkMode ? '#444' : '#ccc'}`, background: isDarkMode ? '#2c2c2c' : '#fff', color: isDarkMode ? '#fff' : '#000', outline: "none" }}
                />
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <label style={{ fontSize: "14px", fontWeight: "bold" }}>මාසය තෝරන්න:</label>
                <input 
                  type="month" 
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  style={{ padding: "8px 12px", borderRadius: "6px", border: `1px solid ${isDarkMode ? '#444' : '#ccc'}`, background: isDarkMode ? '#2c2c2c' : '#fff', color: isDarkMode ? '#fff' : '#000', outline: "none" }}
                />
              </div>
            )}
          </div>

        </div>
      </div>

      {/* Summary Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "20px", marginBottom: "30px" }}>
        
        <div style={{ background: isDarkMode ? '#1e1e1e' : '#fff', padding: "20px", borderRadius: "10px", boxShadow: "0 4px 6px rgba(0,0,0,0.1)", borderLeft: "5px solid #27ae60" }}>
          <p style={{ margin: "0 0 10px 0", color: isDarkMode ? '#aaa' : '#666', fontSize: "14px", fontWeight: "bold" }}>මුළු ආදායම (Total Revenue)</p>
          <h2 style={{ margin: 0, fontSize: "24px", color: '#27ae60' }}>
            {loading ? "Loading..." : `Rs. ${filteredRevenue.toFixed(2)}`}
          </h2>
        </div>

        <div style={{ background: isDarkMode ? '#1e1e1e' : '#fff', padding: "20px", borderRadius: "10px", boxShadow: "0 4px 6px rgba(0,0,0,0.1)", borderLeft: "5px solid #f39c12" }}>
          <p style={{ margin: "0 0 10px 0", color: isDarkMode ? '#aaa' : '#666', fontSize: "14px", fontWeight: "bold" }}>මුළු ලාභය (Total Profit)</p>
          <h2 style={{ margin: 0, fontSize: "24px", color: '#f39c12' }}>
            {loading ? "Loading..." : `Rs. ${filteredProfit.toFixed(2)}`}
          </h2>
        </div>

        <div style={{ background: isDarkMode ? '#1e1e1e' : '#fff', padding: "20px", borderRadius: "10px", boxShadow: "0 4px 6px rgba(0,0,0,0.1)", borderLeft: "5px solid #2980b9" }}>
          <p style={{ margin: "0 0 10px 0", color: isDarkMode ? '#aaa' : '#666', fontSize: "14px", fontWeight: "bold" }}>කළ බිල්පත් ගණන (Bills Count)</p>
          <h2 style={{ margin: 0, fontSize: "24px", color: '#2980b9' }}>
            {loading ? "Loading..." : filteredBillsCount}
          </h2>
        </div>

      </div>

      {/* Top 10 Selling Items Table & Visual Bar Chart */}
      <div style={{ background: isDarkMode ? '#1e1e1e' : '#fff', padding: "20px", borderRadius: "10px", boxShadow: "0 4px 6px rgba(0,0,0,0.1)", marginBottom: "30px" }}>
        <h3 style={{ marginTop: 0, marginBottom: "20px", fontSize: "18px" }}>🔥 වැඩියෙන්ම අලෙවි වූ භාණ්ඩ 10 සහ ප්‍රස්ථාරය (Top 10 Selling Items & Chart)</h3>

        {/* Visual Progress Bar Chart */}
        <div style={{ marginBottom: "30px", background: isDarkMode ? '#252525' : '#f9f9f9', padding: "20px", borderRadius: "8px", border: `1px solid ${isDarkMode ? '#333' : '#e0e0e0'}` }}>
          <h4 style={{ margin: "0 0 15px 0", fontSize: "15px", color: isDarkMode ? '#ddd' : '#555' }}>📈 අලෙවි ප්‍රමාණ ප්‍රස්ථාරය (Sales Volume Chart)</h4>
          
          {topItems.length === 0 ? (
            <p style={{ textAlign: "center", color: "#888", margin: 0 }}>දත්ත නොමැත.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {topItems.map((item, idx) => {
                const percentage = (item.qty / maxQty) * 100;
                return (
                  <div key={idx} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                      <span style={{ fontWeight: "500" }}>#{idx + 1} {item.name}</span>
                      <span style={{ fontWeight: "bold", color: "#27ae60" }}>{item.qty} units</span>
                    </div>
                    <div style={{ width: "100%", background: isDarkMode ? '#333' : '#e0e0e0', borderRadius: "4px", height: "10px", overflow: "hidden" }}>
                      <div style={{ width: `${percentage}%`, background: "linear-gradient(90deg, #27ae60, #2ecc71)", height: "100%", borderRadius: "4px", transition: "width 0.4s ease" }}></div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Table View */}
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "14px" }}>
            <thead>
              <tr style={{ borderBottom: `2px solid ${isDarkMode ? '#444' : '#ddd'}`, color: isDarkMode ? '#aaa' : '#555' }}>
                <th style={{ padding: "10px", width: "60px" }}>අංකය</th>
                <th style={{ padding: "10px" }}>භාණ්ඩයේ නම (Item Name)</th>
                <th style={{ padding: "10px", textAlign: "center" }}>අලෙවි වූ ප්‍රමාණය (Qty Sold)</th>
                <th style={{ padding: "10px", textAlign: "right" }}>මුළු ආදායම (Total Revenue)</th>
              </tr>
            </thead>
            <tbody>
              {topItems.length === 0 ? (
                <tr>
                  <td colSpan="4" style={{ textAlign: "center", padding: "20px", color: isDarkMode ? '#888' : '#666' }}>
                    මෙම කාලසීමාව සඳහා විකුණුම් දත්ත හමු නොවීය.
                  </td>
                </tr>
              ) : (
                topItems.map((item, index) => (
                  <tr key={index} style={{ borderBottom: `1px solid ${isDarkMode ? '#333' : '#eee'}` }}>
                    <td style={{ padding: "10px", fontWeight: "bold", color: '#e67e22' }}>#{index + 1}</td>
                    <td style={{ padding: "10px", fontWeight: "500" }}>{item.name}</td>
                    <td style={{ padding: "10px", textAlign: "center", fontWeight: "bold", color: '#27ae60' }}>{item.qty}</td>
                    <td style={{ padding: "10px", textAlign: "right", fontWeight: "bold", color: isDarkMode ? '#fff' : '#333' }}>
                      Rs. {item.totalRevenue.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

      </div>

    </div>
  );
}

export default Reports;