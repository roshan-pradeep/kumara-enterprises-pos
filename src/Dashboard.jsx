import { useState, useEffect } from "react";
import { db } from "./firebase";
import { collection, getDocs } from "firebase/firestore";
import { useAuth } from "./AuthContext";
import { useNavigate } from "react-router-dom";

function Dashboard() {
  const { isDarkMode, cashier } = useAuth();
  const navigate = useNavigate();
  
  // Stats States
  const [todaySales, setTodaySales] = useState(0);
  const [todayProfit, setTodayProfit] = useState(0);
  const [todayBillsCount, setTodayBillsCount] = useState(0);
  const [totalProductsCount, setTotalProductsCount] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [recentBills, setRecentBills] = useState([]);
  const [loading, setLoading] = useState(true);

  // Month & Top Selling Items States
  const [allBills, setAllBills] = useState([]);
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  });
  const [monthlyTopItems, setMonthlyTopItems] = useState([]);
  const [monthlyRevenue, setMonthlyRevenue] = useState(0);
  const [monthlyProfit, setMonthlyProfit] = useState(0);

  const [productsCostMap, setProductsCostMap] = useState({});

  // දත්ත ලබා ගැනීම (Fetch Dashboard Data from Firebase)
  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);

        // 1. Products සහ items Collection පරීක්ෂා කර මුළු භාණ්ඩ ගණන සහ කොස්ට් මැප් එක සකස් කිරීම
        let allProductsDocs = [];
        try {
          const productsSnapshot = await getDocs(collection(db, "products"));
          allProductsDocs = [...productsSnapshot.docs];
        } catch (e) {
          console.log("Products collection error:", e);
        }

        try {
          const itemsSnapshot = await getDocs(collection(db, "items"));
          itemsSnapshot.docs.forEach(itemDoc => {
            if (!allProductsDocs.some(p => p.id === itemDoc.id)) {
              allProductsDocs.push(itemDoc);
            }
          });
        } catch (e) {}

        setTotalProductsCount(allProductsDocs.length);
        const productsMap = {};

        allProductsDocs.forEach((doc) => {
          const data = doc.data();
          const barcode = (data.upc_code || data.barcode || data.code)?.trim();
          
          // 🌟 වැදගත්: මිලදීගත් මිල (Cost) පමණක් ලබා ගනී (Market price එක මඟ හරී)
          const itemCost = parseFloat(data.cost || data.purchasePrice || data.buyingPrice || data.cost_price || 0);

          if (barcode) {
            productsMap[barcode] = {
              name: data.item_name_si ? `${data.item_name_si} (${data.item_name_en || data.item_name})` : (data.item_name_en || data.item_name || "Unknown Item"),
              cost: itemCost
            };
          } else {
            productsMap[doc.id] = {
              name: data.item_name_en || data.item_name || "Unknown Item",
              cost: itemCost
            };
          }
        });

        // 2. Purchases (මිදීගත් තොග) ලබා ගැනීම සහ කොස්ට් එක තවත් තහවුරු කර ගැනීම
        const purchasesSnapshot = await getDocs(collection(db, "purchases"));
        const purchaseTotals = {};
        purchasesSnapshot.docs.forEach((doc) => {
          const data = doc.data();
          const barcode = (data.barcode || data.upc)?.trim();
          const qty = parseFloat(data.qty || data.quantity) || 0;
          const purCost = parseFloat(data.cost || data.price || data.purchasePrice || 0);
          
          if (barcode) {
            purchaseTotals[barcode] = (purchaseTotals[barcode] || 0) + qty;
            if (purCost > 0) {
              if (!productsMap[barcode]) productsMap[barcode] = {};
              productsMap[barcode].cost = purCost; 
            }
          }
        });

        setProductsCostMap(productsMap);

        // 3. Bills (විකුණුම් බිල්පත්) ලබා ගැනීම
        const billsSnapshot = await getDocs(collection(db, "bills"));
        const salesTotals = {};

        let tSales = 0;
        let tProfit = 0;
        let tBillsCount = 0;
        let billsList = [];

        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const todayDateStr = `${year}/${month}/${day}`;

        billsSnapshot.docs.forEach((doc) => {
          const bill = doc.data();
          billsList.push({ id: doc.id, ...bill });

          const billDateOnly = bill.date ? bill.date.split(' ')[0].replace(/-/g, '/') : '';

          // අද දින විකුණුම් සහ ලාභය ගණනය කිරීම
          if (billDateOnly === todayDateStr) {
            tSales += parseFloat(bill.total || 0);
            tBillsCount++;

            if (bill.items && Array.isArray(bill.items)) {
              bill.items.forEach(item => {
                const qty = parseFloat(item.qty || item.quantity || 0);
                const sellingPrice = parseFloat(item.ourPrice || item.price || 0);
                const barcode = (item.upc || item.barcode || item.code)?.trim();
                
                // 🌟 අයිතමයේ කොස්ට් එක බිල් එකෙන් හෝ productsMap එකෙන් ලබා ගැනීම
                let costPrice = parseFloat(item.cost || item.purchasePrice || item.buyingPrice || item.cost_price || 0);
                if (costPrice === 0 && barcode && productsMap[barcode]) {
                  costPrice = productsMap[barcode].cost;
                }

                // 🔍 කන්සෝල් එකේ ලොග් කර පරීක්ෂා කිරීමට
                console.log("Today Item:", item.nameSi || item.nameEn || item.name, "Selling:", sellingPrice, "Cost:", costPrice);

                // කොස්ට් එක නිවැරදිව පවතී නම් සහ විකුණුම් මිලට වඩා අඩු නම් පමණක් ලාභය එකතු කරයි
                if (costPrice > 0 && sellingPrice > costPrice) {
                  tProfit += (sellingPrice - costPrice) * qty;
                }
              });
            }
          }

          // මුළු විකුණුම් ප්‍රමාණයන් බිල්පත් හරහා එකතු කිරීම (Stock ගණනයට)
          if (bill.items && Array.isArray(bill.items)) {
            bill.items.forEach(item => {
              const barcode = (item.upc || item.barcode || item.code)?.trim();
              const qty = parseFloat(item.qty || item.quantity || 0);
              if (barcode) {
                salesTotals[barcode] = (salesTotals[barcode] || 0) + qty;
              }
            });
          }
        });

        setTodaySales(tSales);
        setTodayProfit(tProfit);
        setTodayBillsCount(tBillsCount);
        setRecentBills(billsList.slice(-5).reverse());
        setAllBills(billsList);

        // 4. සැබෑ Stock එක මත පදනම්ව Low Stock ගණනය කිරීම (Stock <= 5)
        const allBarcodes = new Set([
          ...Object.keys(productsMap), 
          ...Object.keys(purchaseTotals), 
          ...Object.keys(salesTotals)
        ]);

        let lowStock = 0;
        allBarcodes.forEach(barcode => {
          const purQty = purchaseTotals[barcode] || 0;
          const saleQty = salesTotals[barcode] || 0;
          const currentStock = purQty - saleQty;

          if (currentStock <= 5) {
            lowStock++;
          }
        });

        setLowStockCount(lowStock);

      } catch (error) {
        console.error("Error fetching dashboard data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  // තෝරාගත් මාසයට අදාළව Top 10 Selling Items සහ Monthly Revenue/Profit ගණනය කිරීම
  useEffect(() => {
    if (!selectedMonth || allBills.length === 0) {
      setMonthlyTopItems([]);
      setMonthlyRevenue(0);
      setMonthlyProfit(0);
      return;
    }

    const [selYear, selMonth] = selectedMonth.split("-");
    const itemSalesMap = {};
    let totalRev = 0;
    let totalProf = 0;

    allBills.forEach(bill => {
      if (bill.date) {
        const billDateObj = new Date(bill.date);
        if (!isNaN(billDateObj.getTime())) {
          const bYear = String(billDateObj.getFullYear());
          const bMonth = String(billDateObj.getMonth() + 1).padStart(2, '0');

          if (bYear === selYear && bMonth === selMonth) {
            const billTotal = parseFloat(bill.total || 0);
            totalRev += billTotal;

            if (bill.items && Array.isArray(bill.items)) {
              bill.items.forEach(item => {
                const name = item.nameSi || item.nameEn || item.item_name_si || item.item_name_en || item.item_name || item.name || item.itemNameSi || item.itemNameEn || "Unknown Item";
                const barcode = (item.upc || item.barcode || item.code)?.trim() || name;
                const qty = parseFloat(item.qty || item.quantity || 0);
                const sellingPrice = parseFloat(item.ourPrice || item.price || 0);
                
                // 🌟 මාසික ලාභය සඳහාත් නිවැරදි කොස්ට් එක ලබා ගැනීම
                let costPrice = parseFloat(item.cost || item.purchasePrice || item.buyingPrice || item.cost_price || 0);
                if (costPrice === 0 && barcode && productsCostMap[barcode]) {
                  costPrice = productsCostMap[barcode].cost;
                }

                if (costPrice > 0 && sellingPrice > costPrice) {
                  totalProf += (sellingPrice - costPrice) * qty;
                }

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
        }
      }
    });

    setMonthlyRevenue(totalRev);
    setMonthlyProfit(totalProf);

    const sortedItems = Object.values(itemSalesMap).sort((a, b) => b.qty - a.qty);
    setMonthlyTopItems(sortedItems.slice(0, 10));

  }, [selectedMonth, allBills, productsCostMap]);

  return (
    <div style={{ padding: "30px", width: "100%", minHeight: "100vh", background: isDarkMode ? '#121212' : '#f0f2f5', color: isDarkMode ? '#fff' : '#000', boxSizing: "border-box" }}>
      
      {/* Header Section */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "30px", flexWrap: "wrap", gap: "15px" }}>
        <div>
          <h1 style={{ margin: "0 0 5px 0", fontSize: "28px" }}>Dashboard</h1>
          <p style={{ margin: 0, color: isDarkMode ? '#aaa' : '#666' }}>
             <b style={{ color: '#27ae60' }}>{cashier}</b>! පද්ධතියේ වත්මන් තත්ත්වය මෙන්න.
          </p>
        </div>
        <div style={{ fontSize: "14px", background: isDarkMode ? '#1e1e1e' : '#fff', padding: "10px 15px", borderRadius: "8px", border: `1px solid ${isDarkMode ? '#444' : '#ddd'}` }}>
          📅 {new Date().toLocaleDateString()} | ⏰ {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </div>
      </div>

      {/* Quick Summary Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "20px", marginBottom: "30px" }}>
        
        <div style={{ background: isDarkMode ? '#1e1e1e' : '#fff', padding: "20px", borderRadius: "10px", boxShadow: "0 4px 6px rgba(0,0,0,0.1)", borderLeft: "5px solid #27ae60" }}>
          <p style={{ margin: "0 0 10px 0", color: isDarkMode ? '#aaa' : '#666', fontSize: "14px", fontWeight: "bold" }}>අද දින මුළු ආදායම (Today's Sales)</p>
          <h2 style={{ margin: 0, fontSize: "24px", color: '#27ae60' }}>
            {loading ? "Loading..." : `Rs. ${todaySales.toFixed(2)}`}
          </h2>
        </div>

        <div style={{ background: isDarkMode ? '#1e1e1e' : '#fff', padding: "20px", borderRadius: "10px", boxShadow: "0 4px 6px rgba(0,0,0,0.1)", borderLeft: "5px solid #f39c12" }}>
          <p style={{ margin: "0 0 10px 0", color: isDarkMode ? '#aaa' : '#666', fontSize: "14px", fontWeight: "bold" }}>අද දින ලාභය (Today's Profit)</p>
          <h2 style={{ margin: 0, fontSize: "24px", color: '#f39c12' }}>
            {loading ? "Loading..." : `Rs. ${todayProfit.toFixed(2)}`}
          </h2>
        </div>

        <div style={{ background: isDarkMode ? '#1e1e1e' : '#fff', padding: "20px", borderRadius: "10px", boxShadow: "0 4px 6px rgba(0,0,0,0.1)", borderLeft: "5px solid #2980b9" }}>
          <p style={{ margin: "0 0 10px 0", color: isDarkMode ? '#aaa' : '#666', fontSize: "14px", fontWeight: "bold" }}>අද කළ මුළු බිල්පත් (Total Bills)</p>
          <h2 style={{ margin: 0, fontSize: "24px", color: '#2980b9' }}>
            {loading ? "Loading..." : todayBillsCount}
          </h2>
        </div>

        <div style={{ background: isDarkMode ? '#1e1e1e' : '#fff', padding: "20px", borderRadius: "10px", boxShadow: "0 4px 6px rgba(0,0,0,0.1)", borderLeft: "5px solid #e74c3c" }}>
          <p style={{ margin: "0 0 10px 0", color: isDarkMode ? '#aaa' : '#666', fontSize: "14px", fontWeight: "bold" }}>අඩු භාණ්ඩ තොග (Low Stock)</p>
          <h2 style={{ margin: 0, fontSize: "24px", color: '#e74c3c' }}>
            {loading ? "Loading..." : lowStockCount} <span style={{ fontSize: "12px", fontWeight: "normal" }}>Items</span>
          </h2>
        </div>

        <div style={{ background: isDarkMode ? '#1e1e1e' : '#fff', padding: "20px", borderRadius: "10px", boxShadow: "0 4px 6px rgba(0,0,0,0.1)", borderLeft: "5px solid #9b59b6" }}>
          <p style={{ margin: "0 0 10px 0", color: isDarkMode ? '#aaa' : '#666', fontSize: "14px", fontWeight: "bold" }}>ලියාපදිංචි මුළු භාණ්ඩ (Total Products)</p>
          <h2 style={{ margin: 0, fontSize: "24px", color: '#9b59b6' }}>
            {loading ? "Loading..." : totalProductsCount}
          </h2>
        </div>

      </div>

      {/* Quick Navigation Buttons */}
      <div style={{ marginBottom: "30px" }}>
        <h3 style={{ marginBottom: "15px", fontSize: "18px" }}>⚡ ඉක්මන් ක්‍රියාකාරකම් (Quick Actions)</h3>
        <div style={{ display: "flex", gap: "15px", flexWrap: "wrap" }}>
          
          <button 
            onClick={() => navigate("/pos")}
            style={{ padding: "12px 25px", background: "#27ae60", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: "bold", fontSize: "15px", display: "flex", alignItems: "center", gap: "8px" }}
          >
            🛒 බිල්පත් නිකුත් කරන්න (Billing)
          </button>

          <button 
            onClick={() => navigate("/products")}
            style={{ padding: "12px 25px", background: "#2980b9", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: "bold", fontSize: "15px", display: "flex", alignItems: "center", gap: "8px" }}
          >
            📦 අලුත් භාණ්ඩ එකතු කරන්න (Add Products)
          </button>

          <button 
            onClick={() => navigate("/reports")}
            style={{ padding: "12px 25px", background: "#8e44ad", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: "bold", fontSize: "15px", display: "flex", alignItems: "center", gap: "8px" }}
          >
            📊 වාර්තා බලන්න (Reports)
          </button>

        </div>
      </div>

      {/* Monthly Summary & Top 10 Selling Items */}
      <div style={{ background: isDarkMode ? '#1e1e1e' : '#fff', padding: "20px", borderRadius: "10px", boxShadow: "0 4px 6px rgba(0,0,0,0.1)", marginBottom: "30px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "15px" }}>
          <h3 style={{ margin: 0, fontSize: "18px" }}>📅 මාසික විකුණුම් විශ්ලේෂණය (Monthly Sales Analysis)</h3>
          
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <label style={{ fontSize: "14px", fontWeight: "bold", color: isDarkMode ? '#ccc' : '#555' }}>මාසය තෝරන්න (Select Month):</label>
            <input 
              type="month" 
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              style={{ padding: "8px 12px", borderRadius: "6px", border: `1px solid ${isDarkMode ? '#444' : '#ccc'}`, background: isDarkMode ? '#2c2c2c' : '#fff', color: isDarkMode ? '#fff' : '#000', outline: "none", cursor: "pointer" }}
            />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "15px", marginBottom: "25px" }}>
          <div style={{ background: isDarkMode ? '#252525' : '#f9f9f9', padding: "15px", borderRadius: "8px", border: `1px solid ${isDarkMode ? '#444' : '#e0e0e0'}` }}>
            <p style={{ margin: "0 0 5px 0", fontSize: "13px", color: isDarkMode ? '#aaa' : '#666', fontWeight: "bold" }}>තෝරාගත් මාසයේ ආදායම (Monthly Revenue)</p>
            <h3 style={{ margin: 0, color: '#27ae60', fontSize: "20px" }}>Rs. {monthlyRevenue.toFixed(2)}</h3>
          </div>
          <div style={{ background: isDarkMode ? '#252525' : '#f9f9f9', padding: "15px", borderRadius: "8px", border: `1px solid ${isDarkMode ? '#444' : '#e0e0e0'}` }}>
            <p style={{ margin: "0 0 5px 0", fontSize: "13px", color: isDarkMode ? '#aaa' : '#666', fontWeight: "bold" }}>තෝරාගත් මාසයේ ලාභය (Monthly Profit)</p>
            <h3 style={{ margin: 0, color: '#f39c12', fontSize: "20px" }}>Rs. {monthlyProfit.toFixed(2)}</h3>
          </div>
        </div>

        <h4 style={{ margin: "0 0 15px 0", fontSize: "16px", color: isDarkMode ? '#ddd' : '#444' }}>🔥 මෙම මාසයේ වැඩියෙන්ම අලෙවි වූ භාණ්ඩ 10 (Top 10 Selling Items)</h4>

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
              {monthlyTopItems.length === 0 ? (
                <tr>
                  <td colSpan="4" style={{ textAlign: "center", padding: "20px", color: isDarkMode ? '#888' : '#666' }}>
                    මෙම මාසය සඳහා විකුණුම් දත්ත හමු නොවීය.
                  </td>
                </tr>
              ) : (
                monthlyTopItems.map((item, index) => (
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

      {/* Recent Bills Table */}
      <div style={{ background: isDarkMode ? '#1e1e1e' : '#fff', padding: "20px", borderRadius: "10px", boxShadow: "0 4px 6px rgba(0,0,0,0.1)" }}>
        <h3 style={{ marginTop: 0, marginBottom: "15px", fontSize: "18px" }}>📋 මෑතකදී නිකුත් කළ බිල්පත් (Recent Bills)</h3>
        
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "14px" }}>
            <thead>
              <tr style={{ borderBottom: `2px solid ${isDarkMode ? '#444' : '#ddd'}`, color: isDarkMode ? '#aaa' : '#555' }}>
                <th style={{ padding: "10px" }}>බිල් අංකය (Bill No)</th>
                <th style={{ padding: "10px" }}>දිනය සහ වේලාව (Date & Time)</th>
                <th style={{ padding: "10px" }}>අයකැමි (Cashier)</th>
                <th style={{ padding: "10px", textAlign: "right" }}>මුළු මුදල (Total)</th>
              </tr>
            </thead>
            <tbody>
              {recentBills.length === 0 ? (
                <tr>
                  <td colSpan="4" style={{ textAlign: "center", padding: "20px", color: isDarkMode ? '#888' : '#666' }}>
                    බිල්පත් දත්ත හමු නොවීය.
                  </td>
                </tr>
              ) : (
                recentBills.map((bill, index) => (
                  <tr key={index} style={{ borderBottom: `1px solid ${isDarkMode ? '#333' : '#eee'}` }}>
                    <td style={{ padding: "10px", fontWeight: "bold", color: '#ffb300' }}>#{bill.bill_no}</td>
                    <td style={{ padding: "10px" }}>{bill.date} - {bill.time}</td>
                    <td style={{ padding: "10px" }}>{bill.cashier}</td>
                    <td style={{ padding: "10px", textAlign: "right", fontWeight: "bold", color: "#27ae60" }}>
                      Rs. {parseFloat(bill.total || 0).toFixed(2)}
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

export default Dashboard;