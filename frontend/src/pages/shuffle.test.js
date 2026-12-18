import {test} from "node:test";
import assert from "node:assert/strict";
import {typingText} from "./languageBank.js";
import {nextPassage,makeTypingWords} from "./typingPractice.js";
for(const [lang,texts] of Object.entries(typingText)){
 test(lang+" passage deck",()=>{
   let seen=[],last;
   for(let cycle=0;cycle<3;cycle++){
     const set=new Set();
     for(let i=0;i<texts.length;i++){
       const next=nextPassage(texts,seen,()=>0);
       seen=next.seen;
       const text=next.words.join(" ");
       assert.notEqual(text,last);
       set.add(text);last=text;
     }
     assert.equal(set.size,40);
   }
 });
 test(lang+" no repeated words in first hundred",()=>{
   for(const mode of ["time","words"]){
     const words=makeTypingWords(texts,lang,{mode,duration:120,count:100},[]);
     assert.equal(new Set(words.slice(0,100)).size,100);
   }
 });
}