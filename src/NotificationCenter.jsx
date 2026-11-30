import React,{useCallback,useEffect,useState} from "react";
import {supabase} from "./supabase.js";

function timeLabel(value){
 const diff=Math.max(0,Date.now()-new Date(value).getTime());
 const mins=Math.floor(diff/60000);
 if(mins<1)return "Just now";
 if(mins<60)return mins+"m ago";
 const hours=Math.floor(mins/60);
 if(hours<24)return hours+"h ago";
 const days=Math.floor(hours/24);
 return days+"d ago";
}
function messageFor(n,name){
 const actor=name||"Someone";
 if(n.notification_type==="follow")return actor+" started following you";
 if(n.notification_type==="like")return actor+" liked your poll";
 if(n.notification_type==="reply")return actor+" replied to your comment";
 return actor+" commented on your poll";
}
export default function NotificationCenter({session,onClose,onOpen}){
 const [items,setItems]=useState([]),[profiles,setProfiles]=useState({}),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const load=useCallback(async()=>{
  if(!session?.user?.id)return;
  setLoading(true);setError("");
  const {data,error}=await supabase.from("notifications").select("id,actor_id,notification_type,poll_id,comment_id,is_read,created_at").eq("recipient_id",session.user.id).order("created_at",{ascending:false}).limit(50);
  if(error){setError(error.message);setLoading(false);return;}
  const ids=[...new Set((data||[]).map(n=>n.actor_id))];
  const {data:people}=ids.length?await supabase.from("profiles").select("id,display_name,username,avatar_url").in("id",ids):{data:[]};
  const map={};(people||[]).forEach(p=>map[p.id]=p);
  setProfiles(map);setItems(data||[]);setLoading(false);
 },[session?.user?.id]);
 useEffect(()=>{load();},[load]);
 async function markAllRead(){
  const unread=items.filter(n=>!n.is_read).map(n=>n.id);
  if(!unread.length)return;
  const {error}=await supabase.from("notifications").update({is_read:true}).in("id",unread);
  if(error){setError(error.message);return;}
  setItems(current=>current.map(n=>({...n,is_read:true})));
 }
 async function openItem(n){
  if(!n.is_read){
   const {error}=await supabase.from("notifications").update({is_read:true}).eq("id",n.id);
   if(!error)setItems(current=>current.map(item=>item.id===n.id?{...item,is_read:true}:item));
  }
  onOpen({type:n.notification_type,actorId:n.actor_id,pollId:n.poll_id,commentId:n.comment_id});
 }
 return <div className="backdrop notification-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}>
  <section className="modal notification-modal">
   <button className="close" onClick={onClose}>×</button>
   <div className="notification-title-row"><div><div className="eyebrow">FOMO COMMUNITY</div><h2>Notifications</h2></div><button className="textbtn" onClick={markAllRead}>Mark all read</button></div>
   {loading?<div className="empty">Loading notifications…</div>:error?<div className="eng-notice">{error}</div>:items.length===0?<div className="empty">You're all caught up.</div>:<div className="notification-list">
    {items.map(n=>{const person=profiles[n.actor_id]||{};return <button key={n.id} className={n.is_read?"notification-item":"notification-item unread"} onClick={()=>openItem(n)}>
     {person.avatar_url?<img src={person.avatar_url} alt=""/>:<span className="notification-avatar">{(person.display_name||"F").slice(0,1).toUpperCase()}</span>}
     <span className="notification-copy"><b>{messageFor(n,person.display_name)}</b><small>{timeLabel(n.created_at)}</small></span>
     {!n.is_read&&<i/>}
    </button>;})}
   </div>}
  </section>
 </div>;
}
