import React,{useEffect,useMemo,useState} from "react";
import {createPoll as createLocalPoll,getPolls,votePoll as voteLocalPoll} from "./pollStore.js";
import {isSupabaseConfigured,supabase} from "./supabase.js";
import ProfilePanel from "./ProfilePanel.jsx";
import PublicProfile from "./PublicProfile.jsx";
import PollEngagement from "./PollEngagement.jsx";
import NotificationCenter from "./NotificationCenter.jsx";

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
 const [polls,setPolls]=useState(()=>isSupabaseConfigured?[]:getPolls(seed)),[category,setCategory]=useState("all");
 const [feedLoading,setFeedLoading]=useState(isSupabaseConfigured);
 const [publicProfileId,setPublicProfileId]=useState(()=>window.location.hash.startsWith("#/u/")?window.location.hash.slice(4):null);
 const [session,setSession]=useState(null),[authOpen,setAuthOpen]=useState(false),[authMode,setAuthMode]=useState("login"),[profileOpen,setProfileOpen]=useState(false),[notificationsOpen,setNotificationsOpen]=useState(false),[unreadCount,setUnreadCount]=useState(0),[openCommentsRequest,setOpenCommentsRequest]=useState(null);
 const [showCreate,setShowCreate]=useState(false),[question,setQuestion]=useState(""),[a,setA]=useState(""),[b,setB]=useState(""),[pollCategory,setPollCategory]=useState("lifestyle"),[mediaFile,setMediaFile]=useState(null);
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[pendingConfirmation,setPendingConfirmation]=useState(false),[emailOtp,setEmailOtp]=useState("");

 useEffect(()=>{
  if(!isSupabaseConfigured)return;
  const hashParams=new URLSearchParams(window.location.hash.replace(/^#/,""));
  const authError=hashParams.get("error_description");
  if(authError){setNotice(authError.replace(/\+/g," "));window.history.replaceState({},document.title,window.location.pathname+window.location.search);}
  supabase.auth.getSession().then(({data})=>setSession(data.session));
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,s)=>setSession(s));
  return ()=>subscription.unsubscribe();
 },[]);
 useEffect(()=>{if(isSupabaseConfigured)loadRemotePolls();},[]);
 useEffect(()=>{if(!session?.user?.id){setUnreadCount(0);return;}let active=true;const loadUnread=async()=>{const {data}=await supabase.rpc("get_my_notification_count");if(active)setUnreadCount(Number(data||0));};loadUnread();const channel=supabase.channel("fomo-notifications-"+session.user.id).on("postgres_changes",{event:"*",schema:"public",table:"notifications",filter:"recipient_id=eq."+session.user.id},loadUnread).subscribe();return()=>{active=false;supabase.removeChannel(channel);};},[session?.user?.id]);
 async function loadRemotePolls(){
  setFeedLoading(true);
  try{
   const {data,error}=await supabase.rpc("get_poll_feed");
   if(error){setNotice("Could not load polls: "+error.message);return;}
   const {data:userData}=await supabase.auth.getUser();
   const userIds=[...new Set((data||[]).map(p=>p.user_id))];
   const {data:authors}=userIds.length?await supabase.from("profiles").select("id,display_name").in("id",userIds):{data:[]};
   const authorNames=new Map((authors||[]).map(profile=>[profile.id,profile.display_name]));
   const mapped=(data||[]).map(p=>({
    id:p.id,userId:p.user_id,question:p.question,category:p.category,mediaUrl:p.media_url||null,
    a:p.option_a_label,b:p.option_b_label,
    optionA:p.option_a_id,optionB:p.option_b_id,
    votesA:Number(p.votes_a||0),votesB:Number(p.votes_b||0),
    voted:p.my_option_id?(p.my_option_id===p.option_a_id?"a":"b"):null,
    author:p.user_id===userData?.user?.id?"You":(authorNames.get(p.user_id)||"FOMO Member")
   }));
   setPolls(mapped);
  }finally{setFeedLoading(false);}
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
  if(authMode==="signup"&&!result.data.session){setPendingConfirmation(true);setEmailOtp("");flash("Verification code sent. Check your email.");}
  else{setAuthOpen(false);setEmail("");setPassword("");setPendingConfirmation(false);setEmailOtp("");flash("You are signed in.");}
 }
 async function verifyEmailOtp(e){
  e.preventDefault();
  if(!/^\d{8}$/.test(emailOtp)){flash("Enter the 8-digit verification code.");return;}
  setBusy(true);
  const {data,error}=await supabase.auth.verifyOtp({email:email.trim(),token:emailOtp.trim(),type:"signup"});
  setBusy(false);
  if(error){flash(error.message);return;}
  setPendingConfirmation(false);setEmailOtp("");setPassword("");setAuthMode("login");
  if(data.session){setAuthOpen(false);setEmail("");flash("Email verified successfully. You are now logged in.");}
  else flash("Email verified successfully. Please login.");
 }
 async function resendConfirmation(){
  if(!email){flash("Enter your email address first.");return;}
  setBusy(true);
  const {error}=await supabase.auth.resend({type:"signup",email:email.trim()});
  setBusy(false);
  if(error)flash(error.message);else{setEmailOtp("");flash("A new 8-digit verification code has been sent.");}
 }
 async function handleLogout(){const {error}=await supabase.auth.signOut();if(error)flash(error.message);else flash("Logged out.");}
 async function handleVote(poll,choice){
  if(isSupabaseConfigured){
   if(!session){setAuthMode("login");setAuthOpen(true);flash("Log in to vote.");return;}
   const {error}=await supabase.rpc("cast_vote",{p_poll_id:poll.id,p_option_id:choice==="a"?poll.optionA:poll.optionB});
   if(error){flash(error.message);return;} await loadRemotePolls();flash("Your vote is recorded.");
  }else{setPolls(voteLocalPoll(polls,poll.id,choice));flash("Preview vote saved in this browser.");}
 }
 function handlePollMediaSelect(e){const file=e.target.files?.[0]||null;if(file){const isVideo=file.type.startsWith("video/");const max=isVideo?50*1024*1024:8*1024*1024;if(!(isVideo||file.type.startsWith("image/"))){flash("Please select an image or video.");e.target.value="";return;}if(file.size>max){flash(isVideo?"Video must be 50 MB or smaller.":"Photo must be 8 MB or smaller.");e.target.value="";return;}}setMediaFile(file);}
 async function handleCreate(e){
  e.preventDefault();if(question.trim().length<8||!a.trim()||!b.trim())return;
  if(isSupabaseConfigured){
   if(!session){setAuthMode("login");setAuthOpen(true);flash("Log in to create a poll.");return;}
   setBusy(true);
   let uploadedPath=null,mediaUrl=null;
   if(mediaFile){
    const ext=(mediaFile.name.split(".").pop()||"bin").toLowerCase();
    uploadedPath=session.user.id+"/"+crypto.randomUUID()+"."+ext;
    const {error:uploadError}=await supabase.storage.from("poll-media").upload(uploadedPath,mediaFile,{contentType:mediaFile.type,upsert:false});
    if(uploadError){setBusy(false);flash("Media upload failed: "+uploadError.message);return;}
    mediaUrl=supabase.storage.from("poll-media").getPublicUrl(uploadedPath).data.publicUrl;
   }
   const {data:newPollId,error}=await supabase.rpc("create_poll",{p_question:question.trim(),p_option_a:a.trim(),p_option_b:b.trim(),p_category:pollCategory,p_language:lang});
   if(error){if(uploadedPath)await supabase.storage.from("poll-media").remove([uploadedPath]);setBusy(false);flash(error.message);return;}
   if(mediaUrl){
    const {error:mediaError}=await supabase.from("polls").update({media_url:mediaUrl}).eq("id",newPollId).eq("user_id",session.user.id);
    if(mediaError){setBusy(false);flash("Poll created, but media could not be attached: "+mediaError.message);await loadRemotePolls();return;}
   }
   setBusy(false);await loadRemotePolls();
  }else{setPolls(createLocalPoll(polls,{question:question.trim(),a:a.trim(),b:b.trim(),category:pollCategory}));}
  setQuestion("");setA("");setB("");setMediaFile(null);setShowCreate(false);flash("Poll published.");
 }
 const cats=["all","fashion","food","tech","lifestyle","local"];
 if(publicProfileId)return <PublicProfile userId={publicProfileId} session={session} onClose={()=>{setPublicProfileId(null);if(window.location.hash.startsWith("#/u/"))window.location.hash="";}} onAuth={()=>{setPublicProfileId(null);window.location.hash="";setAuthMode("login");setAuthOpen(true);}} onNavigate={id=>{setPublicProfileId(id);window.location.hash="/u/"+id;}}/>;
 return <div className="shell"><header className="topbar"><a className="brand" href="#">FOMO<span>.</span></a><div className="actions">{session&&<button className="notification-bell" onClick={()=>setNotificationsOpen(true)} aria-label="Notifications">♧{unreadCount>0&&<span>{unreadCount>99?"99+":unreadCount}</span>}</button>}<select aria-label="Language" value={lang} onChange={e=>setLang(e.target.value)}><option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option></select>{session?<button className="userbtn" onClick={()=>setProfileOpen(true)} title="Open profile">{(session.user.email||"U")[0].toUpperCase()}</button>:<button className="userbtn" onClick={()=>{setAuthMode("login");setAuthOpen(true)}}>U</button>}</div></header>
 <main><section className="hero"><div className="eyebrow"><i/> INDIA'S COMMUNITY DECISION SPACE</div><h1>{t.tag.split(".")[0]}<br/><em>{lang==="en"?"Everyone's Verdict.":t.tag.split(".").slice(1).join(".").trim()}</em></h1><p>Ask a question. Cast your vote. Discover what people across India think.</p><button className="primary" onClick={()=>setShowCreate(true)}>＋ {t.create}</button></section>
 <section className="section-head"><div><div className="eyebrow">COMMUNITY PULSE</div><h2>{t.trending}</h2></div><span className="pill">{isSupabaseConfigured?"Live database":"Preview"}</span></section>
 <nav className="chips">{cats.map(c=><button key={c} className={category===c?"chip active":"chip"} onClick={()=>setCategory(c)}>{t[c]||c}</button>)}</nav>
 {notice&&<div className="notice" role="status">{notice}</div>}<div className="poll-list">{feedLoading?<div className="empty">Loading community polls…</div>:visible.length===0&&<div className="empty">{t.empty}</div>}{visible.map(p=><Poll key={p.id} p={p} t={t} vote={handleVote} session={session} openCommentsRequest={openCommentsRequest} onAuth={()=>{setAuthMode("login");setAuthOpen(true);}} openProfile={id=>{setPublicProfileId(id);window.location.hash="/u/"+id;}}/>)}</div>
 {!isSupabaseConfigured&&<p className="demo">{t.demo}</p>}</main>
 <footer><b>FOMO<span>.</span></b><span>Built for opinions, not outrage.</span><span>© 2026 FOMO Concept</span></footer>
 {publicProfileId&&<PublicProfile userId={publicProfileId} session={session} onClose={()=>{setPublicProfileId(null);if(window.location.hash.startsWith("#/u/"))window.location.hash="";}} onAuth={()=>{setPublicProfileId(null);window.location.hash="";setAuthMode("login");setAuthOpen(true);}} onNavigate={id=>{setPublicProfileId(id);window.location.hash="/u/"+id;}}/>}
 {notificationsOpen&&session&&<NotificationCenter session={session} onClose={()=>setNotificationsOpen(false)} onOpen={item=>{setNotificationsOpen(false);if(item.type==="follow"){setPublicProfileId(item.actorId);window.location.hash="/u/"+item.actorId;}else{setCategory("all");setOpenCommentsRequest(item.commentId?{pollId:item.pollId,commentId:item.commentId,token:Date.now()}:null);window.setTimeout(()=>{const el=document.getElementById("poll-"+item.pollId);el?.scrollIntoView({behavior:"smooth",block:"center"});},150);}}}/>}
 {profileOpen&&session&&<ProfilePanel session={session} onClose={()=>setProfileOpen(false)} onLogout={async()=>{await handleLogout();setProfileOpen(false);}} onViewProfile={()=>{setProfileOpen(false);setPublicProfileId(session.user.id);window.location.hash="/u/"+session.user.id;}}/>}
 <nav className="fomo-dock" aria-label="Main navigation"><button className="dock-item" aria-label="Go to feed" onClick={()=>window.scrollTo({top:0,behavior:"smooth"})}><span className="dock-symbol">⌂</span><small>Feed</small></button><button className="dock-create" aria-label="Create a post" onClick={()=>setShowCreate(true)}><span className="dock-create-core">＋</span><small>Create</small></button><button className="dock-item" aria-label="Notifications" onClick={()=>session?setNotificationsOpen(true):(setAuthMode("login"),setAuthOpen(true))}><span className="dock-symbol">♧{unreadCount>0&&<i className="dock-dot"/>}</span><small>Activity</small></button><button className="dock-item" aria-label="Profile" onClick={()=>session?setProfileOpen(true):(setAuthMode("login"),setAuthOpen(true))}><span className="dock-symbol">◉</span><small>Profile</small></button></nav>
 {showCreate&&<div className="backdrop composer-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setShowCreate(false)}><form className="modal composer-modal" onSubmit={handleCreate}>
 <div className="composer-topline"><div><div className="eyebrow">FOMO / CREATE</div><span className="composer-status"><i/> COMMUNITY POST</span></div><button type="button" className="close composer-close" onClick={()=>setShowCreate(false)} aria-label="Close">×</button></div>
 <div className="composer-heading"><div><h2>Create a poll</h2><p>Start a conversation. Let India decide.</p></div><div className="composer-orb"><span>＋</span><i/></div></div>
 <div className="composer-progress"><span/></div>
 <section className="composer-section"><div className="composer-section-title"><b>01</b><span>Your question</span><small>{question.length}/180</small></div><label className="composer-question"><textarea value={question} onChange={e=>setQuestion(e.target.value)} minLength="8" maxLength="180" required placeholder="What do you want the community to decide?"/></label></section>
 <section className="composer-section"><div className="composer-section-title"><b>02</b><span>Choose the options</span><small>Two choices</small></div><div className="composer-options"><label className="composer-option"><span className="option-index">A</span><input value={a} onChange={e=>setA(e.target.value)} maxLength="80" required placeholder="First option"/></label><label className="composer-option"><span className="option-index">B</span><input value={b} onChange={e=>setB(e.target.value)} maxLength="80" required placeholder="Second option"/></label></div></section>
 <section className="composer-section"><div className="composer-section-title"><b>03</b><span>Add media</span><small>Optional</small></div><div className="composer-media-grid"><label className="composer-media-tile"><span>▧</span><b>Take photo</b><small>Use camera</small><input type="file" accept="image/*" capture="environment" onChange={handlePollMediaSelect}/></label><label className="composer-media-tile"><span>◉</span><b>Record video</b><small>Capture a moment</small><input type="file" accept="video/*" capture="environment" onChange={handlePollMediaSelect}/></label><label className="composer-media-tile"><span>▤</span><b>Gallery</b><small>Choose a file</small><input id="poll-media-input" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" onChange={handlePollMediaSelect}/></label></div><p className="composer-media-note">Photo up to 8 MB · Video up to 50 MB</p>{mediaFile&&<div className="poll-media-selected">{mediaFile.name}<button type="button" className="textbtn" onClick={()=>{setMediaFile(null);document.querySelectorAll(".composer-media-tile input[type=file]").forEach(el=>el.value="");}}>Remove</button></div>}</section>
 <section className="composer-bottom"><label className="composer-category"><span>Category</span><select value={pollCategory} onChange={e=>setPollCategory(e.target.value)}>{cats.filter(c=>c!=="all").map(c=><option key={c} value={c}>{t[c]}</option>)}</select></label><button className="primary composer-publish" disabled={busy||question.trim().length<8||!a.trim()||!b.trim()} type="submit">{busy?"Publishing…": "Publish poll"} <span>↗</span></button></section>
 <div className="composer-footnote"><span>✦</span> Keep it clear. Keep it respectful. Let the votes speak.</div>
 </form></div>}
 {authOpen&&<div className="backdrop" onMouseDown={e=>e.target===e.currentTarget&&setAuthOpen(false)}><form className="modal authmodal" onSubmit={pendingConfirmation?verifyEmailOtp:handleAuth}><button type="button" className="close" onClick={()=>setAuthOpen(false)}>×</button><div className="eyebrow">JOIN THE COMMUNITY</div>{pendingConfirmation?<><h2>Verify your email</h2><p>We sent a 8-digit verification code to <strong>{email}</strong>. Enter it below to verify your account.</p><label>8-digit OTP<input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{8}" maxLength="8" value={emailOtp} onChange={e=>setEmailOtp(e.target.value.replace(/\D/g,"").slice(0,8))} required placeholder="Enter verification code"/></label><button className="primary full" disabled={busy||emailOtp.length!==8}>{busy?"Please wait…":"Verify email"}</button><button type="button" className="textbtn" disabled={busy} onClick={resendConfirmation}>Resend OTP</button></>:<><h2>{authMode==="login"?t.login:t.signup}</h2><p>{t.authNote}</p><label>{t.email}<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>{t.password}<input type="password" autoComplete={authMode==="login"?"current-password":"new-password"} minLength="8" value={password} onChange={e=>setPassword(e.target.value)} required/></label><button className="primary full" disabled={busy}>{busy?"Please wait…":authMode==="login"?t.login:t.signup}</button><button type="button" className="textbtn" onClick={()=>setAuthMode(authMode==="login"?"signup":"login")}>{authMode==="login"?"New here? Create an account":"Already have an account? Log in"}</button></>}</form></div>}
 </div>;
}
function Poll({p,t,vote,openProfile,session,onAuth,openCommentsRequest}){const total=p.votesA+p.votesB,pa=total?Math.round(p.votesA/total*100):0,pb=100-pa,voted=!!p.voted;return <article className="card" id={"poll-"+p.id}><div className="meta"><span className="cat">{p.category}</span><button className="author-link" onClick={()=>p.userId&&openProfile(p.userId)}>by {p.author||"Community"}</button></div><h3>{p.question}</h3>{p.mediaUrl&&(p.mediaUrl.match(/\.(mp4|webm|mov)(\?|$)/i)?<video className="poll-media" src={p.mediaUrl} controls playsInline preload="metadata"/>:<img className="poll-media" src={p.mediaUrl} alt="Poll attachment" loading="lazy"/>)}<div className="options"><button disabled={voted} className={p.voted==="a"?"option selected":"option"} onClick={()=>vote(p,"a")}><span>{p.a}</span>{voted&&<b>{pa}%</b>}</button><button disabled={voted} className={p.voted==="b"?"option selected":"option"} onClick={()=>vote(p,"b")}><span>{p.b}</span>{voted&&<b>{pb}%</b>}</button></div><div className="track"><i style={{width:pa+"%"}}/></div><div className="foot"><span>{total.toLocaleString()} {t.votes}</span><span>{voted?t.voted:t.vote}</span></div><PollEngagement pollId={p.id} session={session} onAuth={onAuth} openRequest={openCommentsRequest}/></article>}
