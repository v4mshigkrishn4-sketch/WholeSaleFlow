"use client";

import { useMemo, useState } from "react";
import { Check, Minus, Plus, ShoppingBag, ShoppingCart, Trash2, Package } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";

type StoreProduct = { id:string; name:string; sku:string; unit?:string; description?:string|null; unit_price:number };
type CartLine = { product:StoreProduct; quantity:number };

const money=(value:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(value);

export default function CustomerStore({products,query,supabase,onOrdered}:{products:StoreProduct[];query:string;supabase:SupabaseClient;onOrdered:()=>Promise<void>}) {
  const [cart,setCart]=useState<Record<string,CartLine>>({});
  const [placing,setPlacing]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [showCart,setShowCart]=useState(false);
  const items=useMemo(()=>Object.values(cart),[cart]);
  const total=items.reduce((sum,line)=>sum+line.product.unit_price*line.quantity,0);
  const filtered=products.filter(p=>(p.name+" "+p.sku+" "+(p.description||"")).toLowerCase().includes(query.toLowerCase()));
  function add(product:StoreProduct){setCart(current=>({...current,[product.id]:{product,quantity:(current[product.id]?.quantity||0)+1}}));setMessage("");setError("");}
  function change(id:string,quantity:number){setCart(current=>{const next={...current};if(quantity<=0)delete next[id];else next[id]={...next[id],quantity};return next;});}
  async function placeOrder(){
    if(!items.length||placing)return;
    setPlacing(true);setError("");setMessage("");
    try{
      const {data,error}=await supabase.rpc("place_customer_order",{p_items:items.map(line=>({product_id:line.product.id,quantity:line.quantity}))});
      if(error)throw new Error(error.message);
      if(!data?.success)throw new Error(data?.message||"Your order could not be placed.");
      setCart({});setShowCart(false);
      setMessage("Order "+data.order_number+" placed successfully. You can track it in My Orders.");
      await onOrdered();
    }catch(e){setError(e instanceof Error?e.message:"Unable to place your order. Please try again.");}
    finally{setPlacing(false);}
  }
  return <div className="customer-store">
    <div className="store-welcome"><div><span className="eyebrow">WHOLESALE CATALOGUE</span><h2>Shop products</h2><p>Browse the available catalogue, add quantities to your cart and submit an order.</p></div><button className="store-cart-button" onClick={()=>setShowCart(v=>!v)}><ShoppingCart size={17}/> Cart <span>{items.reduce((n,line)=>n+line.quantity,0)}</span></button></div>
    {message&&<div className="store-feedback success"><Check size={16}/>{message}</div>}
    {error&&<div className="store-feedback error">{error}</div>}
    <div className="store-layout">
      <div className="store-products">
        <div className="store-results"><b>{filtered.length} products</b><span>Prices shown in INR</span></div>
        {filtered.length===0?<div className="store-empty"><Package size={28}/><b>No products found</b><span>Try another search term.</span></div>:<div className="store-grid">{filtered.map(product=>{
          const quantity=cart[product.id]?.quantity||0;
          return <article className="store-product" key={product.id}>
            <div className="store-product-art"><Package size={34}/></div>
            <div className="store-product-info"><span className="store-sku">{product.sku}</span><h3>{product.name}</h3><p>{product.description||"Available for wholesale ordering."}</p><div className="store-product-bottom"><div><strong>{money(Number(product.unit_price))}</strong><small>per {product.unit||"unit"}</small></div>{quantity? <div className="store-quantity"><button aria-label="Decrease quantity" onClick={()=>change(product.id,quantity-1)}><Minus size={14}/></button><b>{quantity}</b><button aria-label="Increase quantity" onClick={()=>change(product.id,quantity+1)}><Plus size={14}/></button></div>:<button className="store-add" onClick={()=>add(product)}><Plus size={15}/> Add</button>}</div></div>
          </article>;
        })}</div>}
      </div>
      <aside className={"store-cart "+(showCart?"mobile-open":"")}><div className="store-cart-head"><div><span className="eyebrow">YOUR SELECTION</span><h3>Order summary</h3></div><button className="store-cart-close" onClick={()=>setShowCart(false)}>Close</button></div>
        {!items.length?<div className="store-cart-empty"><ShoppingBag size={27}/><b>Your cart is empty</b><span>Add products to start an order.</span></div>:<><div className="store-cart-lines">{items.map(line=><div className="store-cart-line" key={line.product.id}><div><b>{line.product.name}</b><small>{money(line.product.unit_price)} × {line.quantity}</small></div><div className="store-line-actions"><strong>{money(line.product.unit_price*line.quantity)}</strong><button aria-label={"Remove "+line.product.name} onClick={()=>change(line.product.id,0)}><Trash2 size={14}/></button></div></div>)}</div><div className="store-cart-total"><span>Order total</span><strong>{money(total)}</strong></div><p className="store-cart-note">This submits an order request. Payment and fulfilment are handled by the WholeSaleFlow team.</p><button className="store-checkout" disabled={placing} onClick={placeOrder}>{placing?"Placing order…":"Place order"} <ShoppingCart size={16}/></button></>}
      </aside>
    </div>
  </div>;
}
