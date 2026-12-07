// src/ShopList.jsx
import { useEffect, useState } from "react";
import { db } from "./firebase";
import { collection, getDocs } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { showRoundAlert } from "./alerts";

function ShopList() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [shops, setShops] = useState([]);
  const navigate = useNavigate(); // Navigate එක අලුතින් ගත්තා

  useEffect(() => {
    const fetchShops = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, "shops"));
        const shopData = querySnapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        }));
        setShops(shopData);
      } catch (error) {
        console.error("දත්ත ගන්න බැරි වුණා:", error);
      }
    };
    fetchShops();
  }, []);

  const handleComingSoon = async (sectionName) => {
    await showRoundAlert({
      icon: "info",
      title: "දැනුම්දීමයි",
      text: `${sectionName} එක පසුව හදමු`,
    });
  };

  return (
    <div style={{ display: "flex", height: "100vh" }}>
      {/* Sidebar Menu */}
      <div
        style={{
          width: "200px",
          backgroundColor: "#333",
          color: "white",
          padding: "20px",
        }}
      >
        <button
          onClick={() => setIsMenuOpen(!isMenuOpen)}
          style={{
            width: "100%",
            padding: "10px",
            marginBottom: "20px",
            cursor: "pointer",
          }}
        >
          MENU
        </button>

        {isMenuOpen && (
          <div
            style={{ display: "flex", flexDirection: "column", gap: "10px" }}
          >
            <button onClick={() => handleComingSoon("Dashboard")}>
              Dashboard
            </button>

            {/* මෙතන තමයි ඔයාගේ POS System පේජ් එකට යන්නේ */}
            <button onClick={() => navigate("/billing")}>POS SYSTEM</button>

            <button onClick={() => handleComingSoon("Products")}>
              PRODUCTS
            </button>
            <button onClick={() => handleComingSoon("PURCHES")}>PURCHES</button>
            <button onClick={() => handleComingSoon("STOCK")}>STOCK</button>
            <button
              style={{ backgroundColor: "blue", color: "white" }}
              onClick={() => handleComingSoon("Bill Pay")}
            >
              Bill Pay
            </button>

            {/* EXIT  */}
            <button
              type="button"
              style={{
                marginTop: "50px",
                backgroundColor: "red",
                color: "white",
              }}
              onClick={() => setIsMenuOpen(false)} // මේකෙන් මෙනු එක විතරක් වැහෙනවා
            >
              EXIT
            </button>
          </div>
        )}
      </div>

      {/* Main Content */}
      <div style={{ flex: 1, padding: "20px", textAlign: "center" }}>
        <div style={{ marginBottom: "40px" }}>
          {shops.map((shop) => (
            <div key={shop.id}>
              <h1 style={{ fontSize: "32px" }}>{shop.shop_name}</h1>
              <p>Address: {shop.address}</p>
              <p>Phone: {shop.phone}</p>
            </div>
          ))}
        </div>

        <div>
          <h2>Welcome to your POS Dashboard</h2>
        </div>
      </div>
    </div>
  );
}

export default ShopList;