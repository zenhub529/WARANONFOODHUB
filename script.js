(() => {
"use strict";
const $ = (id) => document.getElementById(id);
const peso = (n) => "₱" + Number(n || 0).toLocaleString("en-PH",{minimumFractionDigits:2,maximumFractionDigits:2});
const esc = (s) => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const defaultProducts = [
 {id:"binagol",name:"Special Binagol",category:"Sweet",price:100,unit:"piece",image:"assets/binagol.jpg",tag:"Leyte favorite",description:"A rich taro-based delicacy traditionally steamed in a coconut shell.",seller_name:"Waray FoodHub Demo"},
 {id:"moron",name:"Chocolate Moron",category:"Rice cakes",price:35,unit:"piece",image:"assets/muron.jpg",tag:"Crowd favorite",description:"Chewy glutinous rice and chocolate rolled in fragrant banana leaves.",seller_name:"Waray FoodHub Demo"},
 {id:"tamalos",name:"Catbalogan Tamalos",category:"Savory",price:35,unit:"piece",image:"assets/tamalos.jpg",tag:"Samar specialty",description:"A savory banana-leaf parcel with a peanut-rich sauce and rice base.",seller_name:"Waray FoodHub Demo"},
 {id:"suman",name:"Suman Latik",category:"Rice cakes",price:30,unit:"piece",image:"assets/suman-latik.jpg",tag:"Merienda pick",description:"A comforting banana-leaf-wrapped rice treat; toppings vary by maker.",seller_name:"Waray FoodHub Demo"},
 {id:"sagmani",name:"Sagmani",category:"Sweet",price:120,unit:"pack",image:"assets/binagol.jpg",tag:"Root-crop treat",description:"A traditional Leyte delicacy made with gabi and coconut milk.",seller_name:"Waray FoodHub Demo"}
];
const cfg = window.FOODHUB_CONFIG || {};
const cloudConfigured = !!(window.supabase && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
 !cfg.SUPABASE_URL.includes("PASTE_") && !cfg.SUPABASE_ANON_KEY.includes("PASTE_"));
const db = cloudConfigured ? window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY) : null;
let products = [...defaultProducts], cart = readLocal("wfh_cart",{}), activeFilter="All";
let adminUser=null, adminOrders=[], adminProducts=[], realtimeChannel=null, toastTimer;
const productGrid=$("productGrid"), cartDrawer=$("cartDrawer"), overlay=$("overlay"), checkoutModal=$("checkoutModal");
function readLocal(k,f){try{return JSON.parse(localStorage.getItem(k)||JSON.stringify(f))}catch{return f}}
function writeLocal(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
function toast(msg){$("toast").textContent=msg;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2800)}
function setConnection(online,msg){$("connectionBar").classList.toggle("offline",!online);$("connectionText").textContent=msg}
function cartTotal(){return Object.entries(cart).reduce((sum,[id,q])=>{const p=products.find(x=>x.id===id);return sum+(p?p.price*q:0)},0)}
function renderProducts(){
 const q=$("searchInput").value.trim().toLowerCase(), sort=$("sortSelect").value;
 let list=products.filter(p=>(activeFilter==="All"||p.category===activeFilter)&&(`${p.name} ${p.description||""} ${p.category} ${p.seller_name||""}`).toLowerCase().includes(q));
 if(sort==="low")list.sort((a,b)=>a.price-b.price);if(sort==="high")list.sort((a,b)=>b.price-a.price);
 productGrid.innerHTML=list.length?list.map(p=>`<article class="product-card"><div class="product-image"><img src="${esc(p.image||"assets/tamalos-feature.jpg")}" alt="${esc(p.name)}" loading="lazy"><span class="product-tag">${esc(p.tag||p.category)}</span></div><div class="product-info"><h3>${esc(p.name)}</h3><p>${esc(p.description||"Local delicacy from a community seller.")}<br><small>Seller: ${esc(p.seller_name||"Community seller")}</small></p><div class="product-meta"><span class="product-price">${peso(p.price)} <small>/ ${esc(p.unit||"item")}</small></span><button class="add-button" data-add="${esc(p.id)}">+ Add</button></div></div></article>`).join(""):`<div class="empty-state">No delicacies found. Try another search or category.</div>`;
}
function renderCart(){
 const entries=Object.entries(cart).filter(([id,q])=>q>0&&products.some(p=>String(p.id)===String(id)));
 $("cartCount").textContent=entries.reduce((s,[,q])=>s+q,0);$("cartSubtotal").textContent=peso(cartTotal());$("checkoutTotal").textContent=peso(cartTotal());
 $("cartItems").innerHTML=entries.length?entries.map(([id,qty])=>{const p=products.find(x=>String(x.id)===String(id));return `<div class="cart-line"><img src="${esc(p.image||"assets/tamalos-feature.jpg")}" alt=""><div><h4>${esc(p.name)}</h4><small>${peso(p.price)} / ${esc(p.unit||"item")}</small><div class="qty-control"><button data-qty="${esc(id)}" data-change="-1">−</button><b>${qty}</b><button data-qty="${esc(id)}" data-change="1">+</button></div></div><div><div class="cart-line-price">${peso(p.price*qty)}</div><button class="remove-item" data-remove="${esc(id)}">Remove</button></div></div>`}).join(""):`<div class="cart-empty">Your cart is waiting for something delicious. 🌿<br><br><a href="#shop" id="cartShopLink">Explore delicacies →</a></div>`;
 $("checkoutButton").disabled=!entries.length;$("checkoutButton").style.opacity=entries.length?1:.5;
}
function openCart(){cartDrawer.classList.add("open");overlay.classList.add("show");cartDrawer.setAttribute("aria-hidden","false");document.body.style.overflow="hidden"}
function closeCart(){cartDrawer.classList.remove("open");overlay.classList.remove("show");cartDrawer.setAttribute("aria-hidden","true");document.body.style.overflow=""}
function addToCart(id){const p=products.find(x=>String(x.id)===String(id));if(!p)return;cart[id]=(cart[id]||0)+1;writeLocal("wfh_cart",cart);renderCart();toast(`${p.name} added to your cart`)}
async function loadProducts(){
 if(!db){products=[...defaultProducts,...readLocal("wfh_local_products",[])];renderProducts();setConnection(false,"LOCAL PREVIEW — add Supabase settings to enable cross-device live sync.");return}
 const {data,error}=await db.from("products").select("*").eq("is_approved",true).order("created_at",{ascending:false});
 if(error){setConnection(false,"Cloud connection needs setup: "+error.message);products=[...defaultProducts,...readLocal("wfh_local_products",[])];}
 else {products=[...defaultProducts,...(data||[]).map(p=>({...p,image:p.image_url||"assets/tamalos-feature.jpg",tag:"Community seller",unit:p.unit||"item"}))];setConnection(true,"CONNECTED TO SHARED DATABASE — product and order changes sync across devices.");}
 renderProducts();
}
async function submitSeller(e){
 e.preventDefault();const d=new FormData(e.target);
 const row={seller_name:String(d.get("seller")).trim(),name:String(d.get("product")).trim(),price:Number(d.get("price")),category:d.get("category"),description:String(d.get("description")||"").trim(),unit:"item",image_url:"assets/tamalos-feature.jpg",is_approved:true};
 if(!row.name||!row.seller_name||!Number.isFinite(row.price)||row.price<=0){$("sellerStatus").textContent="Please enter valid seller, product, and price details.";return}
 if(db){const {error}=await db.from("products").insert(row);if(error){$("sellerStatus").textContent="Could not publish listing: "+error.message;return} $("sellerStatus").textContent="Listing published to the shared marketplace.";await loadProducts();}
 else {row.id="local-"+Date.now();row.image=row.image_url;const arr=readLocal("wfh_local_products",[]);arr.unshift(row);writeLocal("wfh_local_products",arr);products.unshift(row);renderProducts();$("sellerStatus").textContent="Saved in this browser only. Configure cloud settings to share it with other devices."}
 e.target.reset();toast("Seller listing submitted");
}
async function placeOrder(e){
 e.preventDefault();const entries=Object.entries(cart).filter(([id,q])=>q>0&&products.some(p=>String(p.id)===String(id)));
 if(!entries.length){toast("Your cart is empty.");return}
 const data=new FormData(e.target), selected=entries.map(([id,qty])=>{const p=products.find(x=>String(x.id)===String(id));return {product_id:String(p.id),name:p.name,quantity:qty,unit_price:Number(p.price),line_total:Number(p.price*qty),seller_name:p.seller_name||"Community seller"}});
 const total=selected.reduce((s,x)=>s+x.line_total,0), ref="WFH-"+Date.now().toString().slice(-8);
 const row={reference:ref,customer_name:String(data.get("name")).trim(),phone:String(data.get("phone")).trim(),delivery_address:String(data.get("address")).trim(),order_note:String(data.get("note")||"").trim(),payment_method:String(data.get("payment_method")),items:selected,total,status:"Pending",is_demo:true};
 let resultMessage="";
 if(db){const {error}=await db.from("orders").insert(row);if(error){$("orderResult").textContent="Transaction could not be saved: "+error.message;return}resultMessage=`<b>Demo transaction recorded: ${esc(ref)}</b><br>Subtotal: <b>${peso(total)}</b><br>Status: Pending<br><br>Your order is now visible in the shared admin dashboard.`;}
 else {const local=readLocal("wfh_local_orders",[]);local.unshift({...row,created_at:new Date().toISOString()});writeLocal("wfh_local_orders",local);resultMessage=`<b>Local demo transaction: ${esc(ref)}</b><br>Subtotal: <b>${peso(total)}</b><br><br>Saved only on this device. Configure Supabase for cross-device monitoring.`;}
 $("orderResult").innerHTML=resultMessage;cart={};writeLocal("wfh_cart",cart);renderCart();e.target.reset();$("orderResult").scrollIntoView({behavior:"smooth",block:"nearest"});if(adminUser)loadAdminData();
}
async function openAdmin(){ $("adminPanel").hidden=false;$("adminPanel").scrollIntoView({behavior:"smooth"});await checkSession(); }
async function checkSession(){
 if(!db){$("adminLoginBox").hidden=false;$("adminContent").hidden=true;$("adminLoginStatus").textContent="Cloud setup is required before administrator sign-in can work.";return}
 const {data}=await db.auth.getSession();adminUser=data.session?.user||null;updateAdminView();
}
function updateAdminView(){$("adminLoginBox").hidden=!!adminUser;$("adminContent").hidden=!adminUser;$("adminLogout").hidden=!adminUser;if(adminUser)loadAdminData();else stopRealtime()}
async function loginAdmin(e){e.preventDefault();if(!db){$("adminLoginStatus").textContent="Configure Supabase first.";return}const d=new FormData(e.target);$("adminLoginStatus").textContent="Signing in…";const {data,error}=await db.auth.signInWithPassword({email:d.get("email"),password:d.get("password")});if(error){$("adminLoginStatus").textContent=error.message;return}adminUser=data.user;$("adminLoginStatus").textContent="";e.target.reset();updateAdminView();toast("Administrator signed in")}
async function logoutAdmin(){if(db)await db.auth.signOut();adminUser=null;stopRealtime();updateAdminView();toast("Signed out")}
async function loadAdminData(){
 if(!db||!adminUser)return;
 const [ordersRes,productsRes]=await Promise.all([db.from("orders").select("*").order("created_at",{ascending:false}).limit(200),db.from("products").select("*").order("created_at",{ascending:false}).limit(200)]);
 if(ordersRes.error){toast("Admin data error: "+ordersRes.error.message);return}
 adminOrders=ordersRes.data||[];adminProducts=productsRes.data||[];renderAdmin();startRealtime();
}
function renderAdmin(){
 const total=adminOrders.reduce((s,o)=>s+Number(o.total||0),0);
 $("statOrders").textContent=adminOrders.length;$("statPending").textContent=adminOrders.filter(o=>o.status==="Pending").length;$("statSales").textContent=peso(total);$("statProducts").textContent=adminProducts.length;
 $("ordersTableBody").innerHTML=adminOrders.length?adminOrders.map(o=>`<tr><td><b>${esc(o.reference)}</b></td><td>${esc(o.customer_name)}<br><small>${esc(o.phone)}</small></td><td>${(o.items||[]).map(i=>`${esc(i.name)} × ${Number(i.quantity)}`).join("<br>")}</td><td><b>${peso(o.total)}</b></td><td>${o.created_at?new Date(o.created_at).toLocaleString("en-PH"):"—"}</td><td><span class="status-pill ${o.status==="Completed"?"status-completed":o.status==="Cancelled"?"status-cancelled":""}">${esc(o.status||"Pending")}</span></td><td><select data-status="${o.id}"><option ${o.status==="Pending"?"selected":""}>Pending</option><option ${o.status==="Processing"?"selected":""}>Processing</option><option ${o.status==="Completed"?"selected":""}>Completed</option><option ${o.status==="Cancelled"?"selected":""}>Cancelled</option></select></td></tr>`).join(""):`<tr><td colspan="7">No transactions yet. Place a demo order from another device to see it here.</td></tr>`;
 $("sellerSubmissions").innerHTML=adminProducts.length?adminProducts.map(p=>`<article class="submission-card"><b>${esc(p.name)} — ${peso(p.price)}</b><span>${esc(p.seller_name)} · ${esc(p.category)}</span><br><small>${esc(p.description||"No description")}</small></article>`).join(""):`<p class="form-note">No seller submissions yet.</p>`;
}
async function updateOrderStatus(id,status){const {error}=await db.from("orders").update({status}).eq("id",id);if(error){toast("Could not update status: "+error.message);return}toast("Order status updated");await loadAdminData()}
function startRealtime(){
 if(!db||!adminUser||realtimeChannel)return;
 realtimeChannel=db.channel("foodhub-admin-live")
  .on("postgres_changes",{event:"*",schema:"public",table:"orders"},()=>loadAdminData())
  .on("postgres_changes",{event:"*",schema:"public",table:"products"},()=>{loadAdminData();loadProducts()})
  .subscribe((status)=>{if(status==="SUBSCRIBED")setConnection(true,"LIVE — administrator dashboard is receiving real-time database updates.");});
}
function stopRealtime(){if(db&&realtimeChannel){db.removeChannel(realtimeChannel);realtimeChannel=null}}
$("filterRow").addEventListener("click",e=>{const b=e.target.closest("[data-filter]");if(!b)return;activeFilter=b.dataset.filter;document.querySelectorAll(".filter-chip").forEach(x=>x.classList.toggle("active",x===b));renderProducts()});
$("searchInput").addEventListener("input",renderProducts);$("sortSelect").addEventListener("change",renderProducts);
productGrid.addEventListener("click",e=>{const b=e.target.closest("[data-add]");if(b)addToCart(b.dataset.add)});
$("cartItems").addEventListener("click",e=>{const q=e.target.closest("[data-qty]"),r=e.target.closest("[data-remove]");if(q){const id=q.dataset.qty;cart[id]=(cart[id]||0)+Number(q.dataset.change);if(cart[id]<=0)delete cart[id];writeLocal("wfh_cart",cart);renderCart()}if(r){delete cart[r.dataset.remove];writeLocal("wfh_cart",cart);renderCart()}if(e.target.id==="cartShopLink")closeCart()});
$("openCart").addEventListener("click",openCart);$("closeCart").addEventListener("click",closeCart);overlay.addEventListener("click",closeCart);
$("menuToggle").addEventListener("click",()=>{const open=$("mainNav").classList.toggle("open");$("menuToggle").setAttribute("aria-expanded",String(open))});
$("mainNav").querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>$("mainNav").classList.remove("open")));
$("checkoutButton").addEventListener("click",()=>{if(!Object.keys(cart).length)return;closeCart();checkoutModal.classList.add("show");$("orderResult").textContent=""});
$("closeCheckout").addEventListener("click",()=>checkoutModal.classList.remove("show"));checkoutModal.addEventListener("click",e=>{if(e.target===checkoutModal)checkoutModal.classList.remove("show")});
$("checkoutForm").addEventListener("submit",placeOrder);$("sellerForm").addEventListener("submit",submitSeller);
$("adminNavButton").addEventListener("click",openAdmin);$("adminLoginForm").addEventListener("submit",loginAdmin);$("adminLogout").addEventListener("click",logoutAdmin);$("refreshAdmin").addEventListener("click",loadAdminData);
$("ordersTableBody").addEventListener("change",e=>{const s=e.target.closest("[data-status]");if(s)updateOrderStatus(s.dataset.status,s.value)});
$("year").textContent=new Date().getFullYear();
if(db){db.auth.onAuthStateChange((_event,session)=>{adminUser=session?.user||null;updateAdminView()})}
loadProducts();renderCart();
})();