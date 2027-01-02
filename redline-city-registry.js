/* Small manifest-backed city registry. It owns metadata and delegates city data builders. */
(function(root){
'use strict';
function create(){
 let manifest=null;const builders=new Map();
 function register(id,builder){if(!id||typeof builder!=='function')throw new TypeError('City id and builder are required');builders.set(id,builder);return api}
 function loadData(data){
  if(!data||!Array.isArray(data.cities))throw new Error('Invalid city manifest');
  const ids=new Set();for(const city of data.cities){if(!city||!city.id||ids.has(city.id))throw new Error('Invalid/duplicate city id');ids.add(city.id)}
  manifest=data;return api
 }
 async function load(url){
  const response=await fetch(url);if(!response.ok)throw new Error('City manifest HTTP '+response.status);
  return loadData(await response.json())
 }
 function list(){return(manifest?.cities||[]).filter(c=>c.enabled!==false).map(c=>({...c}))}
 function get(id){const city=(manifest?.cities||[]).find(c=>c.id===id&&c.enabled!==false);return city?{...city}:null}
 function buildRoads(id,context){const city=get(id),builder=builders.get(id);if(!city)throw new Error('Unknown or disabled city: '+id);if(!builder)throw new Error('No road builder registered for city: '+id);return builder(context)}
 const api={load,loadData,register,list,get,buildRoads};return api
}
root.RedlineCityRegistry={create};
})(typeof window!=='undefined'?window:globalThis);
