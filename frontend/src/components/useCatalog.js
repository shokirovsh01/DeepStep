import {useState} from "react";

function normalize(value){
 return value.toLowerCase().replaceAll("ё","е").replace(/[-_]/g," ");
}
export function useCatalog(){
 const [query,setQuery]=useState("");
 const [active,select]=useState(null);
 const words=normalize(query.trim()).split(/\s+/);
 function matches(...terms){
   const text=normalize(terms.join(" "));
   return words.every(word=>text.includes(word));
 }
 return {matches,bar:{query,setQuery,active,select}};
}
