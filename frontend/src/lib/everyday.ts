/** What the words on Map, Impact and Launch mean, for somebody who never worked on software. */
import { NodeType } from '../types/trace';

export const KIND: Record<NodeType, { name: string; means: string }> = {
  BUSINESS_OUTCOME: { name: 'Result we want', means: 'The reason for the whole plan. If this is lost, the work was for nothing.' },
  PROBLEM: { name: 'Problem', means: 'What is going wrong today.' },
  STAKEHOLDER: { name: 'People', means: 'A group this matters to, or that has a say in it.' },
  GOAL: { name: 'Goal', means: 'A target that brings the result closer.' },
  DECISION: { name: 'Decision', means: 'Something the team has already settled.' },
  QUESTION: { name: 'Open question', means: 'Something nobody has answered yet.' },
  REQUIREMENT: { name: 'Requirement', means: 'One thing the finished product must do. Think of one line in an order you place.' },
  SYSTEM_COMPONENT: { name: 'Working part', means: 'A piece of the product that does a job, like the engine or the brakes in a car.' },
  DATA_SOURCE: { name: 'Information', means: 'A place where the facts come from, like a filing cabinet the product reads.' },
  ASSUMPTION: { name: 'Guess we rely on', means: 'Something the team believes but has not proved.' },
  WORKFLOW_STEP: { name: 'Step', means: 'Something a person or the product does, in order.' },
  TEST_CASE: { name: 'Test', means: 'A try-out that shows whether a requirement really works.' },
};

/** Reads as a sentence between two boxes: "A needs B". */
const LINK: Record<string, string> = {
  DEPENDS_ON: 'needs', IMPLEMENTED_BY: 'is done by', FOUNDED_ON: 'relies on', READS_FROM: 'reads', WRITES_TO: 'saves to', VALIDATED_BY: 'is tested by',
  JUSTIFIES: 'supports', SUPPORTS: 'helps reach', ADDRESSES: 'is about', EXPERIENCED_BY: 'is felt by', CONFLICTS_WITH: 'contradicts', CLARIFIED_BY: 'waits for the answer to',
};
export const linkWords = (relation: string) => LINK[relation] ?? relation.toLowerCase().replace(/_/g, ' ');

/** The eight checks behind the score. Each says what the rule in the engine looks at, and no more than that. */
export const CHECK: Record<string, { ask: string; means: string; like: string }> = {
  'Problem Clarity': { ask: 'Is the problem clear?', means: 'The plan says what is going wrong, and not just in a word or two.', like: 'You tell a doctor where it hurts before you ask for a cure.' },
  'Stakeholder Alignment': { ask: 'Do we know who to ask?', means: 'Every group in the plan has a name or a department behind it, so a question can get an answer.', like: 'You know who to call when the heating breaks.' },
  'Requirement Precision': { ask: 'Is every requirement clear?', means: 'Two people who read it would build the same thing. It has no vague words such as "fast", it says how you will know it works, and somebody owns it.', like: '"Bring food soon" is not clear. "Bring lunch for six at 1 pm" is.' },
  'Data Readiness': { ask: 'Can we get the information?', means: 'The team has checked that it can open every place the facts come from.', like: 'A baker checks there is flour before promising a cake.' },
  'Workflow Precision': { ask: 'Does every step have a doer?', means: 'Each step says who does it, and with which part of the product.', like: 'If a recipe says "somebody stirs", the sauce burns.' },
  'Architecture Bounds': { ask: 'Is every part described?', means: 'Each working part says where it fits, and whether it is planned or already built.', like: 'You list the rooms before you build the house.' },
  'Testability Coverage': { ask: 'Has everything been tried out?', means: 'Every requirement has a test that somebody ran, and that passed. A test that is only planned does not count.', like: 'You drive a car before you buy it.' },
  'Governance & Security': { ask: 'Do we know what is private?', means: 'Every place with information is marked: it holds personal details, or it does not.', like: 'You mark the confidential letters before you hand over the folder.' },
};
export const ask = (name: string) => CHECK[name]?.ask ?? name;
