import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "./firebase";
import { collection, getDocs, addDoc, query, where } from "firebase/firestore";

function Products() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  
  // Excel ඩේටා Paste කර එකවර ඇතුළත් කිරීම (Bulk Import) සඳහා අවශ්‍ය States
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedText, setPastedText] = useState("");

  // ඩේටාබේස් එකෙන් නිෂ්පාදන (Products) ලැයිස්තුව ලබා ගැනීම
  const fetchProducts = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, "products"));
      const productData = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setProducts(productData);
    } catch (error) {
      console.error("Error fetching products: ", error);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  // Excel හෝ වෙනත් තැනකින් කොපි කළ ඩේටා ළඟ තබා එකවර ඩේටාබේස් එකට එකතු කිරීම (Duplicate Barcode පරීක්ෂාව සමඟ)
  const handleBulkImportProducts = async () => {
    if (!pastedText.trim()) {
      alert("தயவுசெய்து ඩේටා Paste කරන්න!");
      return;
    }

    try {
      const rows = pastedText.trim().split("\n");
      let addedCount = 0;
      let skippedCount = 0;

      for (let row of rows) {
        // Tab මඟින් තීරු (Columns) වෙන් කර ගැනීම
        const cols = row.split("\t");
        
        if (cols.length >= 1 && cols[0].trim() !== "") {
          const upc_code = cols[0]?.trim() || "";
          const item_name_si = cols[1]?.trim() || "";
          const item_name_en = cols[2]?.trim() || "";
          const price = parseFloat(cols[3]) || 0;
          const our_price = parseFloat(cols[4]) || 0;
          const wholesale_price = parseFloat(cols[5]) || 0;
          const rack_no = cols[6]?.trim() || "";

          // මෙම UPC Code (Barcode) එක දැනටමත් ඩේටාබේස් එකේ ඇත්දැයි පරීක්ෂා කිරීම
          const q = query(collection(db, "products"), where("upc_code", "==", upc_code));
          const querySnapshot = await getDocs(q);

          if (!querySnapshot.empty) {
            skippedCount++;
            continue; // දැනටමත් පවතී නම් මෙය මඟ හරින්න
          }

          // ඩේටාබේස් එකේ නොමැති නම් අලුතින් Save කිරීම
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
      }

      alert(`Import Completed!\nSuccessfully Added: ${addedCount}\nSkipped (Already Exists): ${skippedCount}`);
      setShowPasteBox(false);
      setPastedText("");
      fetchProducts();
    } catch (error) {
      console.error("Error importing bulk products:", error);
      alert("Error parsing or importing data.");
    }
  };

  return (
    <div style={{ width: "100%" }}>
      <h1 style={{ color: "#fff" }}>Products List</h1>
      
      {/* බොත්තම් පේළිය: Add/Update  බොත්තම */}
      <div style={{ display: "flex", gap: "10px", marginBottom: "10px" }}>
        <button 
          onClick={() => navigate("/add-product")} 
          style={{ padding: "10px 20px", backgroundColor: "blue", color: "white", cursor: "pointer", border: "none" }}
        >
          Add/Update Products
        </button>
      </div>

     

      {/* නිෂ්පාදන ලැයිස්තුව පෙන්වන වගුව (Table) */}
      <table border="1" style={{ width: "100%", borderCollapse: "collapse", marginTop: "20px", color: "#fff", borderColor: "#444" }}>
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
          {products.map((item) => (
            <tr key={item.id} style={{ textAlign: "center", borderColor: "#444" }}>
              <td style={{ padding: "8px" }}>{item.upc_code}</td>
              <td>{item.item_name_si}</td>
              <td>{item.item_name_en}</td>
              <td>{item.price}</td>
              <td>{item.our_price}</td>
              <td>{item.wholesale_price}</td>
              <td>{item.rack_no}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default Products;