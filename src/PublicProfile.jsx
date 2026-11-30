import React,{useEffect,useState} from "react";
import {supabase} from "./supabase.js";

export default function PublicProfile({userId,session,onClose,onAuth}){
 const [profile,setProfile]=useState(null);
 const [followers,setFollowers]=useState(0);
 const [following,setFollowing]=useState(0);
 const [isFollowing,setIsFollowing]=useState(false);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const isOwn=session?.user?.id===userId;

 useEffect(()=>{load();},[userId,session?.user?.id]);
 async function load(){
  setLoading(true);setMessage("");
  const [p,f1,f2,relation]=await Promise.all([
   supabase.from("profiles").select("id,display_name,username,bio,avatar_url").eq("id",userId).single(),
   supabase.from("follows").select("id",{count:"exact",head:true}).eq("following_id",userId),
   supabase.from("follows").select("id",{count:"exact",head:true}).eq("follower_id",userId),
   session?.user?.id&&!isOwn
    ?supabase.from("follows").select("id").eq("follower_id",session.user.id).eq("following_id",userId).maybeSingle()
    :Promise.resolve({data:null,error:null})
  ]);
  if(p.error)setMessage("Could not load this profile.");
  else setProfile(p.data);
  setFollowers(f1.count||0);setFollowing(f2.count||0);
  setIsFollowing(!!relation.data);setLoading(false);
 }
 async function toggleFollow(){
  if(!session){onAuth();return;}
  setBusy(true);setMessage("");
  const result=isFollowing
   ?await supabase.from("follows").delete().eq("follower_id",session.user.id).eq("following_id",userId)
   :await supabase.from("follows").insert({follower_id:session.user.id,following_id:userId});
  setBusy(false);
  if(result.error){setMessage(result.error.message);return;}
  setIsFollowing(!isFollowing);
  setFollowers(n=>n+(isFollowing?-1:1));
 }
 const name=profile?.display_name||"FOMO Member";
 const initials=name.slice(0,1).toUpperCase();
 return <div className="backdrop profile-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}>
  <section className="modal public-profile-modal" role="dialog" aria-modal="true" aria-labelledby="public-profile-title">
   <button type="button" className="close" onClick={onClose}>×</button>
   <div className="eyebrow">FOMO COMMUNITY MEMBER</div>
   {loading?<div className="empty">Loading profile…</div>:profile&&<>
    <div className="public-profile-head">
     {profile.avatar_url?<img className="public-avatar" src={profile.avatar_url} alt=""/>:<div className="public-avatar public-avatar-fallback">{initials}</div>}
     <div className="public-profile-name"><h2 id="public-profile-title">{name}</h2><span>@{profile.username||"member"}</span></div>
    </div>
    <p className="public-bio">{profile.bio||"No bio added yet."}</p>
    <div className="social-stats">
     <div><b>{followers}</b><span>Followers</span></div>
     <div><b>{following}</b><span>Following</span></div>
    </div>
    {!isOwn&&<button className={isFollowing?"follow-button following":"primary full"} disabled={busy} onClick={toggleFollow}>{busy?"Please wait…":isFollowing?"Following · Unfollow":"＋ Follow"}</button>}
   </>}
   {message&&<div className="notice">{message}</div>}
  </section>
 </div>;
}
