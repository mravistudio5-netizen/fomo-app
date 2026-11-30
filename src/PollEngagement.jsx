import React,{useCallback,useEffect,useState} from "react";
import {supabase} from "./supabase.js";

export default function PollEngagement({pollId,session,onAuth,openRequest}){
 const [likes,setLikes]=useState(0),[commentCount,setCommentCount]=useState(0),[liked,setLiked]=useState(false);
 const [comments,setComments]=useState([]),[profiles,setProfiles]=useState({}),[commentLikes,setCommentLikes]=useState({}),[likingId,setLikingId]=useState(null),[expanded,setExpanded]=useState(false);
 const [draft,setDraft]=useState(""),[replyTo,setReplyTo]=useState(null),[replyDraft,setReplyDraft]=useState("");
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const loadCounts=useCallback(async()=>{
  const {data,error}=await supabase.rpc("get_poll_engagement",{p_poll_id:pollId});
  if(!error&&data?.[0]){setLikes(Number(data[0].likes_count||0));setCommentCount(Number(data[0].comments_count||0));setLiked(!!data[0].my_liked);}
 },[pollId]);
 const loadComments=useCallback(async()=>{
  const {data,error}=await supabase.from("comments").select("id,poll_id,user_id,body,parent_comment_id,created_at").eq("poll_id",pollId).order("created_at",{ascending:true});
  if(error){setNotice(error.message);return;}
  const ids=[...new Set((data||[]).map(c=>c.user_id))];
  const {data:people}=ids.length?await supabase.from("profiles").select("id,display_name,username,avatar_url").in("id",ids):{data:[]};
  const map={};(people||[]).forEach(p=>map[p.id]=p);
  setProfiles(map);setComments(data||[]);
  const {data:stats}=await supabase.rpc("get_comment_like_stats",{p_poll_id:pollId});
  const likeMap={};(stats||[]).forEach(x=>likeMap[x.comment_id]={count:Number(x.likes_count||0),liked:!!x.my_liked});
  setCommentLikes(likeMap);
 },[pollId]);
 useEffect(()=>{loadCounts();},[loadCounts]);
 useEffect(()=>{if(expanded)loadComments();},[expanded,loadComments]);
 useEffect(()=>{if(openRequest?.pollId===pollId)setExpanded(true);},[openRequest?.token,pollId]);
 useEffect(()=>{if(!expanded||!openRequest?.commentId||openRequest.pollId!==pollId)return;const target=document.getElementById("comment-"+openRequest.commentId);if(target)target.scrollIntoView({behavior:"smooth",block:"center"});},[expanded,comments,openRequest?.token,pollId]);
 async function toggleLike(){
  if(!session){onAuth();return;}
  setBusy(true);setNotice("");
  const result=liked
   ?await supabase.from("poll_likes").delete().eq("poll_id",pollId).eq("user_id",session.user.id)
   :await supabase.from("poll_likes").insert({poll_id:pollId,user_id:session.user.id});
  setBusy(false);
  if(result.error){setNotice(result.error.message);return;}
  setLiked(!liked);setLikes(n=>n+(liked?-1:1));
 }
 async function addComment(parentId=null){
  if(!session){onAuth();return;}
  const body=(parentId?replyDraft:draft).trim();if(!body)return;
  setBusy(true);setNotice("");
  const {error}=await supabase.rpc("add_poll_comment",{p_poll_id:pollId,p_body:body,p_parent_comment_id:parentId});
  setBusy(false);if(error){setNotice(error.message);return;}
  if(parentId){setReplyDraft("");setReplyTo(null);}else setDraft("");
  await Promise.all([loadComments(),loadCounts()]);
 }
 async function toggleCommentLike(commentId){
  if(!session){onAuth();return;}
  if(likingId)return;
  const current=commentLikes[commentId]||{count:0,liked:false};
  setLikingId(commentId);setNotice("");
  const result=current.liked
   ?await supabase.from("comment_likes").delete().eq("comment_id",commentId).eq("user_id",session.user.id)
   :await supabase.from("comment_likes").insert({comment_id:commentId,user_id:session.user.id});
  setLikingId(null);
  if(result.error){setNotice(result.error.message);return;}
  setCommentLikes(prev=>({...prev,[commentId]:{count:Math.max(0,current.count+(current.liked?-1:1)),liked:!current.liked}}));
 }
 async function deleteComment(id){
  const {error}=await supabase.from("comments").delete().eq("id",id).eq("user_id",session?.user?.id);
  if(error){setNotice(error.message);return;}await Promise.all([loadComments(),loadCounts()]);
 }
 const roots=comments.filter(c=>!c.parent_comment_id);
 function commentRow(c,depth=0){
  const person=profiles[c.user_id]||{};
  const handle=person.username||String(person.display_name||"user").toLowerCase().replace(/[^a-z0-9_]/g,"").slice(0,20)||("user"+String(c.user_id||"").replace(/-/g,"").slice(0,8));
  const children=comments.filter(r=>r.parent_comment_id===c.id);
  return <div id={"comment-"+c.id} className={depth?"eng-comment eng-reply":"eng-comment"} key={c.id} style={{"--reply-depth":Math.min(depth,5)}}>
   <div className="eng-comment-main"><div className="eng-comment-author"><b>{person.display_name||"FOMO Member"}</b><span className="eng-comment-handle">@{handle}</span></div><p>{c.body}</p></div>
   <div className="eng-comment-actions">
    <button type="button" className={commentLikes[c.id]?.liked?"eng-comment-liked":"eng-comment-like"} disabled={likingId===c.id} onClick={()=>toggleCommentLike(c.id)}>{commentLikes[c.id]?.liked?"♥":"♡"} {commentLikes[c.id]?.count||0} Like{(commentLikes[c.id]?.count||0)===1?"":"s"}</button>
    <button type="button" className="eng-reply-action" onClick={()=>{setReplyTo(replyTo===c.id?null:c.id);setReplyDraft(replyTo===c.id?"":("@"+handle+" "));}}>Reply</button>
    {session?.user?.id===c.user_id&&<button onClick={()=>deleteComment(c.id)}>Delete</button>}
   </div>
   {replyTo===c.id&&<div className="eng-reply-form"><input value={replyDraft} maxLength={500} onChange={e=>setReplyDraft(e.target.value)} placeholder={"Reply to @"+handle+"…"} /><button disabled={busy||!replyDraft.trim()} onClick={()=>addComment(c.id)}>Send</button></div>}
   {children.map(r=>commentRow(r,depth+1))}
  </div>;
 }
 return <section className="poll-engagement">
  <div className="eng-actions">
   <button className={liked?"eng-liked":""} disabled={busy} onClick={toggleLike}>{liked?"♥":"♡"} {likes} {likes===1?"Like":"Likes"}</button>
   <button onClick={()=>setExpanded(v=>!v)}>◯ {commentCount} {commentCount===1?"Comment":"Comments"}</button>
  </div>
  {expanded&&<div className="eng-comments">
   <div className="eng-comment-list">{roots.length?roots.map(c=>commentRow(c,0)): <span className="eng-muted">No comments yet. Start the conversation.</span>}</div>
   <div className="eng-compose"><input value={draft} maxLength={500} onChange={e=>setDraft(e.target.value)} placeholder="Add a comment…"/><button disabled={busy||!draft.trim()} onClick={()=>addComment()}>Post</button></div>
  </div>}
  {notice&&<div className="eng-notice">{notice}</div>}
 </section>;
}
