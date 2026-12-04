import {getCloudflareContext} from '@opennextjs/cloudflare';
export const dynamic='force-dynamic';
export async function POST(req){try{
const {env}=await getCloudflareContext({async:true});const db=env.DB;
const b=await req.json();const name=String(b.name||'').trim(),phone=String(b.phone||'').trim(),address=String(b.address||'').trim();
if(!name||name.length>120||!/^01[0-9]{9}$/.test(phone)||address.length<8||address.length>500||!Array.isArray(b.items)||!b.items.length||b.items.length>30)return Response.json({error:'Invalid checkout details'},{status:400});
const items=[];const counts=new Map();let total=0;
for(const i of b.items){const id=Number(i.id),quantity=Number(i.quantity),size=String(i.size||'');if(!Number.isSafeInteger(id)||!Number.isSafeInteger(quantity)||quantity<1||quantity>20||!['XS','S','M','L','XL','XXL'].includes(size))return Response.json({error:'Invalid item'},{status:400});const p=await db.prepare('SELECT id,price,stock FROM products WHERE id=? AND active=1').bind(id).first();if(!p)return Response.json({error:'Product unavailable'},{status:409});counts.set(id,(counts.get(id)||0)+quantity);if(counts.get(id)>p.stock)return Response.json({error:'Insufficient stock'},{status:409});items.push({id,quantity,size,price:p.price});total+=p.price*quantity;}
const id=Date.now()*1000+crypto.getRandomValues(new Uint32Array(1))[0]%1000;
const statements=[db.prepare("INSERT INTO orders (id,customer_name,phone,address,total,status) VALUES (?,?,?,?,?,'pending')").bind(id,name,phone,address,total)];
for(const [pid,q] of counts)statements.push(db.prepare('UPDATE products SET stock=CASE WHEN stock>=? AND active=1 THEN stock-? ELSE NULL END WHERE id=?').bind(q,q,pid));
for(const i of items)statements.push(db.prepare('INSERT INTO order_items (order_id,product_id,size,quantity,unit_price) VALUES (?,?,?,?,?)').bind(id,i.id,i.size,i.quantity,i.price));
await db.batch(statements);return Response.json({id,total},{status:201});
}catch{return Response.json({error:'Order could not be placed. Please try again.'},{status:409})}}
