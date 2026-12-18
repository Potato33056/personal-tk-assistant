// Fixed synthetic R29 API paths only. No free-form target, query string or URL.
const paths={
  GET:['overview','health','product-flags'],
  POST:['login','logout','health','shops/status','shops/bind','shops/ignore','sync/start','sync/batch','sync/finish',
    'summary/start','summary/finish']
};
export function allowed(method,url){
  return (method==='GET'||method==='POST')&&paths[method].some(p=>url==='/api/v1/device/'+p);
}
