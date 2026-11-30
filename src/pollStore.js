const KEY = "fomo-preview-polls-v1";
export function getPolls(seed) {
  try { const saved = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(saved) && saved.length ? saved : seed; }
  catch { return seed; }
}
function persist(polls) { try { localStorage.setItem(KEY, JSON.stringify(polls)); } catch {} }
export function votePoll(polls,id,choice) {
  const next=polls.map(p=>p.id!==id||p.voted?p:{...p,votesA:p.votesA+(choice==="a"?1:0),votesB:p.votesB+(choice==="b"?1:0),voted:choice});
  persist(next); return next;
}
export function createPoll(polls,input) {
  const next=[{id:crypto.randomUUID(),...input,votesA:0,votesB:0,voted:null,author:"You"},...polls];
  persist(next); return next;
}