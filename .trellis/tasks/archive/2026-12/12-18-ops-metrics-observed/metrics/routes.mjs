const paths={
  GET:['overview','health','product-flags'],
  POST:['login','logout','shops/status','summary/start','summary/finish',
    'products/begin','products/upload','products/complete','products/status','products/risks']
};
export function allowed(method,url){
  return (method==='GET'||method==='POST')&&paths[method].some(s=>url==='/api/v1/device/'+s);
}
