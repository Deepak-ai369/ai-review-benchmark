// Replaces the POST /api/tutor/turn fetch wrapper and response validation.
import {GLYPHS} from '../types/activeTutor';
import type {Diagram,Explain,Scene,State,Message,Turn,Setup,Input,Session,HistoryEntry,Plan,Brief} from '../types/activeTutor';
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const str=(x:unknown,n=200):x is string=>typeof x==='string'&&x.length<=n;
const nonempty=(x:unknown,n=200):x is string=>str(x,n)&&x.trim().length>0;
const integer=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isInteger(x)&&x>=min&&x<=max;
const array=(x:unknown,n:number,max:number):x is string[]=>Array.isArray(x)&&x.length===n&&x.every(v=>nonempty(v,max));
const id=(x:unknown)=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,20}$/.test(x);
export function validDiagram(d:unknown):d is Diagram {
  if(!record(d))return false;
  if(d.layout==='plot')return nonempty(d.xLabel,28)&&nonempty(d.yLabel,28)&&['line','points'].includes(String(d.mode))&&Array.isArray(d.points)&&d.points.length>=2&&d.points.length<=16&&d.points.every((p:unknown)=>Array.isArray(p)&&p.length===2&&p.every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e6));
  if(d.layout==='circuit')return nonempty(d.battery,24)&&nonempty(d.loadLabel,24)&&['bulb','resistor'].includes(String(d.load))&&['open','closed','none'].includes(String(d.switch));
  if(!['focus','sequence','cycle','compare'].includes(String(d.layout))||!Array.isArray(d.nodes)||!Array.isArray(d.links)||d.nodes.length<2||d.nodes.length>5||d.links.length>5)return false;
  const nodes=d.nodes,links=d.links;
  if(!nodes.every(n=>record(n)&&id(n.id)&&GLYPHS.includes(n.kind as typeof GLYPHS[number])&&nonempty(n.label,32)&&(n.note===undefined||str(n.note,36))))return false;
  const ids=new Set(nodes.map(n=>n.id));
  return ids.size===nodes.length&&links.every(l=>record(l)&&ids.has(l.from)&&ids.has(l.to)&&l.from!==l.to&&(l.label===undefined||str(l.label,22)));
}
export function validExplain(e:unknown):e is Explain{return record(e)&&nonempty(e.idea,240)&&nonempty(e.why,260)&&nonempty(e.example,320)&&nonempty(e.mistake,200);}
export function validScene(s:unknown):s is Scene{return record(s)&&nonempty(s.caption,125)&&validDiagram(s.diagram)&&(s.explain===undefined||validExplain(s.explain));}
export function validState(s:unknown):s is State {
  return record(s)&&s.version===2&&nonempty(s.topic)&&nonempty(s.goal)&&['New to this','Know the basics','Comfortable'].includes(String(s.level))&&['auto','en','hi','hinglish'].includes(String(s.language))&&array(s.plan,3,70)&&array(s.criteria,2,200)&&['CHECKPOINT','DRAW','TRANSFER','COMPLETE','PAUSED'].includes(String(s.phase))&&integer(s.checkpoint,0,1)&&Array.isArray(s.passed)&&s.passed.length===2&&s.passed.every(v=>typeof v==='boolean')&&[null,'sketch','description'].includes(s.representation as null|'sketch'|'description')&&typeof s.transfer==='boolean'&&integer(s.attempts,0,1000)&&integer(s.revision,1,10000)&&str(s.lastQuestion)&&str(s.drawingTask)&&str(s.lastFeedback,160);
}
// The plan shown before the lesson: three steps and the artifact they end with.
export function validPlan(p:unknown):p is Plan {
  return record(p)&&nonempty(p.title,70)&&nonempty(p.goal,150)&&nonempty(p.subject,40)&&array(p.steps,3,70)&&nonempty(p.artifact,100);
}
// The brief is echoed back with the accepted plan, so it is checked here too.
export function validBrief(b:unknown):b is Brief {
  if(!record(b)||!record(b.firstLesson))return false;
  const f=b.firstLesson;
  return nonempty(b.title,70)&&nonempty(b.goal,150)&&nonempty(b.subject,40)&&str(b.learnerWants,100)&&str(b.priorKnowledge,120)&&nonempty(f.focus,120)&&array(f.covers,3,70)&&nonempty(f.artifact,100)&&Array.isArray(b.outcomes)&&b.outcomes.length===3&&b.outcomes.every(o=>nonempty(o,90))&&Array.isArray(b.outOfScope)&&b.outOfScope.length>0&&b.outOfScope.every(o=>nonempty(o,50));
}
export function validMessage(m:unknown):m is Message {
  if(!record(m))return false;
  if(m.kind==='batch')return Array.isArray(m.scenes)&&[2,3].includes(m.scenes.length)&&m.scenes.every(validScene)&&(m.feedback===undefined||str(m.feedback,160));
  if(m.kind==='help')return (m.scene!==undefined&&validScene(m.scene))||(m.feedback!==undefined&&nonempty(m.feedback,160))||(m.answer!==undefined&&nonempty(m.answer,1400));
  if(!nonempty(m.feedback,160))return false;
  if(m.kind==='reteach')return validScene(m.scene);
  if(m.kind==='recap')return validScene(m.scene)&&array(m.nextSteps,3,100);
  return ['draw','transfer','safety'].includes(String(m.kind));
}
const provider=(p:unknown):p is Turn['provider']=>record(p)&&nonempty(p.id,30)&&nonempty(p.model,100);
export function validSession(s:unknown):s is Session {
  if(!record(s)||!nonempty(s.id,100)||!validState(s.state)||!validMessage(s.message)||s.message.kind==='help'||!provider(s.provider)||!integer(s.cursor,0,3)||typeof s.updated!=='number')return false;
  if(s.message.kind==='batch'&&s.cursor>s.message.scenes.length)return false;
  if(s.help!==undefined&&(!validMessage(s.help)||s.help.kind!=='help'))return false;
  // Restore only well-formed bounded sketches; corrupt local data is ignored.
  if(s.drawing!==undefined){const d=s.drawing;if(!record(d)||!Array.isArray(d.strokes)||!Array.isArray(d.nodes)||!Array.isArray(d.edges)||d.strokes.length>40||d.nodes.length>12||d.edges.length>20||!d.strokes.every(st=>Array.isArray(st)&&st.length<=250&&st.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>integer(v,0,1000))))||!d.nodes.every(n=>record(n)&&id(n.id)&&str(n.label,48)&&integer(n.x,0,1000)&&integer(n.y,0,1000))||!d.edges.every(e=>record(e)&&id(e.from)&&id(e.to)&&str(e.label,48)))return false;}
  if(s.log!==undefined&&(!Array.isArray(s.log)||s.log.length>8||!s.log.every((e:unknown)=>record(e)&&['student','tutor'].includes(String(e.role))&&nonempty(e.text,400))))return false;
  if(s.notebook!==undefined&&(!Array.isArray(s.notebook)||s.notebook.length>30||!s.notebook.every(validScene)))return false;
  return s.description===undefined||str(s.description,2000);
}
export async function tutorTurn(args:{input:Input;state?:State;setup?:Setup;providerId?:'gemini'|'groq';history?:HistoryEntry[]},signal?:AbortSignal):Promise<Turn> {
  const history=(args.history||[]).slice(-6);
  const response=await fetch('/api/tutor/turn',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...args.setup,state:args.state,input:args.input,providerId:args.providerId||'gemini',...(history.length?{history}:{})}),signal});
  let value:unknown;try{value=await response.json();}catch{throw new Error('The server did not return a lesson response.');}
  if(!response.ok)throw new Error(record(value)&&typeof value.error==='string'?value.error:'The tutor is unavailable.');
  if(!record(value)||!validState(value.state)||!validMessage(value.message)||!provider(value.provider))throw new Error('Unexpected lesson format. Your lesson is unchanged.');
  if(args.state&&value.state.revision!==args.state.revision+1)throw new Error('Outdated tutor response.');
  return {state:value.state,message:value.message,provider:value.provider};
}

// The planning step: the learner's words become a plan, and no lesson is
// generated until they accept it.
export async function tutorPlan(setup:Setup,signal?:AbortSignal):Promise<{plan:Plan;brief:Brief;provider:Turn['provider']}> {
  const response=await fetch('/api/tutor/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(setup),signal});
  let value:unknown;try{value=await response.json();}catch{throw new Error('The server did not return a plan.');}
  if(!response.ok)throw new Error(record(value)&&typeof value.error==='string'?value.error:'The tutor is unavailable.');
  if(!record(value)||!validPlan(value.plan)||!validBrief(value.brief)||!provider(value.provider))throw new Error('Unexpected plan format. Nothing was started.');
  return {plan:value.plan,brief:value.brief,provider:value.provider};
}
