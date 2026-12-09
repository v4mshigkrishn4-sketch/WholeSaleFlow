"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, ArrowDownToLine, ArrowUpRight, Boxes, CircleDollarSign, ClipboardList, LayoutDashboard, LogOut, Package, Plus, Search, Settings, ShoppingCart, Truck, Users, Warehouse } from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

type Product = { id: string; name: string; sku: string; quantity_on_hand: number; reorder_level: number; unit_price: number; };
type Profile = { full_name: string | null; role: string; };

const nav = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Products", icon: Package },
  { label: "Inventory", icon: Warehouse },
  { label: "Sales orders", icon: ShoppingCart },
  { label: "Purchases", icon: ArrowDownToLine },
  { label: "Customers", icon: Users },
  { label: "Suppliers", icon: Truck }
];

export default function Dashboard() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [price, setPrice] = useState("0");
  const [stock, setStock] = useState("0");

  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase) { setLoading(false); setNotice("Connect Supabase to load live business data."); return; }
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) { router.replace("/"); return; }
      const userId = sessionData.session.user.id;
      const [{ data: p }, { data: items, error }] = await Promise.all([
        supabase.from("profiles").select("full_name,role").eq("id", userId).maybeSingle(),
        supabase.from("products").select("id,name,sku,quantity_on_hand,reorder_level,unit_price").order("name").limit(100)
      ]);
      if (!active) return;
      setProfile(p as Profile | null);
      if (error) setNotice(error.message);
      setProducts((items ?? []) as Product[]);
      setLoading(false);
    }
    load();
    return () => { active = false; };
  }, [router]);

  async function addProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) { router.replace("/"); return; }
    const { error } = await supabase.from("products").insert({
      name, sku, unit_price: Number(price), quantity_on_hand: Number(stock), reorder_level: 5,
      created_by: sessionData.session.user.id
    });
    if (error) setNotice(error.message);
    else {
      setNotice("Product created.");
      setShowAdd(false); setName(""); setSku(""); setPrice("0"); setStock("0");
      const { data } = await supabase.from("products").select("id,name,sku,quantity_on_hand,reorder_level,unit_price").order("name").limit(100);
      setProducts((data ?? []) as Product[]);
    }
  }

  async function signOut() {
    await supabase?.auth.signOut();
    router.replace("/");
  }

  const lowStock = products.filter(p => p.quantity_on_hand <= p.reorder_level).length;
  const filtered = products.filter(p => (p.name + " " + p.sku).toLowerCase().includes(search.toLowerCase()));

  return <main className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-icon"><Boxes size={21}/></span> WholeSaleFlow</div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>{nav.map((item, i) => <a key={item.label} className={i===0?"nav-link active":"nav-link"} href={i===0?"/dashboard":"#"+item.label.toLowerCase().replaceAll(" ","-")}><item.icon size={17}/>{item.label}</a>)}</nav>
      <div className="sidebar-bottom"><a className="nav-link" href="#settings"><Settings size={17}/>Settings</a><button className="nav-link signout" onClick={signOut}><LogOut size={17}/>Sign out</button></div>
    </aside>
    <section className="dashboard-main">
      <header className="topbar"><div><span className="muted small">Workspace / Overview</span><h1>Good day{profile?.full_name ? ", " + profile.full_name.split(" ")[0] : ""}.</h1></div><div className="user-chip"><span className="avatar">{(profile?.full_name ?? "W").slice(0,1).toUpperCase()}</span><span><b>{profile?.full_name ?? "Workspace user"}</b><small>{profile?.role ?? "Loading role"}</small></span></div></header>
      {notice && <div className="notice">{notice}</div>}
      <div className="section-heading"><div><h2>Business overview</h2><p className="muted">A snapshot of your wholesale operations.</p></div><span className="date-pill"><Activity size={15}/> Live workspace</span></div>
      <div className="stat-grid">
        <article className="stat-card"><div className="stat-top"><span>Total products</span><Package size={18}/></div><strong>{loading?"—":products.length}</strong><small>Products in catalogue</small></article>
        <article className="stat-card"><div className="stat-top"><span>Low stock items</span><Warehouse size={18}/></div><strong>{loading?"—":lowStock}</strong><small>At or below reorder level</small></article>
        <article className="stat-card"><div className="stat-top"><span>Sales orders</span><ClipboardList size={18}/></div><strong>—</strong><small>Connect order workflow</small></article>
        <article className="stat-card"><div className="stat-top"><span>Revenue</span><CircleDollarSign size={18}/></div><strong>—</strong><small>Connect invoice reporting</small></article>
      </div>
      <section className="panel" id="products">
        <div className="panel-head"><div><h2>Product catalogue</h2><p className="muted">Manage products and monitor stock levels.</p></div><button className="primary-btn compact" onClick={()=>setShowAdd(v=>!v)}><Plus size={16}/> Add product</button></div>
        {showAdd && <form className="product-form" onSubmit={addProduct}><label>Product name<input required value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Packaging cartons"/></label><label>SKU<input required value={sku} onChange={e=>setSku(e.target.value)} placeholder="SKU-001"/></label><label>Unit price<input required type="number" min="0" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></label><label>Opening stock<input required type="number" min="0" step="1" value={stock} onChange={e=>setStock(e.target.value)}/></label><button className="primary-btn compact">Save product</button></form>}
        <div className="table-tools"><div className="search-box"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search products or SKU"/></div><span className="muted small">{filtered.length} items</span></div>
        <div className="table-wrap"><table><thead><tr><th>Product</th><th>SKU</th><th>Unit price</th><th>On hand</th><th>Stock status</th></tr></thead><tbody>{filtered.map(p=><tr key={p.id}><td><b>{p.name}</b></td><td className="muted">{p.sku}</td><td>{Number(p.unit_price).toFixed(2)}</td><td>{p.quantity_on_hand}</td><td><span className={p.quantity_on_hand<=p.reorder_level?"status warning":"status good"}>{p.quantity_on_hand<=p.reorder_level?"Low stock":"In stock"}</span></td></tr>)}{!filtered.length && <tr><td colSpan={5} className="empty">{loading?"Loading products...":"No products found. Add your first product to get started."}</td></tr>}</tbody></table></div>
      </section>
      <div className="bottom-grid"><section className="panel"><div className="panel-head"><div><h2>Quick actions</h2><p className="muted">Common tasks for your team.</p></div></div><div className="quick-actions"><button onClick={()=>setShowAdd(true)}><Plus size={17}/>Create product<ArrowUpRight size={15}/></button><button onClick={()=>setNotice("Purchase order workflow is planned for the next module.")}><Truck size={17}/>New purchase order<ArrowUpRight size={15}/></button><button onClick={()=>setNotice("Sales order workflow is planned for the next module.")}><ShoppingCart size={17}/>Create sales order<ArrowUpRight size={15}/></button></div></section><section className="panel"><div className="panel-head"><div><h2>Getting started</h2><p className="muted">Your workspace setup checklist.</p></div></div><div className="check-row"><span className="check-dot">1</span><span><b>Connect your database</b><small>{isSupabaseConfigured?"Environment variables detected":"Add Supabase keys to .env.local"}</small></span></div><div className="check-row"><span className="check-dot">2</span><span><b>Invite your team</b><small>Set up staff accounts and roles</small></span></div><div className="check-row"><span className="check-dot">3</span><span><b>Add your catalogue</b><small>Enter products and opening stock</small></span></div></section></div>
      <footer className="footer">WholeSaleFlow <span>Wholesale operations made clearer.</span></footer>
    </section>
  </main>;
}