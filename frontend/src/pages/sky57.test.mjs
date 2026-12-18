import {test} from "node:test";
import assert from "node:assert/strict";
import {positions,events,crossings} from "./ephemeris57.js";
test("Equator and poles",()=>{
 const date=new Date("2024-03-20T12:00Z");
 const {planets}=positions(date,0,0);
 assert.ok(planets[0].alt>87);
 for(const lat of [38.56,-33.86,90,-90]){
  const p=positions(date,lat,68.77).project(37.95,89.26);
  assert.ok(Math.abs(p.alt-lat)<1);
 }
 assert.ok(positions(date,0,180).planets[0].alt < -87);
 assert.equal(crossings(date,0,0,"Sun").filter(Boolean).length,2);
});
test("April eclipse and solstice",()=>{
 const april=events(2024,3);
 assert.ok(april.some(e=>Math.abs(+e.date-Date.parse("2024-04-08T18:17Z"))<180000&&e.name.includes("затмение")));
 assert.ok(events(2024,5).some(e=>Math.abs(+e.date-Date.parse("2024-06-20T20:51Z"))<180000));
});
