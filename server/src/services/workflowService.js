import mongoose from "mongoose";
import Workflow from "../models/Workflow.js";
import WorkflowLog from "../models/WorkflowLog.js";
import Candidate from "../models/Candidate.js";
import Interview from "../models/Interview.js";
import { publishCandidateEvent } from "./candidate/eventService.js";
import { indexInterviewDocuments } from "./interview/knowledgeBaseService.js";
import { loadSpec, loadWorkflowSpec } from "../utils/specLoader.js";
import { runHiringWorkflow } from "../workflows/hiringWorkflow.js";

export async function startWorkflowForCandidate(candidateId, jobId) {
  const spec = loadWorkflowSpec();
  const workflow = await Workflow.create({
    candidate_id: candidateId,
    job_id: jobId,
    current_state: spec.workflow[0],
    status: "pending",
    execution_order: spec.workflow,
    node_states: spec.workflow.map((name) => ({ name, status: "pending", attempts: 0 }))
  });
  return runHiringWorkflow(workflow._id);
}

export async function manuallyStartWorkflow(payload) {
  return startWorkflowForCandidate(payload.candidate_id, payload.job_id);
}

export async function retryWorkflow(workflowId) {
  const workflow = await Workflow.findById(workflowId);
  if (!workflow) {
    const error = new Error("Workflow not found");
    error.statusCode = 404;
    throw error;
  }
  const failedNode = workflow.node_states.find((node) => node.status === "failed");
  if (failedNode) {
    failedNode.status = "pending";
    failedNode.attempts = 0;
    failedNode.error = undefined;
    workflow.current_state = failedNode.name;
    workflow.status = "pending";
    await workflow.save();
  }
  return runHiringWorkflow(workflow._id);
}

export async function approveWorkflow(workflowId, approved, options = {}) {
  const workflow = await Workflow.findById(workflowId);
  if (!workflow) {
    const error = new Error("Workflow not found");
    error.statusCode = 404;
    throw error;
  }
  workflow.approval_status = approved ? "approved" : "rejected";
  if (!approved) {
    workflow.status = "completed";
    await workflow.save();
    const candidate = await Candidate.findById(workflow.candidate_id);
    if (candidate) {
      candidate.status = "rejected";
      await candidate.save();
      await publishCandidateEvent({ candidateId: candidate._id, workflowId: workflow._id, event: "application_rejected" });
    }
    return workflow;
  }
  const interviewScheduledAt = new Date(options.interview_scheduled_at);
  if (Number.isNaN(interviewScheduledAt.getTime())) {
    const error = new Error("Valid interview time is required");
    error.statusCode = 400;
    throw error;
  }
  const interviewEndsAt = new Date(options.interview_ends_at);
  if (Number.isNaN(interviewEndsAt.getTime()) || interviewEndsAt.getTime() <= interviewScheduledAt.getTime()) {
    const error = new Error("Valid interview end time is required and must be after the start time");
    error.statusCode = 400;
    throw error;
  }
  workflow.interview_scheduled_at = interviewScheduledAt;
  workflow.interview_ends_at = interviewEndsAt;
  workflow.interview_difficulty = options.interview_difficulty || "standard";
  const uploadedDocuments = await indexInterviewDocuments({
    files: options.files || [],
    workflow,
    recruiterId: options.recruiter_id
  });
  const existingDocuments = workflow.context?.interviewDocuments || [];
  const interviewSkills = options.preferred_languages?.length
    ? options.preferred_languages
    : workflow.context?.interviewSkills || workflow.context?.preferredLanguages || [workflow.context?.preferredLanguage || "javascript"];
  workflow.context = {
    ...workflow.context,
    interviewScheduledAt: interviewScheduledAt.toISOString(),
    interviewEndsAt: interviewEndsAt.toISOString(),
    interviewDifficulty: workflow.interview_difficulty,
    interviewTechnicalQuestionCount: options.interview_question_count ? Number(options.interview_question_count) : undefined,
    interviewSkills,
    preferredLanguages: interviewSkills,
    preferredLanguage: interviewSkills[0]
      || workflow.context?.preferredLanguage
      || "javascript",
    interviewDocuments: [...existingDocuments, ...uploadedDocuments]
  };
  const node = workflow.node_states.find((item) => item.name === "human_approval");
  if (node) node.status = "success";
  await workflow.save();
  const candidate = await Candidate.findById(workflow.candidate_id);
  if (candidate) await publishCandidateEvent({
    candidateId: candidate._id,
    workflowId: workflow._id,
    event: "application_approved",
    payload: {
      interview_scheduled_at: interviewScheduledAt.toISOString(),
      interview_ends_at: interviewEndsAt.toISOString()
    }
  });
  return runHiringWorkflow(workflow._id, { approved: true });
}

function noShowEvaluation() {
  return {
    dimensions: {
      communication: 0,
      technical_skill: 0,
      problem_solving: 0,
      coding_ability: 0,
      confidence: 0,
      role_fit: 0
    },
    overallScore: 0,
    recommendation: "Reject",
    questionScores: [],
    strengths: [],
    weaknesses: ["Candidate did not start the interview during the scheduled window."],
    riskAreas: ["no_show"],
    provider: "no-show-policy",
    policy: {
      no_show: true,
      scoring: "no_interview_attempt"
    }
  };
}

function interviewWindowEnded(workflow) {
  const endsAt = workflow.interview_ends_at || workflow.context?.interviewEndsAt;
  return Boolean(endsAt && new Date(endsAt).getTime() <= Date.now());
}

async function finalizeNoShowInterview(workflow) {
  if (workflow.approval_status !== "approved" || !interviewWindowEnded(workflow)) return false;
  if (["recruiter_review", "final_email_agent", "completed"].includes(workflow.current_state)) return false;

  const existingInterview = await Interview.findOne({ workflow_id: workflow._id });
  // A started session is handled by the normal completion flow. A no-show is
  // specifically an interview window with no session at all.
  if (existingInterview) return false;

  const evaluation = noShowEvaluation();
  const interview = await Interview.create({
    candidate_id: workflow.candidate_id,
    job_id: workflow.job_id,
    workflow_id: workflow._id,
    scheduled_at: workflow.interview_scheduled_at || workflow.context?.interviewScheduledAt || null,
    ends_at: workflow.interview_ends_at || workflow.context?.interviewEndsAt || null,
    role: workflow.context?.hiringSpec?.role || "Interview",
    difficulty: workflow.interview_difficulty || workflow.context?.interviewDifficulty || "standard",
    preferred_language: workflow.context?.preferredLanguage || "javascript",
    preferred_languages: workflow.context?.preferredLanguages || [],
    status: "no_show",
    completed_at: new Date(),
    questions: [],
    answers: [],
    evaluation,
    overall_score: 0,
    recommendation: "Reject"
  });

  workflow.context = {
    ...workflow.context,
    interviewNoShow: true,
    interviewSession: {
      _id: interview._id,
      status: "no_show",
      overall_score: 0,
      recommendation: "Reject",
      completed_at: interview.completed_at
    },
    interviewEvaluation: evaluation
  };
  await workflow.save();

  const candidate = await Candidate.findById(workflow.candidate_id);
  if (candidate) {
    candidate.status = "no_show";
    await candidate.save();
    await publishCandidateEvent({ candidateId: candidate._id, workflowId: workflow._id, event: "interview_no_show" });
  }
  await runHiringWorkflow(workflow._id, { approved: true, interviewCompleted: true });
  return true;
}

export async function reconcileOverdueNoShowInterviews(workflows = null) {
  const pendingWorkflows = workflows || await Workflow.find({
    approval_status: "approved",
    current_state: { $in: ["ai_interview_engine", "evaluation_agent"] }
  });
  for (const workflow of pendingWorkflows) {
    await finalizeNoShowInterview(workflow);
  }
}

function verifyInterviewForDecision(interview) {
  const policy = loadSpec("interview/auto-evaluation-policy.json");
  const transcriptFound = interview.answers?.some((answer) => answer.clean_transcript || answer.manual_text);
  const codeFound = interview.answers?.some((answer) => answer.code);
  return {
    verified: Boolean(
      interview &&
      ["completed", "no_show"].includes(interview.status) &&
      typeof interview.overall_score === "number" &&
      interview.recommendation &&
      (transcriptFound || interview.evaluation?.policy?.no_show === true)
    ),
    policy,
    checks: {
      overall_score: typeof interview?.overall_score === "number",
      recommendation: Boolean(interview?.recommendation),
      transcript: Boolean(transcriptFound),
      no_show: interview?.evaluation?.policy?.no_show === true,
      code_submission: Boolean(codeFound)
    }
  };
}

export async function recruiterReview(workflowId, decision, options = {}) {
  const workflow = await Workflow.findById(workflowId);
  if (!workflow) {
    const error = new Error("Workflow not found");
    error.statusCode = 404;
    throw error;
  }
  const interview = await Interview.findOne({ workflow_id: workflow._id }).sort({ created_at: -1 });
  if (!interview) {
    const error = new Error("Interview result is required before recruiter review");
    error.statusCode = 400;
    throw error;
  }
  const verification = verifyInterviewForDecision(interview);
  if (!verification.verified) {
    const error = new Error("Interview result is not ready for recruiter review");
    error.statusCode = 400;
    error.details = verification.checks;
    throw error;
  }

  const candidate = await Candidate.findById(workflow.candidate_id);
  if (candidate) {
    candidate.status = decision === "reject" ? "rejected" : decision === "hold" ? "hold" : "hired";
    await candidate.save();
  }

  const recruiterNode = workflow.node_states.find((node) => node.name === "recruiter_review");
  if (recruiterNode) {
    recruiterNode.status = "success";
    recruiterNode.output = {
      decision,
      note: options.note || "",
      auto_verification: verification,
      reviewed_at: new Date()
    };
    recruiterNode.completed_at = new Date();
  }
  workflow.current_state = "final_email_agent";
  workflow.context = {
    ...workflow.context,
    recruiterReview: {
      decision,
      note: options.note || "",
      autoVerification: verification,
      reviewedAt: new Date().toISOString()
    }
  };
  workflow.status = "running";
  await workflow.save();
  return runHiringWorkflow(workflow._id, { approved: true, interviewCompleted: true, recruiterReviewed: true });
}

export async function getWorkflow(id) {
  let workflow = await Workflow.findById(id).populate("candidate_id job_id");
  if (!workflow) {
    const error = new Error("Workflow not found");
    error.statusCode = 404;
    throw error;
  }
  if (await finalizeNoShowInterview(workflow)) {
    workflow = await Workflow.findById(id).populate("candidate_id job_id");
  }
  const logs = await WorkflowLog.find({ workflow_id: id }).sort({ created_at: 1 });
  const interview = await Interview.findOne({ workflow_id: workflow._id }).sort({ created_at: -1 });
  return { workflow: { ...workflow.toObject(), interview }, logs, node_state_spec: loadSpec("workflow/node-states.json") };
}

export async function listWorkflowSummaries() {
  let workflows = await Workflow.find().populate("candidate_id job_id").sort({ created_at: -1 });
  await reconcileOverdueNoShowInterviews(workflows);
  workflows = await Workflow.find().populate("candidate_id job_id").sort({ created_at: -1 });
  const spec = loadWorkflowSpec();
  const interviews = await Interview.find({ workflow_id: { $in: workflows.map((workflow) => workflow._id) } });
  const interviewByWorkflow = new Map(interviews.map((interview) => [interview.workflow_id.toString(), interview]));
  return {
    workflows: workflows.map((workflow) => ({
      ...workflow.toObject(),
      execution_order: spec.workflow,
      node_states: spec.workflow.map((name) => workflow.node_states.find((node) => node.name === name) || ({ name, status: "pending", attempts: 0 })),
      interview: interviewByWorkflow.get(workflow._id.toString()) || null
    })),
    node_state_spec: loadSpec("workflow/node-states.json")
  };
}

export async function deleteWorkflow(workflowId) {
  if (!mongoose.isValidObjectId(workflowId)) {
    const error = new Error("Invalid workflow id");
    error.statusCode = 400;
    throw error;
  }
  const workflow = await Workflow.findById(workflowId);
  if (!workflow) {
    const error = new Error("Workflow not found");
    error.statusCode = 404;
    throw error;
  }
  await WorkflowLog.deleteMany({ workflow_id: workflowId });
  await Workflow.deleteOne({ _id: workflowId });
  return { deleted: true, workflow_id: workflowId };
}

export async function clearWorkflows() {
  const workflows = await Workflow.find().select("_id");
  const workflowIds = workflows.map((workflow) => workflow._id);
  await WorkflowLog.deleteMany({ workflow_id: { $in: workflowIds } });
  const result = await Workflow.deleteMany({ _id: { $in: workflowIds } });
  return { deleted: result.deletedCount || 0 };
}
