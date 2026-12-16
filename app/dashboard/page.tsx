"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Activity, ArrowDownToLine, ArrowUpRight, BarChart3, Boxes, Check, ChevronDown, CircleDollarSign, ClipboardList, Command, CreditCard, LayoutDashboard, LogOut, Menu, Package, Plus, Search, Settings, ShoppingCart, Truck, Users, Warehouse, X, AlertTriangle } from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import CustomerStore from "@/components/customer-store";

type Product = { id: string; name: string; sku: string; quantity_on_hand: number; reorder_level: number; unit_price: number; cost_price?: number; category_id?: string | null };
type Party = { id: string; name: string; email?: string | null; phone?: string | null; billing_address?:string|null; shipping_address?:string|null; address?:string|null; tax_number?:string|null; credit_limit?:number|null; notes?:string|null; is_active?:boolean };
type Order = { id: string; order_number: string; status: string; total: number; order_date: string; customer_id?: string; supplier_id?: string; due_date?:string|null; subtotal?:number; tax_total?:number; discount_total?:number; payment_status?:string; notes?:string };
type Movement = { id: string; movement_type: string; quantity_delta: number; created_at: string; notes?: string; products?: { name: string; sku: string } | null };
type Profile = { id: string; full_name: string | null; email: string | null; role: string; customer_id: string | null; is_active: boolean }; type Invoice = { id: string; invoice_number: string; total: number; status: string; issued_at: string; sales_order_id: string }; type ManagerSummary = { product_count:number; customer_count:number; supplier_count:number; sales_order_count:number; purchase_order_count:number; low_stock_count:number; inventory_units:number; sales_total:number; purchase_total:number; stock_value:number };
type Tab = "Overview" | "Products" | "Inventory" | "Sales orders" | "Purchases" | "Customers" | "Suppliers" | "Reports" | "Settings" | "Users" | "Account";
type Action = "product" | "customer" | "supplier" | "adjustment" | "sale" | "purchase" | null;

const nav: { label: Tab; icon: typeof LayoutDashboard; hint: string }[] = [
  { label: "Overview", icon: LayoutDashboard, hint: "Your business at a glance" },
  { label: "Products", icon: Package, hint: "Catalogue and pricing" },
  { label: "Inventory", icon: Warehouse, hint: "Stock levels and movements" },
  { label: "Sales orders", icon: ShoppingCart, hint: "Customer orders and fulfilment" },
  { label: "Purchases", icon: ArrowDownToLine, hint: "Supplier purchasing" },
  { label: "Customers", icon: Users, hint: "Customer directory" },
  { label: "Suppliers", icon: Truck, hint: "Supplier directory" },
  { label: "Reports", icon: BarChart3, hint: "Operational performance" },
  { label: "Settings", icon: Settings, hint: "Workspace preferences" }, { label: "Users", icon: Users, hint: "Manage team roles and customer access" }, { label: "Account", icon: ClipboardList, hint: "Your customer account and invoices" }
];

const money = (value: number | string | null | undefined) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value || 0));
const dateLabel = (value: string) => value ? new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function Dashboard() {
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<Tab>("Overview");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Party[]>([]);
  const [suppliers, setSuppliers] = useState<Party[]>([]);
  const [sales, setSales] = useState<Order[]>([]);
  const [purchases, setPurchases] = useState<Order[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [teamProfiles, setTeamProfiles] = useState<Profile[]>([]);
  const [managerSummary,setManagerSummary]=useState<ManagerSummary|null>(null);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<Action>(null);

  const [mobileNav, setMobileNav] = useState(false);
  const [profileMenu, setProfileMenu] = useState(false);
  const [editTarget,setEditTarget]=useState<{table:"products"|"customers"|"suppliers";record:Record<string,any>}|null>(null);
  const [removeTarget,setRemoveTarget]=useState<{table:"products"|"customers"|"suppliers";id:string;label:string}|null>(null);
  const [orderDetail,setOrderDetail]=useState<{order:Order;items:any[];invoices:any[];payments:any[];loading:boolean;error:string}|null>(null);

  const loadData = useCallback(async () => {
    if (!supabase) { setLoading(false); setError("Supabase is not configured. Add the public project URL and key."); return; }
    setLoading(true); setError("");
    const session = await supabase.auth.getSession();
    if (!session.data.session) { router.replace("/"); return; }
    const uid = session.data.session.user.id;
    const pr = await supabase.from("profiles").select("id,full_name,email,role,customer_id,is_active").eq("id",uid).maybeSingle();
    if (pr.error || !pr.data || !pr.data.is_active) {
      await supabase.auth.signOut(); router.replace("/"); setLoading(false);
      setError(pr.error?.message || "This account is inactive or has no workspace profile."); return;
    }
    const current = pr.data as Profile;
    setProfile(current);
    const routes: Record<string,string> = {administrator:"/admin",manager:"/manager",inventory_staff:"/inventory",sales_staff:"/sales",customer:"/customer"};
    const target = routes[current.role];
    if (!target) { await supabase.auth.signOut(); router.replace("/"); setLoading(false); setError("Unrecognised account role."); return; }
    if (pathname !== target) router.replace(target);
    const admin = current.role === "administrator";
    const manager = current.role === "manager";
    const inventory = current.role === "inventory_staff";
    const salesRole = current.role === "sales_staff";
    const customerRole = current.role === "customer";
    const seeCustomers = admin || salesRole || customerRole;
    const seeSuppliers = admin || inventory;
    const seeSales = admin || salesRole || customerRole;
    const seePurchases = admin || inventory;
    const seeStock = admin || inventory;
    const results = await Promise.all([
      (manager ? Promise.resolve({data:[],error:null}) : customerRole ? supabase.from("product_catalogue").select("*").order("name").limit(500) : salesRole ? supabase.rpc("product_sales") : supabase.rpc("product_operations")),
      seeCustomers ? supabase.from("customers").select("id,name,email,phone,billing_address,shipping_address,tax_number,credit_limit,is_active").order("name").limit(500) : Promise.resolve({data:[],error:null}),
      seeSuppliers ? supabase.from("suppliers").select("id,name,email,phone,address,tax_number,notes,is_active").eq("is_active",true).order("name").limit(500) : Promise.resolve({data:[],error:null}),
      seeSales ? supabase.from("sales_orders").select("id,order_number,status,total,order_date,customer_id,due_date,subtotal,tax_total,discount_total,payment_status,notes").order("created_at",{ascending:false}).limit(100) : Promise.resolve({data:[],error:null}),
      seePurchases ? supabase.from("purchase_orders").select("id,order_number,status,total,order_date,supplier_id").order("created_at",{ascending:false}).limit(100) : Promise.resolve({data:[],error:null}),
      seeStock ? supabase.from("stock_movements").select("id,product_id,movement_type,quantity_delta,created_at,notes").order("created_at",{ascending:false}).limit(100) : Promise.resolve({data:[],error:null}),
      seeSales ? supabase.from("invoices").select("id,invoice_number,total,status,issued_at,sales_order_id").order("issued_at",{ascending:false}).limit(100) : Promise.resolve({data:[],error:null}),
      admin ? supabase.from("profiles").select("id,full_name,email,role,customer_id,is_active").order("created_at",{ascending:false}).limit(500) : Promise.resolve({data:[],error:null}),
      (admin || inventory) ? supabase.rpc("product_cost_details") : Promise.resolve({data:[],error:null}),
      (admin || manager) ? supabase.rpc("manager_dashboard_summary") : Promise.resolve({data:null,error:null})
    ]);
    const failures = results.filter(x => x.error).map(x => x.error!.message);
    if (failures.length) setError(failures.join(" · "));
    const costByProduct = new Map(((results[8].data || []) as {product_id:string;cost_price:number}[]).map(item => [item.product_id,Number(item.cost_price)]));
    setProducts(((results[0].data || []) as any[]).filter(p=>p.is_active!==false).map(p => ({...p, quantity_on_hand:Number(p.quantity_on_hand ?? 0), reorder_level:Number(p.reorder_level ?? 0), cost_price:costByProduct.get(p.id) ?? undefined})) as Product[]);
    setCustomers((results[1].data || []) as Party[]);
    setSuppliers((results[2].data || []) as Party[]);
    setSales((results[3].data || []) as Order[]);
    setPurchases((results[4].data || []) as Order[]);
    const productById = new Map(((results[0].data || []) as Product[]).map(p => [p.id,p]));
    setMovements(((results[5].data || []) as any[]).map(m => { const product=productById.get(m.product_id); return {...m,products:product?{name:product.name,sku:product.sku}:null}; }) as Movement[]);
    setInvoices((results[6].data || []) as Invoice[]);
    setTeamProfiles((results[7].data || []) as Profile[]);
    setManagerSummary((results[9].data || null) as ManagerSummary|null);
    setLoading(false);
  }, [router, pathname]);

  useEffect(() => { void loadData(); }, [loadData]);

  const lowStock = products.filter(p => p.quantity_on_hand <= p.reorder_level);
  const role = profile?.role || "sales_staff";
  const roleLabel = role === "inventory_staff" ? "Inventory Manager" : role.replaceAll("_"," ");
  const roleTabs: Record<string,Tab[]> = {
    administrator:["Overview","Products","Inventory","Sales orders","Purchases","Customers","Suppliers","Reports","Users","Settings"],
    manager:["Overview","Reports","Settings"],
    inventory_staff:["Overview","Products","Inventory","Purchases","Suppliers","Settings"],
    sales_staff:["Overview","Products","Sales orders","Customers","Reports","Settings"],
    customer:["Overview","Products","Sales orders","Account"]
  };
  const visibleNav = nav.filter(item => (roleTabs[role] || ["Overview"]).includes(item.label));
  const can = (key: Exclude<Action,null>) => ({
    product:["administrator","inventory_staff"].includes(role),
    customer:["administrator","sales_staff"].includes(role),
    supplier:["administrator","inventory_staff"].includes(role),
    adjustment:["administrator","inventory_staff"].includes(role),
    sale:["administrator","sales_staff"].includes(role),
    purchase:["administrator","inventory_staff"].includes(role)
  }[key]);
  const customerOrders = profile?.customer_id ? sales.filter(o => o.customer_id === profile.customer_id) : sales;
  const activeCustomers = customers.filter(customer=>customer.is_active!==false);
  const revenue = sales.filter(o => o.status !== "cancelled").reduce((sum, o) => sum + Number(o.total || 0), 0);
  const filteredProducts = useMemo(() => products.filter(p => (p.name + " " + p.sku).toLowerCase().includes(query.toLowerCase())), [products, query]);
  const filteredCustomers = useMemo(() => activeCustomers.filter(p => (p.name + " " + (p.email || "")).toLowerCase().includes(query.toLowerCase())), [activeCustomers, query]);
  const filteredSuppliers = useMemo(() => suppliers.filter(p => (p.name + " " + (p.email || "")).toLowerCase().includes(query.toLowerCase())), [suppliers, query]);

  function openAction(next: Action) {
    if (next && !can(next)) { setError("Your role does not have permission to perform this action."); return; }
    setNotice(""); setError(""); setAction(next);
  }
  async function submitAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !action) return;
    setBusy(true); setNotice(""); setError("");
    const data = new FormData(event.currentTarget);
    const session = await supabase.auth.getSession();
    const uid = session.data.session?.user.id;
    if (!uid) { router.replace("/"); return; }
    const val = (key: string) => String(data.get(key) || "").trim();
    let result: { error: { message: string } | null; data?: any } = { error: null };
    try {
      if (action === "product") {
        result = await supabase.from("products").insert({ name: val("name"), sku: val("sku") || ("WF-"+Date.now().toString().slice(-8)), unit_price: Number(val("unit_price") || 0), cost_price: Number(val("cost_price") || 0), quantity_on_hand: Number(val("quantity") || 0), reorder_level: Number(val("reorder_level") || 5), created_by: uid });
      } else if (action === "customer") {
        result = await supabase.from("customers").insert({ name: val("name"), email: val("email") || null, phone: val("phone") || null, billing_address: val("address") || null }).select("id,email,is_active").single();
      } else if (action === "supplier") {
        result = await supabase.from("suppliers").insert({ name: val("name"), email: val("email") || null, phone: val("phone") || null, address: val("address") || null });
      } else if (action === "adjustment") {
        const delta = Number(val("quantity_delta"));
        result = await supabase.from("stock_movements").insert({ product_id: val("product_id"), movement_type: "adjustment", quantity_delta: delta, notes: val("notes") || "Manual stock adjustment", created_by: uid });
      } else if (action === "sale" || action === "purchase") {
        const isSale = action === "sale";
        const product = products.find(p => p.id === val("product_id"));
        const qty = Number(val("quantity"));
        const unitPrice = Number(val("unit_price"));
        if (!product || qty <= 0 || unitPrice < 0) throw new Error("Choose a product and enter a valid quantity and price.");
        if (isSale && product.quantity_on_hand < qty) throw new Error("Not enough stock for this sale.");
        const orderNumber = (isSale ? "SO-" : "PO-") + Date.now().toString().slice(-9);
        const total = qty * unitPrice;
        const header = isSale
          ? await supabase.from("sales_orders").insert({ customer_id: val("party_id"), order_number: orderNumber, status: "confirmed", subtotal: total, total, created_by: uid }).select("id").single()
          : await supabase.from("purchase_orders").insert({ supplier_id: val("party_id"), order_number: orderNumber, status: "confirmed", subtotal: total, total, created_by: uid }).select("id").single();
        if (header.error) throw new Error(header.error.message);
        const item = isSale
          ? await supabase.from("sales_order_items").insert({ sales_order_id: header.data.id, product_id: product.id, quantity: qty, unit_price: unitPrice })
          : await supabase.from("purchase_order_items").insert({ purchase_order_id: header.data.id, product_id: product.id, quantity: qty, unit_cost: unitPrice });
        if (item.error) throw new Error(item.error.message);
        const movement = await supabase.from("stock_movements").insert({ product_id: product.id, movement_type: isSale ? "sale" : "purchase", quantity_delta: isSale ? -qty : qty, reference_type: isSale ? "sales_order" : "purchase_order", reference_id: header.data.id, notes: orderNumber, created_by: uid });
        if (movement.error) throw new Error(movement.error.message);
      }
      if (result.error) throw new Error(result.error.message);
      let successMessage = action === "adjustment" ? "Stock movement recorded." : "Record created successfully.";
      if (action === "customer" && result.data?.email?.toLowerCase().endsWith("@example.demo")) {
        const { data: provisioned, error: provisionError } = await supabase.functions.invoke("provision-demo-customer-accounts", { body: {} });
        if (provisionError || !provisioned?.success) throw new Error(provisionError?.message || "Customer was saved, but demo login provisioning needs attention. Use Sync demo logins in Users.");
        successMessage = "Customer saved and demo login provisioned. Shared demo password: CustomerDemo!2026";
      }
      setAction(null);
      setNotice(successMessage);
      await loadData();
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  }

  async function syncDemoCustomerLogins() {
    if (!supabase || profile?.role !== "administrator") return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, error } = await supabase.functions.invoke("provision-demo-customer-accounts", { body: {} });
      if (error) throw new Error(error.message);
      if (!data?.success) {
        const failures = (data?.results || []).filter((r:any) => !["created","updated"].includes(r.status));
        throw new Error(failures.map((r:any)=>r.email+": "+(r.message||r.status)).join(" · ") || "Some demo logins could not be provisioned.");
      }
      setNotice(`Demo customer logins synced: ${data.results.filter((r:any)=>r.status==="created").length} created, ${data.results.filter((r:any)=>r.status==="updated").length} updated. Shared password: CustomerDemo!2026`);
      await loadData();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not sync demo customer logins."); }
    finally { setBusy(false); }
  }

  function openEdit(table:"products"|"customers"|"suppliers",record:Record<string,any>) { setEditTarget({table,record}); }
  async function saveEdit(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if(!supabase||!editTarget)return;
    const data=new FormData(e.currentTarget); const val=(key:string)=>String(data.get(key)||"").trim();
    let payload:Record<string,unknown>;
    if(editTarget.table==="products") payload={
      name:val("name"),sku:val("sku"),description:val("description")||null,unit:val("unit")||"unit",
      unit_price:Number(val("unit_price")||0),cost_price:Number(val("cost_price")||0),
      reorder_level:Number(val("reorder_level")||0),is_active:val("is_active")==="true"
    };
    else if(editTarget.table==="customers") payload={
      name:val("name"),email:val("email")||null,phone:val("phone")||null,
      billing_address:val("billing_address")||null,shipping_address:val("shipping_address")||null,
      tax_number:val("tax_number")||null,credit_limit:Number(val("credit_limit")||0)
    };
    else payload={name:val("name"),email:val("email")||null,phone:val("phone")||null,address:val("address")||null,tax_number:val("tax_number")||null,notes:val("notes")||null};
    setBusy(true);
    const {error}=await supabase.from(editTarget.table).update(payload).eq("id",editTarget.record.id);
    setBusy(false);
    if(error){setError(error.message);return;}
    setEditTarget(null);setNotice("All changes saved to Supabase.");await loadData();
  }
  async function openOrderDetails(order:Order) {
    if(!supabase)return;
    setOrderDetail({order,items:[],invoices:[],payments:[],loading:true,error:""});
    try {
      const [itemsResult,invoiceResult]=await Promise.all([
        supabase.from("sales_order_items").select("id,product_id,quantity,unit_price,line_total").eq("sales_order_id",order.id),
        supabase.from("invoices").select("id,invoice_number,total,status,issued_at,due_at").eq("sales_order_id",order.id).order("issued_at",{ascending:false})
      ]);
      if(itemsResult.error)throw new Error(itemsResult.error.message);
      if(invoiceResult.error)throw new Error(invoiceResult.error.message);
      const invoiceRows=invoiceResult.data||[];
      const invoiceIds=invoiceRows.map((invoice:any)=>invoice.id);
      let paymentRows:any[]=[];
      if(invoiceIds.length){
        const paymentResult=await supabase.from("payments").select("id,invoice_id,amount,payment_method,reference,paid_at").in("invoice_id",invoiceIds).order("paid_at",{ascending:false});
        if(paymentResult.error)throw new Error(paymentResult.error.message);
        paymentRows=paymentResult.data||[];
      }
      const productIds=[...new Set((itemsResult.data||[]).map((item:any)=>item.product_id).filter(Boolean))];
      const productMap=new Map(products.filter(p=>productIds.includes(p.id)).map(p=>[p.id,p]));
      const items=(itemsResult.data||[]).map((item:any)=>({...item,product:productMap.get(item.product_id)||null}));
      setOrderDetail({order,items,invoices:invoiceRows,payments:paymentRows,loading:false,error:""});
    } catch(e) {
      setOrderDetail(current=>current?{...current,loading:false,error:e instanceof Error?e.message:"Could not load order details."}:null);
    }
  }
  async function removeRecord() {
    if(!supabase||!removeTarget||busy)return;
    setBusy(true);setError("");setNotice("");
    try {
      const {table,id,label}=removeTarget;
      const {data,error}=await supabase.rpc("remove_business_record",{p_table:table,p_id:id});
      if(error) throw new Error(error.message);
      if(!data?.archived) throw new Error("The database did not confirm the removal.");
      setRemoveTarget(null);
      setNotice(label+" removed from active records. Linked orders and history have been preserved.");
      await loadData();
    } catch(e) {
      setError(e instanceof Error?e.message:"Could not remove this record. Please try again.");
    } finally {setBusy(false);}
  }
  async function cancelOrder(order:Order,kind:"customer"|"supplier") {
    if(!supabase||order.status==="cancelled"||!window.confirm("Cancel "+order.order_number+" and reverse its stock movement?")) return;
    setBusy(true);
    try {
      const {error}=await supabase.rpc("cancel_wholesale_order",{p_order_id:order.id,p_kind:kind==="customer"?"sale":"purchase"});
      if(error) throw new Error(error.message);
      setNotice(order.order_number+" cancelled and stock reversed."); await loadData();
    } catch(e) {setError(e instanceof Error?e.message:"Could not cancel order.");}
    finally {setBusy(false);}
  }
  async function signOut() { await supabase?.auth.signOut(); router.replace("/"); }

  const actionTitle = action === "product" ? "Add a product" : action === "customer" ? "Add a customer" : action === "supplier" ? "Add a supplier" : action === "adjustment" ? "Adjust stock" : action === "sale" ? "Create sales order" : "Create purchase order";

  return <main className="wf-app">
    <header className="wf-top">
      <div className="wf-brand"><span className="wf-mark"><Boxes size={20}/></span><span>WholeSale<span className="brand-accent">Flow</span></span><span className="wf-version">WORKSPACE</span></div>
      <div className="wf-top-actions"><div className="global-search"><Search size={15}/><input aria-label="Search current section" placeholder="Search this section..." value={query} onChange={e=>setQuery(e.target.value)}/><kbd>⌘ K</kbd></div><div className="wf-user-wrap"><button className="wf-user" aria-expanded={profileMenu} onClick={()=>setProfileMenu(v=>!v)}><span className="wf-avatar">{(profile?.full_name || "W").slice(0,1).toUpperCase()}</span><span><b>{profile?.full_name || "Workspace user"}</b><small>{profile?.role === "inventory_staff" ? "Inventory Manager" : (profile?.role || "member").replaceAll("_"," ")}</small></span><ChevronDown size={14}/></button>{profileMenu&&<div className="wf-profile-menu"><b>{profile?.full_name||"Workspace user"}</b><small>{profile?.email||"No email on profile"}</small><button onClick={()=>{setTab("Settings");setProfileMenu(false);}}>Account & settings</button>{role==="administrator"&&<button onClick={()=>{setTab("Users");setProfileMenu(false);}}>Manage users</button>}<button onClick={signOut}>Sign out</button></div>}</div><button className="icon-button logout" onClick={signOut} aria-label="Sign out"><LogOut size={17}/></button></div>
      <button className="icon-button mobile-menu" onClick={()=>setMobileNav(v=>!v)} aria-label="Toggle navigation"><Menu size={19}/></button>
    </header>
    <div className="wf-layout">
      <aside className={mobileNav ? "wf-rail open" : "wf-rail"}>
        <div className="rail-caption">YOUR WORKSPACE</div>
        {visibleNav.map(item => <button key={item.label} className={tab===item.label?"rail-link selected":"rail-link"} onClick={()=>{setTab(item.label);setQuery("");setMobileNav(false);}}><item.icon size={17}/><span>{item.label}</span>{item.label==="Inventory" && lowStock.length>0 && <i>{lowStock.length}</i>}</button>)}
        <div className="rail-spacer"/>
        <div className="rail-status"><span className={isSupabaseConfigured?"pulse-dot":"pulse-dot offline"}/><span><b>{isSupabaseConfigured?"Database connected":"Database offline"}</b><small>{loading?"Syncing workspace":"Live data sync"}</small></span></div>
        <button className="rail-link rail-signout" onClick={signOut}><LogOut size={17}/><span>Sign out</span></button>
      </aside>
      <section className="wf-content">
        <div className="content-heading"><div><div className="breadcrumbs">Workspace <span>/</span> {tab}</div><h1>{tab === "Overview" ? "Good day" + (profile?.full_name ? ", " + profile.full_name.split(" ")[0] : "") + "." : tab}</h1><p>{visibleNav.find(n=>n.label===tab)?.hint}</p></div><div className="heading-actions"><span className="live-pill"><span/> LIVE</span>{role==="administrator"&&<button className="wf-secondary" onClick={()=>setTab("Users")}><Users size={15}/> Users</button>}{tab==="Products" && can("product") && <button className="wf-primary" onClick={()=>openAction("product")}><Plus size={16}/> Add product</button>}{tab==="Customers" && can("customer") && <button className="wf-primary" onClick={()=>openAction("customer")}><Plus size={16}/> Add customer</button>}{tab==="Suppliers" && can("supplier") && <button className="wf-primary" onClick={()=>openAction("supplier")}><Plus size={16}/> Add supplier</button>}{tab==="Inventory" && can("adjustment") && <button className="wf-primary" onClick={()=>openAction("adjustment")}><Plus size={16}/> Adjust stock</button>}{tab==="Sales orders" && can("sale") && <button className="wf-primary" onClick={()=>openAction("sale")}><Plus size={16}/> New order</button>}{tab==="Purchases" && can("purchase") && <button className="wf-primary" onClick={()=>openAction("purchase")}><Plus size={16}/> New purchase</button>}</div></div>
        {notice && <div className="wf-alert success"><Check size={16}/>{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
        {error && <div className="wf-alert danger"><AlertTriangle size={16}/>{error}<button onClick={()=>setError("")}><X size={14}/></button></div>}
        {tab==="Overview" && <div className="view-stack">
          <div className="welcome-banner"><div><span className="banner-kicker">{roleLabel.toUpperCase()} WORKSPACE</span><h2>{role==="customer"?"Your account, at a glance.":role==="inventory_staff"?"Stock under control.":role==="sales_staff"?"Customers and orders.":role==="manager"?"Operations in focus.":"Complete business overview."}<br/><em>{role==="customer"?"Orders and invoices, together.":"The tools and information for your role."}</em></h2><p>{role==="customer"?"Track your orders, invoices and the product catalogue.":"A role-specific view of your wholesale operation."}</p></div><div className="banner-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="banner-cube"><Boxes size={52}/></div><span className="art-chip chip-one">ITEMS <b>{role==="manager"?(managerSummary?.product_count??0):products.length}</b></span><span className="art-chip chip-two">ORDERS <b>{role==="manager"?(managerSummary?.sales_order_count??0)+(managerSummary?.purchase_order_count??0):role==="customer"?customerOrders.length:sales.length+purchases.length}</b></span></div></div>
          {role==="customer" ? <><div className="metric-grid three"><Metric label="Your orders" value={customerOrders.length.toString()} icon={<ShoppingCart/>} note="Orders linked to your account"/><Metric label="Your invoices" value={invoices.length.toString()} icon={<ClipboardList/>} note="Invoices available"/><Metric label="Invoice total" value={money(invoices.reduce((s,i)=>s+Number(i.total||0),0))} icon={<CircleDollarSign/>} note="Your billed amount"/></div><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">ORDER HISTORY</span><h3>Your latest orders</h3></div></div><OrdersTable title="Your orders" subtitle="Only orders linked to your customer account." orders={customerOrders.slice(0,8)} parties={customers} loading={loading} kind="customer" onView={openOrderDetails}/></section></> : role==="inventory_staff" ? <><div className="metric-grid three"><Metric label="Catalogue items" value={products.length.toString()} icon={<Package/>} note="Active product records"/><Metric label="Low stock alerts" value={lowStock.length.toString()} icon={<AlertTriangle/>} note="Need replenishment" warn={lowStock.length>0}/><Metric label="Stock movements" value={movements.length.toString()} icon={<Activity/>} note="Recent movements"/></div><div className="overview-columns"><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">REPLENISHMENT</span><h3>Low-stock watchlist</h3></div><button className="text-action" onClick={()=>setTab("Inventory")}>Inventory <ArrowUpRight size={14}/></button></div><DataTable headers={["Product","SKU","On hand","Reorder at"]} empty="No low-stock products.">{lowStock.map(p=><tr key={p.id}><td><b>{p.name}</b></td><td>{p.sku}</td><td>{p.quantity_on_hand}</td><td>{p.reorder_level}</td></tr>)}</DataTable></section><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">QUICK ACTIONS</span><h3>Inventory desk</h3></div></div><div className="action-list"><QuickAction icon={<Package/>} title="Add product" desc="Expand catalogue" onClick={()=>openAction("product")}/><QuickAction icon={<ArrowDownToLine/>} title="Record purchase" desc="Receive supplier stock" onClick={()=>openAction("purchase")}/><QuickAction icon={<Activity/>} title="Adjust stock" desc="Correct stock balance" onClick={()=>openAction("adjustment")}/></div></section></div><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">STOCK AUDIT</span><h3>Recent stock movements</h3></div></div><MovementTable movements={movements.slice(0,8)} loading={loading}/></section></> : role==="sales_staff" ? <><div className="metric-grid three"><Metric label="Customers" value={activeCustomers.length.toString()} icon={<Users/>} note="Customer directory"/><Metric label="Sales orders" value={sales.length.toString()} icon={<ShoppingCart/>} note="Recorded orders"/><Metric label="Sales value" value={money(revenue)} icon={<CircleDollarSign/>} note="Excluding cancelled orders"/></div><div className="overview-columns"><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">SALES PIPELINE</span><h3>Recent sales orders</h3></div></div><OrdersTable title="Sales orders" subtitle="Customer orders you can manage." orders={sales.slice(0,8)} parties={customers} loading={loading} kind="customer" onView={openOrderDetails}/></section><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">QUICK ACTIONS</span><h3>Sales desk</h3></div></div><div className="action-list"><QuickAction icon={<ShoppingCart/>} title="Create sales order" desc="Record customer order" onClick={()=>openAction("sale")}/><QuickAction icon={<Users/>} title="Add customer" desc="Add a customer account" onClick={()=>openAction("customer")}/></div></section></div></> : role==="manager" ? <><div className="metric-grid"><Metric label="Catalogue items" value={String(managerSummary?.product_count??0)} icon={<Package/>} note="Business-wide count"/><Metric label="Low-stock items" value={String(managerSummary?.low_stock_count??0)} icon={<AlertTriangle/>} note="Replenishment attention" warn={(managerSummary?.low_stock_count??0)>0}/><Metric label="Sales orders" value={String(managerSummary?.sales_order_count??0)} icon={<ShoppingCart/>} note="Business-wide total"/><Metric label="Purchase orders" value={String(managerSummary?.purchase_order_count??0)} icon={<Truck/>} note="Business-wide total"/></div><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">MANAGEMENT OVERVIEW</span><h3>Operational summary</h3><p>Aggregated business indicators only. Department-level records and actions remain restricted to their assigned teams.</p></div></div><div className="metric-grid three"><Metric label="Sales value" value={money(managerSummary?.sales_total??0)} icon={<CircleDollarSign/>} note="Aggregated business total"/><Metric label="Purchase value" value={money(managerSummary?.purchase_total??0)} icon={<Truck/>} note="Aggregated business total"/><Metric label="Stock value" value={money(managerSummary?.stock_value??0)} icon={<Boxes/>} note="Aggregated business total"/></div></section></> : <><div className="metric-grid"><Metric label="Products in catalogue" value={products.length.toString()} icon={<Package/>} note="Active product records"/><Metric label="Low stock alerts" value={lowStock.length.toString()} icon={<AlertTriangle/>} note="Needs replenishment" warn={lowStock.length>0}/><Metric label="Sales orders" value={sales.length.toString()} icon={<ShoppingCart/>} note="Orders recorded"/><Metric label="Sales value" value={money(revenue)} icon={<CircleDollarSign/>} note="Excluding cancelled orders"/></div><div className="overview-columns"><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">INVENTORY SNAPSHOT</span><h3>Stock watchlist</h3></div><button className="text-action" onClick={()=>setTab("Inventory")}>View inventory <ArrowUpRight size={14}/></button></div><DataTable headers={["Product","SKU","On hand","Reorder at","Status"]} empty="No products in catalogue yet.">{lowStock.slice(0,6).map(p=><tr key={p.id}><td><b>{p.name}</b></td><td>{p.sku}</td><td>{p.quantity_on_hand}</td><td>{p.reorder_level}</td><td><span className="wf-tag warning">Low stock</span></td></tr>)}</DataTable></section><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">QUICK ACTIONS</span><h3>{role==="administrator"?"Administrator controls":"Management actions"}</h3></div><Command size={17} className="muted-icon"/></div><div className="action-list">{can("product")&&<QuickAction icon={<Package/>} title="Add a product" desc="Expand catalogue" onClick={()=>openAction("product")}/ >}{can("sale")&&<QuickAction icon={<ShoppingCart/>} title="Create sales order" desc="Record customer order" onClick={()=>openAction("sale")}/ >}{can("purchase")&&<QuickAction icon={<ArrowDownToLine/>} title="Record a purchase" desc="Restock from supplier" onClick={()=>openAction("purchase")}/ >}{can("customer")&&<QuickAction icon={<Users/>} title="Add a customer" desc="Build customer list" onClick={()=>openAction("customer")}/ >}{can("adjustment")&&<QuickAction icon={<Activity/>} title="Adjust stock" desc="Correct inventory" onClick={()=>openAction("adjustment")}/ >}</div></section></div><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">LATEST ACTIVITY</span><h3>Recent stock movements</h3></div></div><MovementTable movements={movements.slice(0,5)} loading={loading}/></section></>}
        </div>}
        {tab==="Products" && role==="customer" && supabase && <CustomerStore products={products} query={query} supabase={supabase} onOrdered={loadData}/>}
        {tab==="Products" && role!=="customer" && (role==="administrator"||role==="inventory_staff"||role==="sales_staff") && <section className="wf-card"><div className="card-heading"><div><span className="eyebrow">PRODUCT CATALOGUE</span><h3>Product catalogue</h3><p>Review product details available to your role.</p></div><span className="count-chip">{filteredProducts.length} items</span></div><DataTable headers={role==="sales_staff"?["Product","SKU","Unit price","Available"]:["Product","SKU","Unit price","Cost price","On hand","Status",...(can("product")?["Actions"]:[])]} empty={loading?"Loading products…":"No products found."}>{filteredProducts.map(p=><tr key={p.id}><td><b>{p.name}</b></td><td className="muted-cell">{p.sku}</td><td>{money(p.unit_price)}</td>{role==="sales_staff"?<td><span className={p.quantity_on_hand>0?"wf-tag good":"wf-tag warning"}>{p.quantity_on_hand>0?"Available":"Out of stock"}</span></td>:<><td>{money(p.cost_price)}</td><td>{p.quantity_on_hand}</td><td><span className={p.quantity_on_hand<=p.reorder_level?"wf-tag warning":"wf-tag good"}>{p.quantity_on_hand<=p.reorder_level?"Low stock":"In stock"}</span></td></>}{can("product")&&<td><button className="text-action" onClick={()=>openEdit("products",p)}>Edit</button><button className="text-action danger-text" onClick={()=>setRemoveTarget({table:"products",id:p.id,label:"Product"})}>Remove</button></td>}</tr>)}</DataTable></section>}
        {tab==="Inventory" && (role==="administrator"||role==="inventory_staff") && <div className="view-stack"><div className="metric-grid three"><Metric label="Units on hand" value={products.reduce((s,p)=>s+p.quantity_on_hand,0).toLocaleString("en-IN")} icon={<Warehouse/>} note="Across all products"/><Metric label="Stock at risk" value={lowStock.length.toString()} icon={<AlertTriangle/>} note="At or below reorder point" warn={lowStock.length>0}/><Metric label="Movements logged" value={movements.length.toString()} icon={<Activity/>} note="Latest 100 records"/></div><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">INVENTORY CONTROL</span><h3>Current stock levels</h3></div><button className="wf-primary" onClick={()=>openAction("adjustment")}><Plus size={15}/> Adjust stock</button></div><DataTable headers={["Product","SKU","Available","Reorder level","Stock value","Status"]} empty={loading?"Loading inventory…":"No inventory records."}>{filteredProducts.map(p=><tr key={p.id}><td><b>{p.name}</b></td><td className="muted-cell">{p.sku}</td><td>{p.quantity_on_hand}</td><td>{p.reorder_level}</td> <td><span className={p.quantity_on_hand<=p.reorder_level?"wf-tag warning":"wf-tag good"}>{p.quantity_on_hand<=p.reorder_level?"Reorder":"Healthy"}</span></td></tr>)}</DataTable></section><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">AUDIT TRAIL</span><h3>Stock movement history</h3></div></div><MovementTable movements={movements} loading={loading}/></section></div>}
        {tab==="Sales orders" && (role==="administrator"||role==="sales_staff"||role==="customer") && <OrdersTable title="Sales orders" subtitle="Orders placed by your customers." orders={customerOrders} parties={customers} loading={loading} kind="customer" onCancel={role==="customer"?undefined:cancelOrder}/>}
        {tab==="Purchases" && (role==="administrator"||role==="inventory_staff") && <OrdersTable title="Purchase orders" subtitle="Orders placed with your suppliers." orders={purchases} parties={suppliers} loading={loading} kind="supplier" onCancel={cancelOrder}/>}
        {tab==="Customers" && (role==="administrator"||role==="sales_staff") && <section className="wf-card"><div className="card-heading"><div><span className="eyebrow">RELATIONSHIPS</span><h3>Customers</h3><p>Manage the people and businesses you sell to.</p></div><span className="count-chip">{filteredCustomers.length} contacts</span></div><DataTable headers={["Customer","Email","Phone","Actions"]} empty={loading?"Loading customers…":"No customers yet. Add your first customer."}>{filteredCustomers.map(p=><tr key={p.id}><td><b>{p.name}</b></td><td>{p.email||"—"}</td><td>{p.phone||"—"}</td><td><button className="text-action" onClick={()=>openEdit("customers",p as unknown as Record<string,any>)}>Edit</button><button className="text-action danger-text" onClick={()=>setRemoveTarget({table:"customers",id:p.id,label:"Customer"})}>Remove</button></td></tr>)}</DataTable></section>}
        {tab==="Suppliers" && (role==="administrator"||role==="inventory_staff") && <section className="wf-card"><div className="card-heading"><div><span className="eyebrow">SUPPLY NETWORK</span><h3>Suppliers</h3><p>Manage the businesses that supply your inventory.</p></div><span className="count-chip">{filteredSuppliers.length} contacts</span></div><DataTable headers={["Supplier","Email","Phone","Actions"]} empty={loading?"Loading suppliers…":"No suppliers yet. Add your first supplier."}>{filteredSuppliers.map(p=><tr key={p.id}><td><b>{p.name}</b></td><td>{p.email||"—"}</td><td>{p.phone||"—"}</td><td><button className="text-action" onClick={()=>openEdit("suppliers",p as unknown as Record<string,any>)}>Edit</button><button className="text-action danger-text" onClick={()=>setRemoveTarget({table:"suppliers",id:p.id,label:"Supplier"})}>Remove</button></td></tr>)}</DataTable></section>}
        {tab==="Reports" && (role==="administrator"||role==="manager"||role==="sales_staff") && <div className="view-stack">{role==="manager"?<div className="metric-grid three"><Metric label="Sales value" value={money(managerSummary?.sales_total??0)} icon={<CircleDollarSign/>} note="Aggregated business total"/><Metric label="Purchase value" value={money(managerSummary?.purchase_total??0)} icon={<Truck/>} note="Aggregated business total"/><Metric label="Inventory value" value={money(managerSummary?.stock_value??0)} icon={<Boxes/>} note="Aggregated business total"/></div>:role==="sales_staff"?<div className="metric-grid three"><Metric label="Sales value" value={money(revenue)} icon={<CircleDollarSign/>} note="Recorded order value"/><Metric label="Sales orders" value={sales.length.toString()} icon={<ShoppingCart/>} note="Recorded orders"/><Metric label="Customers" value={customers.length.toString()} icon={<Users/>} note="Customer accounts"/></div>:<div className="metric-grid three"><Metric label="Sales value" value={money(revenue)} icon={<CircleDollarSign/>} note="Recorded order value"/><Metric label="Purchase value" value={money(purchases.reduce((s,o)=>s+Number(o.total||0),0))} icon={<Truck/>} note="Recorded purchase value"/><Metric label="Inventory cost" value={money(products.reduce((s,p)=>s+p.quantity_on_hand*Number(p.cost_price||0),0))} icon={<Boxes/>} note="Estimated cost of stock"/></div>}{role!=="manager" && <div className="overview-columns"><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">SALES</span><h3>Recent sales orders</h3></div></div><DataTable headers={["Order","Date","Status","Total"]} empty="No sales orders yet.">{sales.slice(0,8).map(o=><tr key={o.id}><td><b>{o.order_number}</b></td><td>{dateLabel(o.order_date)}</td><td><span className="wf-tag good">{o.status}</span></td><td>{money(o.total)}</td></tr>)}</DataTable></section>{role!=="sales_staff" && <section className="wf-card"><div className="card-heading"><div><span className="eyebrow">PURCHASING</span><h3>Recent purchases</h3></div></div><DataTable headers={["Order","Date","Status","Total"]} empty="No purchase orders yet.">{purchases.slice(0,8).map(o=><tr key={o.id}><td><b>{o.order_number}</b></td><td>{dateLabel(o.order_date)}</td><td><span className="wf-tag good">{o.status}</span></td><td>{money(o.total)}</td></tr>)}</DataTable></section>}</div>}</div>}
        {tab==="Users" && role==="administrator" && <div className="view-stack"><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">ACCESS CONTROL</span><h3>Team accounts and roles</h3><p>Manage staff and customer logins here. Demo customer accounts can be created or synchronized in Supabase with one click.</p></div><div className="card-actions"><span className="count-chip">{teamProfiles.length} accounts</span><button className="wf-secondary" onClick={syncDemoCustomerLogins} disabled={busy}>Sync demo customer logins</button></div></div><DataTable headers={["Account","Role","Customer account","Status"]} empty="No team accounts found.">{teamProfiles.map(member=><tr key={member.id}><td><b>{member.full_name||"Unnamed user"}</b><small className="sub-cell">{member.email||member.id}</small></td><td><select aria-label={"Role for "+member.full_name} value={member.role} onChange={async e=>{const newRole=e.target.value;const {error}=await supabase!.from("profiles").update({role:newRole,customer_id:newRole==="customer"?member.customer_id:null}).eq("id",member.id);if(error)setError(error.message);else{setNotice("Role updated.");await loadData();}}}><option value="administrator">Administrator</option><option value="manager">Manager</option><option value="inventory_staff">Inventory Manager</option><option value="sales_staff">Sales staff</option><option value="customer">Customer</option></select></td><td>{member.role==="customer"?<select aria-label={"Customer link for "+member.full_name} value={member.customer_id||""} onChange={async e=>{const {error}=await supabase!.from("profiles").update({customer_id:e.target.value||null}).eq("id",member.id);if(error)setError(error.message);else{setNotice("Customer account linked.");await loadData();}}}><option value="">Select customer</option>{activeCustomers.map(customer=><option key={customer.id} value={customer.id}>{customer.name}</option>)}</select>:"—"}</td><td><span className={member.is_active?"wf-tag good":"wf-tag warning"}>{member.is_active?"Active":"Inactive"}</span></td></tr>)}</DataTable><p className="form-hint">Customer logins are linked to customer records; role changes and customer links are restricted to administrators.</p></section><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">CUSTOMER DIRECTORY</span><h3>Customer records</h3><p>Add a customer or business directly to the connected Supabase database. New records are saved to Supabase immediately. Demo email addresses ending in @example.demo also trigger automatic login provisioning.</p></div><button className="wf-primary" onClick={()=>openAction("customer")}><Plus size={15}/> Add customer</button></div><DataTable headers={["Customer / business","Email","Phone","Billing address","Actions"]} empty="No customer records yet.">{activeCustomers.map(customer=><tr key={customer.id}><td><b>{customer.name}</b></td><td>{customer.email||"—"}</td><td>{customer.phone||"—"}</td><td>{customer.billing_address||"—"}</td><td><button className="text-action" onClick={()=>openEdit("customers",customer as unknown as Record<string,any>)}>Edit</button><button className="text-action danger-text" onClick={()=>setRemoveTarget({table:"customers",id:customer.id,label:"Customer"})}>Remove</button></td></tr>)}</DataTable><p className="form-hint">Saving a customer writes to Supabase immediately; no separate export or manual database update is needed.</p></section></div>}
{tab==="Account" && role==="customer" && <div className="view-stack"><section className="wf-card settings-card"><span className="eyebrow">CUSTOMER PORTAL</span><h3>Your account</h3><p>This portal shows only the customer record linked to your login.</p><div className="settings-row"><span><b>Customer</b><small>{customers[0]?.name||"No customer record linked"}</small></span><span className="settings-value">{customers[0]?.email||"—"}</span></div><div className="settings-row"><span><b>Contact number</b><small>{customers[0]?.phone||"—"}</small></span><span className="wf-tag good">Customer access</span></div></section><section className="wf-card"><div className="card-heading"><div><span className="eyebrow">BILLING</span><h3>Your invoices</h3></div><span className="count-chip">{invoices.length} invoices</span></div><DataTable headers={["Invoice","Issued","Status","Total"]} empty="No invoices are available for this account.">{invoices.map(invoice=><tr key={invoice.id}><td><b>{invoice.invoice_number}</b></td><td>{dateLabel(invoice.issued_at)}</td><td><span className="wf-tag neutral">{invoice.status}</span></td><td>{money(invoice.total)}</td></tr>)}</DataTable></section></div>}
{tab==="Settings" && <section className="wf-card settings-card"><span className="eyebrow">WORKSPACE PREFERENCES</span><h3>Workspace settings</h3><p>Basic workspace and connection information.</p><div className="settings-row"><span><b>Workspace</b><small>WholeSaleFlow wholesale operations</small></span><span className="wf-tag good">Active</span></div><div className="settings-row"><span><b>Signed-in user</b><small>{profile?.full_name || "Workspace user"}</small></span><span className="settings-value">{profile?.role === "inventory_staff" ? "Inventory Manager" : profile?.role?.replaceAll("_"," ") || "Member"}</span></div><div className="settings-row"><span><b>Database connection</b><small>Supabase project connection</small></span><span className={isSupabaseConfigured?"wf-tag good":"wf-tag warning"}>{isSupabaseConfigured?"Configured":"Not configured"}</span></div><div className="settings-row"><span><b>Session</b><small>End your current workspace session</small></span><button className="wf-secondary danger-text" onClick={signOut}><LogOut size={14}/> Sign out</button></div></section>}
        <footer className="wf-footer"><span>WHOLESALEFLOW <b>·</b> OPERATIONS PLATFORM</span><span>Connected workspace <i/></span></footer>
      </section>
      <aside className="wf-context"><div className="context-head"><span className="eyebrow">{role==="customer"?"MY ACCOUNT":"AT A GLANCE"}</span><Activity size={17}/></div><div className="context-date">{new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long"})}</div><div className="context-block"><span>WORKSPACE ROLE</span><b>{roleLabel}</b></div>{role==="customer"?<><div className="context-block"><span>MY ORDERS</span><b>{customerOrders.length} <small>orders</small></b></div><div className="context-block"><span>MY INVOICES</span><b>{invoices.length} <small>invoices</small></b></div><div className="context-note"><ClipboardList size={19}/><b>Customer portal</b><p>Your account is limited to your own customer record, orders and invoices.</p></div></>:role==="sales_staff"?<><div className="context-block"><span>CUSTOMERS</span><b>{activeCustomers.length} <small>accounts</small></b></div><div className="context-block"><span>SALES ORDERS</span><b>{sales.length} <small>orders</small></b></div><div className="context-quick"><span className="eyebrow">SALES SHORTCUTS</span><button onClick={()=>openAction("sale")}><Plus size={14}/> Sales order</button><button onClick={()=>openAction("customer")}><Plus size={14}/> Customer</button></div></>:<><div className="context-block"><span>CATALOGUE SIZE</span><b>{products.length} <small>products</small></b></div><div className="context-block"><span>LOW STOCK</span><b className={lowStock.length?"warning-text":""}>{lowStock.length} <small>items</small></b></div>{(can("product")||can("purchase")||can("adjustment")||can("sale"))&&<div className="context-quick"><span className="eyebrow">CREATE NEW</span>{can("product")&&<button onClick={()=>openAction("product")}><Plus size={14}/> Product</button>}{can("sale")&&<button onClick={()=>openAction("sale")}><Plus size={14}/> Sales order</button>}{can("purchase")&&<button onClick={()=>openAction("purchase")}><Plus size={14}/> Purchase order</button>}{can("adjustment")&&<button onClick={()=>openAction("adjustment")}><Plus size={14}/> Stock adjustment</button>}</div>}<div className="context-note"><Boxes size={19}/><b>Built for better flow.</b><p>Keep every part of your wholesale operation moving together.</p></div></>}</aside>
    </div>
    {orderDetail && <div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setOrderDetail(null);}}><section className="wf-modal" role="dialog" aria-modal="true" aria-labelledby="order-detail-title"><div className="modal-head"><div><span className="eyebrow">SALES ORDER DETAILS</span><h2 id="order-detail-title">{orderDetail.order.order_number}</h2><p>{dateLabel(orderDetail.order.order_date)} · {orderDetail.order.status.replaceAll("_"," ")}</p></div><button className="icon-button" onClick={()=>setOrderDetail(null)} aria-label="Close order details"><X size={18}/></button></div>
      {orderDetail.loading?<div className="empty-state">Loading order details…</div>:orderDetail.error?<div className="wf-alert danger"><AlertTriangle size={16}/>{orderDetail.error}</div>:<div className="modal-form">
        <div className="metric-grid three"><Metric label="Order total" value={money(orderDetail.order.total)} icon={<CircleDollarSign/>} note="Recorded order value"/><Metric label="Payment status" value={(orderDetail.order.payment_status||"Not recorded").replaceAll("_"," ")} icon={<CreditCard/>} note="Order payment state"/><Metric label="Line items" value={String(orderDetail.items.length)} icon={<Package/>} note="Products in this order"/></div>
        <section className="wf-card"><div className="card-heading"><div><span className="eyebrow">ORDER CONTENTS</span><h3>Products and quantities</h3></div></div><DataTable headers={["Product","Quantity","Unit price","Line total"]} empty="No line items are linked to this order.">{orderDetail.items.map((item:any)=><tr key={item.id}><td><b>{item.product?.name||"Product record unavailable"}</b><small className="sub-cell">{item.product?.sku||item.product_id}</small></td><td>{item.quantity}</td><td>{money(item.unit_price)}</td><td>{money(item.line_total)}</td></tr>)}</DataTable></section>
        <section className="wf-card"><div className="card-heading"><div><span className="eyebrow">BILLING</span><h3>Invoices and payments</h3></div></div><DataTable headers={["Invoice","Issued","Due","Status","Amount"]} empty="No invoices have been issued for this order.">{orderDetail.invoices.map((invoice:any)=><tr key={invoice.id}><td><b>{invoice.invoice_number}</b></td><td>{dateLabel(invoice.issued_at)}</td><td>{dateLabel(invoice.due_at)}</td><td><span className="wf-tag neutral">{String(invoice.status).replaceAll("_"," ")}</span></td><td>{money(invoice.total)}</td></tr>)}</DataTable><div className="divider-line"/><DataTable headers={["Payment date","Method","Reference","Amount"]} empty="No payments recorded yet.">{orderDetail.payments.map((payment:any)=><tr key={payment.id}><td>{dateLabel(payment.paid_at)}</td><td>{payment.payment_method||"—"}</td><td>{payment.reference||"—"}</td><td>{money(payment.amount)}</td></tr>)}</DataTable></section>
        <section className="wf-card"><div className="card-heading"><div><span className="eyebrow">FULFILMENT</span><h3>Order progress</h3><p>Current recorded order status. Detailed shipment events are shown only when they exist in the database.</p></div></div><div className="settings-row"><span><b>Order placed</b><small>{dateLabel(orderDetail.order.order_date)}</small></span><span className="wf-tag good">Recorded</span></div><div className="settings-row"><span><b>Current fulfilment status</b><small>{orderDetail.order.status.replaceAll("_"," ")}</small></span><span className="wf-tag neutral">{orderDetail.order.status==="fulfilled"?"Complete":orderDetail.order.status==="cancelled"?"Cancelled":"In progress"}</span></div>{orderDetail.order.notes&&<p>{orderDetail.order.notes}</p>}</section>
      </div>}
      <div className="modal-actions"><button className="wf-secondary" onClick={()=>setOrderDetail(null)}>Close</button></div></section></div>}
    {action && can(action) && <div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setAction(null);}}><section className="wf-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-head"><div><span className="eyebrow">WORKSPACE ACTION</span><h2 id="modal-title">{actionTitle}</h2></div><button className="icon-button" onClick={()=>setAction(null)} aria-label="Close dialog"><X size={18}/></button></div><form onSubmit={submitAction} className="modal-form">
      {action==="product" && <><Field label="Product name" name="name" placeholder="e.g. Corrugated cartons" required/><Field label="SKU (optional)" name="sku" placeholder="Auto-generated if blank"/><div className="form-pair"><Field label="Selling price (₹)" name="unit_price" type="number" min="0" step="0.01" defaultValue="0"/><Field label="Cost price (₹)" name="cost_price" type="number" min="0" step="0.01" defaultValue="0"/></div><div className="form-pair"><Field label="Opening quantity" name="quantity" type="number" min="0" step="1" defaultValue="0"/><Field label="Reorder level" name="reorder_level" type="number" min="0" step="1" defaultValue="5"/></div></>}
      {action==="customer" && <><Field label="Customer / business name" name="name" placeholder="Business name" required/><Field label="Email address" name="email" type="email" placeholder="accounts@example.com"/><Field label="Phone number" name="phone" placeholder="+91 …"/><Field label="Billing address" name="address" placeholder="Street, city, PIN"/></>}
      {action==="supplier" && <><Field label="Supplier / business name" name="name" placeholder="Supplier name" required/><Field label="Email address" name="email" type="email" placeholder="sales@example.com"/><Field label="Phone number" name="phone" placeholder="+91 …"/><Field label="Address" name="address" placeholder="Street, city, PIN"/></>}
      {action==="adjustment" && <><SelectField label="Product" name="product_id" options={products.map(p=>({value:p.id,label:p.name+" · "+p.sku+" (on hand: "+p.quantity_on_hand+")"}))}/><Field label="Quantity change (+ to add, − to remove)" name="quantity_delta" type="number" step="1" required/><Field label="Reason / notes" name="notes" placeholder="Stock count correction" /></>}
      {(action==="sale"||action==="purchase") && <><SelectField label={action==="sale"?"Customer":"Supplier"} name="party_id" options={(action==="sale"?customers:suppliers).map(p=>({value:p.id,label:p.name}))}/><SelectField label="Product" name="product_id" options={products.map(p=>({value:p.id,label:p.name+" · "+p.sku+" (available: "+p.quantity_on_hand+")"}))}/><div className="form-pair"><Field label="Quantity" name="quantity" type="number" min="1" step="1" required/><Field label={action==="sale"?"Unit selling price (₹)":"Unit cost (₹)"} name="unit_price" type="number" min="0" step="0.01" required defaultValue={action==="sale"?"0":"0"}/></div><p className="form-hint">{action==="sale"?"Stock is deducted when the order is recorded.":"Stock is added when the purchase is recorded."}</p></>}
      <div className="modal-actions"><button type="button" className="wf-secondary" onClick={()=>setAction(null)}>Cancel</button><button className="wf-primary" disabled={busy}>{busy?"Saving…":"Save record"} <ArrowUpRight size={15}/></button></div>
    </form></section></div>}
    {editTarget&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setEditTarget(null);}}><section className="wf-modal wf-edit-modal" role="dialog" aria-modal="true" aria-labelledby="edit-modal-title"><div className="modal-head"><div><span className="eyebrow">EDIT RECORD</span><h2 id="edit-modal-title">Edit {editTarget.table==="products"?"product":editTarget.table==="customers"?"customer":"supplier"}</h2><p>Update any field below. Changes are saved directly to Supabase.</p></div><button className="icon-button" type="button" onClick={()=>setEditTarget(null)} aria-label="Close dialog"><X size={18}/></button></div><form className="modal-form" onSubmit={saveEdit}>
      {editTarget.table==="products"&&<><Field label="Product name" name="name" required defaultValue={editTarget.record.name}/><div className="form-pair"><Field label="SKU" name="sku" required defaultValue={editTarget.record.sku}/><Field label="Unit" name="unit" defaultValue={editTarget.record.unit||"unit"}/></div><Field label="Description" name="description" defaultValue={editTarget.record.description||""}/><div className="form-pair"><Field label="Selling price (₹)" name="unit_price" type="number" min="0" step="0.01" defaultValue={String(editTarget.record.unit_price??0)}/><Field label="Cost price (₹)" name="cost_price" type="number" min="0" step="0.01" defaultValue={String(editTarget.record.cost_price??0)}/></div><Field label="Reorder level" name="reorder_level" type="number" min="0" step="1" defaultValue={String(editTarget.record.reorder_level??0)}/><SelectField label="Catalogue status" name="is_active" defaultValue={String(editTarget.record.is_active!==false)} options={[{value:"true",label:"Active"},{value:"false",label:"Archived"}]}/><p className="form-hint">Current stock is changed through Inventory → Adjust stock so the movement history stays accurate.</p></>}
      {editTarget.table==="customers"&&<><Field label="Customer / business name" name="name" required defaultValue={editTarget.record.name}/><div className="form-pair"><Field label="Email" name="email" type="email" defaultValue={editTarget.record.email||""}/><Field label="Phone" name="phone" defaultValue={editTarget.record.phone||""}/></div><Field label="Billing address" name="billing_address" defaultValue={editTarget.record.billing_address||""}/><Field label="Shipping address" name="shipping_address" defaultValue={editTarget.record.shipping_address||""}/><div className="form-pair"><Field label="Tax / GST number" name="tax_number" defaultValue={editTarget.record.tax_number||""}/><Field label="Credit limit (₹)" name="credit_limit" type="number" min="0" step="0.01" defaultValue={String(editTarget.record.credit_limit??0)}/></div></>}
      {editTarget.table==="suppliers"&&<><Field label="Supplier / business name" name="name" required defaultValue={editTarget.record.name}/><div className="form-pair"><Field label="Email" name="email" type="email" defaultValue={editTarget.record.email||""}/><Field label="Phone" name="phone" defaultValue={editTarget.record.phone||""}/></div><Field label="Address" name="address" defaultValue={editTarget.record.address||""}/><Field label="Tax / GST number" name="tax_number" defaultValue={editTarget.record.tax_number||""}/><Field label="Notes" name="notes" defaultValue={editTarget.record.notes||""}/></>}
      <div className="modal-actions"><button type="button" className="wf-secondary" onClick={()=>setEditTarget(null)}>Cancel</button><button className="wf-primary" disabled={busy}>{busy?"Saving…":"Save changes"}</button></div>
    </form></section></div>}
    {removeTarget&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setRemoveTarget(null);}}><section className="wf-modal wf-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="remove-modal-title"><div className="modal-head"><div><span className="eyebrow">CONFIRM REMOVAL</span><h2 id="remove-modal-title">Remove {removeTarget.label.toLowerCase()}?</h2><p>This removes the record from active lists. Related orders, invoices and stock history are preserved.</p></div><button className="icon-button" type="button" onClick={()=>setRemoveTarget(null)} aria-label="Close dialog"><X size={18}/></button></div><div className="modal-actions"><button className="wf-secondary" onClick={()=>setRemoveTarget(null)}>Keep record</button><button className="wf-primary danger-button" disabled={busy} onClick={()=>void removeRecord()}>{busy?"Removing…":"Remove record"}</button></div></section></div>}
  </main>;
}

function Metric({label,value,icon,note,warn=false}:{label:string;value:string;icon:React.ReactNode;note:string;warn?:boolean}) { return <article className="metric-card"><div className="metric-icon">{icon}</div><span>{label}</span><strong className={warn?"warning-text":""}>{value}</strong><small>{note}</small></article>; }
function QuickAction({icon,title,desc,onClick}:{icon:React.ReactNode;title:string;desc:string;onClick:()=>void}) { return <button className="quick-row" onClick={onClick}><span className="quick-icon">{icon}</span><span><b>{title}</b><small>{desc}</small></span><ArrowUpRight size={15}/></button>; }
function DataTable({headers,children,empty}:{headers:string[];children:React.ReactNode;empty:string}) { const hasRows = Array.isArray(children) ? children.length>0 : Boolean(children); return <div className="wf-table-wrap"><table className="wf-table"><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{hasRows?children:<tr><td colSpan={headers.length} className="table-empty">{empty}</td></tr>}</tbody></table></div>; }
function MovementTable({movements,loading}:{movements:Movement[];loading:boolean}) { return <DataTable headers={["Product","Movement","Quantity change","Date","Notes"]} empty={loading?"Loading movements…":"No stock movements recorded yet."}>{movements.map(m=><tr key={m.id}><td><b>{m.products?.name||"Product"}</b><small className="sub-cell">{m.products?.sku||""}</small></td><td><span className="wf-tag neutral">{m.movement_type}</span></td><td className={m.quantity_delta<0?"negative-value":"positive-value"}>{m.quantity_delta>0?"+":""}{m.quantity_delta}</td><td>{dateLabel(m.created_at)}</td><td>{m.notes||"—"}</td></tr>)}</DataTable>; }
function OrdersTable({title,subtitle,orders,parties,loading,kind,onCancel,onView}:{title:string;subtitle:string;orders:Order[];parties:Party[];loading:boolean;kind:"customer"|"supplier";onCancel?:(order:Order,kind:"customer"|"supplier")=>void;onView?:(order:Order)=>void}) { return <section className="wf-card"><div className="card-heading"><div><span className="eyebrow">ORDER MANAGEMENT</span><h3>{title}</h3><p>{subtitle}</p></div><span className="count-chip">{orders.length} orders</span></div><DataTable headers={["Order number",kind==="customer"?"Customer":"Supplier","Date","Status","Total","Details",...(onCancel?["Actions"]:[])]} empty={loading?"Loading orders…":"No orders recorded yet."}>{orders.map(o=><tr key={o.id}><td><b>{o.order_number}</b></td><td>{(()=>{const party=parties.find(p=>p.id===(kind==="customer"?o.customer_id:o.supplier_id));return party?(party.name+(party.is_active===false?" (archived)":"")):"Customer record unavailable";})()}</td><td>{dateLabel(o.order_date)}</td><td><span className="wf-tag good">{o.status.replaceAll("_"," ")}</span></td><td>{money(o.total)}</td><td>{onView&&<button className="text-action" onClick={()=>onView(o)}>View details <ArrowUpRight size={14}/></button>}</td>{onCancel&&<td>{o.status!=="cancelled"&&<button className="text-action danger-text" disabled={loading} onClick={()=>onCancel(o,kind)}>Cancel order</button>}</td>}</tr>)}</DataTable></section>; }
function Field({label,name,placeholder,type="text",required=false,min,step,defaultValue}:{label:string;name:string;placeholder?:string;type?:string;required?:boolean;min?:string;step?:string;defaultValue?:string}) { return <label className="wf-field"><span>{label}</span><input name={name} type={type} placeholder={placeholder} required={required} min={min} step={step} defaultValue={defaultValue}/></label>; }
function SelectField({label,name,options,defaultValue=""}:{label:string;name:string;options:{value:string;label:string}[];defaultValue?:string}) { return <label className="wf-field"><span>{label}</span><select name={name} required defaultValue={defaultValue}><option value="" disabled>Select {label.toLowerCase()}</option>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>{options.length===0&&<small className="field-warning">Add the required records before creating this transaction.</small>}</label>; }
