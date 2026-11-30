import React,{useEffect,useState} from "react";
import {supabase} from "./supabase.js";

export default function PublicProfile({userId,session,onClose,onAuth}){
 const [profile,setProfile]=useState(null),[followers,setFollowers]=useState(0),[following,setFollowing]=useState(0);
 const [isFollowing,setIsFollowing]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [listType,setListType]=useState(null),[people,setPeople]=useState([]),[listLoading,setListLoading]=useState(false);
 const isOwn=session?.user?.id===userId;
 useEffect(()=>{load();},[userId,session?.user?.id]);
 async function load(){
  setLoading(true);setMessage("");
  const [p,f1,f2,relation]=await Promise.all([
   supabase.from("profiles").select("id,display_name,username,bio,avatar_url").eq("id",userId).single(),
   supabase.from("follows").select("id",{count:"exact",head:true}).eq("following_id",userId),
   supabase.from("follows").select("id",{count:"exact",head:true}).eq("follower_id",userId),
   session?.user?.id&&!isOwn?supabase.from("follows").select("id").eq("follower_id",session.user.id).eq("following_id",userId).maybeSingle():Promise.resolve({data:null,error:null})
  ]);
  if(p.error)setMessage("Could not load this profile.");else setProfile(p.data);
  setFollowers(f1.count||0);setFollowing(f2.count||0);setIsFollowing(!!relation.data);setLoading(false);
 }
 async function openPeople(type){
  setListType(type);setListLoading(true);setPeople([]);
  const column=type==="followers"?"following_id":"follower_id";
  const other=type==="followers"?"follower_id":"following_id";
  const {data,error}=await supabase.from("follows").select(other).eq(column,userId).order("created_at",{ascending:false});
  if(error){setMessage(error.message);setListLoading(false);return;}
  const ids=(data||[]).map(x=>x[other]);
  if(!ids.length){setPeople([]);setListLoading(false);return;}
  const result=await supabase.from("profiles").select("id,display_name,username,avatar_url").in("id",ids);
  const ordered=new Map((result.data||[]).map(p=>[p.id,p]));
  setPeople(ids.map(id=>ordered.get(id)).filter(Boolean));setListLoading(false);
 }
 async function toggleFollow(){
  if(!session){onAuth();return;}
  setBusy(true);setMessage("");
  const result=isFollowing?await supabase.from("follows").delete().eq("follower_id",session.user.id).eq("following_id",userId):await supabase.from("follows").insert({follower_id:session.user.id,following_id:userId});
  setBusy(false);if(result.error){setMessage(result.error.message);return;}
  setIsFollowing(!isFollowing);setFollowers(n=>n+(isFollowing?-1:1));
 }
 const name=profile?.display_name||"FOMO Member",initials=name.slice(0,1).toUpperCase();
 return <main className="public-profile-page">
  <div className="public-profile-toolbar"><button className="textbtn" onClick={onClose}>← Back to FOMO</button><span className="eyebrow">FOMO COMMUNITY</span></div>
  <section className="public-profile-content">
   {loading?<div className="empty">Loading profile…</div>:profile&&<>
    <div className="public-profile-head">
     {profile.avatar_url?<img className="public-avatar" src={profile.avatar_url} alt=""/>:<div className="public-avatar public-avatar-fallback">{initials}</div>}
     <div className="public-profile-name"><h1 id="public-profile-title">{name}</h1><span>@{profile.username||"member"}</span></div>
    </div>
    <p className="public-bio">{profile.bio||"No bio added yet."}</p>
    <div className="social-stats">
     <button onClick={()=>openPeople("followers")}><b>{followers}</b><span>Followers</span></button>
     <button onClick={()=>openPeople("following")}><b>{following}</b><span>Following</span></button>
    </div>
    {!isOwn&&<button className={isFollowing?"follow-button following":"primary full"} disabled={busy} onClick={toggleFollow}>{busy?"Please wait…":isFollowing?"Following · Unfollow":"＋ Follow"}</button>}
    <div className="profile-posts-heading"><h2>Polls</h2><span>Public activity</span></div>
    <p className="profile-posts-empty">User profile and social connections</p>
   </>}
   {message&&<div className="notice">{message}</div>}
  </section>
  {listType&&<div className="backdrop" onMouseDown={e=>e.target===e.currentTarget&&setListType(null)}><section className="modal people-modal"><button className="close" onClick={()=>setListType(null)}>×</button><h2>{listType==="followers"?"Followers":"Following"}</h2>{listLoading?<div className="empty">Loading…</div>:people.length===0?<div className="empty">No {listType} yet.</div>:people.map(person=><button className="person-row" key={person.id} onClick={()=>{setListType(null);onClose();window.location.hash="/u/"+person.id;window.dispatchEvent(new HashChangeEvent("hashchange"));}}>{person.avatar_url?<img src={person.avatar_url} alt=""/>:<span className="person-initial">{(person.display_name||"F").slice(0,1).toUpperCase()}</span>}<span><b>{person.display_name}</b><small>@{person.username||"member"}</small></span></button>)}</section></div>}
 </main>;
}
