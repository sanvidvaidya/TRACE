export type NodeType =
  | 'BUSINESS_OUTCOME'
  | 'PROBLEM'
  | 'STAKEHOLDER'
  | 'GOAL'
  | 'REQUIREMENT'
  | 'DATA_SOURCE'
  | 'SYSTEM_COMPONENT'
  | 'WORKFLOW_STEP'
  | 'TEST_CASE'
  | 'QUESTION'
  | 'ASSUMPTION'
  | 'DECISION';

export type EpistemicStatus =
  | 'SOURCE_FACT'
  | 'INTERPRETATION'
  | 'INFERENCE'
  | 'RECOMMENDATION';

export type ValidationStatus =
  | 'PROPOSED_BY_AI'
  | 'VALIDATED_BY_HUMAN'
  | 'CONTESTED'
  | 'REJECTED';

export type Priority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type RequirementType =
  | 'FUNCTIONAL'
  | 'NON_FUNCTIONAL'
  | 'INTEGRATION'
  | 'SECURITY_COMPLIANCE'
  | 'OBSERVABILITY';

export type RelationType =
  | 'JUSTIFIES'
  | 'ADDRESSES'
  | 'IMPLEMENTED_BY'
  | 'DEPENDS_ON'
  | 'VALIDATED_BY'
  | 'CONFLICTS_WITH'
  | 'CLARIFIED_BY'
  | 'FOUNDED_ON';

export type PersonaLens =
  | 'ALL_SYSTEMS'
  | 'EXECUTIVE'
  | 'ARCHITECT'
  | 'QA_LEAD'
  | 'GOVERNANCE';

export interface TraceNode {
  id: string;
  node_type: NodeType;
  title: string;
  description: string;
  epistemic_status: EpistemicStatus;
  validation_status: ValidationStatus;
  source_reference?: string | null;
  raw_source_text?: string | null;
  confidence: number;
  owner?: string | null;
  tags?: string[];
  metadata?: Record<string, any>;

  // Requirement specific
  req_type?: RequirementType;
  priority?: Priority;
  acceptance_criteria?: string[];
  is_ambiguous?: boolean;
  ambiguity_notes?: string[];
  has_conflict?: boolean;
  story_points?: number;
  t_shirt_size?: string;

  // DataSource specific
  system_of_record?: string;
  update_frequency?: string;
  access_protocol?: string;
  is_confirmed?: boolean;
  contains_pii?: boolean;

  // SystemComponent specific
  layer?: string;
  lifecycle_state?: string;
  monthly_infra_cost?: number;

  // WorkflowStep specific
  order?: number;
  actor_id?: string;
  system_id?: string;

  // TestCase specific
  requirement_id?: string;
  given?: string;
  when?: string;
  then?: string;
  is_automated?: boolean;
  test_status?: 'PASSED' | 'FAILED' | 'PENDING';

  // Question specific
  severity?: string;
  assigned_stakeholder?: string;

  // Assumption specific
  risk_level?: string;

  // Decision specific
  rationale?: string;
  consequences?: string[];
}

export interface TraceEdge {
  source_id: string;
  relation: RelationType | string;
  target_id: string;
  confidence: number;
}

export interface DimensionCheck {
  id: string;
  title: string;
  passed: boolean;
  reason: string;
  /** The result before a simulated outage failed this item. */
  without_outage?: { passed: boolean; reason: string };
}

export interface ReadinessDimension {
  /** Fraction between 0 and 1 of items that passed this dimension's check. */
  score: number;
  /** Weight between 0 and 1. All weights sum to 1. */
  weight: number;
  /** False when the project has nothing of this type, so the check says nothing. */
  assessed: boolean;
  notes: string;
  /** Plain-English statement of the rule each item is checked against. */
  rule: string;
  /** Why this dimension has the weight it has. */
  rationale: string;
  checks: DimensionCheck[];
}

export interface Blocker {
  id: string;
  message: string;
  rule: string;
}

export interface ReadinessResult {
  /** Weighted score from 0 to 100, one decimal place. */
  total_score: number;
  pass_rate: number;
  blockers: string[];
  blocker_details: Blocker[];
  is_ready: boolean;
  dimensions: Record<string, ReadinessDimension>;
  /** Checks left out of the score because there was nothing to check. */
  not_assessed: string[];
  /** Sum of the weights that were assessed, between 0 and 1. */
  assessed_weight: number;
}

export interface ResolutionOption {
  label: string;
}

export interface Contradiction {
  id: string;
  req_1: string;
  req_2: string;
  kind: 'AUTONOMY' | 'RETENTION' | 'LIMIT' | 'ACCESS' | 'OPPOSITE';
  /** AUTONOMY only: the requirement that asks for automation. */
  auto_req?: string;
  /** AUTONOMY only: the requirement that asks for a human gate. */
  manual_req?: string;
  title: string;
  description: string;
  /** What the person is being asked to choose. */
  prompt: string;
  /** Ways TRACE can rewrite them. Empty when only a person can decide. */
  options: string[];
}

export interface VersionSnapshot {
  id: string;
  title: string;
  timestamp: string;
  nodesCount: number;
  score: number;
  nodes: TraceNode[];
  edges: TraceEdge[];
  projectTitle?: string;
  /** Set when edits made after this one were dropped to save room. */
  gap?: boolean;
}
