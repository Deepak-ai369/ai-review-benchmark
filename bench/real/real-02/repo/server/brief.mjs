// The prompt layer between the learner's typed words and the lesson generator.
// One short intent call turns a wish into a structured teaching brief; a fixed
// template fills the brief and the start rule teaches that brief. The lesson is
// never generated from the raw sentence.
export const BRIEF_LIMITS = {title:70,goal:150,subject:40,learnerWants:100,priorKnowledge:120,focus:120,cover:70,artifact:100,outcome:90,outOfScope:50};
export const BRIEF_TOKENS = 420;

export const BRIEF_SYSTEM = `You prepare a teaching brief for a visual tutor. You do not teach and you do not plan a syllabus. Read the learner's request and decide the one lesson they should get first.

Return one JSON object with exactly these keys:
{"title":"...","goal":"...","subject":"...","learnerWants":"...","priorKnowledge":"...","firstLesson":{"focus":"...","covers":["...","...","..."],"artifact":"..."},"outcomes":["...","...","..."],"outOfScope":["...","..."]}

Meaning of each key:
title: the name of this first lesson, max 70 characters. It names the specific thing taught, not the learner's wish.
goal: one sentence, max 150 characters, saying what the learner can do at the end of this lesson.
subject: the subject area, max 40 characters.
learnerWants: what the learner is asking for, max 100 characters, in your words.
priorKnowledge: what they probably already know, max 120 characters. Follow the stated level; never invent experience they did not state.
firstLesson.focus: the single mechanism or skill this first lesson teaches, max 120 characters.
firstLesson.covers: exactly 3 concrete points, max 70 characters each, that this lesson must cover in order.
firstLesson.artifact: the real file, command, tool, formula or worked values the lesson must show, max 100 characters.
outcomes: exactly 3 things the learner can do after this lesson, max 90 characters each.
outOfScope: exactly 2 things to leave out for now, max 50 characters each.

Rules:
- A vague wish ("I want to learn java", "teach me sql", "learn python") is normal input. Pick the one concrete starting point a good teacher would choose first, and make the title name that starting point. Never repeat the learner's sentence as the title.
- Name real artifacts: an actual file name, command, library, API, formula or real values from the subject. No placeholders such as "example 1", "step 1" or "instruction 1".
- Stay on the subject the learner named. Do not widen it to a syllabus or a career plan.
- Never make installing, downloading or configuring a tool a teaching point. Assume the tool is already there. The artifact is code, a command, a formula or real values the learner reads, not an installer or a menu.
- Write for a beginner unless the stated level says otherwise, and keep the first lesson small enough to finish in one sitting.
- No questions, no markdown, no code fences, no commentary outside the JSON object.`;

export function briefRequest(setup) {
  return {
    system: BRIEF_SYSTEM,
    data: {learnerRequest: {words: setup.topic, statedGoal: setup.goal, level: setup.level, language: setup.language}},
    maxOutputTokens: BRIEF_TOKENS,
  };
}

const flat = (v, max) => (typeof v === 'string' ? v.replace(/[\s]+/g, ' ').trim().slice(0, max) : '');
const list = (v, n, max) => (Array.isArray(v) ? v.map(x => flat(x, max)).filter(Boolean).slice(0, n) : []);

// Leading wishes carry no subject. Strip them so the fallback still names one.
const WISH = /^(?:please\s+)?(?:i\s+(?:really\s+|also\s+)?(?:want|wish|would\s+like|need|plan)\s+to\s+(?:learn|study|understand|master|start|get\s+into)|i\s+want|teach\s+me|help\s+me\s+(?:to\s+)?(?:learn|understand|study)|learn|study|start\s+learning|explain|how\s+to|how\s+does|how\s+do|what\s+is|what\s+are|tell\s+me\s+about)\s+/i;

export function fallbackBrief(setup) {
  const words = flat(setup.topic, 120);
  const subject = flat(words.replace(WISH, '').replace(/[.!?]+$/, ''), BRIEF_LIMITS.subject) || flat(words, BRIEF_LIMITS.subject);
  const named = subject.charAt(0).toUpperCase() + subject.slice(1);
  return {
    title: flat(`Your first lesson in ${named}`, BRIEF_LIMITS.title),
    goal: flat(`Understand how ${named} works and use it once with a real example.`, BRIEF_LIMITS.goal),
    subject: named,
    learnerWants: flat(words, BRIEF_LIMITS.learnerWants),
    priorKnowledge: setup.level === 'New to this' ? `New to ${named}; no assumed background` : `Some background in ${named} (${setup.level})`,
    firstLesson: {
      focus: flat(`The one core mechanism of ${named} a beginner meets first`, BRIEF_LIMITS.focus),
      covers: [`What ${named} is and where it runs`, `The first real tool or file used`, `One worked example start to finish`].map(x => flat(x, BRIEF_LIMITS.cover)),
      artifact: flat(`A real worked example from ${named} with its actual names and values`, BRIEF_LIMITS.artifact),
    },
    outcomes: [`Explain how ${named} works in your own words`, `Use the first real tool or file correctly`, `Read one worked example without help`].map(x => flat(x, BRIEF_LIMITS.outcome)),
    outOfScope: ['Advanced topics', 'Tooling setup'],
  };
}

// A brief is usable when it names a lesson and the three points it will teach.
// The covers are the plan the learner approves, so they must be exactly three.
export function validBrief(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return false;
  const first = r.firstLesson;
  if (!first || typeof first !== 'object' || Array.isArray(first)) return false;
  return !!flat(r.title, 400) && !!flat(r.goal, 400) && !!flat(first.focus, 400) && list(first.covers, 3, 400).length === 3;
}

// Never trust a brief to fit the schema: clamp every field before it reaches a prompt.
export function normaliseBrief(setup, raw) {
  const base = fallbackBrief(setup);
  if (!validBrief(raw)) return {...base, source: 'fallback'};
  const covers = list(raw.firstLesson.covers, 3, BRIEF_LIMITS.cover);
  const outcomes = list(raw.outcomes, 3, BRIEF_LIMITS.outcome);
  const outOfScope = list(raw.outOfScope, 2, BRIEF_LIMITS.outOfScope);
  const first = raw.firstLesson;
  return {
    source: raw.source === 'fallback' ? 'fallback' : 'intent',
    title: flat(raw.title, BRIEF_LIMITS.title) || base.title,
    goal: flat(raw.goal, BRIEF_LIMITS.goal) || base.goal,
    subject: flat(raw.subject, BRIEF_LIMITS.subject) || base.subject,
    learnerWants: flat(raw.learnerWants, BRIEF_LIMITS.learnerWants) || base.learnerWants,
    priorKnowledge: flat(raw.priorKnowledge, BRIEF_LIMITS.priorKnowledge) || base.priorKnowledge,
    firstLesson: {
      focus: flat(first.focus, BRIEF_LIMITS.focus) || base.firstLesson.focus,
      covers: covers.length === 3 ? covers : base.firstLesson.covers,
      artifact: flat(first.artifact, BRIEF_LIMITS.artifact) || base.firstLesson.artifact,
    },
    outcomes: outcomes.length >= 2 ? outcomes : base.outcomes,
    outOfScope: outOfScope.length ? outOfScope : base.outOfScope,
  };
}

// The brief as the lesson generator sees it. Fixed template, values as data.
export function teachingBrief(setup, raw) {
  const brief = normaliseBrief(setup, raw);
  return {
    brief: {...brief, learnerWords: flat(setup.topic, 120), statedGoal: flat(setup.goal, 120)},
    lesson: {topic: brief.title, goal: brief.goal, level: setup.level, language: setup.language},
  };
}

// The plan is what the learner reads and approves before any lesson exists:
// the three points the lesson will teach, in plain language, and the artifact
// it leaves them with. It is read straight off the brief, so nothing in the
// plan is a promise the lesson was not already built to keep.
export const PLAN_LIMITS = {title: BRIEF_LIMITS.title, goal: BRIEF_LIMITS.goal, step: BRIEF_LIMITS.cover, artifact: BRIEF_LIMITS.artifact};

export function planFromBrief(setup, raw) {
  const brief = normaliseBrief(setup, raw);
  return {
    brief,
    plan: {
      title: brief.title,
      goal: brief.goal,
      subject: brief.subject,
      steps: [...brief.firstLesson.covers],
      artifact: brief.firstLesson.artifact,
    },
  };
}

// An edited plan is the brief. The learner's rewritten steps and artifact
// replace the ones the intent call produced; every other field is kept, so an
// edit cannot quietly widen the lesson.
export function briefFromPlan(setup, plan, brief) {
  const edited = plan && typeof plan === 'object' && !Array.isArray(plan) ? plan : {};
  const steps = list(edited.steps, 3, PLAN_LIMITS.step);
  const base = brief && typeof brief === 'object' && !Array.isArray(brief) ? brief : {};
  const first = base.firstLesson && typeof base.firstLesson === 'object' ? base.firstLesson : {};
  return {
    ...base,
    title: flat(edited.title, PLAN_LIMITS.title) || base.title,
    goal: flat(edited.goal, PLAN_LIMITS.goal) || base.goal,
    firstLesson: {
      ...first,
      covers: steps.length === 3 ? steps : first.covers,
      artifact: flat(edited.artifact, PLAN_LIMITS.artifact) || first.artifact,
    },
  };
}
