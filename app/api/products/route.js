import {getCloudflareContext} from '@opennextjs/cloudflare';
export const dynamic='force-dynamic';
export async function GET(){try{const {env}=await getCloudflareContext({async:true});if(!env.DB)return Response.json({error:'Database not configured'},{status:503});const {results}=await env.DB.prepare('SELECT id,name,"group",category,price,image,color,stock FROM products WHERE active=1 ORDER BY id DESC LIMIT 500').all();return Response.json(results,{headers:{'Cache-Control':'no-store'}})}catch{return Response.json({error:'Catalog unavailable'},{status:503})}}
