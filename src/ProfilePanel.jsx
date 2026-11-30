import React,{useEffect,useState} from "react";
import {supabase} from "./supabase.js";

export default function ProfilePanel({session,onClose,onLogout,onViewProfile}){
 const [profile,setProfile]=useState(null);
 const [displayName,setDisplayName]=useState("");
 const [username,setUsername]=useState("");
 const [bio,setBio]=useState("");
 const [avatarUrl,setAvatarUrl]=useState("");
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [message,setMessage]=useState("");
 const [file,setFile]=useState(null);

 useEffect(()=>{loadProfile();},[session.user.id]);
 async function loadProfile(){
  setLoading(true);
  const {data,error}=await supabase.from("profiles").select("display_name,username,bio,avatar_url").eq("id",session.user.id).single();
  if(error){setMessage(error.message);}
  else{
   setProfile(data);
   setDisplayName(data.display_name||"");
   setUsername(data.username||"");
   setBio(data.bio||"");
   setAvatarUrl(data.avatar_url||"");
  }
  setLoading(false);
 }
 async function saveProfile(e){
  e.preventDefault();
  const cleanUsername=username.trim().toLowerCase();
  if(!/^[a-z0-9_]{3,20}$/.test(cleanUsername)){setMessage("Username must be 3–20 characters: letters, numbers or underscore.");return;}
  if(displayName.trim().length<1||displayName.trim().length>40){setMessage("Display name must be 1–40 characters.");return;}
  setSaving(true);setMessage("");
  let nextAvatar=avatarUrl;
  if(file){
   if(!["image/jpeg","image/png","image/webp"].includes(file.type)){setSaving(false);setMessage("Choose a JPG, PNG or WebP image.");return;}
   if(file.size>2*1024*1024){setSaving(false);setMessage("Profile photo must be 2 MB or smaller.");return;}
   const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
   const path=session.user.id+"/avatar-"+Date.now()+"."+ext;
   const {error:uploadError}=await supabase.storage.from("avatars").upload(path,file,{upsert:true,contentType:file.type});
   if(uploadError){setSaving(false);setMessage(uploadError.message);return;}
   nextAvatar=supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  }
  const {data,error}=await supabase.from("profiles").update({
   display_name:displayName.trim(),username:cleanUsername,bio:bio.trim(),avatar_url:nextAvatar,updated_at:new Date().toISOString()
  }).eq("id",session.user.id).select("display_name,username,bio,avatar_url").single();
  setSaving(false);
  if(error){setMessage(error.code==="23505"?"That username is already taken. Choose another.":error.message);return;}
  setProfile(data);setAvatarUrl(data.avatar_url||"");setFile(null);setMessage("Profile saved successfully.");
 }
 const initials=(displayName||session.user.email||"U").slice(0,1).toUpperCase();
 return <div className="backdrop profile-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}>
  <section className="modal profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-title">
   <button type="button" className="close" onClick={onClose}>×</button>
   <div className="eyebrow">YOUR FOMO IDENTITY</div><h2 id="profile-title">Your profile</h2>
   {loading?<div className="empty">Loading profile…</div>:<form onSubmit={saveProfile}>
    <div className="profile-avatar-row">
     {avatarUrl?<img className="profile-avatar" src={avatarUrl} alt="Profile"/>:<div className="profile-avatar profile-avatar-fallback">{initials}</div>}
     <label className="avatar-upload">Change photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
     <span className="profile-hint">JPG, PNG or WebP · Max 2 MB</span>
    </div>
    <label>Display name<input value={displayName} maxLength="40" onChange={e=>setDisplayName(e.target.value)} required/></label>
    <label>Username<input value={username} maxLength="20" onChange={e=>setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g,"").toLowerCase())} placeholder="yourname" required/><small>Unique · 3–20 letters, numbers or underscores</small></label>
    <label>Bio<textarea value={bio} maxLength="160" onChange={e=>setBio(e.target.value)} placeholder="Tell India a little about yourself…" /><small className="char-count">{bio.length}/160</small></label>
    {message&&<div className="notice" role="status">{message}</div>}
    <button className="primary full" disabled={saving}>{saving?"Saving…":"Save profile"}</button>
   </form>}
   <div className="profile-account"><span>{session.user.email}</span><button type="button" className="textbtn" onClick={onLogout}>Log out</button></div><button type="button" className="textbtn" onClick={onViewProfile}>View public profile →</button>
  </section>
 </div>;
}
