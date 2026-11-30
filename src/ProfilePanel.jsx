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
 const [file,setFile]=useState(null);\n const [previewUrl,setPreviewUrl]=useState("");\n const [cropZoom,setCropZoom]=useState(1);\n const [cropX,setCropX]=useState(0);\n const [cropY,setCropY]=useState(0);

 useEffect(()=>{loadProfile();},[session.user.id]);\n useEffect(()=>{if(!file){setPreviewUrl("");return;}const reader=new FileReader();reader.onload=()=>setPreviewUrl(String(reader.result||""));reader.readAsDataURL(file);return()=>reader.abort();},[file]);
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
   let croppedFile=file;
   try{
    const image=new Image();image.src=previewUrl;await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;});
    const side=Math.min(image.naturalWidth,image.naturalHeight)/cropZoom;
    const sx=Math.max(0,Math.min(image.naturalWidth-side,(image.naturalWidth-side)/2+cropX*(image.naturalWidth-side)/2));
    const sy=Math.max(0,Math.min(image.naturalHeight-side,(image.naturalHeight-side)/2+cropY*(image.naturalHeight-side)/2));
    const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
    canvas.getContext("2d").drawImage(image,sx,sy,side,side,0,0,512,512);
    croppedFile=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(new File([blob],"profile.jpg",{type:"image/jpeg"})):reject(new Error("Crop failed")),"image/jpeg",.9));
   }catch{setSaving(false);setMessage("Could not crop this image. Please choose another photo.");return;}
   const path=session.user.id+"/avatar-"+Date.now()+".jpg";
   const {error:uploadError}=await supabase.storage.from("avatars").upload(path,croppedFile,{upsert:true,contentType:"image/jpeg"});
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
    <div className="profile-avatar-editor">
     <div className="profile-avatar-row">
      {previewUrl?<div className="profile-crop-preview"><img src={previewUrl} alt="Crop preview" style={{transform:`translate(${cropX*18}px,${cropY*18}px) scale(${cropZoom})`}}/></div>:avatarUrl?<img className="profile-avatar" src={avatarUrl} alt="Profile"/>:<div className="profile-avatar profile-avatar-fallback">{initials}</div>}
      <div className="avatar-upload-wrap"><label className="avatar-upload"><span>＋</span> Choose photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{setFile(e.target.files?.[0]||null);setCropZoom(1);setCropX(0);setCropY(0);}}/></label><span className="profile-hint">JPG, PNG or WebP · Max 2 MB</span></div>
     </div>
     {previewUrl&&<div className="profile-crop-controls"><div className="profile-crop-title"><b>Adjust your photo</b><small>Zoom and reposition your image</small></div><label>Zoom <input type="range" min="1" max="3" step=".05" value={cropZoom} onChange={e=>setCropZoom(Number(e.target.value))}/></label><label>Horizontal <input type="range" min="-1" max="1" step=".05" value={cropX} onChange={e=>setCropX(Number(e.target.value))}/></label><label>Vertical <input type="range" min="-1" max="1" step=".05" value={cropY} onChange={e=>setCropY(Number(e.target.value))}/></label><button type="button" className="textbtn" onClick={()=>{setFile(null);setCropZoom(1);setCropX(0);setCropY(0);}}>Cancel photo</button></div>}
    </div>}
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
