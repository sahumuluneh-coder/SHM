import "dotenv/config";
import express from "express";
import cors from "cors";
import { db } from "./db.js";
import { telegramAuth } from "./auth.js";

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "200kb" }));
app.get("/api/health", (_req,res)=>res.json({ok:true,service:"SHAMO API"}));
app.use("/api", telegramAuth);

const wrap = fn => (req,res) => { try { fn(req,res); } catch(e) { res.status(400).json({error:e.message || "Request failed"}); } };
const clean = v => String(v ?? "").trim();
const num = v => { const n=Number(v); if(!Number.isFinite(n) || n<0) throw new Error("Enter a valid non-negative number"); return n; };
const adminOnly = (req,res) => req.user?.role === "admin" || (res.status(403).json({error:"Admin access required"}), false);

app.get("/api/listings", wrap((req,res)=>{
  const rows=db.prepare(`SELECT l.*, s.business_name FROM listings l JOIN suppliers s ON s.id=l.supplier_id
    WHERE l.status='approved' ORDER BY l.created_at DESC LIMIT 100`).all();
  res.json(rows);
}));

app.post("/api/suppliers", wrap((req,res)=>{
  const type=clean(req.body.supplier_type), area=clean(req.body.area);
  if(!["individual","company"].includes(type) || !area) throw new Error("Supplier type and area are required");
  const info=db.prepare(`INSERT INTO suppliers(telegram_id,supplier_type,business_name,phone,area)
    VALUES(?,?,?,?,?)`).run(req.user.telegram_id,type,clean(req.body.business_name),clean(req.body.phone),area);
  res.status(201).json({id:info.lastInsertRowid,status:"pending"});
}));

app.post("/api/listings", wrap((req,res)=>{
  const supplier=db.prepare("SELECT id FROM suppliers WHERE telegram_id=? ORDER BY id DESC LIMIT 1").get(req.user.telegram_id);
  if(!supplier) throw new Error("Register as a supplier first");
  const b=req.body;
  for(const k of ["category","item_name","unit","area","rate_unit"]) if(!clean(b[k])) throw new Error(`${k} is required`);
  const info=db.prepare(`INSERT INTO listings(supplier_id,category,item_name,description,quantity,unit,area,rate,rate_unit,availability)
    VALUES(?,?,?,?,?,?,?,?,?,?)`).run(supplier.id,clean(b.category),clean(b.item_name),clean(b.description),num(b.quantity),clean(b.unit),clean(b.area),num(b.rate),clean(b.rate_unit),clean(b.availability));
  res.status(201).json({id:info.lastInsertRowid,status:"pending"});
}));

app.post("/api/requests", wrap((req,res)=>{
  const b=req.body;
  for(const k of ["category","area","unit","duration"]) if(!clean(b[k])) throw new Error(`${k} is required`);
  const info=db.prepare(`INSERT INTO rental_requests(telegram_id,category,specification,quantity,unit,area,start_date,duration,notes)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(req.user.telegram_id,clean(b.category),clean(b.specification),num(b.quantity),clean(b.unit),clean(b.area),clean(b.start_date),clean(b.duration),clean(b.notes));
  res.status(201).json({id:info.lastInsertRowid,status:"open"});
}));

app.get("/api/my/requests", wrap((req,res)=>{
  res.json(db.prepare("SELECT * FROM rental_requests WHERE telegram_id=? ORDER BY id DESC").all(req.user.telegram_id));
}));

app.get("/api/admin/overview", wrap((req,res)=>{
  if(!adminOnly(req,res)) return;
  res.json({
    suppliers:db.prepare("SELECT * FROM suppliers ORDER BY id DESC LIMIT 100").all(),
    listings:db.prepare("SELECT l.*,s.business_name FROM listings l JOIN suppliers s ON s.id=l.supplier_id ORDER BY l.id DESC LIMIT 100").all(),
    requests:db.prepare("SELECT * FROM rental_requests ORDER BY id DESC LIMIT 100").all(),
    transactions:db.prepare("SELECT * FROM transactions ORDER BY id DESC LIMIT 100").all()
  });
}));

app.patch("/api/admin/listings/:id", wrap((req,res)=>{
  if(!adminOnly(req,res)) return;
  const status=clean(req.body.status);
  if(!["approved","rejected"].includes(status)) throw new Error("Status must be approved or rejected");
  const result=db.prepare("UPDATE listings SET status=? WHERE id=?").run(status,Number(req.params.id));
  if(!result.changes) return res.status(404).json({error:"Listing not found"});
  if(status==="approved") {
    const listing=db.prepare("SELECT supplier_id FROM listings WHERE id=?").get(Number(req.params.id));
    db.prepare("UPDATE suppliers SET verification_status='approved' WHERE id=?").run(listing.supplier_id);
  }
  res.json({ok:true,status});
}));

app.post("/api/admin/transactions", wrap((req,res)=>{
  if(!adminOnly(req,res)) return;
  const requestId=Number(req.body.request_id), listingId=Number(req.body.listing_id);
  const request=db.prepare("SELECT * FROM rental_requests WHERE id=?").get(requestId);
  const listing=db.prepare("SELECT * FROM listings WHERE id=? AND status='approved'").get(listingId);
  if(!request || !listing) throw new Error("A valid request and approved listing are required");
  if(request.category.toLowerCase() !== listing.category.toLowerCase()) throw new Error("Request and listing categories must match");
  const rental=num(req.body.rental_value), fixed=num(req.body.fixed_fee), pct=num(req.body.percentage_rate);
  const split=Number(req.body.supplier_split);
  if(!Number.isFinite(split) || split<0 || split>1) throw new Error("Supplier split must be between 0 and 1");
  const total=Number((fixed + rental*pct/100).toFixed(2));
  const supplier=Number((total*split).toFixed(2)), customer=Number((total-supplier).toFixed(2));
  const info=db.prepare(`INSERT INTO transactions(request_id,listing_id,rental_value,fixed_fee,percentage_rate,total_fee,supplier_share,customer_share)
    VALUES(?,?,?,?,?,?,?,?)`).run(requestId,listingId,rental,fixed,pct,total,supplier,customer);
  res.status(201).json({id:info.lastInsertRowid,status:"proposed",total_fee:total,supplier_share:supplier,customer_share:customer,
    note:"Proposed only; obtain and record both parties' acceptance before confirming a rental."});
}));

app.use((err,req,res,next)=>{ console.error(err); res.status(500).json({error:"Server error"}); });
const port=Number(process.env.PORT || 4000);
app.listen(port,()=>console.log(`SHAMO API listening on ${port}`));
