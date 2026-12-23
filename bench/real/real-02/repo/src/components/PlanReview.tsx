// The plan the learner reads before any lesson exists: three steps in plain
// language and the artifact they will have built by the end. They can rewrite
// any step; the lesson is generated from the plan they accept.
import {useState} from 'react';
import type {FormEvent} from 'react';
import type {Plan} from '../types/activeTutor';

type Props={plan:Plan;busy:boolean;error:string;onStart:(plan:Plan)=>Promise<void>;onBack:()=>void};

export function PlanReview({plan,busy,error,onStart,onBack}:Props){
  const [steps,setSteps]=useState<string[]>(plan.steps);
  const [artifact,setArtifact]=useState(plan.artifact);
  const ready=steps.every(s=>s.trim().length>0)&&artifact.trim().length>0;
  function edit(index:number,value:string){
    setSteps(old=>old.map((s,i)=>i===index?value:s));
  }
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!ready||busy)return;
    void onStart({...plan,steps:steps.map(s=>s.trim()),artifact:artifact.trim()});
  }
  return <section className="sf-setup sf-plan-review">
    <div className="sf-setup-intro">
      <div className="sf-eyebrow">The plan</div>
      <h1>{plan.title}</h1>
      <div className="sf-setup-subtitle">{plan.goal}</div>
    </div>
    <form className="sf-setup-form" onSubmit={submit}>
      <p className="sf-plan-lead">This is how the lesson will go. Rewrite any step you want taught differently, then start.</p>
      <ol className="sf-plan-steps">
        {steps.map((step,i)=><li key={i}>
          <label className="sf-field">Step {i+1}
            <input value={step} maxLength={70} disabled={busy} autoComplete="off" onChange={e=>edit(i,e.target.value)}/>
          </label>
        </li>)}
      </ol>
      <label className="sf-field">By the end you will have built
        <input value={artifact} maxLength={100} disabled={busy} autoComplete="off" onChange={e=>setArtifact(e.target.value)}/>
      </label>
      {error&&<div role="alert" className="sf-error">{error}</div>}
      <button className="sf-primary sf-start" type="submit" disabled={busy||!ready}>
        {busy?<><span className="sf-spinner"/> Building the lesson…</>:<>Start the lesson <span aria-hidden="true">→</span></>}
      </button>
      <button type="button" className="sf-quiet" onClick={onBack} disabled={busy}>← Change what I asked for</button>
    </form>
  </section>;
}
export default PlanReview;
