import { createRoot } from "react-dom/client";

function App() {
  return (
    <div style={{ padding: 24 }}>
      <h1>WilliamsPhamily mockup sandbox</h1>
      <p>Place canvas design previews here.</p>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
