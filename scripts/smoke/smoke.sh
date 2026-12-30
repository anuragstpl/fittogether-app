#!/usr/bin/env bash
# Emulator / simulator check: the app opens on the welcome screen, its offline engine answers
# (advice, plans, progress maths) and it can reach Supabase. Signing in needs a real inbox, so
# the signed-in screens are checked by hand on a phone.
PKG=com.anuragstpl.fittogether
source "$(dirname "$0")/${SMOKE_HEAD:-head.sh}"
shot 01-welcome
connect
W='const w=ms=>new Promise(r=>setTimeout(r,ms)); const inv=window.__TAURI_INTERNALS__.invoke;'
js "JSON.stringify({title: document.querySelector('h1')?.innerText, top: getComputedStyle(document.documentElement).getPropertyValue('--top'), buttons: [...document.querySelectorAll('button')].map(b=>b.innerText.trim()).filter(Boolean).slice(0,6)})"
js "(async()=>{$W const p={age:52,heightCm:170,weightKg:82,activity:'moderate',conditions:['high_blood_pressure','knee_pain'],diet:'vegetarian',allergies:['peanuts']}; const a=await inv('advice',{profile:p, day:'2026-12-30'}); return JSON.stringify({chips:a.plannedAround.map(c=>c.label), meals:a.meals.map(m=>m.name), warning:!!a.warning})})()"
js "(async()=>{$W const t=await inv('templates'); const wk=await inv('template_week',{id:'knees',week:1}); const p={age:52,heightCm:170,weightKg:82,activity:'moderate',conditions:['knee_pain'],diet:'everything',allergies:[]}; const s=wk.find(Boolean); const m=await inv('adapt',{moves:s.moves,profile:p}); return JSON.stringify({templates:t.map(x=>x.id), session:s.title, moves:m.map(x=>x.name+(x.swappedFrom?' (for '+x.swappedFrom+')':''))})})()"
js "(async()=>{$W const log={day:'2026-12-30',workoutMinutes:20,workoutDone:false,workoutName:null,steps:6000,waterMl:1500,mealsLogged:2,restDay:false}; const r=await inv('rings',{log,workoutGoal:30,stepsGoal:8000,waterGoal:2500}); const s=await inv('streak',{logs:[log,{...log,day:'2026-12-29'}],today:'2026-12-30'}); return JSON.stringify({rings:r, streak:s})})()"
js "(async()=>{const r=await fetch('https://myxeshejmwzcrrgolxer.supabase.co/auth/v1/health',{headers:{apikey:'sb_publishable_3TJoc_pJlyMhnll0vfWTEA_Rf51RbyK'}}); return 'supabase auth ' + r.status})()"
js "(async()=>{$W const b=[...document.querySelectorAll('button')].find(b=>/password/i.test(b.innerText)); b?.click(); await w(700); return document.querySelector('.sheet')?.innerText.replace(/\n/g,' ').slice(0,90) || 'no sheet'})()"
shot 02-password-sheet
finish
