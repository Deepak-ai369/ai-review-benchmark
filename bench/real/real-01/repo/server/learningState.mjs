export const LEVELS = ['New to this', 'Know the basics', 'Comfortable'];
export const LANGUAGES = ['auto', 'en', 'hi', 'hinglish'];
export const ASSESSMENTS = ['not_assessed', 'incorrect', 'partial', 'adequate'];
export const GLYPHS = [
  'plant','leaf','sun','water','gas','chloroplast','sugar','oxygen','root',
  'battery','bulb','switch','resistor','cell','nucleus','heart','lungs','brain',
  'gear','chip','computer','server','database','cloud','person','book','code',
  'formula','object','decision','memory','network','magnet','wave','atom','text',
];
// A scene explains one idea. The caption names it; the four explain parts teach it.
export const EXPLAIN_PARTS = ['idea','why','example','mistake'];
export const EXPLAIN_LIMITS = {idea:240,why:260,example:320,mistake:200};
export const EXPLAIN_MIN = 40;
// A doubt answer is prose, not a caption. Multi-line, and never two sentences.
export const ANSWER_MAX = 1400;
export const ANSWER_MIN = 200;
const PHASES = ['CHECKPOINT','DRAW','TRANSFER','COMPLETE','PAUSED'];
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const keys = (v, required, optional = []) => obj(v) && required.every(k => Object.hasOwn(v,k)) && Object.keys(v).every(k => required.includes(k) || optional.includes(k));
export const text = (v, max, min = 1) => typeof v === 'string' && v.length <= max && v.trim().length >= min && !/[\r\n\u0000-\u001f]/u.test(v);
// Prose may break lines (a worked example reads better that way) but nothing else.
export const block = (v, max, min = 1) => typeof v === 'string' && v.length <= max && v.trim().length >= min && !/[\r\u0000-\u0009\u000b-\u001f]/u.test(v);
const list = (v, n, max) => Array.isArray(v) && v.length === n && v.every(x => text(x,max));
const int = (v,min,max) => Number.isInteger(v) && v >= min && v <= max;
const id = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,20}$/.test(v);
const num = v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e6;

export function validDiagram(d) {
  if (!obj(d)) return false;
  if (d.layout === 'plot') {
    return keys(d,['layout','xLabel','yLabel','points','mode']) && text(d.xLabel,28) && text(d.yLabel,28) &&
      ['line','points'].includes(d.mode) && Array.isArray(d.points) && d.points.length >= 2 && d.points.length <= 16 &&
      d.points.every(p => Array.isArray(p) && p.length === 2 && p.every(num)) &&
      (d.mode !== 'line' || d.points.every((p,i) => !i || p[0] > d.points[i-1][0]));
  }
  if (d.layout === 'circuit') {
    return keys(d,['layout','battery','load','loadLabel','switch']) && text(d.battery,24) && text(d.loadLabel,24) &&
      ['bulb','resistor'].includes(d.load) && ['open','closed','none'].includes(d.switch);
  }
  if (!keys(d,['layout','nodes','links']) || !['focus','sequence','cycle','compare'].includes(d.layout) ||
      !Array.isArray(d.nodes) || !Array.isArray(d.links)) return false;
  const n = d.nodes.length;
  if (n < 2 || n > (d.layout === 'focus' ? 5 : 4) || (d.layout === 'cycle' && n < 3) || (d.layout === 'compare' && n !== 2)) return false;
  if (!d.nodes.every(v => keys(v,['id','kind','label'],['note']) && id(v.id) && GLYPHS.includes(v.kind) && text(v.label,32) && (!Object.hasOwn(v,'note') || text(v.note,36)))) return false;
  const ids = d.nodes.map(v => v.id);
  if (new Set(ids).size !== n) return false;
  if (d.links.length !== (d.layout === 'compare' ? 0 : d.layout === 'cycle' ? n : n-1)) return false;
  if (!d.links.every(l => keys(l,['from','to'],['label']) && ids.includes(l.from) && ids.includes(l.to) && l.from !== l.to && (!Object.hasOwn(l,'label') || text(l.label,22)))) return false;
  if (d.layout === 'focus') {
    const other = d.links.map(l => l.from === ids[0] ? l.to : l.to === ids[0] ? l.from : null);
    return !other.includes(null) && new Set(other).size === n-1;
  }
  if (d.layout === 'compare') return true;
  return d.links.every((l,i) => l.from === ids[i] && l.to === ids[(i+1)%n]);
}
// Every part of an explanation must be present and must actually say something.
export function validExplain(e) {
  if (!keys(e,EXPLAIN_PARTS)) return false;
  if (!EXPLAIN_PARTS.every(k => text(e[k],EXPLAIN_LIMITS[k],EXPLAIN_MIN))) return false;
  // The checkpoint stays the only place a student is asked something.
  return !EXPLAIN_PARTS.some(k => /[?？]/u.test(e[k]));
}
export function validScene(s, requireExplain = false) {
  if (!keys(s,['caption','diagram'],['explain'])) return false;
  if (!text(s.caption,125) || /[?？]/u.test(s.caption) || !validDiagram(s.diagram)) return false;
  if (!Object.hasOwn(s,'explain')) return !requireExplain;
  return validExplain(s.explain);
}
const scenes = (v,n,req = false) => Array.isArray(v) && v.length === n && v.every(s => validScene(s,req));
const question = v => text(v,200);
const feedback = v => text(v,160);
export const validAnswer = v => block(v,ANSWER_MAX,ANSWER_MIN);
const answerReply = (r, allowScene) => keys(r,['answer'],allowScene ? ['scene'] : []) && validAnswer(r.answer) &&
  (!allowScene || !Object.hasOwn(r,'scene') || validScene(r.scene));
const askedReply = (r, allowScene) => keys(r,['studentAsked','answer'],allowScene ? ['scene'] : []) && r.studentAsked === true &&
  validAnswer(r.answer) && (!allowScene || !Object.hasOwn(r,'scene') || validScene(r.scene));
export function createState({topic,goal='Understand the idea',level='New to this',language='auto'}) {
  if (!text(topic,200) || !text(goal,200) || !LEVELS.includes(level) || !LANGUAGES.includes(language)) throw new Error('Invalid lesson setup.');
  return {version:2,topic:topic.trim(),goal:goal.trim(),level,language,plan:[],criteria:[],phase:'CHECKPOINT',checkpoint:0,passed:[false,false],representation:null,transfer:false,attempts:0,revision:0,lastQuestion:'',drawingTask:'',lastFeedback:''};
}
export function validState(s) {
  if (!keys(s,['version','topic','goal','level','language','plan','criteria','phase','checkpoint','passed','representation','transfer','attempts','revision','lastQuestion','drawingTask','lastFeedback']) ||
    s.version !== 2 || !text(s.topic,200) || !text(s.goal,200) || !LEVELS.includes(s.level) || !LANGUAGES.includes(s.language) ||
    !list(s.plan,3,60) || !list(s.criteria,2,200) || !PHASES.includes(s.phase) || !int(s.checkpoint,0,1) ||
    !Array.isArray(s.passed) || s.passed.length !== 2 || !s.passed.every(v => typeof v === 'boolean') ||
    ![null,'sketch','description'].includes(s.representation) || typeof s.transfer !== 'boolean' || !int(s.attempts,0,1000) || !int(s.revision,1,10000) ||
    !text(s.lastQuestion,200,0) || !text(s.drawingTask,200,0) || !text(s.lastFeedback,160,0)) return false;
  if (s.passed[1] && !s.passed[0]) return false;
  if (s.phase === 'PAUSED') return true;
  if (s.phase === 'CHECKPOINT') return !!s.lastQuestion && !s.passed[1] && s.passed[0] === (s.checkpoint === 1) && !s.representation && !s.transfer && (s.checkpoint === 0 || !!s.drawingTask);
  if (!s.passed.every(Boolean) || !s.drawingTask || s.checkpoint !== 1) return false;
  if (s.phase === 'DRAW') return !s.representation && !s.transfer && !s.lastQuestion;
  if (s.phase === 'TRANSFER') return !!s.representation && !s.transfer && !!s.lastQuestion;
  return !!s.representation && s.transfer && !s.lastQuestion;
}

// The student draws freehand, then supplies semantic labels and directed links.
// Raw strokes are retained on the client. Only labels/relations reach the model.
export function validDrawing(d) {
  if (!keys(d,['strokes','nodes','edges']) || !Array.isArray(d.strokes) || !Array.isArray(d.nodes) || !Array.isArray(d.edges) ||
    d.strokes.length < 1 || d.strokes.length > 40 || d.nodes.length < 2 || d.nodes.length > 12 || d.edges.length < 1 || d.edges.length > 20) return false;
  let total = 0, visible = false;
  for (const stroke of d.strokes) {
    if (!Array.isArray(stroke) || stroke.length < 2 || stroke.length > 250 || !stroke.every(p => Array.isArray(p) && p.length === 2 && p.every(v => int(v,0,1000)))) return false;
    total += stroke.length;
    if (stroke.some(p => p[0] !== stroke[0][0] || p[1] !== stroke[0][1])) visible = true;
  }
  if (!visible || total > 2500) return false;
  if (!d.nodes.every(n => keys(n,['id','label','x','y']) && id(n.id) && text(n.label,48) && int(n.x,0,1000) && int(n.y,0,1000))) return false;
  const ids = d.nodes.map(n => n.id);
  if (new Set(ids).size !== ids.length) return false;
  const used = new Set();
  return d.edges.every(e => {
    if (!keys(e,['from','to','label']) || !ids.includes(e.from) || !ids.includes(e.to) || e.from === e.to || !text(e.label,48)) return false;
    const k = `${e.from}:${e.to}`;
    if (used.has(k)) return false;
    used.add(k); return true;
  });
}
export function validInput(i) {
  if (!obj(i)) return false;
  if (i.kind === 'skip') return keys(i,['kind']);
  if (i.kind === 'start' || i.kind === 'help') return keys(i,['kind'],i.kind === 'help' ? ['context'] : []) && (!i.context || validScene(i.context));
  if (i.kind === 'answer' || i.kind === 'description') return keys(i,['kind','text']) && typeof i.text === 'string' && i.text.trim().length > 0 && i.text.length <= 2000;
  if (i.kind === 'doubt') return keys(i,['kind','text'],['context']) && typeof i.text === 'string' && i.text.trim().length > 0 && i.text.length <= 1000 && (!i.context || validScene(i.context));
  return i.kind === 'diagram' && keys(i,['kind','diagram']) && validDrawing(i.diagram);
}
export function operation(s,i) {
  if (i.kind === 'start') return 'start';
  if (i.kind === 'skip') throw new Error('Pause by leaving the lesson; skipping cannot earn evidence.');
  if (s.phase === 'PAUSED') throw new Error('This lesson is paused. Start a new lesson when appropriate.');
  // A doubt is answered; a hint is a nudge. Neither one is evidence.
  if (i.kind === 'help') return s.phase === 'DRAW' ? 'drawHelp' : s.phase === 'TRANSFER' ? 'transferHelp' : 'help';
  if (i.kind === 'doubt') return s.phase === 'DRAW' ? 'drawDoubt' : s.phase === 'TRANSFER' ? 'transferDoubt' : 'doubt';
  if (s.phase === 'CHECKPOINT' && i.kind === 'answer') return s.checkpoint === 0 ? 'check1' : 'check2';
  if (s.phase === 'DRAW' && ['diagram','description'].includes(i.kind)) return 'draw';
  if (s.phase === 'TRANSFER' && i.kind === 'answer') return 'transfer';
  throw new Error('That action does not fit this lesson stage.');
}

// Exact per-operation reply contracts. Teaching scenes never contain questions.
// In a batch, the one question belongs to a later checkpoint, not to a scene.
// A student question may always be answered instead of assessed: {studentAsked:true,answer}.
export function suitableReply(op,r) {
  if (!obj(r)) return false;
  if (r.safetyPause === true) return keys(r,['safetyPause','feedback']) && feedback(r.feedback);
  if (op === 'start') return keys(r,['plan','criteria','scenes','question']) && list(r.plan,3,60) && list(r.criteria,2,200) && scenes(r.scenes,3,true) && question(r.question);
  if (op === 'help') return keys(r,['scene']) && validScene(r.scene);
  if (op === 'doubt') return answerReply(r,true);
  if (op === 'drawDoubt' || op === 'transferDoubt') return answerReply(r,false);
  if (op === 'drawHelp' || op === 'transferHelp') return keys(r,['feedback']) && feedback(r.feedback);
  if (op === 'check1' || op === 'check2') {
    if (askedReply(r,true)) return true;
    if (!ASSESSMENTS.includes(r.assessment) || !feedback(r.feedback)) return false;
    const pass = r.assessment === 'adequate';
    if (!pass) return keys(r,['assessment','feedback','scene','question']) && validScene(r.scene,true) && question(r.question);
    if (op === 'check1') return keys(r,['assessment','feedback','scenes','question','drawingTask']) && scenes(r.scenes,2,true) && question(r.question) && text(r.drawingTask,200);
    return keys(r,['assessment','feedback']);
  }
  if (op === 'draw') {
    if (askedReply(r,false)) return true;
    if (!ASSESSMENTS.includes(r.assessment) || !feedback(r.feedback)) return false;
    return r.assessment === 'adequate' ? keys(r,['assessment','feedback','question']) && question(r.question) : keys(r,['assessment','feedback']);
  }
  if (op === 'transfer') {
    if (askedReply(r,true)) return true;
    if (!ASSESSMENTS.includes(r.assessment) || !feedback(r.feedback)) return false;
    return r.assessment === 'adequate' ? keys(r,['assessment','feedback','scene','nextSteps']) && validScene(r.scene,true) && list(r.nextSteps,3,100) : keys(r,['assessment','feedback','question']) && question(r.question);
  }
  return false;
}

// Why a reply failed the contract, in the words the repair prompt needs.
// A retry that names the broken field fixes far more replies than a generic one.
export function diagnose(op, r) {
  const why = [];
  if (!obj(r)) return 'the reply was not a JSON object';
  const sceneWhy = (s, i) => {
    const w = [];
    if (!obj(s)) return [`scene ${i + 1} is not an object`];
    if (!text(s.caption, 125)) w.push(`scene ${i + 1} caption must be one line, 1-125 characters`);
    else if (/[?？]/u.test(s.caption)) w.push(`scene ${i + 1} caption must not contain a question mark`);
    if (!validDiagram(s.diagram)) w.push(`scene ${i + 1} diagram breaks the schema: 2-5 nodes, id letters/digits/_/-, label max 32, note max 36, link label max 22, exact link count for the layout, no coordinates`);
    if (!Object.hasOwn(s, 'explain')) w.push(`scene ${i + 1} has no explain block`);
    else if (!obj(s.explain)) w.push(`scene ${i + 1} explain is not an object`);
    else {
      for (const k of EXPLAIN_PARTS) {
        const v = s.explain[k];
        if (!text(v, EXPLAIN_LIMITS[k], EXPLAIN_MIN)) w.push(`scene ${i + 1} explain.${k} must be one line of ${EXPLAIN_MIN}-${EXPLAIN_LIMITS[k]} characters`);
        else if (/[?？]/u.test(v)) w.push(`scene ${i + 1} explain.${k} must not contain a question mark`);
      }
    }
    return w;
  };
  const scenesWhy = (v, n) => {
    if (!Array.isArray(v)) return ['scenes must be an array'];
    if (v.length !== n) return [`scenes must hold exactly ${n} scenes`];
    return v.flatMap((s, i) => sceneWhy(s, i));
  };
  const strWhy = (key, v, max, min = 1) => {
    if (!text(v, max, min)) why.push(`${key} must be one line of ${min}-${max} characters`);
    else if (/[?？]/u.test(v) && key !== 'question') why.push(`${key} must not contain a question mark`);
  };
  if (op === 'start') {
    if (!Array.isArray(r.plan) || r.plan.length !== 3) why.push('plan must hold exactly 3 step titles');
    else r.plan.forEach((p, i) => { if (!text(p, 60)) why.push(`plan[${i}] must be one line under 60 characters`); });
    if (!Array.isArray(r.criteria) || r.criteria.length !== 2) why.push('criteria must hold exactly 2 items');
    else r.criteria.forEach((c, i) => { if (!text(c, 200)) why.push(`criteria[${i}] must be one line under 200 characters`); });
    why.push(...scenesWhy(r.scenes, 3));
    strWhy('question', r.question, 200);
  } else if (op === 'check1' || op === 'check2') {
    if (r.studentAsked === true) { strWhy('answer', r.answer, ANSWER_MAX, ANSWER_MIN); return why.slice(0, 6).join('; '); }
    if (!ASSESSMENTS.includes(r.assessment)) why.push('assessment must be one of not_assessed, incorrect, partial, adequate');
    strWhy('feedback', r.feedback, 160);
    if (r.assessment === 'adequate' && op === 'check1') {
      why.push(...scenesWhy(r.scenes, 2));
      strWhy('question', r.question, 200);
      strWhy('drawingTask', r.drawingTask, 200);
    } else if (r.assessment === 'adequate') {
      // check2 passing carries no scene.
    } else {
      if (!Object.hasOwn(r, 'scene')) why.push('a reteach needs one scene');
      else why.push(...sceneWhy(r.scene, 0));
      strWhy('question', r.question, 200);
    }
  } else if (op === 'draw' || op === 'transfer') {
    if (r.studentAsked === true) { strWhy('answer', r.answer, ANSWER_MAX, ANSWER_MIN); return why.slice(0, 6).join('; '); }
    if (!ASSESSMENTS.includes(r.assessment)) why.push('assessment must be one of not_assessed, incorrect, partial, adequate');
    strWhy('feedback', r.feedback, 160);
    if (op === 'draw' && r.assessment === 'adequate') strWhy('question', r.question, 200);
    if (op === 'transfer' && r.assessment === 'adequate') {
      if (!Object.hasOwn(r, 'scene')) why.push('a recap needs one scene');
      else why.push(...sceneWhy(r.scene, 0));
      if (!Array.isArray(r.nextSteps) || r.nextSteps.length !== 3) why.push('nextSteps must hold exactly 3 items');
      else r.nextSteps.forEach((t, i) => { if (!text(t, 100)) why.push(`nextSteps[${i}] must be one line under 100 characters`); });
    }
    if (op === 'transfer' && r.assessment !== 'adequate') strWhy('question', r.question, 200);
  } else if (op === 'doubt' || op === 'drawDoubt' || op === 'transferDoubt') {
    strWhy('answer', r.answer, ANSWER_MAX, ANSWER_MIN);
    if (op !== 'doubt' && Object.hasOwn(r, 'scene')) why.push('this stage takes no scene');
    if (Object.hasOwn(r, 'scene') && !validScene(r.scene)) why.push(...sceneWhy(r.scene, 0));
  } else if (op === 'help') {
    if (!Object.hasOwn(r, 'scene')) why.push('help returns one scene');
    else why.push(...sceneWhy(r.scene, 0));
  } else if (op === 'drawHelp' || op === 'transferHelp') {
    strWhy('feedback', r.feedback, 160);
  }
  const unique = [...new Set(why)];
  return unique.slice(0, 6).join('; ');
}

export function transition(s,i,op,r) {
  if (!suitableReply(op,r)) throw new Error('Invalid model reply.');
  const next = {...s,passed:[...s.passed],revision:s.revision+1};
  let message;
  if (r.safetyPause) {
    // A pause during the very first turn has no real plan yet. Supply neutral
    // placeholders solely to maintain the persisted state shape, never teach them.
    if (op === 'start') { next.plan = ['Paused','Paused','Paused']; next.criteria = ['Not assessed','Not assessed']; }
    next.phase = 'PAUSED'; next.lastQuestion = ''; next.lastFeedback = r.feedback;
    return {state:next,message:{kind:'safety',feedback:r.feedback}};
  }
  if (op === 'start') {
    next.plan = [...r.plan]; next.criteria = [...r.criteria]; next.lastQuestion = r.question;
    message = {kind:'batch',scenes:r.scenes};
  } else if (op === 'help' || op === 'drawHelp' || op === 'transferHelp') {
    // No assessment, attempt, checkpoint or question mutation on help.
    message = op === 'help' ? {kind:'help',scene:r.scene} : {kind:'help',feedback:r.feedback};
  } else if (op === 'doubt' || op === 'drawDoubt' || op === 'transferDoubt') {
    // A doubt is answered from the lesson so far. The stage does not move:
    // no attempt counted, no checkpoint, no new question.
    message = {kind:'help',answer:r.answer,...(r.scene ? {scene:r.scene} : {})};
  } else if (r.studentAsked === true) {
    // The student asked instead of answering. Answer, keep the same checkpoint.
    message = {kind:'help',answer:r.answer,...(r.scene ? {scene:r.scene} : {})};
  } else {
    const pass = r.assessment === 'adequate';
    next.lastFeedback = r.feedback;
    next.attempts = pass ? 0 : Math.min(1000,s.attempts+1);
    if (op === 'check1' || op === 'check2') {
      if (!pass) {
        next.lastQuestion = r.question;
        message = {kind:'reteach',scene:r.scene,feedback:r.feedback};
      } else if (op === 'check1') {
        next.passed[0] = true; next.checkpoint = 1; next.lastQuestion = r.question; next.drawingTask = r.drawingTask;
        message = {kind:'batch',scenes:r.scenes,feedback:r.feedback};
      } else {
        next.passed[1] = true; next.phase = 'DRAW'; next.lastQuestion = '';
        message = {kind:'draw',feedback:r.feedback};
      }
    } else if (op === 'draw') {
      if (pass) {
        next.representation = i.kind === 'diagram' ? 'sketch' : 'description';
        next.phase = 'TRANSFER'; next.lastQuestion = r.question;
        message = {kind:'transfer',feedback:r.feedback};
      } else if (next.attempts >= 3) {
        // Three tries at the drawing is enough. Move on with the
        // application question so a student is never trapped in a loop.
        next.representation = i.kind === 'diagram' ? 'sketch' : 'description';
        next.phase = 'TRANSFER';
        next.lastQuestion = `In one sentence: what would happen to this process in ${next.topic} if one of the parts you missed stopped working?`;
        message = {kind:'transfer',feedback:r.feedback};
      } else message = {kind:'draw',feedback:r.feedback};
    } else if (op === 'transfer') {
      if (pass) {
        next.transfer = true; next.phase = 'COMPLETE'; next.lastQuestion = '';
        message = {kind:'recap',scene:r.scene,feedback:r.feedback,nextSteps:r.nextSteps};
      } else {
        next.lastQuestion = r.question;
        message = {kind:'transfer',feedback:r.feedback};
      }
    }
  }
  if (!validState(next)) throw new Error('Invalid next lesson state.');
  return {state:next,message};
}
