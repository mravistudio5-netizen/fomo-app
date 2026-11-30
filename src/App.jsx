import React,{useEffect,useMemo,useState} from "react";
import {createPoll as createLocalPoll,getPolls,votePoll as voteLocalPoll} from "./pollStore.js";
import {isSupabaseConfigured,supabase} from "./supabase.js";

const strings={
en:{tag:"Your Opinion. Everyone's Verdict.",create:"Create poll",trending:"Trending now",ask:"Ask India",question:"What do you want people's opinion on?",A:"Option A",B:"Option B",publish:"Publish poll",all:"For you",fashion:"Fashion",food:"Food",tech:"Technology",lifestyle:"Lifestyle",local:"Daily life",demo:"Preview mode · votes are stored only in this browser",empty:"No polls yet. Create the first one.",login:"Log in",signup:"Create account",logout:"Log out",email:"Email",password:"Password",authNote:"Use your email and password to join FOMO.",vote:"Choose one option to vote",voted:"Voted",votes:"votes"},
hi:{tag:"आपकी राय। सबका फैसला।",create:"पोल बनाएं",trending:"अभी ट्रेंडिंग",ask:"भारत से पूछें",question:"आप किस बारे में लोगों की राय जानना चाहते हैं?",A:"विकल्प A",B:"विकल्प B",publish:"पोल प्रकाशित करें",all:"आपके लिए",fashion:"फैशन",food:"खाना",tech:"टेक्नोलॉजी",lifestyle:"लाइफस्टाइल",local:"रोज़मर्रा",demo:"प्रीव्यू मोड · वोट इसी ब्राउज़र में सेव होते हैं",empty:"अभी कोई पोल नहीं है। पहला पोल बनाएं।",login:"लॉग इन",signup:"खाता बनाएं",logout:"लॉग आउट",email:"ईमेल",password:"पासवर्ड",authNote:"FOMO से जुड़ने के लिए ईमेल और पासवर्ड इस्तेमाल करें।",vote:"वोट करने के लिए विकल्प चुनें",voted:"वोट दिया",votes:"वोट"},
mr:{tag:"तुमचं मत. सर्वांचा निर्णय.",create:"पोल तयार करा",trending:"सध्या ट्रेंडिंग",ask:"भारताला विचारा",question:"तुम्हाला कोणत्या विषयावर लोकांचे मत जाणून घ्यायचे आहे?",A:"पर्याय A",B:"पर्याय B",publish:"पोल प्रकाशित करा",all:"तुमच्यासाठी",fashion:"फॅशन",food:"खाद्य",tech:"तंत्रज्ञान",lifestyle:"जीवनशैली",local:"दैनंदिन जीवन",demo:"Preview Mode · मते फक्त या ब्राउझरमध्ये साठवली जातात",empty:"अजून पोल नाहीत. पहिला पोल तयार करा.",login:"लॉगिन",signup:"खाते तयार करा",logout:"लॉगआउट",email:"ईमेल",password:"पासवर्ड",authNote:"FOMO मध्ये सहभागी होण्यासाठी ईमेल आणि पासवर्ड वापरा.",vote:"मत देण्यासाठी पर्याय निवडा",voted:"मत दिले",votes:"मते"}
};
const seed=[
{id:"seed-1",question:"Which everyday sneaker would you choose?",category:"fashion",a:"Classic white",b:"All black",votesA:68,votesB:32,voted:null,author:"FOMO Team"},
{id:"seed-2",question:"Your ideal weekend plan?",category:"lifestyle",a:"A quiet day at home",b:"Explore somewhere new",votesA:41,votesB:59,voted:null,author:"FOMO Team"},
{id:"seed-3",question:"Tea or coffee to start the day?",category:"food",a:"Chai",b:"Coffee",votesA:74,votesB:26,voted:null,author:"FOMO Team"}];

export default function App(){
 const [lang,setLang]=useState("en"),t=strings[lang];
 const [polls,setPolls]=useState(()=>getPolls(seed)),[category,setCategory]=useState("all");
 const [session,setSession]=useState(null),[authOpen,setAuthOpen]=useState(false),[authMode,setAuthMode]=useState("login");
 const [showCreate,setShowCreate]=useState(false),[question,setQuestion]=useState(""),[a,setA]=useState(""),[b,setB]=useState(""),[pollCategory,setPollCategory]=useState("lifestyle");
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");

 useEffect(()=>{
  if(!isSupabaseConfigured)return;
  supabase.auth.getSession().then(({data})=>setSession(data.session));
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,s)=>setSession(s));
  return ()=>subscription.unsubscribe();
 },[]);
 useEffect(()=>{if(isSupabaseConfigured)loadRemotePolls();},[]);
 async function loadRemotePolls(){
  const {data,error}=await supabase.from("polls").select("id,user_id,question,category,created_at,poll_options(id,label,position),votes(option_id)").eq("status","active").order("created_at",{ascending:false}).limit(50);
  if(error){setNotice("Database setup pending: "+error.message);return;}
  const {data:userData}=await supabase.auth.getUser();
  const ownVotes = userData?.user ? await supabase.from("votes").select("poll_id,option_id").eq("user_id",userData.user.id) : {data:[]};
  const ownVoteMap = new Map((ownVotes.data||[]).map(v=>[v.poll_id,v.option_id]));
  const mapped=(data||[]).map(p=>{
   const opts=[...(p.poll_options||[])].sort((x,y)=>x.position-y.position);
   const va=(p.votes||[]).filter(v=>v.option_id===opts[0]?.id).length;
   const vb=(p.votes||[]).filter(v=>v.option_id===opts[1]?.id).length;
   const mineOption=ownVoteMap.get(p.id);
   return {id:p.id,question:p.question,category:p.category,a:opts[0]?.label||"Option A",b:opts[1]?.label||"Option B",optionA:opts[0]?.id,optionB:opts[1]?.id,votesA:va,votesB:vb,voted:mineOption?(mineOption===opts[0]?.id?"a":"b"):null,author:p.user_id===userData?.user?.id?"You":"FOMO Member"};
  });
  setPolls(mapped);
 }
 const visible=useMemo(()=>category==="all"?polls:polls.filter(p=>p.category===category),[polls,category]);
 function flash(msg){setNotice(msg);window.setTimeout(()=>setNotice(""),3500);}
 async function handleAuth(e){
  e.preventDefault();setBusy(true);
  const result=authMode==="signup"
   ? await supabase.auth.signUp({email,password,options:{data:{display_name:email.split("@")[0]}}})
   : await supabase.auth.signInWithPassword({email,password});
  setBusy(false);
  if(result.error){flash(result.error.message);return;}
  if(authMode==="signup"&&!result.data.session)flash("Account created. Check your email to confirm, then log in.");
  else {setAuthOpen(false);setEmail("");setPassword("");flash("You are signed in.");}
 }
 async function handleLogout(){const {error}=await supabase.auth.signOut();if(error)flash(error.message);else flash("Logged out.");}
 async function handleVote(poll,choice){
  if(isSupabaseConfigured){
   if(!session){setAuthMode("login");setAuthOpen(true);flash("Log in to vote.");return;}
   const {error}=await supabase.rpc("cast_vote",{p_poll_id:poll.id,p_option_id:choice==="a"?poll.optionA:poll.optionB});
   if(error){flash(error.message);return;} await loadRemotePolls();flash("Your vote is recorded.");
  }else{setPolls(voteLocalPoll(polls,poll.id,choice));flash("Preview vote saved in this browser.");}
 }
 async function handleCreate(e){
  e.preventDefault();if(question.trim().length<8||!a.trim()||!b.trim())return;
  if(isSupabaseConfigured){
   if(!session){setAuthMode("login");setAuthOpen(true);flash("Log in to create a poll.");return;}
   setBusy(true);
   const {error}=await supabase.rpc("create_poll",{p_question:question.trim(),p_option_a:a.trim(),p_option_b:b.trim(),p_category:pollCategory,p_language:lang});
   setBusy(false);if(error){flash(error.message);return;}await loadRemotePolls();
  }else{setPolls(createLocalPoll(polls,{question:question.trim(),a:a.trim(),b:b.trim(),category:pollCategory}));}
  setQuestion("");setA("");setB("");setShowCreate(false);flash("Poll published.");
 }
 const cats=["all","fashion","food","tech","lifestyle","local"];
 return <div className="shell"><header className="topbar"><a className="brand" href="#">FOMO<span>.</span></a><div className="actions"><select aria-label="Language" value={lang} onChange={e=>setLang(e.target.value)}><option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option></select>{session?<button className="userbtn" onClick={handleLogout} title={session.user.email}>{(session.user.email||"U")[0].toUpperCase()}</button>:<button className="userbtn" onClick={()=>{setAuthMode("login");setAuthOpen(true)}}>U</button>}</div></header>
 <main><section className="hero"><div className="eyebrow"><i/> INDIA'S COMMUNITY DECISION SPACE</div><h1>{t.tag.split(".")[0]}<br/><em>{lang==="en"?"Everyone's Verdict.":t.tag.split(".").slice(1).join(".").trim()}</em></h1><p>Ask a question. Cast your vote. Discover what people across India think.</p><button className="primary" onClick={()=>setShowCreate(true)}>＋ {t.create}</button></section>
 <section className="section-head"><div><div className="eyebrow">COMMUNITY PULSE</div><h2>{t.trending}</h2></div><span className="pill">{isSupabaseConfigured?"Live database":"Preview"}</span></section>
 <nav className="chips">{cats.map(c=><button key={c} className={category===c?"chip active":"chip"} onClick={()=>setCategory(c)}>{t[c]||c}</button>)}</nav>
 {notice&&<div className="notice" role="status">{notice}</div>}<div className="poll-list">{visible.length===0&&<div className="empty">{t.empty}</div>}{visible.map(p=><Poll key={p.id} p={p} t={t} vote={handleVote}/>)}</div>
 {!isSupabaseConfigured&&<p className="demo">{t.demo}</p>}</main>
 <footer><b>FOMO<span>.</span></b><span>Built for opinions, not outrage.</span><span>© 2026 FOMO Concept</span></footer>
 {showCreate&&<div className="backdrop" onMouseDown={e=>e.target===e.currentTarget&&setShowCreate(false)}><form className="modal" onSubmit={handleCreate}><button type="button" className="close" onClick={()=>setShowCreate(false)}>×</button><div className="eyebrow">START A CONVERSATION</div><h2>{t.ask}</h2><label>{t.question}<textarea value={question} onChange={e=>setQuestion(e.target.value)} minLength="8" maxLength="180" required placeholder="e.g. Which design should we launch?"/></label><div className="two"><label>{t.A}<input value={a} onChange={e=>setA(e.target.value)} maxLength="80" required/></label><label>{t.B}<input value={b} onChange={e=>setB(e.target.value)} maxLength="80" required/></label></div><label>Category<select value={pollCategory} onChange={e=>setPollCategory(e.target.value)}>{cats.filter(c=>c!=="all").map(c=><option key={c} value={c}>{t[c]}</option>)}</select></label><button className="primary full" disabled={busy} type="submit">{busy?"Please wait…":t.publish}</button></form></div>}
 {authOpen&&<div className="backdrop" onMouseDown={e=>e.target===e.currentTarget&&setAuthOpen(false)}><form className="modal authmodal" onSubmit={handleAuth}><button type="button" className="close" onClick={()=>setAuthOpen(false)}>×</button><div className="eyebrow">JOIN THE COMMUNITY</div><h2>{authMode==="login"?t.login:t.signup}</h2><p>{t.authNote}</p><label>{t.email}<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>{t.password}<input type="password" autoComplete={authMode==="login"?"current-password":"new-password"} minLength="8" value={password} onChange={e=>setPassword(e.target.value)} required/></label><button className="primary full" disabled={busy}>{busy?"Please wait…":authMode==="login"?t.login:t.signup}</button><button type="button" className="textbtn" onClick={()=>setAuthMode(authMode==="login"?"signup":"login")}>{authMode==="login"?"New here? Create an account":"Already have an account? Log in"}</button></form></div>}
 </div>;
}
function Poll({p,t,vote}){const total=p.votesA+p.votesB,pa=total?Math.round(p.votesA/total*100):0,pb=100-pa,voted=!!p.voted;return <article className="card"><div className="meta"><span className="cat">{p.category}</span><span>by {p.author||"Community"}</span></div><h3>{p.question}</h3><div className="options"><button disabled={voted} className={p.voted==="a"?"option selected":"option"} onClick={()=>vote(p,"a")}><span>{p.a}</span>{voted&&<b>{pa}%</b>}</button><button disabled={voted} className={p.voted==="b"?"option selected":"option"} onClick={()=>vote(p,"b")}><span>{p.b}</span>{voted&&<b>{pb}%</b>}</button></div><div className="track"><i style={{width:pa+"%"}}/></div><div className="foot"><span>{total.toLocaleString()} {t.votes}</span><span>{voted?t.voted:t.vote}</span></div></article>}
