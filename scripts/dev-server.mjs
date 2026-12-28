import {createServer} from 'vite';

/** Serves the app from source on a free local port, for one check.
 * `blank` also serves an empty page with that title at `blankUrl`, for checks that import modules without the app;
 * `body` is what the page holds. */
export async function startDevServer({blank,body=''}={}) {
  const path='/__blank',page=`<!doctype html><title>${blank}</title><link rel="icon" href="data:,">${body}`;
  const plugins=blank?[{name:'blank-page',configureServer(server){server.middlewares.use(path,(_req,res)=>{res.setHeader('Content-Type','text/html');res.end(page);});}}]:[];
  const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error',plugins});
  await server.listen();
  const url=server.resolvedUrls.local[0].replace(/\/$/,'');
  return {url,blankUrl:url+path,close:()=>server.close()};
}
