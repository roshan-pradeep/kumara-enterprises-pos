import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "./firebase";
import { collection, getDocs } from "firebase/firestore";

function Services() {
  const navigate = useNavigate();
  const [services, setServices] = useState([]);

  const fetchServices = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, "services"));
      const serviceData = querySnapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }));
      setServices(serviceData);
    } catch (error) {
      console.error("Error fetching services:", error);
    }
  };

  useEffect(() => {
    fetchServices();
  }, []);

  return (
    <div style={{ width: "100%", padding: "20px", minHeight: "100vh", backgroundColor: "#141414" }}>
      <h1 style={{ color: "#fff", marginTop: 0 }}>Services List</h1>

      <div
        style={{
          display: "flex",
          gap: "10px",
          marginBottom: "15px",
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          onClick={() => navigate("/add-service")}
          style={{
            padding: "10px 20px",
            backgroundColor: "#007bff",
            color: "white",
            cursor: "pointer",
            border: "none",
            borderRadius: "5px",
            fontWeight: "bold",
          }}
        >
          Add / Update Service
        </button>
      </div>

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
            <th>Service name sinhala</th>
            <th>Service name English</th>
            <th>Price</th>
          </tr>
        </thead>
        <tbody>
          {services.map((item) => {
            const rawPrice = item.our_price ?? item.price ?? 0;
            const numPrice = parseFloat(String(rawPrice).replace(/,/g, ""));
            return (
              <tr
                key={item.id}
                style={{ textAlign: "center", borderColor: "#444" }}
              >
                <td style={{ padding: "8px" }}>{item.upc_code}</td>
                <td>{item.service_name_si || item.item_name_si}</td>
                <td>{item.service_name_en || item.item_name_en}</td>
                <td>
                  {Number.isFinite(numPrice) ? numPrice.toFixed(2) : rawPrice}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default Services;